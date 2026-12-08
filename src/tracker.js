// -----------------------------------------------------------------------------
// What the integration knows about the agents: one entry per agent and
// machine (`claude:laptop`), its open sessions, the turn running in each one,
// whether it waits for its user, and the figures of the day.
//
// `apply()` takes a normalized event (agents.js) and returns the scene events
// it causes, one per transition:
//   - needs_attention  a session starts waiting (permission or input); a second
//                      notification of the same wait (Claude Code sends
//                      PermissionRequest then Notification) adds nothing;
//   - turn_finished    a running turn ends (Stop, AfterAgent, notify…); the same
//                      end reported twice within 5 s (Codex hooks + notify)
//                      counts once;
//   - session_started / session_ended.
// Any activity of a session ends its wait (the user answered) and marks it
// working (a turn may start without a prompt: auto-continue, subagents).
//
// A session silent for `staleMs` (3 h by default: a crashed terminal never
// sends SessionEnd) is dropped by `sweep()`, without scene event.
// -----------------------------------------------------------------------------

import { AGENTS, KINDS, ATTENTION, OUTCOMES } from './agents.js';

const DEFAULT_STALE_MS = 3 * 60 * 60 * 1000;
const DUPLICATE_END_MS = 5000;
const MAX_SESSIONS = 50;
const MAX_DEVICES = 100;

/** The statuses of a device, most urgent first. */
const STATUSES = {
  WAITING_PERMISSION: 'waiting_permission',
  WAITING_INPUT: 'waiting_input',
  WORKING: 'working',
  IDLE: 'idle',
  NO_SESSION: 'no_session',
};

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const emptyHours = () => Array.from({ length: 24 }, () => 0);

/**
 * @description The calendar day and hour of an instant in a timezone.
 * @param {string} timezone - IANA timezone.
 * @returns {(ms: number) => { day: string, hour: number }} The function.
 */
function clockIn(timezone) {
  let format;
  try {
    format = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    });
  } catch {
    format = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    });
  }
  return (ms) => {
    const parts = Object.fromEntries(format.formatToParts(ms).map((p) => [p.type, p.value]));
    return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) % 24 };
  };
}

/**
 * @description A fresh device entry.
 * @param {string} agent - The agent key.
 * @param {{ key: string, name: string }} machine - The machine.
 * @returns {object} The entry.
 */
const newDevice = (agent, machine) => ({
  id: `${agent}:${machine.key}`,
  agent,
  machine: machine.key,
  machineName: machine.name,
  sessions: {},
  lastTurn: null,
  today: { day: null, turns: 0, workSeconds: 0, waits: 0, waitSeconds: 0 },
  hours: emptyHours(),
  lastEventAt: null,
  accountedAt: null,
});

/**
 * @description Create the tracker.
 * @param {object} [options] - Options.
 * @param {string} [options.timezone] - IANA timezone of the day figures.
 * @param {number} [options.staleMs] - Silence after which a session is dropped.
 * @returns {object} The tracker.
 */
