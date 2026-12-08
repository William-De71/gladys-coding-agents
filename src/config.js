// -----------------------------------------------------------------------------
// Configuration of the Coding agents integration.
//
// Fields of the config_schema:
//   - `token`          the secret the agents put in the URL of the receiver
//                      (`/<agent>/<token>`) or send as `Authorization: Bearer`.
//                      At least 16 characters; empty or shorter, the receiver
//                      refuses everything (503);
//   - `show_projects`  keep the name of the project (last folder of the
//                      working directory) in the states, widgets and scenes;
//                      on by default. Off, Gladys never sees it;
//   - `language`       language of the texts Gladys does not ask for in a
//                      language (feature names, statuses, scene texts):
//                      `auto` follows the last widget request, guessed from
//                      the timezone first.
//
// Internal key, outside the config_schema (stored with setConfig):
//   - `last_language`  language of the last widget request.
// -----------------------------------------------------------------------------

import { isLanguage } from './i18n.js';

const AUTO_LANGUAGE = 'auto';
const INTERNAL_KEYS = { language: 'last_language' };
const MIN_TOKEN = 16;

/**
 * @description Normalize the raw config object from the host API.
 * @param {object} [rawConfig] - The raw config values.
 * @returns {{ token: string|null, tokenTooShort: boolean, showProjects: boolean, language: string }} The config.
 */
function normalizeConfig(rawConfig = {}) {
  const config = rawConfig ?? {};
  const token = typeof config.token === 'string' ? config.token.trim() : '';
  return {
    token: token.length >= MIN_TOKEN ? token : null,
    tokenTooShort: token.length > 0 && token.length < MIN_TOKEN,
    showProjects: config.show_projects !== false,
    language: isLanguage(config.language) ? config.language : AUTO_LANGUAGE,
  };
}
// Timezones of the countries speaking one of the languages of the
// integration; any other one is English. A guess for the first devices only:
// the first widget shown gives the real language.
const TIMEZONE_LANGUAGES = {
  fr: [
    'Europe/Paris',
    'Europe/Monaco',
    'Europe/Brussels',
    'Europe/Luxembourg',
    'Indian/Reunion',
    'Indian/Mayotte',
    'America/Guadeloupe',
    'America/Martinique',
    'America/Cayenne',
    'America/Miquelon',
    'Pacific/Noumea',
    'Pacific/Tahiti',
    'America/Montreal',
    'Africa/Abidjan',
    'Africa/Dakar',
    'Africa/Casablanca',
    'Africa/Algiers',
    'Africa/Tunis',
  ],
  de: ['Europe/Berlin', 'Europe/Busingen', 'Europe/Vienna', 'Europe/Zurich', 'Europe/Vaduz'],
  es: [
    'Europe/Madrid',
    'Atlantic/Canary',
    'Africa/Ceuta',
    'America/Mexico_City',
    'America/Bogota',
    'America/Lima',
    'America/Santiago',
    'America/Caracas',
    'America/Montevideo',
    'America/Asuncion',
    'America/La_Paz',
    'America/Guayaquil',
    'America/Havana',
    'America/Panama',
    'America/Costa_Rica',
    'America/Guatemala',
    'America/Santo_Domingo',
    'America/Puerto_Rico',
  ],
};

/**
 * @description The language guessed from a timezone, before any widget.
 * @param {string} timezone - IANA timezone of Gladys.
 * @returns {string} en, fr, de or es.
 * @example
 * guessLanguage('Europe/Paris'); // -> 'fr'
 */
function guessLanguage(timezone) {
  const zone = String(timezone ?? '');
  if (zone.startsWith('America/Argentina/')) return 'es';
  const found = Object.entries(TIMEZONE_LANGUAGES).find(([, zones]) => zones.includes(zone));
  return found ? found[0] : 'en';
}

/**
 * @description The stored language of the last widget request.
 * @param {object} [rawConfig] - The raw config values.
 * @param {string|null} fallback - The language when nothing valid is stored.
 * @returns {string|null} The language.
 */
function readLanguage(rawConfig, fallback) {
  const language = (rawConfig ?? {})[INTERNAL_KEYS.language];
  return isLanguage(language) ? language : fallback;
}

/**
 * @description The timezone of Gladys (TZ, set by the supervisor).
 * @returns {string} IANA timezone.
 */
function resolveTimezone() {
  return process.env.TZ || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

export {
  MIN_TOKEN,
  AUTO_LANGUAGE,
  INTERNAL_KEYS,
  normalizeConfig,
  guessLanguage,
  readLanguage,
  resolveTimezone,
};
