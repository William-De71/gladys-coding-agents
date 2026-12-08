// Sessions, statuses, scene events and the figures of the day.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTracker, statusOf, focusOf, clockIn } from '../src/tracker.js';

const T0 = Date.parse('2026-12-08T09:00:00Z'); // 10:00 in Paris
const LAPTOP = { key: 'laptop', name: 'Laptop' };

function setup() {
  const tracker = createTracker({ timezone: 'Europe/Paris' });
  const send = (kind, at, extra = {}) =>
    tracker.apply({
      agent: 'claude',
      machine: LAPTOP,
      event: { kind, session: 's1', project: 'gladys-foo', ...extra },
      at,
    });
  return { tracker, send, device: () => tracker.device('claude:laptop') };
}

test('a whole task: start, permission, answer, end', () => {
  const { send, device } = setup();
  assert.deepEqual(send('session_start', T0).triggers, [
    { key: 'session_started', data: { project: 'gladys-foo' } },
  ]);
  assert.equal(statusOf(device()), 'idle');
  assert.deepEqual(send('turn_start', T0 + 1000).triggers, []);
  assert.equal(statusOf(device()), 'working');
  const ask = send('attention', T0 + 61_000, { attention: 'permission', tool: 'Bash' });
  assert.deepEqual(ask.triggers, [
    {
      key: 'needs_attention',
      data: { project: 'gladys-foo', reason: 'permission', tool: 'Bash' },
    },
  ]);
  assert.equal(statusOf(device()), 'waiting_permission');
  // Claude Code also sends the Notification of the same wait: nothing more.
  assert.deepEqual(
    send('attention', T0 + 62_000, { attention: 'permission', tool: null }).triggers,
    [],
  );
  assert.equal(focusOf(device()).waiting.tool, 'Bash');
  // The user answered: the tool ran.
  send('activity', T0 + 91_000, { tool: 'Bash' });
  assert.equal(statusOf(device()), 'working');
  assert.equal(device().today.waitSeconds, 30);
  const end = send('turn_end', T0 + 301_000, { outcome: 'done' });
  assert.deepEqual(end.triggers, [
    {
      key: 'turn_finished',
      data: { project: 'gladys-foo', outcome: 'done', duration_seconds: 300 },
    },
  ]);
  assert.equal(statusOf(device()), 'idle');
  assert.deepEqual(device().today, {
    day: '2026-12-08',
    turns: 1,
    workSeconds: 300,
    waits: 1,
    waitSeconds: 30,
  });
  assert.deepEqual(device().lastTurn, {
    seconds: 300,
    outcome: 'done',
    project: 'gladys-foo',
    at: T0 + 301_000,
  });
  // The working minutes, in the hour of Paris (10 h).
  assert.equal(Math.round(device().hours[10]), 5);
  const ended = send('session_end', T0 + 600_000);
  assert.deepEqual(ended.triggers, [
    { key: 'session_ended', data: { project: 'gladys-foo', duration_seconds: 600 } },
  ]);
  assert.equal(statusOf(device()), 'no_session');
});

test('an end told twice counts once; an end alone still counts', () => {
  const { send, device } = setup();
  send('turn_start', T0);
  assert.equal(send('turn_end', T0 + 10_000).triggers.length, 1);
  assert.equal(send('turn_end', T0 + 12_000).triggers.length, 0, 'Codex hook + notify');
  assert.equal(device().today.turns, 1);
  // Later, an end without a start (Codex notify only): counted, no duration.
  const alone = send('turn_end', T0 + 60_000);
  assert.equal(alone.triggers[0].data.duration_seconds, null);
  assert.equal(device().today.turns, 2);
});

test('a first prompt without SessionStart opens the session; activity starts a turn', () => {
  const { send, device } = setup();
  assert.deepEqual(
    send('turn_start', T0).triggers.map((t) => t.key),
    ['session_started'],
  );
  send('turn_end', T0 + 1000);
  send('activity', T0 + 5000, { tool: 'Read' });
  assert.equal(statusOf(device()), 'working');
  assert.equal(device().sessions.s1.turnStartedAt, T0 + 5000);
});

test('the most urgent session gives the status; silent sessions are swept', () => {
  const { tracker, send, device } = setup();
  send('turn_start', T0);
  tracker.apply({
    agent: 'claude',
    machine: LAPTOP,
    event: { kind: 'attention', session: 's2', project: 'other', attention: 'input' },
    at: T0 + 1000,
  });
  assert.equal(statusOf(device()), 'waiting_input');
  assert.equal(focusOf(device()).project, 'other');
  const changed = tracker.sweep(T0 + 3 * 3600 * 1000 + 2000);
  assert.deepEqual(
    changed.map((d) => d.id),
    ['claude:laptop'],
  );
  assert.equal(statusOf(device()), 'no_session');
});

test('the day rolls at midnight in the timezone of Gladys', () => {
  const { tracker, send, device } = setup();
  send('turn_start', T0);
  send('turn_end', T0 + 60_000);
  assert.equal(device().today.turns, 1);
  // 23:30 in Paris is still the same day; 00:30 is the next one.
  tracker.sweep(Date.parse('2026-12-08T22:30:00Z'));
  assert.equal(device().today.turns, 1);
  tracker.sweep(Date.parse('2026-12-08T23:30:00Z'));
  assert.deepEqual(device().today, {
    day: '2026-12-09',
    turns: 0,
    workSeconds: 0,
    waits: 0,
    waitSeconds: 0,
  });
  assert.equal(
    device().hours.reduce((a, b) => a + b, 0),
    0,
  );
  assert.deepEqual(clockIn('Nope/Nowhere')(T0), { day: '2026-12-08', hour: 9 }, 'UTC fallback');
});

test('serialize and restore: devices, sessions and the day; garbage skipped', () => {
  const { tracker, send } = setup();
  send('turn_start', T0);
  const saved = JSON.parse(JSON.stringify(tracker.serialize()));
  saved.devices.push({ agent: 'nope', machine: 'x' }, 'garbage', { agent: 'codex' });
  const other = createTracker({ timezone: 'Europe/Paris' });
  other.restore(saved, T0 + 60_000);
  assert.deepEqual(
    other.devices().map((d) => d.id),
    ['claude:laptop'],
  );
  assert.equal(statusOf(other.device('claude:laptop')), 'working');
  other.restore(null, T0);
  other.restore({ devices: 'x' }, T0);
  assert.equal(other.devices().length, 1);
});

test('limits: 100 devices, 50 sessions per device', () => {
  const tracker = createTracker();
  for (let i = 0; i < 100; i += 1) {
    assert.ok(
      tracker.apply({
        agent: 'generic',
        machine: { key: `m${i}`, name: `m${i}` },
        event: { kind: 'session_start', session: 's' },
        at: T0,
      }),
    );
  }
  assert.equal(
    tracker.apply({
      agent: 'generic',
      machine: { key: 'm100', name: 'm100' },
      event: { kind: 'session_start', session: 's' },
      at: T0,
    }),
    null,
  );
  for (let i = 0; i < 60; i += 1) {
    tracker.apply({
      agent: 'generic',
      machine: { key: 'm0', name: 'm0' },
      event: { kind: 'session_start', session: `s${i}` },
      at: T0 + i,
    });
  }
  assert.equal(Object.keys(tracker.device('generic:m0').sessions).length, 50);
});
