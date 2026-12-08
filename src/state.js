// -----------------------------------------------------------------------------
// What the integration remembers across restarts, in /data/state.json (mode
// 0600, the only writable place of the container): the agents and machines
// seen, their open sessions and the figures of the day (tracker.serialize()),
// so a restart keeps offering the devices and the day goes on. Prompts and
// messages are never there: the tracker never had them. A missing or
// unreadable file is an empty state.
// -----------------------------------------------------------------------------

import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const DEFAULT_PATH = '/data/state.json';

/**
 * @description Read the saved state.
 * @param {string|null} path - The file (null: nothing, tests).
 * @param {object} [logger] - Logger.
 * @returns {object|null} The saved object.
 */
function loadState(path, logger) {
  if (!path) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') logger?.warn(`Unreadable ${path}, starting afresh`);
    return null;
  }
}

/**
 * @description Write the state atomically.
 * @param {string|null} path - The file (null: nothing).
 * @param {object} value - What to save.
 * @param {object} [logger] - Logger.
 */
function saveState(path, value, logger) {
  if (!path) return;
  try {
    mkdirSync(dirname(path), { recursive: true });
    const temporary = `${path}.tmp`;
    writeFileSync(temporary, JSON.stringify(value), { mode: 0o600 });
    renameSync(temporary, path);
  } catch (err) {
    logger?.warn(`Unable to write ${path}: ${err.message}`);
  }
}

export { DEFAULT_PATH, loadState, saveState };
