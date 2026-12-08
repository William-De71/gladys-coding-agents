# Gladys AI Coding Agents

**English** · [Français](README.fr.md) · [Deutsch](README.de.md) · [Español](README.es.md)

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/William-De71/gladys-coding-agents?sort=semver)](https://github.com/William-De71/gladys-coding-agents/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-coding-agents/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-coding-agents/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![AI Coding Agents for Gladys Assistant](cover.jpg)

[Gladys Assistant](https://gladysassistant.com) external integration for **AI coding agents**: **Claude Code**, **Codex CLI**, **Gemini CLI** and any other tool. Your home knows when an agent works, when it waits for your permission and when it is done: a lamp turns orange, your phone rings, the desk lights turn off at the end of the day.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Not affiliated with Anthropic, OpenAI nor Google. Written after the official hook documentation of each agent; tested end to end with a real Claude Code 2.1.337 (HTTP hooks) and with the payloads of Codex and Gemini CLI as documented.

## Features

- **From the hooks of the agents**: Claude Code posts its events itself (HTTP hooks); Codex CLI and Gemini CLI run `curl`; any script can use a generic format.
- **A hook receiver on your network**: a second, tiny container of the integration listens on a port of the Gladys computer; with Gladys Plus, a webhook works from anywhere.
- **One Gladys device per agent and computer**: status, working, waiting for you, open sessions, last task duration, tasks and working time of the day.
- **Private by design**: only the event, the session, the tool name and the project folder name reach Gladys; never prompts, answers, code nor commands.
- **4 scene triggers** and **2 dashboard widgets** (below), a **Test the receiver** button.
- Gladys never answers an agent: no scene action can approve a tool.
- No runtime dependency but the Gladys SDK. Four languages everywhere: English, French, German, Spanish.

## How it works

![Architecture: the agents post their hooks to the receiver container, which keeps a summary and relays it to the integration container over a private link; the integration publishes devices, states and scene events to Gladys (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  C[Claude Code] -- "HTTP hook POST /claude/TOKEN" --> R[receiver container, port chosen by Gladys]
  X[Codex CLI / Gemini CLI] -- "curl POST /codex|gemini/TOKEN" --> R
  R -- "private link, summary only" --> I[gladys-coding-agents container]
  P[Gladys Plus webhook] -- "from anywhere" --> I
  I -- "REST /api/integration/v1/* + WebSocket: devices, states, scene events, widgets" --> G[(Gladys)]
  S[(/data/state.json)] -- "agents, sessions, day" --> I
```

From a permission asked to the lamp:

```mermaid
sequenceDiagram
  participant A as Claude Code
  participant R as Receiver
  participant I as Integration
  participant G as Gladys
  participant U as User
  A->>R: SessionStart, UserPromptSubmit (hooks)
  R->>I: session_start, turn_start
  I->>G: discovered device "Claude Code – laptop"
  U->>G: Discovery, add the device
  A->>R: PermissionRequest (Bash)
  R->>I: attention permission Bash
  I->>G: state Waiting for you = Yes, event needs_attention
  G->>G: scene: desk lamp orange
  U->>A: approves in the terminal
  A->>R: PostToolUse, then Stop
  I->>G: Waiting for you = No, event turn_finished (600 s)
```

### Transport and privacy

Local: the agents post to the receiver on the network of the house; nothing goes through the Internet, except with the Gladys Plus webhook (relayed by Gladys Plus). The receiver keeps the event kind, the session id, the tool name and the project folder name, and drops the rest before anything reaches Gladys.

## Devices and features

| Feature            | Category / type              | Unit    |
| ------------------ | ---------------------------- | ------- |
| Status             | `text` / `text`              | —       |
| Working            | `unknown` / `binary`         | —       |
| Waiting for you    | `unknown` / `binary`         | —       |
| Open sessions      | `counter-sensor` / `integer` | —       |
| Last task duration | `duration` / `integer`       | seconds |
| Tasks today        | `counter-sensor` / `integer` | —       |
| Working time today | `duration` / `integer`       | minutes |

Every feature is read-only. The device external id is `ext:<selector>:agent:<agent>-<computer>`.

## Scene triggers, actions and widgets

![Coding agents and Agents today widgets, generated illustration, not a screenshot](docs/assets/widgets.en.png)

- Triggers: **needs you** (permission or answer, with the tool), **task finished** (done, error, interrupted, with its duration), **session started**, **session ended**; filters by device, agent, reason or outcome; a ready-made `summary` text.
- Widgets: **Coding agents** (the most urgent first, for how long, "Clear sessions") and **Agents today** (tasks, working time, waits, minutes per hour).
- No scene action: approving a tool from a scene would run commands with nobody looking.

Examples: when Claude Code needs you → desk lamp orange; when a task of more than 5 minutes is finished → notification with `{{triggerEvent.data.summary}}`; when the last session closes → screen plug off.

## Requirements

- Gladys 5.3.0 or later (older instances cannot install the integration).
- Claude Code with HTTP hooks, Codex CLI (hooks or `notify`), Gemini CLI (hooks), or any tool able to post JSON; `curl` for Codex and Gemini.

## Installation

- **Store**: Integrations → AI Coding Agents → Install (the receiver container starts with it).
- **From the repository URL**: Integrations → add an integration from a repository, `https://github.com/William-De71/gladys-coding-agents`.
- **Developer mode**: run `node index.js` with the variables Gladys gives, and `node src/receiver-main.js` for the receiver.

## Configuration

| Field              | Type    | Use                                                          |
| ------------------ | ------- | ------------------------------------------------------------ |
| Token              | secret  | The secret in the hook URLs, 16 characters at least.         |
| Show project names | boolean | The project folder in the states, widgets and scenes (on).   |
| Language           | select  | Feature names and scene texts (automatic: widgets language). |

The configuration screen shows the address of the receiver (`http://<gladys>:<port>/`). The blocks to copy into each agent are in the [documentation](docs/en.md#claude-code).

## Usage

Set the token, add the hooks to your agents, use an agent once, then add its device from Discovery and create your scenes.

## Development

```bash
npm install
npm test                       # node --test; the receiver tests stay on 127.0.0.1
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
```

Locally, the SDK reads `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` and `GLADYS_INTEGRATION_SELECTOR`; the main program finds the receiver at `CODING_AGENTS_RECEIVER_HOST` (default `receiver`, the DNS alias of the sub-container) and `CODING_AGENTS_RECEIVER_PORT` (8791). `TZ` sets the day of the figures.

The tests cover the hooks of each agent, the tracker (sessions, waits, duplicated ends, silent sessions, the day in the timezone of Gladys), the real receiver and the real link on 127.0.0.1 (tokens, refusals, a 3 MB body, the buffer while the main container is away), the widgets (`validateWidgetContent`), the manifest, the four languages, the release script, and the whole integration against the fake Gladys of the SDK. `test/structure.test.js` freezes every key users store.

## Release process

![Release pipeline (illustration)](docs/assets/release-pipeline.svg)

Every merge on `main` runs the CI, then computes the version from the [Conventional Commits](https://www.conventionalcommits.org/) since the last tag: `feat` → minor, `fix` / `perf` → patch, `!` or `BREAKING CHANGE` → major (a minor below 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` alone publish nothing. The changelog section is generated, the tag pushed, the multi-architecture image built (the receiver sub-container follows the same image), then `main` receives the release commit, the GitHub Release is created and a last job checks the public image, the store validator and the topic.

- The pull request title becomes the squash commit, then the changelog line: write it in English, for the user (`pr-title.yml` checks it). Never edit `CHANGELOG.md` by hand.
- 1.0.0 is a decision: Actions → Release → Run workflow with `release-as: 1.0.0`. `dry-run` shows the version and the notes without publishing.
- **Protected branch**: rulesets require a pull request on `main` and lock the `v*` tags; only the maintainer and deploy keys get through. The release pushes with the deploy key of the `release` environment (secret `RELEASE_DEPLOY_KEY`, `main` only): a run from another branch never gets it. `build.yml` and `github-release.yml` do not start on a tag: the release calls them, or run them by hand (Actions → Run workflow, with `version` for the image) to finish a release.
- After the first release, make the `ghcr.io` package public (Package settings → Change visibility), or Gladys cannot pull it.

## Troubleshooting

See [docs/en.md](docs/en.md#troubleshooting). Report issues with the versions of Gladys, of the integration and of the agent, the result of "Test the receiver" and the logs of the integration, never the token.

## Contributing

Issues and pull requests are welcome. Run `npm run format:check && npm run lint && npm test` before opening a pull request, and keep every external id and stored key unchanged (see [CLAUDE.md](CLAUDE.md)).

## Security

See [SECURITY.md](SECURITY.md): report vulnerabilities privately. The receiver accepts only requests carrying the token, answers `{}` and never forwards prompts nor code. Keep its port on your local network; from outside, use the Gladys Plus webhook (whose URL is a secret) or a VPN.

## Screenshots to come

The images above are illustrations, not screenshots. Real screenshots will go in `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (the address of the receiver and the token), `discovery.png` (an agent found), `device.png` (its features while it waits for you), `scene.png` (the lamp when an agent needs you).

## License

[Apache License 2.0](LICENSE) — see also [NOTICE](NOTICE). The receiver sub-container architecture is adapted from [guim31/gladys-geofency](https://github.com/guim31/gladys-geofency) (Apache-2.0). Claude Code, Codex and Gemini are trademarks of their owners, named here only to say which tools the integration works with. Thanks to the Gladys documentation and SDK.
