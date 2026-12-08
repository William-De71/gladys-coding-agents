// The whole integration against the fake Gladys of the SDK and a fake link to
// the receiver: discovery, states, scene events, the Gladys Plus webhook, the
// widgets and their button, the configuration screen, the saved state.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync, statSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';

import { createApp, isRelayedEvent } from '../src/app.js';
import { LANGUAGES } from '../src/i18n.js';

const T0 = Date.parse('2026-12-08T09:00:00Z'); // 10:00 in Paris
const TOKEN = 'a-very-secret-token-42';
const EXT = 'ext:test-integration:agent:claude-laptop';
const LAPTOP = { key: 'laptop', name: 'Laptop' };

class FakeLink extends EventEmitter {
  constructor() {
    super();
    this.connected = false;
    this.config = null;
  }
  configure(config) {
    this.config = config;
  }
  start() {
    this.connected = true;
    this.emit('connected');
  }
  stop() {
    this.connected = false;
  }
}

async function start({ config = { token: TOKEN, language: 'en' }, statePath = null } = {}) {
  const clock = { now: T0 };
  const link = new FakeLink();
  const gladys = createFakeGladys({ config: { ...config } });
  const app = createApp(gladys, {
    link,
    now: () => clock.now,
    statePath,
    tickMs: 0,
    timezone: 'Europe/Paris',
  });
  await gladys.connect();
  await app.idle();
  const relay = async (hook, { agent = 'claude', machine = LAPTOP, at = clock.now } = {}) => {
    link.emit('message', {
      type: 'event',
      agent,
      machine,
      event: { session: 's1', project: 'gladys-foo', ...hook },
      at,
    });
    await app.idle();
  };
  const create = async () => {
    for (const device of gladys.fake.discoveredDevices) await gladys.fake.deviceCreated(device);
    await app.idle();
  };
  const state = (key) => gladys.fake.lastState(`${EXT}:${key}`);
  const events = (key) => gladys.fake.sceneEvents.filter((e) => e.key === key).map((e) => e.data);
  const advance = async (ms) => {
    clock.now += ms;
    await app.tick();
    await app.idle();
  };
  return { gladys, app, link, clock, relay, create, state, events, advance };
}

test('the token goes to the receiver; the status tells what is missing', async () => {
  const { gladys, link } = await start();
  assert.deepEqual(link.config, { token: TOKEN });
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.match(gladys.fake.connectionStatus.message.en, /Ready: 0 agents seen/);
  await gladys.fake.configUpdated({ token: 'short', language: 'en' });
  assert.deepEqual(link.config, { token: null });
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.fr, /trop court/);
  await gladys.fake.configUpdated({ language: 'en' });
  assert.match(gladys.fake.connectionStatus.message.en, /at least 16 characters/);
  await gladys.fake.configUpdated({ token: TOKEN });
  link.connected = false;
  link.emit('disconnected');
  await new Promise((resolve) => setImmediate(resolve));
  assert.match(gladys.fake.connectionStatus.message.en, /does not answer yet/);
});

test('a new agent is offered on Discovery: one device, seven read-only features', async () => {
  const { gladys, relay } = await start();
  await relay({ kind: 'session_start' });
  const [device] = gladys.fake.discoveredDevices;
  assert.equal(device.external_id, EXT);
  assert.equal(device.name, 'Claude Code – Laptop');
  assert.equal(device.model, 'Claude Code');
  assert.equal(device.should_poll, false);
  assert.equal(device.poll_frequency, undefined);
  assert.deepEqual(
    device.params.map((p) => [p.name, p.value]),
    [
      ['AGENT', 'claude'],
      ['MACHINE', 'laptop'],
    ],
  );
  assert.deepEqual(
    device.features.map((f) => [
      f.external_id.split(':').pop(),
      f.category,
      f.type,
      f.unit ?? null,
    ]),
    [
      ['status', 'text', 'text', null],
      ['working', 'unknown', 'binary', null],
      ['waiting', 'unknown', 'binary', null],
      ['sessions', 'counter-sensor', 'integer', null],
      ['last_turn_duration', 'duration', 'integer', 'seconds'],
      ['turns_today', 'counter-sensor', 'integer', null],
      ['working_time_today', 'duration', 'integer', 'minutes'],
    ],
  );
  for (const feature of device.features) {
    assert.equal(feature.read_only, true);
    assert.equal(feature.has_feedback, false);
    assert.ok(Number.isFinite(feature.min) && Number.isFinite(feature.max));
    assert.match(feature.name, /^Claude Code – Laptop – /);
  }
  assert.match(gladys.fake.connectionStatus.message.en, /1 agents seen/);
  // No state nor scene event before the user creates the device.
  assert.equal(gladys.fake.states.length, 0);
  assert.equal(gladys.fake.sceneEvents.length, 0);
});

