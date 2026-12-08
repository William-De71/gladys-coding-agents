// -----------------------------------------------------------------------------
// Texts of the integration, in English, French, German and Spanish (English
// fallback).
//
// The manifest carries its own labels; these are the texts the code writes at
// runtime: feature names, statuses, widget contents, toasts, scene texts,
// messages of the Configuration screen. Vocabulary of the Gladys interface
// (appareil / Gerät / dispositivo, scène / Szene / escena).
// -----------------------------------------------------------------------------

const LANGUAGES = ['en', 'fr', 'de', 'es'];

const TEXTS = {
  // Statuses (tracker.js STATUSES).
  status_waiting_permission: {
    en: 'Needs your permission',
    fr: 'Attend votre accord',
    de: 'Wartet auf Ihre Freigabe',
    es: 'Espera su permiso',
  },
  status_waiting_permission_tool: {
    en: 'Needs your permission: {tool}',
    fr: 'Attend votre accord : {tool}',
    de: 'Wartet auf Ihre Freigabe: {tool}',
    es: 'Espera su permiso: {tool}',
  },
  status_waiting_input: {
    en: 'Waiting for your answer',
    fr: 'Attend votre réponse',
    de: 'Wartet auf Ihre Antwort',
    es: 'Espera su respuesta',
  },
  status_working: { en: 'Working', fr: 'Au travail', de: 'Arbeitet', es: 'Trabajando' },
  status_idle: { en: 'Idle', fr: 'Au repos', de: 'Untätig', es: 'En espera' },
  status_no_session: {
    en: 'No session',
    fr: 'Aucune session',
    de: 'Keine Sitzung',
    es: 'Sin sesión',
  },

  // Feature names (the device name comes first: "Claude Code – Status").
  feature_status: { en: 'Status', fr: 'État', de: 'Status', es: 'Estado' },
  feature_working: { en: 'Working', fr: 'Au travail', de: 'Arbeitet', es: 'Trabajando' },
  feature_waiting: {
    en: 'Waiting for you',
    fr: 'Vous attend',
    de: 'Wartet auf Sie',
    es: 'Le espera',
  },
  feature_sessions: {
    en: 'Open sessions',
    fr: 'Sessions ouvertes',
    de: 'Offene Sitzungen',
    es: 'Sesiones abiertas',
  },
  feature_last_turn_duration: {
    en: 'Last task duration',
    fr: 'Durée de la dernière tâche',
    de: 'Dauer der letzten Aufgabe',
    es: 'Duración de la última tarea',
  },
  feature_turns_today: {
    en: 'Tasks today',
    fr: 'Tâches du jour',
    de: 'Aufgaben heute',
    es: 'Tareas de hoy',
  },
  feature_working_time_today: {
    en: 'Working time today',
    fr: 'Temps de travail du jour',
    de: 'Arbeitszeit heute',
    es: 'Tiempo de trabajo de hoy',
  },

  // Scene texts (events.js).
  inProject: {
    en: ' in {project}',
    fr: ' dans {project}',
    de: ' in {project}',
    es: ' en {project}',
  },
  afterDuration: {
    en: ' after {duration}',
    fr: ' après {duration}',
    de: ' nach {duration}',
    es: ' tras {duration}',
  },
  summaryPermission: {
    en: '{agent} needs your permission{tool}{where}.',
    fr: '{agent} attend votre accord{tool}{where}.',
    de: '{agent} wartet auf Ihre Freigabe{tool}{where}.',
    es: '{agent} espera su permiso{tool}{where}.',
  },
  summaryInput: {
    en: '{agent} is waiting for your answer{where}.',
    fr: '{agent} attend votre réponse{where}.',
    de: '{agent} wartet auf Ihre Antwort{where}.',
    es: '{agent} espera su respuesta{where}.',
  },
  summary_done: {
    en: '{agent} finished{where}{duration}.',
    fr: '{agent} a terminé{where}{duration}.',
    de: '{agent} ist fertig{where}{duration}.',
    es: '{agent} ha terminado{where}{duration}.',
  },
  summary_failed: {
    en: '{agent} stopped on an error{where}{duration}.',
    fr: '{agent} s’est arrêté sur une erreur{where}{duration}.',
    de: '{agent} wurde durch einen Fehler gestoppt{where}{duration}.',
    es: '{agent} se detuvo por un error{where}{duration}.',
  },
  summary_interrupted: {
    en: '{agent} was interrupted{where}{duration}.',
    fr: '{agent} a été interrompu{where}{duration}.',
    de: '{agent} wurde unterbrochen{where}{duration}.',
    es: '{agent} fue interrumpido{where}{duration}.',
  },
  summaryStarted: {
    en: '{agent} session started{where}.',
    fr: 'Session {agent} ouverte{where}.',
    de: '{agent}-Sitzung gestartet{where}.',
    es: 'Sesión de {agent} iniciada{where}.',
  },
  summaryEnded: {
    en: '{agent} session ended{where}.',
    fr: 'Session {agent} fermée{where}.',
    de: '{agent}-Sitzung beendet{where}.',
    es: 'Sesión de {agent} cerrada{where}.',
  },

  // Durations.
  durSeconds: { en: '{n} s', fr: '{n} s', de: '{n} s', es: '{n} s' },
  durMinutes: { en: '{n} min', fr: '{n} min', de: '{n} Min.', es: '{n} min' },
  durHours: { en: '{h} h {m}', fr: '{h} h {m}', de: '{h} Std. {m}', es: '{h} h {m}' },

  // Ages.
  never: { en: 'never', fr: 'jamais', de: 'nie', es: 'nunca' },
  justNow: { en: 'just now', fr: 'à l’instant', de: 'gerade eben', es: 'ahora mismo' },
  minutesAgo: { en: '{n} min ago', fr: 'il y a {n} min', de: 'vor {n} Min.', es: 'hace {n} min' },
  hoursAgo: { en: '{n} h ago', fr: 'il y a {n} h', de: 'vor {n} Std.', es: 'hace {n} h' },
  daysAgo: { en: '{n} d ago', fr: 'il y a {n} j', de: 'vor {n} T.', es: 'hace {n} d' },

  // Widgets.
  badge_waiting_permission: { en: 'Permission', fr: 'Accord', de: 'Freigabe', es: 'Permiso' },
  badge_waiting_input: { en: 'Question', fr: 'Question', de: 'Frage', es: 'Pregunta' },
  badge_working: { en: 'Working', fr: 'Travaille', de: 'Arbeitet', es: 'Trabaja' },
  badge_idle: { en: 'Idle', fr: 'Au repos', de: 'Untätig', es: 'En espera' },
  badge_no_session: { en: 'Off', fr: 'Fermé', de: 'Aus', es: 'Cerrado' },
  forDuration: {
    en: 'for {duration}',
    fr: 'depuis {duration}',
    de: 'seit {duration}',
    es: 'desde hace {duration}',
  },
  lastEvent: {
    en: 'last event {ago}',
    fr: 'dernier événement {ago}',
    de: 'letztes Ereignis {ago}',
    es: 'último evento {ago}',
  },
  cardPermission: {
    en: 'Asks to use {tool}.',
    fr: 'Demande à utiliser {tool}.',
    de: 'Möchte {tool} verwenden.',
    es: 'Pide usar {tool}.',
  },
  cardSessions: {
    en: '{n} open sessions.',
    fr: '{n} sessions ouvertes.',
    de: '{n} offene Sitzungen.',
    es: '{n} sesiones abiertas.',
  },
  cardLastTurn: {
    en: 'Last task: {duration}, {ago}.',
    fr: 'Dernière tâche : {duration}, {ago}.',
    de: 'Letzte Aufgabe: {duration}, {ago}.',
    es: 'Última tarea: {duration}, {ago}.',
  },
  overview: {
    en: 'Working: {working} · waiting for you: {waiting}',
    fr: 'Au travail : {working} · en attente de vous : {waiting}',
    de: 'Arbeiten: {working} · warten auf Sie: {waiting}',
    es: 'Trabajando: {working} · esperándole: {waiting}',
  },
  overviewQuiet: {
    en: 'No agent is working.',
    fr: 'Aucun agent ne travaille.',
    de: 'Kein Agent arbeitet.',
    es: 'Ningún agente está trabajando.',
  },
  noAgent: {
    en: 'No agent seen yet: add the hooks to your coding agents (see the documentation).',
    fr: 'Aucun agent vu : ajoutez les hooks à vos agents de code (voir la documentation).',
    de: 'Noch kein Agent gesehen: Fügen Sie die Hooks Ihren Coding-Agenten hinzu (siehe Dokumentation).',
    es: 'Ningún agente visto: añada los hooks a sus agentes de código (vea la documentación).',
  },
  buttonClear: {
    en: 'Clear sessions',
    fr: 'Vider les sessions',
    de: 'Sitzungen leeren',
    es: 'Vaciar sesiones',
  },
  toastCleared: {
    en: 'Sessions cleared: {n}.',
    fr: 'Sessions vidées : {n}.',
    de: 'Sitzungen geleert: {n}.',
    es: 'Sesiones vaciadas: {n}.',
  },
  toastFailed: {
    en: 'Failed: {error}',
    fr: 'Échec : {error}',
    de: 'Fehlgeschlagen: {error}',
    es: 'Error: {error}',
  },
  tileTurns: { en: 'Tasks', fr: 'Tâches', de: 'Aufgaben', es: 'Tareas' },
  tileWorking: { en: 'Working', fr: 'Travail', de: 'Arbeit', es: 'Trabajo' },
  tileWaits: { en: 'Waits', fr: 'Attentes', de: 'Wartezeiten', es: 'Esperas' },
  tileAvgWait: {
    en: 'Average wait',
    fr: 'Attente moyenne',
    de: 'Ø Wartezeit',
    es: 'Espera media',
  },
  seriesWorking: {
    en: 'Working minutes',
    fr: 'Minutes de travail',
    de: 'Arbeitsminuten',
    es: 'Minutos de trabajo',
  },
  todayCaption: {
    en: 'Today, {who}',
    fr: 'Aujourd’hui, {who}',
    de: 'Heute, {who}',
    es: 'Hoy, {who}',
  },
  allAgents: {
    en: 'all agents',
    fr: 'tous les agents',
    de: 'alle Agenten',
    es: 'todos los agentes',
  },
  noActivity: {
    en: 'No activity today.',
    fr: 'Aucune activité aujourd’hui.',
    de: 'Heute keine Aktivität.',
    es: 'Ninguna actividad hoy.',
  },

  // Configuration screen.
  statusNoToken: {
    en: 'Choose a token of at least 16 characters, then add the hooks to your agents.',
    fr: 'Choisissez un jeton d’au moins 16 caractères, puis ajoutez les hooks à vos agents.',
    de: 'Wählen Sie ein Token mit mindestens 16 Zeichen und fügen Sie dann die Hooks Ihren Agenten hinzu.',
    es: 'Elija un token de al menos 16 caracteres y luego añada los hooks a sus agentes.',
  },
  statusTokenShort: {
    en: 'The token is too short: 16 characters at least.',
    fr: 'Le jeton est trop court : 16 caractères au moins.',
    de: 'Das Token ist zu kurz: mindestens 16 Zeichen.',
    es: 'El token es demasiado corto: 16 caracteres como mínimo.',
  },
  statusNoReceiver: {
    en: 'The hook receiver does not answer yet (it starts with the integration).',
    fr: 'Le récepteur des hooks ne répond pas encore (il démarre avec l’intégration).',
    de: 'Der Hook-Empfänger antwortet noch nicht (er startet mit der Integration).',
    es: 'El receptor de hooks aún no responde (arranca con la integración).',
  },
  statusOk: {
    en: 'Ready: {n} agents seen.',
    fr: 'Prête : {n} agents vus.',
    de: 'Bereit: {n} Agenten gesehen.',
    es: 'Lista: {n} agentes vistos.',
  },
  testReceiverUp: {
    en: 'Hook receiver: connected.',
    fr: 'Récepteur des hooks : connecté.',
    de: 'Hook-Empfänger: verbunden.',
    es: 'Receptor de hooks: conectado.',
  },
  testReceiverDown: {
    en: 'Hook receiver: not reachable (sub-container stopped?).',
    fr: 'Récepteur des hooks : injoignable (sous-conteneur arrêté ?).',
    de: 'Hook-Empfänger: nicht erreichbar (Subcontainer gestoppt?).',
    es: 'Receptor de hooks: inaccesible (¿subcontenedor detenido?).',
  },
  testPort: {
    en: 'Port on the Gladys computer: {port}.',
    fr: 'Port sur l’ordinateur de Gladys : {port}.',
    de: 'Port auf dem Gladys-Rechner: {port}.',
    es: 'Puerto en el ordenador de Gladys: {port}.',
  },
  testNoPort: {
    en: 'Port not assigned yet.',
    fr: 'Port pas encore attribué.',
    de: 'Port noch nicht zugewiesen.',
    es: 'Puerto aún no asignado.',
  },
  testPlus: {
    en: 'Gladys Plus webhook: {state}.',
    fr: 'Webhook Gladys Plus : {state}.',
    de: 'Gladys-Plus-Webhook: {state}.',
    es: 'Webhook de Gladys Plus: {state}.',
  },
  plusOn: { en: 'available', fr: 'disponible', de: 'verfügbar', es: 'disponible' },
  plusOff: {
    en: 'not linked',
    fr: 'non lié',
    de: 'nicht verknüpft',
    es: 'no vinculado',
  },
  testAgents: {
    en: 'Agents seen: {list}.',
    fr: 'Agents vus : {list}.',
    de: 'Gesehene Agenten: {list}.',
    es: 'Agentes vistos: {list}.',
  },
  testNone: {
    en: 'No hook received yet.',
    fr: 'Aucun hook reçu pour l’instant.',
    de: 'Noch kein Hook empfangen.',
    es: 'Aún no se ha recibido ningún hook.',
  },
};

