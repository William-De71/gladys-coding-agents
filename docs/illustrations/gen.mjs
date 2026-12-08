// Widget contents for the generated illustrations, built by the real code of
// the integration: the app itself (src/app.js) wired to the fake Gladys of the
// SDK and a fake link to the receiver, on a made-up Tuesday, 8 December 2026
// at 16:20 in Paris: Claude Code on the laptop asks to run Bash, Codex works
// on the desktop, Gemini CLI is idle; a day of tasks behind them. Never real
// data. Written as JSON for render.js: node gen.mjs <repo> <out.json>

import { readFileSync, writeFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [repo, out] = process.argv.slice(2);
const load = (file) => import(pathToFileURL(join(repo, file)).href);
const { createApp } = await load('src/app.js');
const { LANGUAGES } = await load('src/i18n.js');
const { createFakeGladys } = await import(
  pathToFileURL(join(repo, 'node_modules/@gladysassistant/integration-sdk/lib/testing.js')).href
);

const manifest = JSON.parse(readFileSync(join(repo, 'gladys-assistant-integration.json'), 'utf8'));
const WIDGET_KEYS = ['agents', 'today'];
const START = Date.parse('2026-12-08T07:30:00Z'); // 8:30 in Paris
const NOW = Date.parse('2026-12-08T15:20:00Z'); // 16:20 in Paris
const MIN = 60 * 1000;

class FakeLink extends EventEmitter {
  connected = true;
  configure() {}
  start() {}
  stop() {}
}

// A reproducible day: [agent, machine, start minute after 8:30, working minutes, wait minutes]
const DAY = [
  ['claude', 'laptop', 5, 22, 2],
  ['claude', 'laptop', 40, 35, 4],
  ['codex', 'desktop', 70, 18, 0],
  ['claude', 'laptop', 130, 48, 6],
  ['gemini', 'laptop', 190, 9, 1],
  ['codex', 'desktop', 240, 31, 3],
  ['claude', 'laptop', 300, 26, 0],
  ['claude', 'laptop', 345, 40, 5],
  ['codex', 'desktop', 395, 21, 2],
];
const MACHINES = {
  laptop: { key: 'laptop', name: 'Laptop' },
  desktop: { key: 'desktop', name: 'Desktop' },
};
const PROJECTS = { claude: 'gladys-coding-agents', codex: 'jewelbox', gemini: 'website' };

/**
 * @description One language: the two widgets.
 * @param {string} language - Language.
 * @returns {Promise<object>} The widget contents.
 */
async function contents(language) {
  const clock = { now: START };
  const link = new FakeLink();
  const gladys = createFakeGladys({ config: { token: 'x'.repeat(20), language } });
  const app = createApp(gladys, {
    link,
    now: () => clock.now,
    statePath: null,
    tickMs: 0,
    timezone: 'Europe/Paris',
  });
  await gladys.connect();
  await app.idle();
  const send = async (agent, machine, kind, at, extra = {}) => {
    clock.now = at;
    await app.handleEvent(
      agent,
      MACHINES[machine],
      { kind, session: `${agent}-${machine}`, project: PROJECTS[agent], ...extra },
      at,
    );
    await app.tick();
  };
  for (const [agent, machine, start, work, wait] of DAY) {
    const at = START + start * MIN;
    await send(agent, machine, 'turn_start', at);
    if (wait > 0) {
      await send(agent, machine, 'attention', at + 5 * MIN, {
        attention: 'permission',
        tool: 'Bash',
      });
      await send(agent, machine, 'activity', at + (5 + wait) * MIN, { tool: 'Bash' });
    }
    await send(agent, machine, 'turn_end', at + (work + wait) * MIN, { outcome: 'done' });
  }
  // Now: Codex works on the desktop, Claude Code asks for Bash on the laptop.
  await send('codex', 'desktop', 'turn_start', NOW - 12 * MIN);
  await send('claude', 'laptop', 'turn_start', NOW - 9 * MIN);
  await send('claude', 'laptop', 'attention', NOW - 3 * MIN, {
    attention: 'permission',
    tool: 'Bash',
  });
  clock.now = NOW;
  await app.idle();
  const result = {};
  for (const key of WIDGET_KEYS) {
    result[key] = (await gladys.fake.widgetGet(key, { language, settings: {} })).data.content;
  }
  await gladys.fake.shutdown();
  return result;
}

const all = {};
for (const language of LANGUAGES) {
  all[language] = await contents(language);
}

const card = (key) => {
  const widget = manifest.widgets.find((item) => item.key === key);
  return { icon: widget.icon, label: widget.label };
};
writeFileSync(
  out,
  JSON.stringify({
    contents: all,
    images: {},
    cards: Object.fromEntries(WIDGET_KEYS.map((key) => [key, card(key)])),
  }),
);
