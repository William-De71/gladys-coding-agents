// -----------------------------------------------------------------------------
// One Gladys device per coding agent and machine ("Claude Code – laptop"),
// and its states. Every feature is read-only: Gladys watches the agents, it
// never answers them.
//
// The feature keys, categories, types, units and bounds are forever
// (test/structure.test.js). `working` and `waiting` are `unknown` / `binary`:
// Gladys shows them as Yes / No badges and scenes compare them to 1.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as CATEGORIES,
  DEVICE_FEATURE_TYPES as TYPES,
  DEVICE_FEATURE_UNITS as UNITS,
} from '@gladysassistant/integration-sdk';
import { AGENTS } from './agents.js';
import { STATUSES, statusOf, focusOf } from './tracker.js';
import { t } from './i18n.js';

const DEVICE_TYPE = 'agent';
const readOnly = { read_only: true, has_feedback: false };
const binary = { category: CATEGORIES.UNKNOWN, type: TYPES.SENSOR.BINARY, min: 0, max: 1 };
const integer = (category, type, unit, max) => ({
  category,
  type,
  ...(unit ? { unit } : {}),
  min: 0,
  max,
});

/**
 * @description The status line of a device: "Waiting for you: Bash · gladys-foo".
 * @param {object} device - The tracker entry.
 * @param {string} language - The language.
 * @param {boolean} [showProject] - Add the project name.
 * @returns {string} The text.
 */
function statusText(device, language, showProject = true) {
  const status = statusOf(device);
  const focus = focusOf(device);
  let line = t(`status_${status}`, language);
  if (status === STATUSES.WAITING_PERMISSION && focus?.waiting?.tool) {
    line = t('status_waiting_permission_tool', language, { tool: focus.waiting.tool });
  }
  if (showProject && focus?.project && status !== STATUSES.NO_SESSION) {
    line = `${line} · ${focus.project}`;
  }
  return line.slice(0, 200);
}

// key → fields and the value read from the tracker entry.
const FEATURES = [
  {
    key: 'status',
    category: CATEGORIES.TEXT,
    type: TYPES.TEXT.TEXT,
    min: 0,
    max: 0,
    value: (d, lang, options) => statusText(d, lang, options.showProject),
  },
  {
    key: 'working',
    ...binary,
    value: (d) => (Object.values(d.sessions).some((s) => s.working) ? 1 : 0),
  },
  {
    key: 'waiting',
    ...binary,
    value: (d) => (Object.values(d.sessions).some((s) => s.waiting) ? 1 : 0),
  },
  {
    key: 'sessions',
    ...integer(CATEGORIES.COUNTER_SENSOR, TYPES.SENSOR.INTEGER, null, 100),
    value: (d) => Object.keys(d.sessions).length,
  },
  {
    key: 'last_turn_duration',
    ...integer(CATEGORIES.DURATION, TYPES.DURATION.INTEGER, UNITS.SECONDS, 604800),
    value: (d) => (Number.isFinite(d.lastTurn?.seconds) ? d.lastTurn.seconds : null),
  },
  {
    key: 'turns_today',
    ...integer(CATEGORIES.COUNTER_SENSOR, TYPES.SENSOR.INTEGER, null, 100000),
    value: (d) => d.today.turns,
  },
  {
    key: 'working_time_today',
    ...integer(CATEGORIES.DURATION, TYPES.DURATION.INTEGER, UNITS.MINUTES, 1440),
    value: (d) => Math.min(1440, Math.round(d.hours.reduce((sum, n) => sum + n, 0))),
  },
].map((feature) => ({ ...feature, ...readOnly }));
const FEATURE_KEYS = FEATURES.map((feature) => feature.key);

/**
 * @description The external ids of a device.
 * @param {object} gladys - The SDK client (externalIds).
 * @param {string} id - The tracker id (`claude:laptop`).
 * @returns {{device: string, feature: Function}} The ids.
 */
const idsOf = (gladys, id) => gladys.externalIds(DEVICE_TYPE, id.replace(':', '-'));

/**
 * @description The name of a device as Gladys shows it.
 * @param {object} device - The tracker entry.
 * @returns {string} "Claude Code", or "Claude Code – laptop" for a named machine.
 */
function deviceName(device) {
  const agent = AGENTS[device.agent]?.name ?? 'Agent';
  return (device.machine === 'default' ? agent : `${agent} – ${device.machineName}`).slice(0, 80);
}

/**
 * @description The device offered on the Discovery screen.
 * @param {object} gladys - The SDK client.
 * @param {object} device - The tracker entry.
 * @param {string} [language] - The language of the names.
 * @returns {object} The device.
 */
function buildDevice(gladys, device, language = 'en') {
  const ids = idsOf(gladys, device.id);
  return {
    name: deviceName(device),
    external_id: ids.device,
    model: AGENTS[device.agent]?.name ?? 'Agent',
    should_poll: false,
    params: [
      { name: 'AGENT', value: device.agent },
      { name: 'MACHINE', value: device.machine },
    ],
    features: FEATURES.map((feature) => {
      // eslint-disable-next-line no-unused-vars
      const { key, value, ...fields } = feature;
      return {
        ...fields,
        name: `${deviceName(device)} – ${t(`feature_${key}`, language)}`.slice(0, 100),
        external_id: ids.feature(key),
      };
    }),
  };
}

/**
 * @description The states of a device.
 * @param {object} gladys - The SDK client.
 * @param {object} device - The tracker entry.
 * @param {string} [language] - The language of the texts.
 * @param {object} [options] - `{ showProject }`.
 * @returns {Array<{device_feature_external_id: string, state?: number, text?: string}>} The states.
 */
function buildStates(gladys, device, language = 'en', options = { showProject: true }) {
  const ids = idsOf(gladys, device.id);
  const states = [];
  for (const feature of FEATURES) {
    const value = feature.value(device, language, options);
    if (value === null || value === undefined) continue;
    const id = ids.feature(feature.key);
    states.push(
      feature.category === CATEGORIES.TEXT
        ? { device_feature_external_id: id, text: String(value).slice(0, 200) }
        : { device_feature_external_id: id, state: value },
    );
  }
  return states;
}

export {
  DEVICE_TYPE,
  FEATURES,
  FEATURE_KEYS,
  idsOf,
  deviceName,
  statusText,
  buildDevice,
  buildStates,
};