/**
 * @description Whether a value is a language of the integration.
 * @param {unknown} value - The value.
 * @returns {boolean} en, fr, de or es.
 */
const isLanguage = (value) => LANGUAGES.includes(value);

/**
 * @description A text in a language, with its {placeholders} filled.
 * @param {string} key - The TEXTS key.
 * @param {string} language - The language (English when unknown).
 * @param {object} [values] - The substitutions.
 * @returns {string} The text.
 */
function t(key, language, values = {}) {
  const entry = TEXTS[key];
  if (!entry) return key;
  const template = entry[language] ?? entry.en;
  return template.replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ''));
}

/**
 * @description The text in every language, for a multi-language message.
 * @param {string|Function} key - The TEXTS key, or `(language) => string`.
 * @param {object} [values] - The substitutions.
 * @returns {{ en: string, fr: string, de: string, es: string }} The message.
 */
function all(key, values = {}) {
  return Object.fromEntries(
    LANGUAGES.map((language) => [
      language,
      typeof key === 'function' ? key(language) : t(key, language, values),
    ]),
  );
}

/**
 * @description A duration in words: "45 s", "12 min", "1 h 05".
 * @param {number} seconds - The duration.
 * @param {string} language - The language.
 * @returns {string} The text.
 */
function formatDuration(seconds, language) {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return t('durSeconds', language, { n: s });
  const minutes = Math.floor(s / 60);
  if (minutes < 60) return t('durMinutes', language, { n: minutes });
  return t('durHours', language, {
    h: Math.floor(minutes / 60),
    m: String(minutes % 60).padStart(2, '0'),
  });
}

/**
 * @description How long ago an instant was: "just now", "12 min ago".
 * @param {number|null} at - The instant, in ms (null: never).
 * @param {number} now - Now, in ms.
 * @param {string} language - The language.
 * @returns {string} The text.
 */
function ago(at, now, language) {
  if (!at) return t('never', language);
  const minutes = Math.floor((now - at) / 60000);
  if (minutes < 1) return t('justNow', language);
  if (minutes < 60) return t('minutesAgo', language, { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return t('hoursAgo', language, { n: hours });
  return t('daysAgo', language, { n: Math.floor(hours / 24) });
}

export { LANGUAGES, TEXTS, isLanguage, t, all, formatDuration, ago };
