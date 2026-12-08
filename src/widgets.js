// -----------------------------------------------------------------------------
// Dashboard widgets, built from what the tracker knows (no request while
// building):
//
//   - agents: every agent and machine seen, the most urgent first (waiting for
//             you, working, idle, closed): what it waits for, the project, for
//             how long; a "Clear sessions" button when sessions are open (a
//             terminal closed without SessionEnd leaves one behind);
//   - today:  the figures of the day (tasks, working time, waits, average
//             wait) and the working minutes per hour, for every agent or for
//             the device of the `device` setting.
//
// The content stays within the budget of the core (8 components, 1 focal,
// 6 tiles, 2 texts, 1 status, 4 buttons) and every text exists in the four
// languages (test/widgets.test.js runs validateWidgetContent on them).
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { STATUSES, statusOf, focusOf } from './tracker.js';
import { deviceName } from './device.js';
import { t, ago, formatDuration } from './i18n.js';

const WIDGETS = { AGENTS: 'agents', TODAY: 'today' };
const WIDGET_ACTIONS = { CLEAR_SESSIONS: 'clear_sessions' };
const TTL = { AGENTS: 30, TODAY: 120 };
const MAX_CARDS = 8;

const STATUS_COLOR = {
  [STATUSES.WAITING_PERMISSION]: WIDGET_COLORS.DANGER,
  [STATUSES.WAITING_INPUT]: WIDGET_COLORS.WARNING,
  [STATUSES.WORKING]: WIDGET_COLORS.PRIMARY,
  [STATUSES.IDLE]: WIDGET_COLORS.SUCCESS,
  [STATUSES.NO_SESSION]: WIDGET_COLORS.NEUTRAL,
};
const ORDER = [
  STATUSES.WAITING_PERMISSION,
  STATUSES.WAITING_INPUT,
  STATUSES.WORKING,
  STATUSES.IDLE,
  STATUSES.NO_SESSION,
];

/**
 * @description A text-only content.
 * @param {string} text - The text.
 * @param {number} [ttl] - Its lifetime, in seconds.
 * @returns {object} The content.
 */
const messageContent = (text, ttl = 30) => ({
  ttl_seconds: ttl,
  components: [{ type: 'text', variant: 'body', text }],
});

/**
 * @description The card of a device.
 * @param {object} device - The tracker entry.
 * @param {object} options - `{ language, now, showProjects }`.
 * @returns {object} The card.
 */
function cardOf(device, { language, now, showProjects }) {
  const status = statusOf(device);
  const focus = focusOf(device);
  const since =
    status === STATUSES.WAITING_PERMISSION || status === STATUSES.WAITING_INPUT
      ? focus.waiting.since
      : status === STATUSES.WORKING
        ? focus.turnStartedAt
        : null;
  const subtitle = [
    showProjects && focus?.project && status !== STATUSES.NO_SESSION ? focus.project : '',
    since !== null
      ? t('forDuration', language, { duration: formatDuration((now - since) / 1000, language) })
      : t('lastEvent', language, { ago: ago(device.lastEventAt, now, language) }),
  ]
    .filter(Boolean)
    .join(' · ');
  const details = [];
  if (status === STATUSES.WAITING_PERMISSION && focus.waiting.tool) {
    details.push(t('cardPermission', language, { tool: focus.waiting.tool }));
  }
  const sessions = Object.keys(device.sessions).length;
  if (sessions > 1) details.push(t('cardSessions', language, { n: sessions }));
  if (device.lastTurn && Number.isFinite(device.lastTurn.seconds)) {
    details.push(
      t('cardLastTurn', language, {
        duration: formatDuration(device.lastTurn.seconds, language),
        ago: ago(device.lastTurn.at, now, language),
      }),
    );
  }
  return {
    title: deviceName(device).slice(0, 60),
    subtitle: subtitle.slice(0, 80),
    badge: { text: t(`badge_${status}`, language).slice(0, 16), color: STATUS_COLOR[status] },
    ...(details.length ? { description: details.join(' ').slice(0, 2000) } : {}),
  };
}

/**
 * @description The agents widget.
 * @param {object} options - Options.
 * @param {object[]} options.devices - The tracker entries.
 * @param {string} options.language - The language.
 * @param {number} options.now - Now, in ms.
 * @param {boolean} [options.showProjects] - Show the project names.
 * @returns {object} The content.
 */
