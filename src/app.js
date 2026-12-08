// -----------------------------------------------------------------------------
// The Coding agents integration: every handler, registered on a Gladys client.
//
//   - events arrive by two ways, already reduced to a few fields:
//       * the receiver sub-container (receiver.js), on the local network:
//         `http://<gladys>:<port>/<agent>/<token>?machine=<name>`, relayed over
//         the private link (link.js);
//       * the Gladys Plus webhook `hook`, from anywhere:
//         `<webhook url>?agent=<agent>&machine=<name>` (the URL is the secret);
//   - the tracker (tracker.js) turns them into sessions, statuses, scene events
//     and the figures of the day; one Gladys device per agent and machine,
//     offered on the Discovery screen as soon as it is seen;
//   - every minute: silent sessions are dropped, the working minutes counted,
//     the state saved in /data.
//
// Transport: local (the receiver), plus the Gladys Plus relay when linked.
// index.js only creates the SDK client; the tests drive this module with the
// fake Gladys of the SDK and a fake link.
// -----------------------------------------------------------------------------

import { logger as sdkLogger } from '@gladysassistant/integration-sdk';
import {
  normalizeConfig,
  readLanguage,
  guessLanguage,
  resolveTimezone,
  INTERNAL_KEYS,
  AUTO_LANGUAGE,
} from './config.js';
import { AGENTS, KINDS, machineOf, normalizeEvent } from './agents.js';
import { createTracker, clockIn } from './tracker.js';
import { buildDevice, buildStates, idsOf, deviceName } from './device.js';
import { TRIGGERS, eventData } from './events.js';
import { WIDGETS, WIDGET_ACTIONS, buildAgentsWidget, buildTodayWidget } from './widgets.js';
import { ReceiverLink } from './link.js';
import { DEFAULT_PATH, loadState, saveState } from './state.js';
import { t, all, isLanguage } from './i18n.js';

const ACTIONS = { TEST: 'test_connection' };
const WEBHOOKS = { HOOK: 'hook' };
const RECEIVER = { CONTAINER: 'receiver', PORT: 'hooks' };
const TICK_MS = 60 * 1000;
// requestWidgetRefresh: at most once every 10 s per widget.
const WIDGET_REFRESH_GAP_MS = 10 * 1000;
// publishChangedStates also re-sends an unchanged value this old.
const HEARTBEAT_MS = 30 * 60 * 1000;
const SAVE_DELAY_MS = 5000;

/**
 * @description Whether a relayed event has the shape the receiver sends.
 * @param {unknown} message - A message of the link.
 * @returns {boolean} It does.
 */
function isRelayedEvent(message) {
  return (
    message?.type === 'event' &&
    Boolean(AGENTS[message.agent]) &&
    typeof message.machine?.key === 'string' &&
    /^[a-z0-9-]{1,32}$/.test(message.machine.key) &&
    typeof message.machine?.name === 'string' &&
    Object.values(KINDS).includes(message.event?.kind) &&
    typeof message.event?.session === 'string'
  );
}

/**
 * @description Register every handler of the integration on a Gladys client.
 * @param {object} gladys - A GladysIntegration (or the fake Gladys of the SDK).
 * @param {object} [options] - Options.
 * @param {object} [options.link] - The link to the receiver (tests: a fake).
 * @param {Function} [options.now] - `() => ms` (tests).
 * @param {string|null} [options.statePath] - File of the state (null: memory).
 * @param {number} [options.tickMs] - Clock period, 0 for none (tests).
 * @param {string} [options.timezone] - IANA timezone (day figures, language guess).
 * @param {object} [options.logger] - Logger.
 * @returns {object} Handles for the tests.
 */
