// The real receiver and the real link, on 127.0.0.1: tokens, refusals, the
// answer the agents get, large bodies, the buffer while the main container
// is away.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Receiver, sameToken, payloadOf } from '../src/receiver.js';
import { ReceiverLink } from '../src/link.js';

const TOKEN = 'a-very-secret-token-42';
const silent = { info() {}, warn() {}, error() {} };

async function setup({ configure = true } = {}) {
  const receiver = new Receiver({ httpPort: 0, linkPort: 0, host: '127.0.0.1', logger: silent });
  await receiver.start();
  const link = new ReceiverLink({ host: '127.0.0.1', port: receiver.linkPort, minDelayMs: 20 });
  const messages = [];
  link.on('message', (message) => messages.push(message));
  if (configure) link.configure({ token: TOKEN });
  const connected = once(link, 'connected');
  link.start();
  await connected;
  // The configuration crosses the link.
  for (let i = 0; i < 50 && configure && receiver.token === null; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  const post = (path, body, headers = {}) =>
    fetch(`http://127.0.0.1:${receiver.httpPort}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
  const waitFor = async (count) => {
    for (let i = 0; i < 100 && messages.length < count; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  };
  const close = async () => {
    link.stop();
    await receiver.stop();
  };
  return { receiver, link, messages, post, waitFor, close };
}

test('a Claude Code hook: 200 {}, a normalized event over the link, nothing else', async () => {
  const { messages, post, waitFor, close } = await setup();
  try {
    const res = await post(`/claude/${TOKEN}?machine=Mon%20PC`, {
      session_id: 's1',
      cwd: '/home/me/gladys-foo',
      hook_event_name: 'PermissionRequest',
      tool_name: 'Bash',
      tool_input: { command: 'secret' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'application/json');
    assert.equal(await res.text(), '{}');
    await waitFor(1);
    assert.equal(messages.length, 1);
    const [message] = messages;
    assert.equal(message.type, 'event');
    assert.equal(message.agent, 'claude');
    assert.deepEqual(message.machine, { key: 'mon-pc', name: 'Mon PC' });
    assert.deepEqual(message.event, {
      kind: 'attention',
      session: 's1',
      project: 'gladys-foo',
      attention: 'permission',
      tool: 'Bash',
    });
    assert.ok(Number.isFinite(message.at));
    assert.doesNotMatch(JSON.stringify(message), /secret/);
  } finally {
    await close();
  }
});

test('refusals: wrong token 401, unknown agent 404, GET 405; always a {} body', async () => {
  const { receiver, messages, post, close } = await setup();
  try {
    const wrong = await post('/claude/wrong-token-of-sixteen', { hook_event_name: 'Stop' });
    assert.equal(wrong.status, 401);
    assert.equal(await wrong.text(), '{}');
    assert.equal((await post(`/cursor/${TOKEN}`, { event: 'done' })).status, 404);
    assert.equal((await post('/claude', {})).status, 401);
    const get = await fetch(`http://127.0.0.1:${receiver.httpPort}/claude/${TOKEN}`);
    assert.equal(get.status, 405);
    const health = await fetch(`http://127.0.0.1:${receiver.httpPort}/health`);
    assert.deepEqual(await health.json(), { ok: true, ready: true });
    // Unknown events are accepted (the agent must not fail) but not forwarded.
    assert.equal((await post(`/claude/${TOKEN}`, { hook_event_name: 'PreCompact' })).status, 200);
    assert.equal((await post(`/claude/${TOKEN}`, 'not json')).status, 200);
    assert.equal(messages.length, 0);
    // The token as a Bearer header instead of the path.
    const header = await post('/generic', { event: 'done' }, { authorization: `Bearer ${TOKEN}` });
    assert.equal(header.status, 200);
    const wrongHeader = await post('/generic', { event: 'done' }, { authorization: 'Bearer nope' });
    assert.equal(wrongHeader.status, 401);
    assert.equal(receiver.stats.refused >= 2, true);
  } finally {
    await close();
  }
});

test('before the configuration: 503, and the event is never kept', async () => {
  const { post, messages, close } = await setup({ configure: false });
  try {
    assert.equal((await post(`/claude/${TOKEN}`, { hook_event_name: 'Stop' })).status, 503);
    assert.equal(messages.length, 0);
  } finally {
    await close();
  }
});

test('a huge PostToolUse body: answered, read from its start', async () => {
  const { post, messages, waitFor, close } = await setup();
  try {
    const body = JSON.stringify({
      session_id: 's9',
      cwd: '/a/big',
      hook_event_name: 'PostToolUse',
      tool_name: 'Read',
      tool_response: { content: 'x'.repeat(3 * 1024 * 1024) },
    });
    const res = await post(`/claude/${TOKEN}`, body);
    assert.equal(res.status, 200);
    await waitFor(1);
    assert.deepEqual(messages[0].event, {
      kind: 'activity',
      session: 's9',
      project: 'big',
      tool: 'Read',
    });
  } finally {
    await close();
  }
});

test('events are kept while the main container is away, then delivered', async () => {
  const { receiver, link, messages, post, close } = await setup();
  try {
    link.stop();
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal((await post(`/generic/${TOKEN}`, { event: 'working' })).status, 200);
    assert.equal(receiver.buffer.length, 1);
    const again = new ReceiverLink({ host: '127.0.0.1', port: receiver.linkPort });
    again.on('message', (message) => messages.push(message));
    again.configure({ token: TOKEN });
    again.start();
    for (let i = 0; i < 100 && messages.length === 0; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.equal(messages[0].event.kind, 'turn_start');
    again.stop();
  } finally {
    await close();
  }
});

test('tokens compare in constant time; payloads parse or fall back', () => {
  assert.equal(sameToken('abc', 'abc'), true);
  assert.equal(sameToken('abc', 'abd'), false);
  assert.equal(sameToken('', ''), false);
  assert.equal(sameToken(null, 'abc'), false);
  assert.deepEqual(payloadOf({ text: '{"a":1}', complete: true }), { a: 1 });
  assert.equal(payloadOf({ text: '[1]', complete: true }), null);
  assert.deepEqual(payloadOf({ text: '', complete: true }), {});
  assert.deepEqual(payloadOf({ text: '{"hook_event_name":"Stop", "x": [', complete: true }), {
    hook_event_name: 'Stop',
  });
});