function buildAgentsWidget({ devices, language, now, showProjects = true }) {
  if (devices.length === 0) return messageContent(t('noAgent', language), TTL.AGENTS);
  const sorted = [...devices].sort(
    (a, b) =>
      ORDER.indexOf(statusOf(a)) - ORDER.indexOf(statusOf(b)) ||
      (b.lastEventAt ?? 0) - (a.lastEventAt ?? 0),
  );
  const statuses = devices.map(statusOf);
  const waiting = statuses.filter(
    (s) => s === STATUSES.WAITING_PERMISSION || s === STATUSES.WAITING_INPUT,
  ).length;
  const working = statuses.filter((s) => s === STATUSES.WORKING).length;
  const components = [
    {
      type: 'text',
      variant: 'caption',
      text: (waiting + working > 0
        ? t('overview', language, { working, waiting })
        : t('overviewQuiet', language)
      ).slice(0, 80),
    },
    {
      type: 'card-list',
      display: 'list',
      items: sorted
        .slice(0, MAX_CARDS)
        .map((device) => cardOf(device, { language, now, showProjects })),
    },
  ];
  if (devices.some((device) => Object.keys(device.sessions).length > 0)) {
    components.push({
      type: 'button',
      label: t('buttonClear', language),
      icon: 'x-circle',
      style: 'secondary',
      action: { key: WIDGET_ACTIONS.CLEAR_SESSIONS, confirm: true },
    });
  }
  return { ttl_seconds: TTL.AGENTS, components };
}

/**
 * @description The today widget.
 * @param {object} options - Options.
 * @param {object[]} options.devices - The tracker entries to count.
 * @param {string|null} options.who - The device name, null for every agent.
 * @param {string} options.language - The language.
 * @param {number} options.now - Now, in ms.
 * @param {number} options.hour - The current hour in the timezone of Gladys.
 * @param {string} options.day - The current day (YYYY-MM-DD) in that timezone.
 * @returns {object} The content.
 */
function buildTodayWidget({ devices, who, language, now, hour, day }) {
  const today = devices.filter((device) => device.today.day === day);
  const sum = (pick) => today.reduce((total, device) => total + pick(device), 0);
  const turns = sum((d) => d.today.turns);
  const waits = sum((d) => d.today.waits);
  // The waits still running count up to now.
  const waitSeconds =
    sum((d) => d.today.waitSeconds) +
    sum((d) =>
      Object.values(d.sessions)
        .filter((s) => s.waiting)
        .reduce((total, s) => total + Math.max(0, (now - s.waiting.since) / 1000), 0),
    );
  const minutes = Array.from({ length: 24 }, (_, h) => Math.round(sum((d) => d.hours[h] ?? 0)));
  const workingMinutes = minutes.reduce((total, n) => total + n, 0);
  const caption = {
    type: 'text',
    variant: 'caption',
    text: t('todayCaption', language, { who: who ?? t('allAgents', language) }).slice(0, 80),
  };
  if (turns === 0 && workingMinutes === 0 && waits === 0) {
    return {
      ttl_seconds: TTL.TODAY,
      components: [caption, { type: 'text', variant: 'body', text: t('noActivity', language) }],
    };
  }
  const hours = workingMinutes >= 120;
  const components = [
    caption,
    { type: 'value', value: turns, label: t('tileTurns', language), icon: 'check-circle' },
    {
      type: 'value',
      value: hours ? Math.round((workingMinutes / 60) * 10) / 10 : workingMinutes,
      unit: hours ? 'h' : 'min',
      label: t('tileWorking', language),
      icon: 'cpu',
      color: WIDGET_COLORS.PRIMARY,
    },
    { type: 'value', value: waits, label: t('tileWaits', language), icon: 'bell' },
  ];
  if (waits > 0) {
    const average = waitSeconds / waits;
    components.push({
      type: 'value',
      value: average >= 120 ? Math.round(average / 60) : Math.round(average),
      unit: average >= 120 ? 'min' : 's',
      label: t('tileAvgWait', language),
      icon: 'clock',
      color: average >= 300 ? WIDGET_COLORS.WARNING : WIDGET_COLORS.NEUTRAL,
    });
  }
  // The hours of today so far; the start of each hour, from the clock of Gladys.
  const hourStart = Math.floor(now / 3600000) * 3600000;
  const points = minutes.slice(0, hour + 1).map((value, h) => ({
    t: new Date(hourStart - (hour - h) * 3600000).toISOString(),
    v: value,
  }));
  if (points.length > 1) {
    components.push({
      type: 'chart',
      chart_type: 'bar',
      series: [{ name: t('seriesWorking', language), points }],
    });
  }
  return { ttl_seconds: TTL.TODAY, components };
}

export {
  WIDGETS,
  WIDGET_ACTIONS,
  TTL,
  messageContent,
  cardOf,
  buildAgentsWidget,
  buildTodayWidget,
};
