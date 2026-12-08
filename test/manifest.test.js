import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

import { TRIGGERS } from '../src/events.js';
import { ACTIONS, WEBHOOKS, RECEIVER } from '../src/app.js';
import { WIDGETS, WIDGET_ACTIONS } from '../src/widgets.js';
import { AGENT_KEYS } from '../src/agents.js';
import { HTTP_PORT } from '../src/receiver.js';
import { AUTO_LANGUAGE } from '../src/config.js';
import { LANGUAGES } from '../src/i18n.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const manifest = read('../gladys-assistant-integration.json');
const pkg = read('../package.json');
const byKey = (list) => new Map(list.map((entry) => [entry.key, entry]));
const values = (field) => field.options.map((option) => option.value);
const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const REPO = 'William-De71/gladys-coding-agents';
const IMAGE = `ghcr.io/william-de71/gladys-coding-agents:${pkg.version}`;

test('a device integration, in lockstep with package.json, at 0.x until 1.0.0 is decided', () => {
  assert.equal(manifest.type, 'device');
  assert.equal(manifest.name, 'AI Coding Agents');
  assert.equal(manifest.version, pkg.version);
  assert.match(pkg.version, /^0\./);
  assert.equal(manifest.docker_image, IMAGE);
  assert.equal(manifest.cover_image, `https://raw.githubusercontent.com/${REPO}/main/cover.jpg`);
  assert.equal(pkg.license, 'Apache-2.0');
  assert.equal(pkg.name, 'gladys-coding-agents');
  assert.deepEqual(Object.keys(pkg.dependencies), ['@gladysassistant/integration-sdk']);
});

test('the receiver sub-container runs the same image, its port is the one of the code', () => {
  assert.deepEqual(manifest.transports, ['local']);
  assert.equal(manifest.containers.length, 1);
  const [receiver] = manifest.containers;
  assert.equal(receiver.name, RECEIVER.CONTAINER);
  assert.equal(receiver.docker_image, IMAGE, 'the release bumps it with the main image');
  assert.deepEqual(receiver.command, ['node', 'src/receiver-main.js']);
  assert.equal(receiver.start, 'auto');
  assert.equal(receiver.read_only, undefined, 'read-only by default');
  assert.deepEqual(
    receiver.ports.map((p) => [p.container_port, p.protocol, p.name, p.browsable]),
    [[HTTP_PORT, 'tcp', RECEIVER.PORT, false]],
  );
  // The URL shown to the user points at that port.
  const config = byKey(manifest.config_schema);
  for (const key of ['intro', 'claude_section', 'other_section']) {
    for (const language of LANGUAGES) {
      assert.match(config.get(key).description[language], /\{\{gladys_host\}\}:\{\{port:hooks\}\}/);
    }
  }
  for (const key of ['location', 'network_wake', 'network_discovery', 'countries'])
    assert.equal(manifest[key], undefined, key);
});

