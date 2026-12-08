# Gladys AI Coding Agents

[English](README.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · **Español**

[![Licencia: Apache-2.0](https://img.shields.io/badge/licencia-Apache--2.0-blue.svg)](LICENSE)
[![Última versión](https://img.shields.io/github/v/release/William-De71/gladys-coding-agents?sort=semver)](https://github.com/William-De71/gladys-coding-agents/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-coding-agents/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-coding-agents/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![AI Coding Agents para Gladys Assistant](cover.jpg)

Integración externa de [Gladys Assistant](https://gladysassistant.com) para los **agentes de código de IA**: **Claude Code**, **Codex CLI**, **Gemini CLI** y cualquier otra herramienta. Su casa sabe cuándo un agente trabaja, cuándo espera su permiso y cuándo ha terminado: una lámpara se pone naranja, su móvil suena, las luces del despacho se apagan al final del día.

Documentación de usuario: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

No afiliada a Anthropic, OpenAI ni Google. Escrita según la documentación oficial de los hooks de cada agente; probada de extremo a extremo con un Claude Code 2.1.337 real (hooks HTTP) y con los contenidos de Codex y Gemini CLI tal como están documentados.

## Funciones

- **Desde los hooks de los agentes**: Claude Code envía él mismo sus eventos (hooks HTTP); Codex CLI y Gemini CLI ejecutan `curl`; cualquier script puede usar un formato genérico.
- **Un receptor de hooks en su red**: un segundo contenedor pequeño de la integración escucha en un puerto del ordenador de Gladys; con Gladys Plus, un webhook funciona desde cualquier lugar.
- **Un dispositivo Gladys por agente y ordenador**: estado, trabajando, le espera, sesiones abiertas, duración de la última tarea, tareas y tiempo de trabajo del día.
- **Privada desde el diseño**: solo el evento, la sesión, el nombre de la herramienta y el nombre de la carpeta del proyecto llegan a Gladys; nunca prompts, respuestas, código ni comandos.
- **4 disparadores de escena** y **2 widgets** (abajo), un botón **Probar el receptor**.
- Gladys nunca responde a un agente: ninguna acción de escena puede autorizar una herramienta.
- Ninguna dependencia de ejecución salvo el SDK de Gladys. Cuatro idiomas en todas partes: inglés, francés, alemán, español.

## Cómo funciona

![Arquitectura: los agentes envían sus hooks al contenedor receptor, que guarda un resumen y lo retransmite al contenedor de la integración por un enlace privado; la integración publica dispositivos, estados y eventos de escena en Gladys (ilustración)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  C[Claude Code] -- "hook HTTP POST /claude/TOKEN" --> R[contenedor receptor, puerto elegido por Gladys]
  X[Codex CLI / Gemini CLI] -- "curl POST /codex|gemini/TOKEN" --> R
  R -- "enlace privado, solo el resumen" --> I[contenedor gladys-coding-agents]
  P[webhook de Gladys Plus] -- "desde cualquier lugar" --> I
  I -- "REST /api/integration/v1/* + WebSocket: dispositivos, estados, eventos, widgets" --> G[(Gladys)]
  S[(/data/state.json)] -- "agentes, sesiones, día" --> I
```

De un permiso pedido a la lámpara:

```mermaid
sequenceDiagram
  participant A as Claude Code
  participant R as Receptor
  participant I as Integración
  participant G as Gladys
  participant U as Usuario
  A->>R: SessionStart, UserPromptSubmit (hooks)
  R->>I: session_start, turn_start
  I->>G: dispositivo descubierto «Claude Code – laptop»
  U->>G: Descubrimiento, añadir el dispositivo
  A->>R: PermissionRequest (Bash)
  R->>I: attention permission Bash
  I->>G: estado Le espera = Sí, evento needs_attention
  G->>G: escena: lámpara del escritorio naranja
  U->>A: aprueba en el terminal
  A->>R: PostToolUse, luego Stop
  I->>G: Le espera = No, evento turn_finished (600 s)
```

### Transporte y privacidad

Local: los agentes envían al receptor en la red de la casa; nada pasa por Internet, salvo con el webhook de Gladys Plus (retransmitido por Gladys Plus). El receptor guarda el tipo de evento, el identificador de sesión, el nombre de la herramienta y el nombre de la carpeta del proyecto, y descarta el resto antes de que algo llegue a Gladys.

## Dispositivos y funciones

| Función                     | Categoría / tipo             | Unidad   |
| --------------------------- | ---------------------------- | -------- |
| Estado                      | `text` / `text`              | —        |
| Trabajando                  | `unknown` / `binary`         | —        |
| Le espera                   | `unknown` / `binary`         | —        |
| Sesiones abiertas           | `counter-sensor` / `integer` | —        |
| Duración de la última tarea | `duration` / `integer`       | segundos |
| Tareas de hoy               | `counter-sensor` / `integer` | —        |
| Tiempo de trabajo de hoy    | `duration` / `integer`       | minutos  |

Todas las funciones son de solo lectura. El identificador externo del dispositivo es `ext:<selector>:agent:<agente>-<ordenador>`.

## Disparadores, acciones de escena y widgets

![Widgets Agentes de código y Agentes hoy, ilustración generada, no una captura de pantalla](docs/assets/widgets.es.png)

- Disparadores: **le necesita** (permiso o respuesta, con la herramienta), **tarea terminada** (terminada, error, interrumpida, con su duración), **sesión iniciada**, **sesión cerrada**; filtros por dispositivo, agente, motivo o resultado; un texto `summary` listo.
- Widgets: **Agentes de código** (el más urgente primero, desde cuándo, «Vaciar sesiones») y **Agentes hoy** (tareas, tiempo de trabajo, esperas, minutos por hora).
- Ninguna acción de escena: autorizar una herramienta desde una escena ejecutaría comandos sin nadie mirando.

Ejemplos: cuando Claude Code le necesita → lámpara del escritorio naranja; cuando termina una tarea de más de 5 minutos → notificación con `{{triggerEvent.data.summary}}`; cuando se cierra la última sesión → enchufe de la pantalla apagado.

## Requisitos

- Gladys 5.3.0 o posterior (las instancias más antiguas no pueden instalar la integración).
- Claude Code con hooks HTTP, Codex CLI (hooks o `notify`), Gemini CLI (hooks), o cualquier herramienta capaz de enviar JSON; `curl` para Codex y Gemini.

## Instalación

- **Store**: Integraciones → AI Coding Agents → Instalar (el contenedor receptor arranca con ella).
- **Desde la URL del repositorio**: Integraciones → añadir una integración desde un repositorio, `https://github.com/William-De71/gladys-coding-agents`.
- **Modo desarrollador**: ejecute `node index.js` con las variables que da Gladys, y `node src/receiver-main.js` para el receptor.

## Configuración

| Campo                           | Tipo    | Uso                                                               |
| ------------------------------- | ------- | ----------------------------------------------------------------- |
| Token                           | secret  | El secreto de las URL de los hooks, 16 caracteres como mínimo.    |
| Mostrar los nombres de proyecto | boolean | La carpeta del proyecto en estados, widgets y escenas (activado). |
| Idioma de los textos            | select  | Nombres de las funciones y textos de escenas (automático).        |

La pantalla de configuración muestra la dirección del receptor (`http://<gladys>:<puerto>/`). Los bloques que copiar en cada agente están en la [documentación](docs/es.md#claude-code).

## Uso

Elija el token, añada los hooks a sus agentes, use un agente una vez, luego añada su dispositivo desde Descubrimiento y cree sus escenas.

## Desarrollo

```bash
npm install
npm test                       # node --test; las pruebas del receptor se quedan en 127.0.0.1
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg desde docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
```

En local, el SDK lee `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` y `GLADYS_INTEGRATION_SELECTOR`; el programa principal encuentra el receptor en `CODING_AGENTS_RECEIVER_HOST` (por defecto `receiver`, el alias DNS del subcontenedor) y `CODING_AGENTS_RECEIVER_PORT` (8791). `TZ` fija el día de las cifras.

Las pruebas cubren los hooks de cada agente, el seguimiento (sesiones, esperas, finales duplicados, sesiones en silencio, el día en la zona horaria de Gladys), el receptor y el enlace reales en 127.0.0.1 (tokens, rechazos, un cuerpo de 3 MB, la memoria intermedia cuando falta el contenedor principal), los widgets (`validateWidgetContent`), el manifiesto, los cuatro idiomas, el script de release y toda la integración frente al Gladys falso del SDK. `test/structure.test.js` congela todas las claves que guardan los usuarios.

## Proceso de release

![Pipeline de release (ilustración)](docs/assets/release-pipeline.svg)

Cada fusión en `main` lanza la CI y luego calcula la versión a partir de los [Conventional Commits](https://www.conventionalcommits.org/) desde la última etiqueta: `feat` → menor, `fix` / `perf` → parche, `!` o `BREAKING CHANGE` → mayor (una menor antes de 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` solos no publican nada. Se genera la sección del changelog, se empuja la etiqueta, se construye la imagen multiarquitectura (el subcontenedor receptor sigue la misma imagen), luego `main` recibe el commit de release, se crea la GitHub Release y un último job comprueba la imagen pública, el validador del store y el topic.

- El título de la pull request se convierte en el commit squash y luego en la línea del changelog: escríbalo en inglés, para el usuario (`pr-title.yml` lo comprueba). Nunca edite `CHANGELOG.md` a mano.
- 1.0.0 es una decisión: Actions → Release → Run workflow con `release-as: 1.0.0`. `dry-run` muestra la versión y las notas sin publicar.
- **Rama protegida**: los rulesets exigen una pull request en `main` y bloquean las etiquetas `v*`; solo pasan el mantenedor y las deploy keys. La release empuja con la deploy key del entorno `release` (secreto `RELEASE_DEPLOY_KEY`, solo `main`): una ejecución desde otra rama nunca la obtiene. `build.yml` y `github-release.yml` no arrancan con una etiqueta: la release los llama, o ejecútelos a mano (Actions → Run workflow, con `version` para la imagen) para terminar una release.
- Tras la primera release, haga público el paquete `ghcr.io` (Package settings → Change visibility), o Gladys no podrá descargarlo.

## Solución de problemas

Vea [docs/es.md](docs/es.md#solución-de-problemas). Informe de problemas con las versiones de Gladys, de la integración y del agente, el resultado de «Probar el receptor» y los registros de la integración, nunca el token.

## Contribuir

Issues y pull requests son bienvenidas. Ejecute `npm run format:check && npm run lint && npm test` antes de abrir una pull request, y mantenga sin cambios todos los identificadores externos y claves guardadas (vea [CLAUDE.md](CLAUDE.md)).

## Seguridad

Vea [SECURITY.md](SECURITY.md): informe de vulnerabilidades en privado. El receptor solo acepta peticiones con el token, responde `{}` y nunca retransmite prompts ni código. Mantenga su puerto en su red local; desde fuera, use el webhook de Gladys Plus (cuya URL es un secreto) o una VPN.

## Capturas por venir

Las imágenes de arriba son ilustraciones, no capturas de pantalla. Las capturas reales irán en `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (la dirección del receptor y el token), `discovery.png` (un agente encontrado), `device.png` (sus funciones mientras le espera), `scene.png` (la lámpara cuando un agente le necesita).

## Licencia

[Licencia Apache 2.0](LICENSE) — vea también [NOTICE](NOTICE). La arquitectura del subcontenedor receptor está adaptada de [guim31/gladys-geofency](https://github.com/guim31/gladys-geofency) (Apache-2.0). Claude Code, Codex y Gemini son marcas de sus propietarios, citadas aquí solo para decir con qué herramientas funciona la integración. Gracias a la documentación y al SDK de Gladys.
