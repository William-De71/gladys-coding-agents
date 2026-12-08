// The hook payloads of each agent, reduced to the normalized events.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeEvent, projectOf, machineOf, scalarFields } from '../src/agents.js';

const claude = (hook_event_name, extra = {}) => ({
  session_id: 'abc-123',
  transcript_path: '/home/me/.claude/projects/x/abc-123.jsonl',
  cwd: '/home/me/src/gladys-foo',
  permission_mode: 'default',
  hook_event_name,
  ...extra,
});

test('Claude Code: the events of a session, prompts and tool inputs left out', () => {
  assert.deepEqual(normalizeEvent('claude', claude('SessionStart', { source: 'startup' })), {
    kind: 'session_start',
    session: 'abc-123',
    project: 'gladys-foo',
  });
  assert.deepEqual(
    normalizeEvent('claude', claude('UserPromptSubmit', { prompt: 'secret plan' })),
    {
      kind: 'turn_start',
      session: 'abc-123',
      project: 'gladys-foo',
    },
  );
  assert.deepEqual(
    normalizeEvent(
      'claude',
      claude('PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'rm -rf x' } }),
    ),
    {
      kind: 'attention',
      session: 'abc-123',
      project: 'gladys-foo',
      attention: 'permission',
      tool: 'Bash',
    },
  );
  assert.equal(
    normalizeEvent(
      'claude',
      claude('PostToolUse', { tool_name: 'Edit', tool_response: { big: 'x' } }),
    ).kind,
    'activity',
  );
  assert.deepEqual(normalizeEvent('claude', claude('Stop', { last_assistant_message: 'Done!' })), {
    kind: 'turn_end',
    session: 'abc-123',
    project: 'gladys-foo',
    outcome: 'done',
  });
  assert.equal(normalizeEvent('claude', claude('StopFailure')).outcome, 'failed');
  assert.equal(
    normalizeEvent('claude', claude('SessionEnd', { reason: 'logout' })).kind,
    'session_end',
  );
  const json = JSON.stringify(
    normalizeEvent('claude', claude('UserPromptSubmit', { prompt: 'p' })),
  );
  assert.doesNotMatch(json, /secret|transcript|jsonl/);
});

test('Claude Code notifications: permission and questions wait, the rest is ignored', () => {
  const note = (notification_type) =>
    normalizeEvent('claude', claude('Notification', { notification_type, message: 'm' }));
  assert.equal(note('permission_prompt').attention, 'permission');
  for (const type of ['elicitation_dialog', 'elicitation_url_dialog', 'agent_needs_input']) {
    assert.equal(note(type).attention, 'input', type);
  }
  for (const type of ['idle_prompt', 'auth_success', 'agent_completed', undefined]) {
    assert.equal(note(type), null, String(type));
  }
  assert.equal(normalizeEvent('claude', claude('SubagentStop')), null);
  assert.equal(normalizeEvent('claude', claude('PreCompact')), null);
});

test('Codex CLI: hooks and the notify program', () => {
  const codex = (hook_event_name, extra = {}) => ({
    session_id: 's-1',
    cwd: 'C:\\Users\\me\\repo\\api',
    hook_event_name,
    model: 'gpt-6',
    ...extra,
  });
  assert.equal(normalizeEvent('codex', codex('UserPromptSubmit')).kind, 'turn_start');
  assert.deepEqual(normalizeEvent('codex', codex('PermissionRequest', { tool_name: 'Bash' })), {
    kind: 'attention',
    session: 's-1',
    project: 'api',
    attention: 'permission',
    tool: 'Bash',
  });
  assert.equal(normalizeEvent('codex', codex('Stop')).outcome, 'done');
  assert.equal(normalizeEvent('codex', codex('Interrupt')).outcome, 'interrupted');
  assert.deepEqual(
    normalizeEvent('codex', {
      type: 'agent-turn-complete',
      'thread-id': 't-9',
      'turn-id': 'u-1',
      cwd: '/srv/app',
      'input-messages': ['secret'],
      'last-assistant-message': 'secret',
    }),
    { kind: 'turn_end', session: 't-9', project: 'app', outcome: 'done' },
  );
});

test('Gemini CLI: agent turns, tools and the permission notification', () => {
  const gemini = (hook_event_name, extra = {}) => ({
    session_id: 'g',
    cwd: '/w/site',
    hook_event_name,
    timestamp: '2026-12-08T10:00:00Z',
    ...extra,
  });
  assert.equal(normalizeEvent('gemini', gemini('BeforeAgent')).kind, 'turn_start');
  assert.equal(
    normalizeEvent('gemini', gemini('AfterTool', { tool_name: 'write_file' })).tool,
    'write_file',
  );
  assert.equal(
    normalizeEvent('gemini', gemini('Notification', { notification_type: 'ToolPermission' }))
      .attention,
    'permission',
  );
  assert.equal(normalizeEvent('gemini', gemini('AfterAgent')).kind, 'turn_end');
  assert.equal(normalizeEvent('gemini', gemini('BeforeModel')), null);
});

test('generic: any tool with a small JSON', () => {
  assert.deepEqual(normalizeEvent('generic', { event: 'WORKING', session: 'x', project: 'p' }), {
    kind: 'turn_start',
    session: 'x',
    project: 'p',
  });
  assert.deepEqual(normalizeEvent('generic', { event: 'permission', tool: 'deploy' }), {
    kind: 'attention',
    session: 'default',
    project: null,
    tool: 'deploy',
    attention: 'permission',
  });
  assert.equal(normalizeEvent('generic', { event: 'done' }).outcome, 'done');
  assert.equal(normalizeEvent('generic', { event: 'nope' }), null);
  assert.equal(normalizeEvent('nope', { event: 'done' }), null);
  assert.equal(normalizeEvent('claude', ['not', 'an', 'object']), null);
  assert.equal(normalizeEvent('claude', null), null);
});

test('projects, machines and the fields of a payload too large to parse', () => {
  assert.equal(projectOf('/home/me/src/gladys-foo/'), 'gladys-foo');
  assert.equal(projectOf('C:\\dev\\site'), 'site');
  assert.equal(projectOf(''), null);
  assert.equal(projectOf(42), null);
  assert.deepEqual(machineOf('Mon Laptop Été'), { key: 'mon-laptop-ete', name: 'Mon Laptop Été' });
  assert.deepEqual(machineOf(null), { key: 'default', name: 'default' });
  assert.deepEqual(machineOf('!!!'), { key: 'default', name: '!!!' });
  const head =
    '{"session_id":"s\\"1","cwd":"/a/b","hook_event_name":"PostToolUse","tool_name":"Read","tool_response":{"content":"' +
    'x'.repeat(1000);
  assert.deepEqual(scalarFields(head), {
    session_id: 's"1',
    cwd: '/a/b',
    hook_event_name: 'PostToolUse',
    tool_name: 'Read',
  });
});
