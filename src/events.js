// -----------------------------------------------------------------------------
// Scene triggers of the Coding agents integration (tracker.js decides when):
//   - needs_attention   an agent waits for you: a permission to grant, or a
//                       question to answer;
//   - turn_finished     an agent finished its work (or failed, or was
//                       interrupted), with how long it worked;
//   - session_started / session_ended.
// The data are flat scalars: `device` (external id, filtered by the `device`
// field), `agent`, `machine`, `project`, then the data of the trigger, and a
// `summary` text in the language of the configuration.
//
// No scene action: Gladys never answers an agent (approving a tool from a
// scene would run commands on a computer with nobody looking).
// The keys, fields, options and variables are forever.
// -----------------------------------------------------------------------------

import { AGENTS } from './agents.js';
import { t, formatDuration } from './i18n.js';

const TRIGGERS = {
  NEEDS_ATTENTION: 'needs_attention',
  TURN_FINISHED: 'turn_finished',
  SESSION_STARTED: 'session_started',
  SESSION_ENDED: 'session_ended',
};

const clip = (value, max) => String(value ?? '').slice(0, max);

/**
 * @description The flat data of a scene event.
 * @param {object} options - Options.
 * @param {string} options.key - The trigger.
 * @param {object} options.data - What the tracker gave.
 * @param {object} options.device - The tracker entry.
 * @param {string} options.externalId - The device external id.
 * @param {string} options.language - The language of the summary.
 * @param {boolean} options.showProject - Keep the project name.
 * @returns {object} The data.
 */
function eventData({ key, data, device, externalId, language, showProject }) {
  const agent = AGENTS[device.agent]?.name ?? 'Agent';
  const project = showProject ? clip(data.project, 100) : '';
  const result = {
    device: externalId,
    agent: device.agent,
    agent_name: agent,
    machine: clip(device.machineName, 100),
    project,
  };
  const where = project ? t('inProject', language, { project }) : '';
  switch (key) {
    case TRIGGERS.NEEDS_ATTENTION:
      Object.assign(result, {
        reason: data.reason,
        tool: clip(data.tool, 100),
        summary: clip(
          t(data.reason === 'permission' ? 'summaryPermission' : 'summaryInput', language, {
            agent,
            where,
            tool: data.tool ? ` (${data.tool})` : '',
          }),
          300,
        ),
      });
      break;
    case TRIGGERS.TURN_FINISHED:
      Object.assign(result, {
        outcome: data.outcome,
        duration_seconds: Number.isFinite(data.duration_seconds) ? data.duration_seconds : null,
        summary: clip(
          t(`summary_${data.outcome}`, language, {
            agent,
            where,
            duration: Number.isFinite(data.duration_seconds)
              ? t('afterDuration', language, {
                  duration: formatDuration(data.duration_seconds, language),
                })
              : '',
          }),
          300,
        ),
      });
      break;
    case TRIGGERS.SESSION_ENDED:
      Object.assign(result, {
        duration_seconds: Number.isFinite(data.duration_seconds) ? data.duration_seconds : null,
        summary: clip(t('summaryEnded', language, { agent, where }), 300),
      });
      break;
    default:
      result.summary = clip(t('summaryStarted', language, { agent, where }), 300);
  }
  return result;
}

export { TRIGGERS, eventData, clip };
