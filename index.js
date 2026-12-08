// -----------------------------------------------------------------------------
// Entry point of the Coding agents external integration.
//
// Brings the AI coding agents (Claude Code, Codex CLI, Gemini CLI, any other
// tool through a generic format) into Gladys, from their hooks:
//   - devices: one per agent and machine (status, working, waiting for you,
//     open sessions, last task duration, tasks and working time of the day);
//   - scene triggers: needs your attention (permission or answer), task
//     finished, session started, session ended;
//   - dashboard widgets: agents, today.
// The hooks reach the `receiver` sub-container (src/receiver-main.js, same
// image) on the local network, or the Gladys Plus webhook from anywhere.
//
// This file only wires the SDK client: the handlers are in src/app.js.
//
// Environment variables provided by the Gladys supervisor:
//   GLADYS_HOST_API_URL / GLADYS_INTEGRATION_TOKEN / GLADYS_INTEGRATION_SELECTOR
// The SDK reads them automatically: `new GladysIntegration()` is enough.
// -----------------------------------------------------------------------------

import { readFileSync } from 'node:fs';
import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { createApp } from './src/app.js';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

const gladys = new GladysIntegration();
createApp(gladys);

// --- Startup -----------------------------------------------------------------------
logger.info(`Starting the Coding agents integration ${version}...`);
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
