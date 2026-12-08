// -----------------------------------------------------------------------------
// The coding agents the integration understands, and how their hook payloads
// become a few normalized events.
//
// Facts from the official documentation of each tool (read on 2026-12-08):
//   - Claude Code, hooks reference (code.claude.com/docs/en/hooks): every hook
//     receives `session_id`, `cwd`, `hook_event_name`; HTTP hooks POST that
//     JSON. Events used: SessionStart, SessionEnd, UserPromptSubmit,
//     PreToolUse, PostToolUse, PostToolUseFailure, PermissionRequest,
//     PermissionDenied, Notification (`notification_type`: permission_prompt,
//     elicitation_dialog, elicitation_url_dialog, agent_needs_input…), Stop,
//     StopFailure;
//   - OpenAI Codex CLI, hooks (one JSON object on stdin; SessionStart,
//     SessionEnd, UserPromptSubmit, PreToolUse, PermissionRequest,
//     PostToolUse, Stop, Interrupt…) and the older `notify` program (one JSON
//     argument, `type: agent-turn-complete`, `thread-id`, `cwd`);
//   - Gemini CLI, hooks (SessionStart, SessionEnd, BeforeAgent, AfterAgent,
//     BeforeTool, AfterTool, Notification with `notification_type`
//     ToolPermission);
//   - `generic`: any other tool or script, `{ "event": "start" | "working" |
//     "waiting" | "done" | "end", "session"?, "project"?, "tool"? }`.
//
// Privacy: only what is needed leaves this module — the event kind, the
// session id, the project (last folder of `cwd`), the tool name and the
// notification type. Prompts, messages, tool inputs and outputs, transcript
// paths are never kept nor forwarded.
// -----------------------------------------------------------------------------

/** The agents, by the key used in the URL (`/<agent>/<token>`). */
const AGENTS = {
  claude: { key: 'claude', name: 'Claude Code' },
  codex: { key: 'codex', name: 'Codex CLI' },
  gemini: { key: 'gemini', name: 'Gemini CLI' },
  generic: { key: 'generic', name: 'Agent' },
};
const AGENT_KEYS = Object.keys(AGENTS);

/** The normalized kinds. */
const KINDS = {
  SESSION_START: 'session_start',
  SESSION_END: 'session_end',
  TURN_START: 'turn_start',
  ACTIVITY: 'activity',
  ATTENTION: 'attention',
  TURN_END: 'turn_end',
};

/** Why an agent waits for its user. */
const ATTENTION = { PERMISSION: 'permission', INPUT: 'input' };
/** How a turn ended. */
const OUTCOMES = { DONE: 'done', FAILED: 'failed', INTERRUPTED: 'interrupted' };

const MAX_ID = 120;
const MAX_NAME = 60;

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const text = (value, max) =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;

/**
 * @description The project of an event: the last folder of its working directory.
 * @param {unknown} cwd - The working directory (any OS).
 * @returns {string|null} The folder name.
 * @example
 * projectOf('/home/me/src/gladys-foo/'); // -> 'gladys-foo'
 */
function projectOf(cwd) {
  const path = text(cwd, 1000);
  if (!path) return null;
  const parts = path.split(/[\\/]+/).filter(Boolean);
  return parts.length ? parts[parts.length - 1].slice(0, MAX_NAME) : null;
}

/**
 * @description A machine name typed in the URL, made into a stable key.
 * @param {unknown} name - `?machine=…` (empty: "default").
 * @returns {{ key: string, name: string }} The key (a-z0-9-) and the shown name.
 * @example
 * machineOf('Mon Laptop'); // -> { key: 'mon-laptop', name: 'Mon Laptop' }
 */
function machineOf(name) {
  const shown = text(name, 40) ?? 'default';
  const key =
    shown
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'default';
  return { key, name: shown };
}

const base = (payload, kind, extra = {}) => ({
  kind,
  session: text(payload.session_id, MAX_ID) ?? text(payload['thread-id'], MAX_ID) ?? 'default',
  project: projectOf(payload.cwd),
  ...extra,
});

/** Claude Code notification types that mean "the agent needs you". */
const CLAUDE_PERMISSION_NOTIFICATIONS = ['permission_prompt'];
const CLAUDE_INPUT_NOTIFICATIONS = [
  'elicitation_dialog',
  'elicitation_url_dialog',
  'agent_needs_input',
];

/**
 * @param {object} p - A Claude Code hook payload.
 * @returns {object|null} The normalized event, null when ignored.
 */
function fromClaude(p) {
  const tool = text(p.tool_name, MAX_NAME);
  switch (p.hook_event_name) {
    case 'SessionStart':
      return base(p, KINDS.SESSION_START);
    case 'SessionEnd':
      return base(p, KINDS.SESSION_END);
    case 'UserPromptSubmit':
      return base(p, KINDS.TURN_START);
    case 'PreToolUse':
    case 'PostToolUse':
    case 'PostToolUseFailure':
    case 'PermissionDenied':
      // A subagent works for its parent session: still activity.
      return base(p, KINDS.ACTIVITY, { tool });
    case 'PermissionRequest':
      return base(p, KINDS.ATTENTION, { attention: ATTENTION.PERMISSION, tool });
    case 'Notification': {
      const type = text(p.notification_type, MAX_NAME);
      if (CLAUDE_PERMISSION_NOTIFICATIONS.includes(type)) {
        return base(p, KINDS.ATTENTION, { attention: ATTENTION.PERMISSION, tool: null });
      }
      if (CLAUDE_INPUT_NOTIFICATIONS.includes(type)) {
        return base(p, KINDS.ATTENTION, { attention: ATTENTION.INPUT, tool: null });
      }
      return null;
    }
    case 'Stop':
      return base(p, KINDS.TURN_END, { outcome: OUTCOMES.DONE });
    case 'StopFailure':
      return base(p, KINDS.TURN_END, { outcome: OUTCOMES.FAILED });
    default:
      return null;
  }
}

