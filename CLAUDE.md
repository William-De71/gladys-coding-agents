# CLAUDE.md

Project rules for coding assistants (Claude Code reads this file) and for human
contributors.

## What this is

A Gladys Assistant **external integration** for **AI coding agents** (Claude
Code, Codex CLI, Gemini CLI, any tool through a generic JSON format): a
Node.js service (Node 22+, ESM, no build step) that runs in its own sandboxed
Docker container and talks to Gladys through
[`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js).
No other runtime dependency.

The agents call **hooks**; the integration container is not reachable from
the network, so the manifest declares a **`receiver` sub-container** running
the same image with another command (`node src/receiver-main.js`). It
publishes port 8790 (name `hooks`, host port chosen by Gladys), checks the
token, keeps a normalized summary of each hook (agents.js) and relays it over
a private link (port 8791, DNS alias `receiver`) to the main container. The
Gladys Plus webhook `hook` is the second way in, from anywhere. Hook facts
come from the official docs: Claude Code hooks reference, Codex hooks and
`notify`, Gemini CLI hooks. The receiver sub-container pattern is adapted
from guim31/gladys-geofency (Apache-2.0, see NOTICE). Transport: local.

## Commands

```bash
npm install
npm test                                  # node --test, the built-in runner
node --test test/app.test.js              # one file
DEBUG=gladys-integration-sdk npm test     # with the SDK debug logs
npm run lint                              # ESLint
npm run format:check                      # Prettier, as the CI runs it
npm run format                            # Prettier, fix in place
npx github:GladysAssistant/integration-store . --skip-image-check   # store checks
scripts/build-cover.sh                    # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh              # docs/assets/widgets.<lang>.png
node .github/scripts/release.mjs next     # the version the next release would get
```

A real check with Claude Code: run the receiver and a link on 127.0.0.1, put
HTTP hooks pointing at it in a settings file, then
`claude -p "…" --settings <file>`.

## Architecture

```
index.js                SDK wiring only (new GladysIntegration + createApp)
src/receiver-main.js    entry point of the receiver sub-container
src/receiver.js         HTTP server of the hooks (token, limits, answers {}),
                        link server, buffer while the main container is away
src/link.js             main container side of the private link (reconnects)
src/agents.js           the agents and the normalization of their payloads;
                        the ONLY place that reads a hook payload
src/tracker.js          sessions, waits, turns, figures of the day, scene
                        transitions, sweep of silent sessions, serialize
src/app.js              every handler: link messages, Gladys Plus webhook,
                        discovery, states, scene events, widgets, test action,
                        the 60 s clock, /data/state.json
src/device.js           one Gladys device per agent and computer, its features
src/events.js           scene trigger keys and their flat data (summary text)
src/widgets.js          agents and today widgets, the clear sessions button
src/state.js            /data/state.json read and atomic write (mode 0600)
src/config.js           configuration (token, show projects, language)
src/i18n.js             runtime texts, en / fr / de / es
gladys-assistant-integration.json   manifest (containers, webhooks)
docs/{en,fr,de,es}.md   user documentation, re-hosted by the store
docs/illustrations/     generated widget images (render.sh, gen.mjs, render.js)
.github/scripts/release.mjs   version, changelog, bump (moves the receiver image too)
```

## Rules

- **Privacy.** Only agents.js reads a hook payload, and it keeps the event
  kind, the session id, the tool name, the notification type and the last
  folder of `cwd`. Prompts, messages, tool inputs and outputs, transcript
  paths never leave it (test/manifest.test.js checks the sources). The
  `show_projects` option hides the project names from Gladys.
- **Gladys never answers an agent.** No scene action, no hook decision: the
  receiver answers `{}` to everything (Codex parses the standard output of
  its Stop hook; curl prints the body), a refusal included.
- **The receiver forwards nothing before the main container sent the token**
  (503), and buffers 500 events while the link is down.
- **External ids are forever**, and so is every key users store: the device
  external id `ext:<selector>:agent:<agent>-<machine key>` (machine key from
  `?machine=`, `default` when absent), the feature keys (`status`, `working`,
  `waiting`, `sessions`, `last_turn_duration`, `turns_today`,
  `working_time_today`), feature `category` / `type` / `unit` / `min` /
  `max`, the keys of `config_schema`, the select values, `actions`, the
  webhook key `hook`, the container name `receiver` and port name `hooks`,
  the widgets and their `device` setting, the widget button
  `clear_sessions`, the scene triggers (fields, options, variables), the URL
  paths `/<agent>/<token>` and agent keys (`claude`, `codex`, `gemini`,
  `generic`). `test/structure.test.js` compares them to
  `test/fixtures/discovery.baseline.json`: never update the baseline to make a
  test pass without a documented migration.
- **Category / type pairs**: `text` / `text` published as `{ text }`;
  `unknown` / `binary` for working and waiting (Yes / No badges); durations in
  `seconds` and `minutes`.
- **`should_poll` stays false**: the hooks push; the 60 s clock publishes the
  working minutes and drops sessions silent for 3 hours
  (`publishChangedStates` drops the unchanged values).
- **Scene events**: one per transition (tracker.js), only for created devices;
  a wait told twice and an end told twice within 5 s count once.
- **Gladys does not pass DEBUG / LOG_LEVEL to the container**: never tell a
  store user to set them; "Test the receiver" is the diagnostic button.
- **The container rootfs is read-only.** Write only under `/data`.
- **Four languages.** Every user-facing text (manifest, runtime messages in
  `src/i18n.js`, `docs/*.md`, README) exists in English, French, German and
  Spanish. `test/i18n.test.js` checks it.
- **Widget images.** After any change to the content of a widget, run
  `docs/illustrations/render.sh` again and look at the four PNG files.
- **Versions belong to the Release workflow**: never edit `version` in
  `package.json`, the lockfile or the manifest, nor the `docker_image` tags
  (main and receiver). The version stays below 1.0.0 until the maintainer runs
  the Release workflow with `release-as: 1.0.0`.
- **Changelog.** Never edit CHANGELOG.md by hand, it is generated at the
  release. Write the PR title as the line the user will read.
- **Commits and PR titles** follow Conventional Commits, in English: `feat` ->
  minor, `fix` / `perf` -> patch, `!` or `BREAKING CHANGE:` -> major (minor
  below 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build`
  release nothing.
- **Manifest.** Texts are objects `{ "en", "fr", "de", "es" }`; the catalog
  `description` holds 10 to 100 characters per language; the file stays under
  100 KB. `>=5.3.0`; no `countries`. Transport: `["local"]`.
- **CI smoke test.** `ci.yml` counts the features (7) and the states of a
  working agent (6) in the Docker image, then starts the receiver program and
  checks its answers: update it with the features.
- **Forum drafts** (`.github/forum-*.md`) are never committed.
- **Style.** Prettier formats, ESLint catches mistakes. Comments explain why,
  in English. Tests never leave 127.0.0.1.