test('states and scene events of a whole task, once the device is created', async () => {
  const { relay, create, state, events, clock, gladys } = await start();
  await relay({ kind: 'session_start' });
  await create();
  assert.equal(state('status'), 'Idle · gladys-foo');
  assert.equal(state('working'), 0);
  assert.equal(state('sessions'), 1);
  await relay({ kind: 'turn_start' });
  assert.equal(state('working'), 1);
  clock.now += 120_000;
  await relay({ kind: 'attention', attention: 'permission', tool: 'Bash' });
  assert.equal(state('waiting'), 1);
  assert.equal(state('status'), 'Needs your permission: Bash · gladys-foo');
  assert.deepEqual(events('needs_attention'), [
    {
      device: EXT,
      agent: 'claude',
      agent_name: 'Claude Code',
      machine: 'Laptop',
      project: 'gladys-foo',
      reason: 'permission',
      tool: 'Bash',
      summary: 'Claude Code needs your permission (Bash) in gladys-foo.',
    },
  ]);
  clock.now += 30_000;
  await relay({ kind: 'activity', tool: 'Bash' });
  assert.equal(state('waiting'), 0);
  clock.now += 450_000;
  await relay({ kind: 'turn_end', outcome: 'done' });
  assert.equal(state('working'), 0);
  assert.equal(state('last_turn_duration'), 600);
  assert.equal(state('turns_today'), 1);
  assert.equal(state('working_time_today'), 10);
  assert.deepEqual(events('turn_finished'), [
    {
      device: EXT,
      agent: 'claude',
      agent_name: 'Claude Code',
      machine: 'Laptop',
      project: 'gladys-foo',
      outcome: 'done',
      duration_seconds: 600,
      summary: 'Claude Code finished in gladys-foo after 10 min.',
    },
  ]);
  await relay({ kind: 'session_end' });
  assert.equal(state('status'), 'No session');
  assert.equal(events('session_ended')[0].duration_seconds, 600);
  // The scene data stay flat and small.
  for (const { data } of gladys.fake.sceneEvents) {
    assert.ok(Object.keys(data).length <= 30);
    for (const value of Object.values(data)) {
      assert.ok(value === null || ['string', 'number', 'boolean'].includes(typeof value));
      if (typeof value === 'string') assert.ok(value.length <= 1000);
    }
  }
});

test('the language and the project option change the texts', async () => {
  const { relay, create, state, events, gladys } = await start({
    config: { token: TOKEN, language: 'fr', show_projects: false },
  });
  await relay({ kind: 'session_start' });
  await create();
  await relay({ kind: 'attention', attention: 'input' });
  assert.equal(state('status'), 'Attend votre réponse');
  const [data] = events('needs_attention');
  assert.equal(data.project, '');
  assert.equal(data.summary, 'Claude Code attend votre réponse.');
  assert.match(gladys.fake.discoveredDevices[0].features[0].name, /– État$/);
});

test('the Gladys Plus webhook: same events, the agent and machine in the query', async () => {
  const { gladys, app, events, create } = await start();
  await gladys.fake.webhook('hook', {
    method: 'POST',
    query: { agent: 'codex', machine: 'Bureau' },
    body: JSON.stringify({ session_id: 'x', cwd: '/r/api', hook_event_name: 'SessionStart' }),
    contentType: 'application/json',
  });
  await app.idle();
  const [device] = gladys.fake.discoveredDevices;
  assert.equal(device.external_id, 'ext:test-integration:agent:codex-bureau');
  assert.equal(device.name, 'Codex CLI – Bureau');
  await create();
  await gladys.fake.webhook('hook', {
    method: 'POST',
    query: { agent: 'codex', machine: 'Bureau' },
    body: { type: 'agent-turn-complete', 'thread-id': 'x', cwd: '/r/api' },
  });
  await app.idle();
  assert.equal(events('turn_finished')[0].summary, 'Codex CLI finished in api.');
  // Unknown agent, bad JSON, ignored event: nothing happens.
  for (const payload of [
    { query: { agent: 'cursor' }, body: '{}' },
    { query: {}, body: 'not json' },
    { query: {}, body: { hook_event_name: 'PreCompact' } },
  ]) {
    await gladys.fake.webhook('hook', payload);
  }
  await app.idle();
  assert.equal(gladys.fake.discoveredDevices.length, 1);
});