function createTracker({ timezone = 'UTC', staleMs = DEFAULT_STALE_MS } = {}) {
  const clock = clockIn(timezone);
  const devices = new Map();

  /** Start a new day when the calendar day changed. */
  function rollDay(device, at) {
    const { day } = clock(at);
    if (device.today.day === day) return;
    device.today = { day, turns: 0, workSeconds: 0, waits: 0, waitSeconds: 0 };
    device.hours = emptyHours();
  }

  /** Count the working minutes per hour, from the last count to `at`. */
  function account(device, at) {
    const from = device.accountedAt;
    device.accountedAt = at;
    if (from === null || at <= from) return;
    if (!Object.values(device.sessions).some((s) => s.working)) return;
    // Minute by minute: the boundaries of the hours (and of the day) fall right.
    for (let t = from; t < at; t += 60000) {
      const span = Math.min(60000, at - t);
      const { day, hour } = clock(t);
      if (day !== device.today.day) continue;
      device.hours[hour] = Math.round((device.hours[hour] + span / 60000) * 100) / 100;
    }
  }

  function endWait(device, session, at) {
    if (!session.waiting) return;
    device.today.waitSeconds += Math.max(0, Math.round((at - session.waiting.since) / 1000));
    session.waiting = null;
  }

  function startWork(session, at) {
    if (session.working) return;
    session.working = true;
    session.turnStartedAt = at;
  }

  function sessionOf(device, event, at) {
    let session = device.sessions[event.session];
    if (!session) {
      const ids = Object.keys(device.sessions);
      if (ids.length >= MAX_SESSIONS) {
        // The oldest silent one makes room.
        const oldest = ids.sort((a, b) => device.sessions[a].lastAt - device.sessions[b].lastAt)[0];
        delete device.sessions[oldest];
      }
      session = {
        project: event.project ?? null,
        startedAt: at,
        lastAt: at,
        working: false,
        turnStartedAt: null,
        waiting: null,
        endedAt: null,
      };
      device.sessions[event.session] = session;
    }
    if (event.project) session.project = event.project;
    session.lastAt = at;
    return session;
  }

  /**
   * @description Apply a normalized event.
   * @param {object} input - `{ agent, machine: { key, name }, event, at }`.
   * @returns {{ device: object, triggers: Array<{ key: string, data: object }> }|null} The
   *   device and the scene events, null when the event is refused (too many devices).
   */
  function apply({ agent, machine, event, at }) {
    const id = `${agent}:${machine.key}`;
    let device = devices.get(id);
    if (!device) {
      if (devices.size >= MAX_DEVICES) return null;
      device = newDevice(agent, machine);
      devices.set(id, device);
    }
    device.machineName = machine.name;
    rollDay(device, at);
    account(device, at);
    device.lastEventAt = at;
    const triggers = [];
    const common = (session) => ({ project: session.project ?? '' });

    if (event.kind === KINDS.SESSION_END) {
      const session = device.sessions[event.session];
      if (session) {
        if (event.project) session.project = event.project;
        endWait(device, session, at);
        if (session.working) {
          device.today.workSeconds += Math.max(0, Math.round((at - session.turnStartedAt) / 1000));
        }
        delete device.sessions[event.session];
        triggers.push({
          key: 'session_ended',
          data: {
            ...common(session),
            duration_seconds: Math.round((at - session.startedAt) / 1000),
          },
        });
      }
      return { device, triggers };
    }

    const known = Boolean(device.sessions[event.session]);
    const session = sessionOf(device, event, at);
    switch (event.kind) {
      case KINDS.SESSION_START:
        if (!known) triggers.push({ key: 'session_started', data: common(session) });
        break;
      case KINDS.TURN_START:
        if (!known) triggers.push({ key: 'session_started', data: common(session) });
        endWait(device, session, at);
        startWork(session, at);
        break;
      case KINDS.ACTIVITY:
        endWait(device, session, at);
        startWork(session, at);
        break;
      case KINDS.ATTENTION:
        if (session.waiting) {
          // The same wait told twice: keep the most precise tool.
          if (!session.waiting.tool && event.tool) session.waiting.tool = event.tool;
          break;
        }
        session.waiting = {
          attention: event.attention ?? ATTENTION.INPUT,
          tool: event.tool ?? null,
          since: at,
        };
        device.today.waits += 1;
        triggers.push({
          key: 'needs_attention',
          data: {
            ...common(session),
            reason: session.waiting.attention,
            tool: session.waiting.tool ?? '',
          },
        });
        break;
      case KINDS.TURN_END: {
        endWait(device, session, at);
        if (!session.working) {
          // A turn end without a start: the same end told twice, or a tool that
          // only reports ends (Codex notify alone).
          if (session.endedAt !== null && at - session.endedAt < DUPLICATE_END_MS) break;
        }
        const seconds = session.working
          ? Math.max(0, Math.round((at - session.turnStartedAt) / 1000))
          : null;
        session.working = false;
        session.turnStartedAt = null;
        session.endedAt = at;
        device.today.turns += 1;
        if (seconds !== null) device.today.workSeconds += seconds;
        const outcome = event.outcome ?? OUTCOMES.DONE;
        device.lastTurn = { seconds, outcome, project: session.project, at };
        triggers.push({
          key: 'turn_finished',
          data: { ...common(session), outcome, duration_seconds: seconds },
        });
        break;
      }
      default:
        break;
    }
    return { device, triggers };
  }

  /**
   * @description Drop the silent sessions, count the working minutes, roll the day.
   * @param {number} at - Now, in ms.
   * @returns {object[]} The devices whose state may have changed.
   */
  function sweep(at) {
    const changed = [];
    for (const device of devices.values()) {
      const before = statusOf(device);
      const day = device.today.day;
      account(device, at);
      rollDay(device, at);
      for (const [id, session] of Object.entries(device.sessions)) {
        if (at - session.lastAt >= staleMs) delete device.sessions[id];
      }
      if (statusOf(device) !== before || device.today.day !== day) changed.push(device);
    }
    return changed;
  }

  /** @returns {object} What to keep across restarts. */
  function serialize() {
    return { devices: [...devices.values()] };
  }

  /**
   * @description Restore what `serialize()` gave (unknown shapes are skipped).
   * @param {unknown} saved - The saved object.
   * @param {number} at - Now, in ms.
   */
  function restore(saved, at) {
    if (!isObject(saved) || !Array.isArray(saved.devices)) return;
    for (const raw of saved.devices.slice(0, MAX_DEVICES)) {
      if (!isObject(raw) || !AGENTS[raw.agent] || typeof raw.machine !== 'string') continue;
      const device = newDevice(raw.agent, {
        key: raw.machine,
        name: String(raw.machineName ?? raw.machine),
      });
      if (isObject(raw.sessions)) {
        for (const [id, session] of Object.entries(raw.sessions)) {
          if (isObject(session) && Number.isFinite(session.lastAt)) {
            device.sessions[id] = { endedAt: null, waiting: null, ...session };
          }
        }
      }
      if (isObject(raw.lastTurn)) device.lastTurn = raw.lastTurn;
      if (isObject(raw.today)) device.today = { ...device.today, ...raw.today };
      if (Array.isArray(raw.hours) && raw.hours.length === 24) {
        device.hours = raw.hours.map((n) => (Number.isFinite(n) ? n : 0));
      }
      device.lastEventAt = Number.isFinite(raw.lastEventAt) ? raw.lastEventAt : null;
      // The time the integration was away is not counted as work.
      device.accountedAt = at;
      devices.set(device.id, device);
    }
    sweep(at);
  }

  return {
    apply,
    sweep,
    serialize,
    restore,
    devices: () => [...devices.values()],
    device: (id) => devices.get(id) ?? null,
    forget: (id) => devices.delete(id),
  };
}