test('one Gladys Plus webhook, fire and forget, handled by the code', () => {
  assert.deepEqual(
    manifest.webhooks.map((w) => [w.key, w.mode]),
    [[WEBHOOKS.HOOK, 'fire_and_forget']],
  );
  assert.match(source('../src/app.js'), /onWebhook\(WEBHOOKS\.HOOK/);
});

test('Gladys 5.3.0, the assistants and notifications shelves, keywords', () => {
  assert.equal(manifest.gladys_version, '>=5.3.0');
  assert.deepEqual(manifest.categories, ['assistants', 'notifications']);
  const keywords = manifest.keywords.map((keyword) => keyword.trim().toLowerCase());
  assert.ok(keywords.length >= 1 && keywords.length <= 10);
  keywords.forEach((keyword) => assert.ok(keyword.length >= 2 && keyword.length <= 30, keyword));
  assert.equal(new Set(keywords).size, keywords.length);
});

test('declares exactly the scene triggers, actions and widgets the code handles', () => {
  const app = source('../src/app.js');
  assert.deepEqual(
    manifest.scene_triggers.map((t) => t.key),
    Object.values(TRIGGERS),
  );
  assert.equal(manifest.scene_actions, undefined, 'Gladys never answers an agent');
  assert.deepEqual(
    manifest.widgets.map((w) => w.key),
    Object.values(WIDGETS),
  );
  for (const key of Object.keys(WIDGETS))
    assert.match(app, new RegExp(`onWidgetGet\\(WIDGETS\\.${key}`), key);
  assert.match(app, /onWidgetAction\(WIDGETS\.AGENTS/);
  assert.deepEqual(Object.values(WIDGET_ACTIONS), ['clear_sessions']);
  assert.deepEqual(
    manifest.actions.map((a) => a.key),
    Object.values(ACTIONS),
  );
  for (const key of Object.keys(ACTIONS))
    assert.match(app, new RegExp(`onAction\\(ACTIONS\\.${key}`), key);
  for (const trigger of manifest.scene_triggers) {
    const variables = trigger.variables.map((v) => v.key);
    assert.deepEqual(
      variables.slice(0, 5),
      ['device', 'agent', 'agent_name', 'machine', 'project'],
      trigger.key,
    );
    assert.equal(variables.at(-1), 'summary', trigger.key);
    for (const field of trigger.fields) {
      assert.ok(variables.includes(field.key), `${trigger.key}.${field.key}`);
      assert.ok(!field.required, `${trigger.key}: empty = every one`);
      if (field.key === 'device') assert.equal(field.source, 'devices');
      if (field.key === 'agent') assert.deepEqual(values(field), AGENT_KEYS);
    }
  }
  const triggers = byKey(manifest.scene_triggers);
  assert.deepEqual(values(byKey(triggers.get('needs_attention').fields).get('reason')), [
    'permission',
    'input',
  ]);
  assert.deepEqual(values(byKey(triggers.get('turn_finished').fields).get('outcome')), [
    'done',
    'failed',
    'interrupted',
  ]);
});

test('the configuration mirrors the code', () => {
  const config = byKey(manifest.config_schema);
  assert.deepEqual([config.get('token').type, config.get('token').required], ['secret', true]);
  assert.deepEqual(
    [config.get('show_projects').type, config.get('show_projects').default],
    ['boolean', true],
  );
  assert.deepEqual(values(config.get('language')), [AUTO_LANGUAGE, ...LANGUAGES]);
  assert.deepEqual(
    manifest.widgets.find((w) => w.key === 'today').settings.map((s) => [s.key, s.source]),
    [['device', 'devices']],
  );
});

test('limits of the store: counts, timeouts, sizes', () => {
  assert.ok(manifest.widgets.length >= 1 && manifest.widgets.length <= 5);
  for (const trigger of manifest.scene_triggers) {
    assert.ok((trigger.fields ?? []).length <= 10 && trigger.variables.length <= 20, trigger.key);
  }
  for (const action of manifest.actions) {
    assert.ok(action.timeout_seconds >= 5 && action.timeout_seconds <= 120, action.key);
  }
  for (const widget of manifest.widgets) assert.ok((widget.action_timeout_seconds ?? 0) <= 120);
  const size = statSync(new URL('../gladys-assistant-integration.json', import.meta.url)).size;
  assert.ok(size < 100 * 1024, `${size} bytes`);
  const cover = readFileSync(new URL('../cover.jpg', import.meta.url));
  assert.ok(cover.length < 150 * 1024, `cover.jpg: ${cover.length} bytes`);
  assert.equal(cover.readUInt16BE(0), 0xffd8, 'cover.jpg is a JPEG');
});

test('privacy: prompts, messages, tool inputs and transcripts never leave agents.js', () => {
  for (const file of ['agents', 'receiver', 'tracker', 'app']) {
    const code = source(`../src/${file}.js`).replace(/^\s*\/\/.*$/gm, '');
    for (const field of [
      'tool_input',
      'tool_response',
      'last_assistant_message',
      'transcript_path',
      "'prompt'",
      'p.prompt',
      'p.message',
      'input-messages',
    ]) {
      assert.ok(!code.includes(field), `${file}.js reads ${field}`);
    }
  }
});