function createApp(
  gladys,
  {
    link = new ReceiverLink(),
    now = () => Date.now(),
    statePath = DEFAULT_PATH,
    tickMs = TICK_MS,
    timezone = resolveTimezone(),
    logger = sdkLogger,
  } = {},
) {
  const tracker = createTracker({ timezone });
  tracker.restore(loadState(statePath, logger), now());
  const clock = clockIn(timezone);
  let config = normalizeConfig({});
  let language = null;
  let lastDiscovery = null;
  let lastStatus = null;
  let timer = null;
  let saveTimer = null;
  const pending = new Set();
  const widgetRefreshedAt = new Map();

  const textLanguage = () =>
    config.language !== AUTO_LANGUAGE ? config.language : (language ?? guessLanguage(timezone));
  const externalIdOf = (device) => idsOf(gladys, device.id).device;
  const createdIds = () => new Set((gladys.devices ?? []).map((device) => device.external_id));
  const isCreated = (device) => createdIds().has(externalIdOf(device));
  const stateOptions = () => ({ showProject: config.showProjects });

  /**
   * @description Keep a promise for `idle()` (tests), and log its failure.
   * @param {Promise<unknown>} promise - The work.
   * @param {string} what - What it does.
   */
  function track(promise, what) {
    const tracked = Promise.resolve(promise)
      .catch((err) => logger.warn(`${what} failed: ${err?.message ?? err}`))
      .finally(() => pending.delete(tracked));
    pending.add(tracked);
  }

  function save() {
    clearTimeout(saveTimer);
    saveTimer = null;
    saveState(statePath, tracker.serialize(), logger);
  }

  function saveSoon() {
    if (saveTimer !== null) return;
    saveTimer = setTimeout(save, SAVE_DELAY_MS);
    saveTimer.unref?.();
  }

  // --- Publishing ---------------------------------------------------------------

  /** @description Offer every agent seen on the Discovery screen. */
  async function publishDiscovery({ force = false } = {}) {
    if (!gladys.connected) return;
    const devices = tracker.devices().map((device) => buildDevice(gladys, device, textLanguage()));
    const signature = JSON.stringify(devices);
    if (!force && signature === lastDiscovery) return;
    try {
      await gladys.publishDiscoveredDevices(devices);
      lastDiscovery = signature;
    } catch (err) {
      logger.error('Unable to publish the discovered devices', err);
    }
  }

  /**
   * @description Publish the changed states of the created devices.
   * @param {object[]} devices - The tracker entries.
   */
  async function publishStates(devices) {
    if (!gladys.connected) return;
    const states = devices
      .filter(isCreated)
      .flatMap((device) => buildStates(gladys, device, textLanguage(), stateOptions()));
    if (states.length === 0) return;
    try {
      await gladys.publishChangedStates(states, { heartbeat: HEARTBEAT_MS });
    } catch (err) {
      logger.error('Unable to publish the states', err);
    }
  }

  /** @description Ask Gladys to fetch the widgets again (10 s apart at least). */
  function refreshWidgets() {
    if (!gladys.connected) return;
    Object.values(WIDGETS).forEach((key) => {
      const last = widgetRefreshedAt.get(key) ?? -Infinity;
      if (now() - last < WIDGET_REFRESH_GAP_MS) return;
      widgetRefreshedAt.set(key, now());
      try {
        gladys.requestWidgetRefresh(key);
      } catch (err) {
        logger.warn(`Unable to refresh the widget ${key}: ${err.message}`);
      }
    });
  }

  /** @description Show the state in the Configuration screen. */
  async function reportStatus() {
    const status = config.tokenTooShort
      ? { connected: false, message: all('statusTokenShort') }
      : !config.token
        ? { connected: false, message: all('statusNoToken') }
        : !link.connected
          ? { connected: false, message: all('statusNoReceiver') }
          : { connected: true, message: all('statusOk', { n: tracker.devices().length }) };
    const signature = JSON.stringify(status);
    if (!gladys.connected || signature === lastStatus) return;
    lastStatus = signature;
    try {
      await gladys.setConnectionStatus(status.connected, status.message);
    } catch (err) {
      lastStatus = null;
      logger.error('Unable to report the status', err);
    }
  }

  /**
   * @description Fire the scene events of a transition, for a created device.
   * @param {object} device - The tracker entry.
   * @param {Array<{ key: string, data: object }>} triggers - What the tracker gave.
   */
  async function fire(device, triggers) {
    if (triggers.length === 0 || !gladys.connected || !isCreated(device)) return;
    for (const { key, data } of triggers) {
      try {
        await gladys.publishSceneEvent(
          key,
          eventData({
            key,
            data,
            device,
            externalId: externalIdOf(device),
            language: textLanguage(),
            showProject: config.showProjects,
          }),
        );
      } catch (err) {
        logger.warn(`Scene event ${key} refused: ${err.message}`);
      }
    }
  }

  // --- Events -------------------------------------------------------------------

  /**
   * @description Apply one normalized event.
   * @param {string} agent - The agent key.
   * @param {{ key: string, name: string }} machine - The machine.
   * @param {object} event - The normalized event.
   * @param {number} at - When it happened, in ms.
   */
  async function handleEvent(agent, machine, event, at) {
    const known = tracker.device(`${agent}:${machine.key}`) !== null;
    const result = tracker.apply({ agent, machine, event, at });
    if (!result) {
      logger.warn('Too many agents and machines: event dropped');
      return;
    }
    if (!known) {
      logger.info(`New agent seen: ${deviceName(result.device)}`);
      await publishDiscovery();
      await reportStatus();
    }
    await publishStates([result.device]);
    await fire(result.device, result.triggers);
    if (result.triggers.length > 0 || !known) refreshWidgets();
    saveSoon();
  }

  link.on('message', (message) => {
    if (!isRelayedEvent(message)) return;
    const at = Number.isFinite(message.at) ? Math.min(message.at, now()) : now();
    track(handleEvent(message.agent, message.machine, message.event, at), 'Hook event');
  });
  link.on('connected', () => track(reportStatus(), 'Status'));
  link.on('disconnected', () => track(reportStatus(), 'Status'));

  gladys.onWebhook(WEBHOOKS.HOOK, async ({ query = {}, body } = {}) => {
    const agent = String(query.agent ?? 'claude').toLowerCase();
    if (!AGENTS[agent]) return;
    let payload = body;
    if (typeof body === 'string') {
      try {
        payload = JSON.parse(body);
      } catch {
        return;
      }
    }
    const event = normalizeEvent(agent, payload);
    if (!event) return;
    await handleEvent(agent, machineOf(query.machine), event, now());
  });

  /** @description The clock: silent sessions, working minutes, the day, the file. */
  async function tick() {
    const changed = tracker.sweep(now());
    const working = tracker
      .devices()
      .filter((device) => Object.values(device.sessions).some((s) => s.working));
    await publishStates([...new Set([...changed, ...working])]);
    if (changed.length > 0) refreshWidgets();
    save();
  }

  // --- Configuration actions ------------------------------------------------------

  gladys.onAction(ACTIONS.TEST, async () => {
    const lines = [];
    lines.push((lang) => t(link.connected ? 'testReceiverUp' : 'testReceiverDown', lang));
    let port = null;
    try {
      const containers = (await gladys.getContainers?.()) ?? [];
      const receiver = containers.find((c) => c.name === RECEIVER.CONTAINER);
      port = receiver?.ports?.find((p) => p.name === RECEIVER.PORT)?.host_port ?? null;
    } catch (err) {
      logger.warn(`Unable to read the containers: ${err.message}`);
    }
    lines.push((lang) => (port ? t('testPort', lang, { port }) : t('testNoPort', lang)));
    let plus = false;
    try {
      const webhooks = await gladys.getWebhooks?.();
      plus = Boolean(webhooks?.available);
    } catch {
      plus = false;
    }
    lines.push((lang) => t('testPlus', lang, { state: t(plus ? 'plusOn' : 'plusOff', lang) }));
    const seen = tracker.devices().map(deviceName);
    lines.push((lang) =>
      seen.length
        ? t('testAgents', lang, { list: seen.join(', ').slice(0, 300) })
        : t('testNone', lang),
    );
    return all((lang) => lines.map((line) => line(lang)).join('\n'));
  });

  // --- Widgets ------------------------------------------------------------------

  /**
   * @description Remember the language of a widget request.
   * @param {string} lang - The language.
   */
  function rememberLanguage(lang) {
    if (!isLanguage(lang) || lang === language) return;
    const before = textLanguage();
    language = lang;
    gladys
      .setConfig({ [INTERNAL_KEYS.language]: lang })
      .catch((err) => logger.warn(`Unable to store the language: ${err.message}`));
    if (textLanguage() !== before) {
      track(publishDiscovery(), 'Discovery');
      track(publishStates(tracker.devices()), 'States');
    }
  }

  gladys.onWidgetGet(WIDGETS.AGENTS, async ({ language: lang } = {}) => {
    rememberLanguage(lang);
    return buildAgentsWidget({
      devices: tracker.devices(),
      language: isLanguage(lang) ? lang : textLanguage(),
      now: now(),
      showProjects: config.showProjects,
    });
  });

  gladys.onWidgetGet(WIDGETS.TODAY, async ({ language: lang, settings } = {}) => {
    rememberLanguage(lang);
    const chosen = settings?.device
      ? tracker.devices().find((device) => externalIdOf(device) === settings.device)
      : null;
    const at = now();
    // Count the minutes of the running turns up to now.
    tracker.sweep(at);
    const { day, hour } = clock(at);
    return buildTodayWidget({
      devices: chosen ? [chosen] : tracker.devices(),
      who: chosen ? deviceName(chosen) : null,
      language: isLanguage(lang) ? lang : textLanguage(),
      now: at,
      hour,
      day,
    });
  });

  gladys.onWidgetAction(WIDGETS.AGENTS, async (actionKey) => {
    if (actionKey !== WIDGET_ACTIONS.CLEAR_SESSIONS) throw new Error(`Unknown button ${actionKey}`);
    let cleared = 0;
    for (const device of tracker.devices()) {
      cleared += Object.keys(device.sessions).length;
      device.sessions = {};
    }
    await publishStates(tracker.devices());
    save();
    return all('toastCleared', { n: cleared });
  });

  // --- Devices and configuration --------------------------------------------------

  gladys.onScanRequest(async () => {
    await publishDiscovery({ force: true });
  });

  gladys.onDeviceCreated(async (device) => {
    const entry = tracker.devices().find((d) => externalIdOf(d) === device.external_id);
    if (!entry) return;
    // States sent before the device existed were dropped by Gladys.
    await publishStates([entry]);
    refreshWidgets();
  });

  gladys.onDeviceUpdated(async (device) => {
    const entry = tracker.devices().find((d) => externalIdOf(d) === device.external_id);
    if (entry) await publishStates([entry]);
  });

  gladys.onConfigUpdated(async (raw) => {
    const previous = { ...config, language: textLanguage() };
    config = normalizeConfig(raw);
    language = readLanguage(raw, language);
    link.configure({ token: config.token });
    if (textLanguage() !== previous.language || config.showProjects !== previous.showProjects) {
      await publishDiscovery();
      await publishStates(tracker.devices());
    }
    await reportStatus();
    refreshWidgets();
  });

  gladys.on('connected', async () => {
    const raw = gladys.config ?? {};
    config = normalizeConfig(raw);
    language = readLanguage(raw, language);
    lastStatus = null;
    lastDiscovery = null;
    link.configure({ token: config.token });
    link.start();
    await publishDiscovery();
    await publishStates(tracker.devices());
    await reportStatus();
    if (tickMs > 0 && timer === null) {
      timer = setInterval(() => track(tick(), 'Tick'), tickMs);
      timer.unref?.();
    }
  });

  const shutdown = () => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    link.stop();
  };

  gladys.handleShutdown(async (signal) => {
    logger.info(`Received ${signal} -> graceful shutdown`);
    shutdown();
    save();
  });

  return {
    tick,
    stop: shutdown,
    tracker,
    handleEvent,
    idle: async () => {
      while (pending.size > 0) {
        await Promise.all([...pending]);
      }
    },
  };
}

export { ACTIONS, WEBHOOKS, RECEIVER, TICK_MS, TRIGGERS, isRelayedEvent, createApp };