test('the link only passes well-formed events', () => {
  const good = {
    type: 'event',
    agent: 'claude',
    machine: { key: 'laptop', name: 'Laptop' },
    event: { kind: 'turn_start', session: 's' },
  };
  assert.equal(isRelayedEvent(good), true);
  assert.equal(isRelayedEvent({ ...good, agent: 'nope' }), false);
  assert.equal(isRelayedEvent({ ...good, machine: { key: '../x', name: 'x' } }), false);
  assert.equal(isRelayedEvent({ ...good, event: { kind: 'boom', session: 's' } }), false);
  assert.equal(isRelayedEvent({ ...good, type: 'stats' }), false);
  assert.equal(isRelayedEvent(null), false);
});

test('widgets: valid in four languages, the agents card list and the day', async () => {
  const { gladys, relay, create, clock } = await start();
  const empty = (await gladys.fake.widgetGet('agents', { language: 'en' })).data.content;
  assert.match(empty.components[0].text, /No agent seen yet/);
  await relay({ kind: 'turn_start' });
  await relay({ kind: 'turn_start', session: 's2', project: 'site' }, { agent: 'codex' });
  await create();
  clock.now += 90_000;
  await relay({ kind: 'attention', attention: 'permission', tool: 'Bash' });
  clock.now += 60_000;
  for (const language of LANGUAGES) {
    for (const key of ['agents', 'today']) {
      const content = (await gladys.fake.widgetGet(key, { language })).data.content;
      const { errors } = validateWidgetContent(content);
      assert.deepEqual(errors ?? [], [], `${key}.${language}`);
    }
  }
  const agents = (await gladys.fake.widgetGet('agents', { language: 'en' })).data.content;
  assert.equal(agents.components[0].text, 'Working: 1 · waiting for you: 1');
  const cards = agents.components[1].items;
  assert.deepEqual(
    cards.map((c) => [c.title, c.badge.text, c.subtitle]),
    [
      ['Claude Code – Laptop', 'Permission', 'gladys-foo · for 1 min'],
      ['Codex CLI – Laptop', 'Working', 'site · for 2 min'],
    ],
  );
  assert.equal(cards[0].description, 'Asks to use Bash.');
  assert.equal(agents.components[2].action.key, 'clear_sessions');
  const today = (await gladys.fake.widgetGet('today', { language: 'en' })).data.content;
  assert.equal(today.components[0].text, 'Today, all agents');
  assert.deepEqual(
    today.components
      .filter((c) => c.type === 'value')
      .map((c) => [c.label, c.value, c.unit ?? null]),
    [
      ['Tasks', 0, null],
      ['Working', 5, 'min'],
      ['Waits', 1, null],
      ['Average wait', 60, 's'],
    ],
  );
  const one = (await gladys.fake.widgetGet('today', { language: 'fr', settings: { device: EXT } }))
    .data.content;
  assert.equal(one.components[0].text, 'Aujourd’hui, Claude Code – Laptop');
});

test('the widget button clears the sessions left open', async () => {
  const { gladys, relay, create, state } = await start();
  await relay({ kind: 'attention', attention: 'input' });
  await create();
  assert.equal(state('waiting'), 1);
  const ack = await gladys.fake.widgetAction('agents', 'clear_sessions', {});
  assert.equal(ack.success, true);
  assert.equal(ack.data.message.en, 'Sessions cleared: 1.');
  assert.equal(state('waiting'), 0);
  assert.equal(state('status'), 'No session');
});

test('the test action: receiver, port, Gladys Plus, agents seen', async () => {
  const { gladys, relay } = await start();
  gladys.fake.containers = [
    { name: 'receiver', ports: [{ name: 'hooks', container_port: 8790, host_port: 41234 }] },
  ];
  await relay({ kind: 'session_start' });
  const ack = await gladys.fake.action('test_connection', {});
  assert.equal(ack.success, true);
  const text = JSON.stringify(ack.data);
  assert.match(text, /Hook receiver: connected/);
  assert.match(text, /41234/);
  assert.match(text, /Gladys Plus webhook: not linked/);
  assert.match(text, /Agents seen: Claude Code – Laptop/);
});

test('the clock: silent sessions dropped, the day saved in /data, restored after a restart', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'coding-agents-'));
  const statePath = join(dir, 'state.json');
  const first = await start({ statePath });
  await first.relay({ kind: 'turn_start' });
  await first.create();
  await first.advance(60_000);
  assert.equal(first.state('working_time_today'), 1);
  assert.equal(statSync(statePath).mode & 0o777, 0o600);
  assert.doesNotMatch(readFileSync(statePath, 'utf8'), /prompt|message/);
  await first.gladys.fake.shutdown();

  const second = await start({ statePath });
  assert.equal(second.gladys.fake.discoveredDevices.length, 1, 'still offered');
  await second.create();
  assert.equal(second.state('working'), 1);
  await second.advance(3 * 3600 * 1000);
  assert.equal(second.state('working'), 0);
  assert.equal(second.state('status'), 'No session');
});
