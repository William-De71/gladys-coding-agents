# Gladys AI Coding Agents

[English](README.md) · [Français](README.fr.md) · **Deutsch** · [Español](README.es.md)

[![Lizenz: Apache-2.0](https://img.shields.io/badge/Lizenz-Apache--2.0-blue.svg)](LICENSE)
[![Neueste Version](https://img.shields.io/github/v/release/William-De71/gladys-coding-agents?sort=semver)](https://github.com/William-De71/gladys-coding-agents/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-coding-agents/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-coding-agents/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![AI Coding Agents für Gladys Assistant](cover.jpg)

Externe Integration für [Gladys Assistant](https://gladysassistant.com) für **KI-Coding-Agenten**: **Claude Code**, **Codex CLI**, **Gemini CLI** und jedes andere Werkzeug. Ihr Zuhause weiß, wann ein Agent arbeitet, wann er auf Ihre Freigabe wartet und wann er fertig ist: Eine Lampe wird orange, Ihr Handy klingelt, die Bürolichter gehen am Ende des Tages aus.

Benutzerdokumentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Nicht mit Anthropic, OpenAI oder Google verbunden. Geschrieben nach der offiziellen Hook-Dokumentation jedes Agenten; durchgängig getestet mit einem echten Claude Code 2.1.337 (HTTP-Hooks) und mit den dokumentierten Nutzdaten von Codex und Gemini CLI.

## Funktionen

- **Aus den Hooks der Agenten**: Claude Code sendet seine Ereignisse selbst (HTTP-Hooks); Codex CLI und Gemini CLI führen `curl` aus; jedes Skript kann ein generisches Format nutzen.
- **Ein Hook-Empfänger in Ihrem Netz**: Ein zweiter, kleiner Container der Integration lauscht auf einem Port des Gladys-Rechners; mit Gladys Plus funktioniert ein Webhook von überall.
- **Ein Gladys-Gerät pro Agent und Computer**: Status, arbeitet, wartet auf Sie, offene Sitzungen, Dauer der letzten Aufgabe, Aufgaben und Arbeitszeit des Tages.
- **Datenschutz von Anfang an**: Nur das Ereignis, die Sitzung, der Name des Werkzeugs und der Name des Projektordners erreichen Gladys; nie Prompts, Antworten, Code oder Befehle.
- **4 Szenen-Auslöser** und **2 Dashboard-Widgets** (unten), ein Knopf **Empfänger testen**.
- Gladys antwortet nie einem Agenten: Keine Szenenaktion kann ein Werkzeug freigeben.
- Keine Laufzeitabhängigkeit außer dem Gladys-SDK. Überall vier Sprachen: Englisch, Französisch, Deutsch, Spanisch.

## So funktioniert es

![Architektur: Die Agenten senden ihre Hooks an den Empfänger-Container, der eine Zusammenfassung behält und über eine private Verbindung an den Container der Integration weitergibt; die Integration veröffentlicht Geräte, Zustände und Szenenereignisse an Gladys (Illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  C[Claude Code] -- "HTTP-Hook POST /claude/TOKEN" --> R[Empfänger-Container, Port von Gladys gewählt]
  X[Codex CLI / Gemini CLI] -- "curl POST /codex|gemini/TOKEN" --> R
  R -- "private Verbindung, nur Zusammenfassung" --> I[Container gladys-coding-agents]
  P[Gladys-Plus-Webhook] -- "von überall" --> I
  I -- "REST /api/integration/v1/* + WebSocket: Geräte, Zustände, Ereignisse, Widgets" --> G[(Gladys)]
  S[(/data/state.json)] -- "Agenten, Sitzungen, Tag" --> I
```

Von einer angefragten Freigabe zur Lampe:

```mermaid
sequenceDiagram
  participant A as Claude Code
  participant R as Empfänger
  participant I as Integration
  participant G as Gladys
  participant U as Benutzer
  A->>R: SessionStart, UserPromptSubmit (Hooks)
  R->>I: session_start, turn_start
  I->>G: erkanntes Gerät „Claude Code – laptop“
  U->>G: Erkennung, Gerät hinzufügen
  A->>R: PermissionRequest (Bash)
  R->>I: attention permission Bash
  I->>G: Zustand Wartet auf Sie = Ja, Ereignis needs_attention
  G->>G: Szene: Schreibtischlampe orange
  U->>A: gibt im Terminal frei
  A->>R: PostToolUse, dann Stop
  I->>G: Wartet auf Sie = Nein, Ereignis turn_finished (600 s)
```

### Transport und Datenschutz

Lokal: Die Agenten senden an den Empfänger im Netz des Hauses; nichts geht über das Internet, außer mit dem Gladys-Plus-Webhook (von Gladys Plus weitergeleitet). Der Empfänger behält die Art des Ereignisses, die Sitzungs-ID, den Namen des Werkzeugs und den Namen des Projektordners und verwirft den Rest, bevor etwas Gladys erreicht.

## Geräte und Funktionen

| Funktion                  | Kategorie / Typ              | Einheit  |
| ------------------------- | ---------------------------- | -------- |
| Status                    | `text` / `text`              | —        |
| Arbeitet                  | `unknown` / `binary`         | —        |
| Wartet auf Sie            | `unknown` / `binary`         | —        |
| Offene Sitzungen          | `counter-sensor` / `integer` | —        |
| Dauer der letzten Aufgabe | `duration` / `integer`       | Sekunden |
| Aufgaben heute            | `counter-sensor` / `integer` | —        |
| Arbeitszeit heute         | `duration` / `integer`       | Minuten  |

Alle Funktionen sind schreibgeschützt. Die externe ID des Geräts ist `ext:<selector>:agent:<agent>-<computer>`.

## Szenen-Auslöser, Aktionen und Widgets

![Widgets Coding-Agenten und Agenten heute, generierte Illustration, kein Screenshot](docs/assets/widgets.de.png)

- Auslöser: **braucht Sie** (Freigabe oder Antwort, mit dem Werkzeug), **Aufgabe beendet** (fertig, Fehler, unterbrochen, mit Dauer), **Sitzung gestartet**, **Sitzung beendet**; Filter nach Gerät, Agent, Grund oder Ergebnis; ein fertiger Text `summary`.
- Widgets: **Coding-Agenten** (der dringendste zuerst, seit wann, „Sitzungen leeren“) und **Agenten heute** (Aufgaben, Arbeitszeit, Wartezeiten, Minuten pro Stunde).
- Keine Szenenaktion: Ein Werkzeug aus einer Szene freizugeben würde Befehle ausführen, ohne dass jemand hinschaut.

Beispiele: Wenn Claude Code Sie braucht → Schreibtischlampe orange; wenn eine Aufgabe von mehr als 5 Minuten beendet ist → Benachrichtigung mit `{{triggerEvent.data.summary}}`; wenn die letzte Sitzung endet → Steckdose des Bildschirms aus.

## Voraussetzungen

- Gladys 5.3.0 oder neuer (ältere Instanzen können die Integration nicht installieren).
- Claude Code mit HTTP-Hooks, Codex CLI (Hooks oder `notify`), Gemini CLI (Hooks) oder jedes Werkzeug, das JSON senden kann; `curl` für Codex und Gemini.

## Installation

- **Store**: Integrationen → AI Coding Agents → Installieren (der Empfänger-Container startet mit).
- **Über die URL des Repositorys**: Integrationen → Integration aus einem Repository hinzufügen, `https://github.com/William-De71/gladys-coding-agents`.
- **Entwicklermodus**: `node index.js` mit den Variablen von Gladys starten und `node src/receiver-main.js` für den Empfänger.

## Konfiguration

| Feld                  | Typ     | Verwendung                                               |
| --------------------- | ------- | -------------------------------------------------------- |
| Token                 | secret  | Das Geheimnis in den Hook-URLs, mindestens 16 Zeichen.   |
| Projektnamen anzeigen | boolean | Der Projektordner in Zuständen, Widgets und Szenen (an). |
| Sprache der Texte     | select  | Namen der Funktionen und Szenentexte (automatisch).      |

Der Konfigurationsbildschirm zeigt die Adresse des Empfängers (`http://<gladys>:<port>/`). Die Blöcke zum Kopieren in jeden Agenten stehen in der [Dokumentation](docs/de.md#claude-code).

## Verwendung

Token festlegen, die Hooks Ihren Agenten hinzufügen, einen Agenten einmal nutzen, dann sein Gerät aus der Erkennung hinzufügen und Ihre Szenen anlegen.

## Entwicklung

```bash
npm install
npm test                       # node --test; die Empfänger-Tests bleiben auf 127.0.0.1
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg aus docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
```

Lokal liest das SDK `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` und `GLADYS_INTEGRATION_SELECTOR`; das Hauptprogramm findet den Empfänger unter `CODING_AGENTS_RECEIVER_HOST` (Standard `receiver`, der DNS-Alias des Subcontainers) und `CODING_AGENTS_RECEIVER_PORT` (8791). `TZ` legt den Tag der Zahlen fest.

Die Tests decken die Hooks jedes Agenten ab, das Tracking (Sitzungen, Wartezeiten, doppelte Enden, stille Sitzungen, der Tag in der Zeitzone von Gladys), den echten Empfänger und die echte Verbindung auf 127.0.0.1 (Tokens, Ablehnungen, ein Body von 3 MB, der Puffer, wenn der Hauptcontainer fehlt), die Widgets (`validateWidgetContent`), das Manifest, die vier Sprachen, das Release-Skript und die ganze Integration gegen das Fake-Gladys des SDK. `test/structure.test.js` friert alle Schlüssel ein, die Benutzer speichern.

## Release-Prozess

![Release-Pipeline (Illustration)](docs/assets/release-pipeline.svg)

Jeder Merge auf `main` startet die CI und berechnet dann die Version aus den [Conventional Commits](https://www.conventionalcommits.org/) seit dem letzten Tag: `feat` → Minor, `fix` / `perf` → Patch, `!` oder `BREAKING CHANGE` → Major (ein Minor vor 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` allein veröffentlichen nichts. Der Changelog-Abschnitt wird erzeugt, das Tag gepusht, das Multi-Architektur-Image gebaut (der Empfänger-Subcontainer folgt demselben Image), dann erhält `main` den Release-Commit, das GitHub-Release wird erstellt und ein letzter Job prüft das öffentliche Image, den Store-Validator und das Topic.

- Der Titel des Pull Requests wird zum Squash-Commit und dann zur Changelog-Zeile: Schreiben Sie ihn auf Englisch, für den Benutzer (`pr-title.yml` prüft ihn). Bearbeiten Sie `CHANGELOG.md` nie von Hand.
- 1.0.0 ist eine Entscheidung: Actions → Release → Run workflow mit `release-as: 1.0.0`. `dry-run` zeigt Version und Notizen, ohne zu veröffentlichen.
- **Geschützter Branch**: Rulesets verlangen einen Pull Request auf `main` und sperren die Tags `v*`; nur der Maintainer und Deploy Keys kommen durch. Das Release pusht mit dem Deploy Key der Umgebung `release` (Secret `RELEASE_DEPLOY_KEY`, nur `main`): Ein Lauf von einem anderen Branch erhält ihn nie. `build.yml` und `github-release.yml` starten nicht bei einem Tag: Das Release ruft sie auf, oder starten Sie sie von Hand (Actions → Run workflow, mit `version` für das Image), um ein Release abzuschließen.
- Machen Sie nach dem ersten Release das Paket `ghcr.io` öffentlich (Package settings → Change visibility), sonst kann Gladys es nicht laden.

## Fehlerbehebung

Siehe [docs/de.md](docs/de.md#fehlerbehebung). Melden Sie Probleme mit den Versionen von Gladys, der Integration und des Agenten, dem Ergebnis von „Empfänger testen“ und den Logs der Integration, nie mit dem Token.

## Mitwirken

Issues und Pull Requests sind willkommen. Führen Sie `npm run format:check && npm run lint && npm test` aus, bevor Sie einen Pull Request öffnen, und lassen Sie alle externen IDs und gespeicherten Schlüssel unverändert (siehe [CLAUDE.md](CLAUDE.md)).

## Sicherheit

Siehe [SECURITY.md](SECURITY.md): Melden Sie Schwachstellen vertraulich. Der Empfänger nimmt nur Anfragen mit dem Token an, antwortet `{}` und leitet nie Prompts oder Code weiter. Lassen Sie seinen Port in Ihrem lokalen Netz; von außen nutzen Sie den Gladys-Plus-Webhook (dessen URL ein Geheimnis ist) oder ein VPN.

## Kommende Screenshots

Die Bilder oben sind Illustrationen, keine Screenshots. Echte Screenshots kommen nach `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (die Adresse des Empfängers und das Token), `discovery.png` (ein gefundener Agent), `device.png` (seine Funktionen, während er auf Sie wartet), `scene.png` (die Lampe, wenn ein Agent Sie braucht).

## Lizenz

[Apache License 2.0](LICENSE) — siehe auch [NOTICE](NOTICE). Die Architektur des Empfänger-Subcontainers ist an [guim31/gladys-geofency](https://github.com/guim31/gladys-geofency) (Apache-2.0) angelehnt. Claude Code, Codex und Gemini sind Marken ihrer Inhaber und werden hier nur genannt, um zu sagen, mit welchen Werkzeugen die Integration funktioniert. Danke an die Dokumentation und das SDK von Gladys.