/**
 * @description The status of a device: its most urgent session.
 * @param {object} device - The device entry.
 * @returns {string} A STATUSES value.
 */
function statusOf(device) {
  const sessions = Object.values(device.sessions);
  if (sessions.some((s) => s.waiting?.attention === ATTENTION.PERMISSION)) {
    return STATUSES.WAITING_PERMISSION;
  }
  if (sessions.some((s) => s.waiting)) return STATUSES.WAITING_INPUT;
  if (sessions.some((s) => s.working)) return STATUSES.WORKING;
  return sessions.length > 0 ? STATUSES.IDLE : STATUSES.NO_SESSION;
}

/**
 * @description The session that explains the status (the oldest wait, else the
 *   longest running turn, else the last active one).
 * @param {object} device - The device entry.
 * @returns {object|null} The session.
 */
function focusOf(device) {
  const sessions = Object.values(device.sessions);
  const waiting = sessions
    .filter((s) => s.waiting)
    .sort((a, b) => a.waiting.since - b.waiting.since);
  if (waiting.length) return waiting[0];
  const working = sessions
    .filter((s) => s.working)
    .sort((a, b) => a.turnStartedAt - b.turnStartedAt);
  if (working.length) return working[0];
  return sessions.sort((a, b) => b.lastAt - a.lastAt)[0] ?? null;
}

export { STATUSES, DEFAULT_STALE_MS, DUPLICATE_END_MS, createTracker, statusOf, focusOf, clockIn };
