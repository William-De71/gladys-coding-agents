# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions
follow [Semantic Versioning](https://semver.org/). This file is generated at
each release from the Conventional Commits: do not edit it by hand.

## [0.1.0] - 2026-12-08

### Added

- AI coding agents in Gladys from their hooks: Claude Code (HTTP hooks), Codex CLI (hooks or `notify`), Gemini CLI (hooks) and any other tool through a generic JSON format. A receiver sub-container takes the hooks on the local network (`http://<gladys>:<port>/<agent>/<token>`), the Gladys Plus webhook from anywhere; only the event, the session and the project folder name are kept.
- One device per agent and computer: status, working, waiting for you, open sessions, last task duration, tasks and working time of the day.
- Scene triggers: an agent needs you (permission or answer), a task finished (done, error, interrupted, with its duration), a session started, a session ended.
- Dashboard widgets: the coding agents (who works, who waits for you and for how long, clear the sessions left open) and the day (tasks, working time, waits, working minutes per hour).
- A "Test the receiver" button, texts in English, French, German and Spanish.

[0.1.0]: https://github.com/William-De71/gladys-coding-agents/releases/tag/v0.1.0