/**
 * @param {object} p - A Codex CLI hook payload, or a `notify` payload.
 * @returns {object|null} The normalized event, null when ignored.
 */
function fromCodex(p) {
  if (p.type === 'agent-turn-complete') {
    return base(p, KINDS.TURN_END, { outcome: OUTCOMES.DONE });
  }
  const tool = text(p.tool_name, MAX_NAME);
  switch (p.hook_event_name) {
    case 'SessionStart':
      return base(p, KINDS.SESSION_START);
    case 'SessionEnd':
      return base(p, KINDS.SESSION_END);
    case 'UserPromptSubmit':
      return base(p, KINDS.TURN_START);
    case 'PreToolUse':
    case 'PostToolUse':
      return base(p, KINDS.ACTIVITY, { tool });
    case 'PermissionRequest':
      return base(p, KINDS.ATTENTION, { attention: ATTENTION.PERMISSION, tool });
    case 'Stop':
      return base(p, KINDS.TURN_END, { outcome: OUTCOMES.DONE });
    case 'Interrupt':
      return base(p, KINDS.TURN_END, { outcome: OUTCOMES.INTERRUPTED });
    default:
      return null;
  }
}

/**
 * @param {object} p - A Gemini CLI hook payload.
 * @returns {object|null} The normalized event, null when ignored.
 */
function fromGemini(p) {
  const tool = text(p.tool_name, MAX_NAME);
  switch (p.hook_event_name) {
    case 'SessionStart':
      return base(p, KINDS.SESSION_START);
    case 'SessionEnd':
      return base(p, KINDS.SESSION_END);
    case 'BeforeAgent':
      return base(p, KINDS.TURN_START);
    case 'BeforeTool':
    case 'AfterTool':
      return base(p, KINDS.ACTIVITY, { tool });
    case 'Notification':
      return p.notification_type === 'ToolPermission'
        ? base(p, KINDS.ATTENTION, { attention: ATTENTION.PERMISSION, tool: null })
        : null;
    case 'AfterAgent':
      return base(p, KINDS.TURN_END, { outcome: OUTCOMES.DONE });
    default:
      return null;
  }
}

const GENERIC = {
  start: [KINDS.SESSION_START],
  working: [KINDS.TURN_START],
  waiting: [KINDS.ATTENTION, { attention: ATTENTION.INPUT }],
  permission: [KINDS.ATTENTION, { attention: ATTENTION.PERMISSION }],
  done: [KINDS.TURN_END, { outcome: OUTCOMES.DONE }],
  failed: [KINDS.TURN_END, { outcome: OUTCOMES.FAILED }],
  end: [KINDS.SESSION_END],
};

/**
 * @param {object} p - `{ event, session?, project?, tool? }`.
 * @returns {object|null} The normalized event, null when unknown.
 */
function fromGeneric(p) {
  const entry = GENERIC[String(p.event ?? '').toLowerCase()];
  if (!entry) return null;
  const [kind, extra = {}] = entry;
  return {
    kind,
    session: text(p.session, MAX_ID) ?? 'default',
    project: text(p.project, MAX_NAME) ?? projectOf(p.cwd),
    ...(kind === KINDS.ATTENTION ? { tool: text(p.tool, MAX_NAME) } : {}),
    ...extra,
  };
}

const PARSERS = { claude: fromClaude, codex: fromCodex, gemini: fromGemini, generic: fromGeneric };

/**
 * @description Turn the payload of a hook into a normalized event.
 * @param {string} agent - claude, codex, gemini or generic.
 * @param {unknown} payload - The parsed JSON body.
 * @returns {object|null} `{ kind, session, project, tool?, attention?, outcome? }`, null when
 *   the agent is unknown or the event is not one the integration follows.
 */
function normalizeEvent(agent, payload) {
  const parse = PARSERS[agent];
  if (!parse || !isObject(payload)) return null;
  return parse(payload);
}

/**
 * @description The few fields of a payload too large to parse, read from its start (Claude
 *   Code writes the common fields and the tool name before the tool input and output).
 * @param {string} head - The first bytes of the body, as text.
 * @returns {object} The scalar fields found.
 */
function scalarFields(head) {
  const fields = {};
  for (const key of [
    'session_id',
    'cwd',
    'hook_event_name',
    'tool_name',
    'notification_type',
    'type',
    'thread-id',
    'event',
    'session',
  ]) {
    const match = new RegExp(`"${key}"\\s*:\\s*("(?:[^"\\\\]|\\\\.){0,1000}")`).exec(head);
    if (!match) continue;
    try {
      fields[key] = JSON.parse(match[1]);
    } catch {
      // not a plain string
    }
  }
  return fields;
}

export {
  AGENTS,
  AGENT_KEYS,
  KINDS,
  ATTENTION,
  OUTCOMES,
  projectOf,
  machineOf,
  normalizeEvent,
  scalarFields,
};
