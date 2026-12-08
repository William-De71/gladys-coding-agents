# AI Coding Agents

## Presentación

Esta integración le dice a Gladys lo que hacen sus agentes de código de IA: **Claude Code**, **Codex CLI**, **Gemini CLI** o cualquier otra herramienta mediante un pequeño formato genérico. Cada agente llama a un _hook_ en cada paso (tarea iniciada, permiso pedido, tarea terminada); dirija esos hooks a Gladys y cada agente de cada ordenador se convierte en un dispositivo.

Para qué: una lámpara que parpadea cuando el agente espera su permiso, una notificación en el móvil cuando termina una tarea larga, la luz del escritorio que se apaga cuando todas las sesiones están cerradas, el tiempo de trabajo del día en el panel.

Gladys solo observa: nunca responde a un agente ni autoriza nada. Solo se guardan el tipo de evento, el identificador de sesión, el nombre de la herramienta y el nombre de la carpeta del proyecto: nunca sus prompts, las respuestas del agente, su código ni los comandos que ejecuta.

## Requisitos

- Gladys 5.3.0 o posterior.
- Un agente con hooks: Claude Code (hooks HTTP), Codex CLI (hooks o el antiguo ajuste `notify`), Gemini CLI (hooks). Codex y Gemini ejecutan un comando: `curl` debe estar instalado (lo está en Linux, macOS y Windows 10 o posterior).
- El ordenador del agente en la red de Gladys. Desde otro lugar: Gladys Plus (webhook) o una VPN.

## Configuración

1. Instale la integración. Arranca un segundo contenedor, el **receptor de hooks**, que escucha en un puerto del ordenador de Gladys elegido por Gladys: la pantalla de configuración muestra la dirección completa, `http://<gladys>:<puerto>/`.
2. Escriba un **token** de al menos 16 caracteres (un secreto de su elección) y guarde.
3. Añada los hooks a sus agentes (abajo), sustituyendo `GLADYS:PORT` por la dirección mostrada y `TOKEN` por su token. `machine=laptop` nombra el ordenador: un dispositivo por agente y ordenador.
4. Use el agente una vez, luego abra **Descubrimiento** y añada el dispositivo.

| Campo                           | Uso                                                                          |
| ------------------------------- | ---------------------------------------------------------------------------- |
| Token                           | El secreto de las URL de los hooks (16 caracteres como mínimo).              |
| Mostrar los nombres de proyecto | La carpeta donde trabaja el agente, en estados, widgets y escenas.           |
| Idioma de los textos            | Nombres de las funciones y textos de escenas. Automático: el de los widgets. |

«Probar el receptor» muestra si el receptor responde, su puerto, si Gladys Plus está vinculado y los agentes vistos.

### Claude Code

En `~/.claude/settings.json` (todos los proyectos) o `.claude/settings.json` (un proyecto), hooks HTTP: Claude Code envía él mismo su evento, nada que instalar.

```json
{
  "hooks": {
    "SessionStart": [
      {
        "hooks": [
          { "type": "http", "url": "http://GLADYS:PORT/claude/TOKEN?machine=laptop", "timeout": 5 }
        ]
      }
    ],
    "UserPromptSubmit": [
      {
        "hooks": [
          { "type": "http", "url": "http://GLADYS:PORT/claude/TOKEN?machine=laptop", "timeout": 5 }
        ]
      }
    ],
    "PermissionRequest": [
      {
        "hooks": [
          { "type": "http", "url": "http://GLADYS:PORT/claude/TOKEN?machine=laptop", "timeout": 5 }
        ]
      }
    ],
    "Notification": [
      {
        "hooks": [
          { "type": "http", "url": "http://GLADYS:PORT/claude/TOKEN?machine=laptop", "timeout": 5 }
        ]
      }
    ],
    "PostToolUse": [
      {
        "hooks": [
          { "type": "http", "url": "http://GLADYS:PORT/claude/TOKEN?machine=laptop", "timeout": 5 }
        ]
      }
    ],
    "Stop": [
      {
        "hooks": [
          { "type": "http", "url": "http://GLADYS:PORT/claude/TOKEN?machine=laptop", "timeout": 5 }
        ]
      }
    ],
    "SessionEnd": [
      {
        "hooks": [
          { "type": "http", "url": "http://GLADYS:PORT/claude/TOKEN?machine=laptop", "timeout": 5 }
        ]
      }
    ]
  }
}
```

`PostToolUse` le dice a Gladys que usted respondió (la herramienta se ejecutó): sin él, «Le espera» sigue encendido hasta el final de la tarea. Para no dejar el token en el archivo, ponga `http://GLADYS:PORT/claude?machine=laptop` como URL, `"headers": { "Authorization": "Bearer $GLADYS_AGENTS_TOKEN" }` y `"allowedEnvVars": ["GLADYS_AGENTS_TOKEN"]`.

### Codex CLI

Los hooks de Codex ejecutan un comando que recibe el evento por su entrada estándar. En `~/.codex/hooks.json`:

```json
{
  "hooks": {
    "SessionStart": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "curl -s -m 5 -H 'Content-Type: application/json' --data-binary @- 'http://GLADYS:PORT/codex/TOKEN?machine=laptop'",
            "timeout": 10
          }
        ]
      }
    ],
    "UserPromptSubmit": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "curl -s -m 5 -H 'Content-Type: application/json' --data-binary @- 'http://GLADYS:PORT/codex/TOKEN?machine=laptop'",
            "timeout": 10
          }
        ]
      }
    ],
    "PermissionRequest": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "curl -s -m 5 -H 'Content-Type: application/json' --data-binary @- 'http://GLADYS:PORT/codex/TOKEN?machine=laptop'",
            "timeout": 10
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "curl -s -m 5 -H 'Content-Type: application/json' --data-binary @- 'http://GLADYS:PORT/codex/TOKEN?machine=laptop'",
            "timeout": 10
          }
        ]
      }
    ],
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "curl -s -m 5 -H 'Content-Type: application/json' --data-binary @- 'http://GLADYS:PORT/codex/TOKEN?machine=laptop'",
            "timeout": 10
          }
        ]
      }
    ],
    "SessionEnd": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "curl -s -m 2 -H 'Content-Type: application/json' --data-binary @- 'http://GLADYS:PORT/codex/TOKEN?machine=laptop'",
            "timeout": 3
          }
        ]
      }
    ]
  }
}
```

El receptor siempre responde `{}`, que Codex acepta como salida de un hook. Codex le pide confiar en los hooks nuevos (`/hooks`). Solo el final de las tareas: basta el ajuste `notify` de `~/.codex/config.toml` (Codex añade el evento como último argumento, después de `-d`):

```toml
notify = ["curl", "-s", "-m", "5", "-H", "Content-Type: application/json", "http://GLADYS:PORT/codex/TOKEN?machine=laptop", "-d"]
```

### Gemini CLI

En `~/.gemini/settings.json` (el tiempo de espera va en milisegundos):

```json
{
  "hooks": {
    "SessionStart": [
      {
        "hooks": [
          {
            "name": "gladys",
            "type": "command",
            "command": "curl -s -m 5 -H 'Content-Type: application/json' --data-binary @- 'http://GLADYS:PORT/gemini/TOKEN?machine=laptop'",
            "timeout": 6000
          }
        ]
      }
    ],
    "BeforeAgent": [
      {
        "hooks": [
          {
            "name": "gladys",
            "type": "command",
            "command": "curl -s -m 5 -H 'Content-Type: application/json' --data-binary @- 'http://GLADYS:PORT/gemini/TOKEN?machine=laptop'",
            "timeout": 6000
          }
        ]
      }
    ],
    "Notification": [
      {
        "hooks": [
          {
            "name": "gladys",
            "type": "command",
            "command": "curl -s -m 5 -H 'Content-Type: application/json' --data-binary @- 'http://GLADYS:PORT/gemini/TOKEN?machine=laptop'",
            "timeout": 6000
          }
        ]
      }
    ],
    "AfterTool": [
      {
        "hooks": [
          {
            "name": "gladys",
            "type": "command",
            "command": "curl -s -m 5 -H 'Content-Type: application/json' --data-binary @- 'http://GLADYS:PORT/gemini/TOKEN?machine=laptop'",
            "timeout": 6000
          }
        ]
      }
    ],
    "AfterAgent": [
      {
        "hooks": [
          {
            "name": "gladys",
            "type": "command",
            "command": "curl -s -m 5 -H 'Content-Type: application/json' --data-binary @- 'http://GLADYS:PORT/gemini/TOKEN?machine=laptop'",
            "timeout": 6000
          }
        ]
      }
    ],
    "SessionEnd": [
      {
        "hooks": [
          {
            "name": "gladys",
            "type": "command",
            "command": "curl -s -m 5 -H 'Content-Type: application/json' --data-binary @- 'http://GLADYS:PORT/gemini/TOKEN?machine=laptop'",
            "timeout": 6000
          }
        ]
      }
    ]
  }
}
```

### Otras herramientas

Cualquier script, tarea de CI o agente puede enviar `{"event": "…"}` a `/generic/TOKEN`, con `session`, `project` y `tool` opcionales:

```bash
curl -s -H 'Content-Type: application/json' -d '{"event": "working", "session": "build-42", "project": "site"}' 'http://GLADYS:PORT/generic/TOKEN?machine=ci'
```

| `event`      | Significado                                |
| ------------ | ------------------------------------------ |
| `start`      | Se abre una sesión.                        |
| `working`    | Empieza una tarea.                         |
| `permission` | La herramienta espera un permiso (`tool`). |
| `waiting`    | La herramienta espera una respuesta.       |
| `done`       | La tarea ha terminado.                     |
| `failed`     | La tarea se detuvo por un error.           |
| `end`        | La sesión se cierra.                       |

### Fuera de casa

La dirección del receptor solo funciona en la red de la casa. Con Gladys Plus, la parte inferior de la pantalla de configuración muestra la URL del webhook «Hooks de los agentes de código, desde cualquier lugar»: úsela en su lugar, seguida de `?agent=claude&machine=laptop` (`codex`, `gemini`, `generic`), sin token: esa URL es el secreto, guárdela para usted.

## Uso

### Dispositivos

Un dispositivo por agente y ordenador («Claude Code – laptop»):

| Función                     | Valor                                                         |
| --------------------------- | ------------------------------------------------------------- |
| Estado                      | Trabajando, Espera su permiso: Bash, En espera… y el proyecto |
| Trabajando                  | Sí mientras hay una tarea                                     |
| Le espera                   | Sí mientras el agente espera un permiso o una respuesta       |
| Sesiones abiertas           | Sesiones abiertas y aún no cerradas                           |
| Duración de la última tarea | En segundos                                                   |
| Tareas de hoy               | Tareas terminadas desde medianoche                            |
| Tiempo de trabajo de hoy    | En minutos                                                    |

Una sesión en silencio desde hace 3 horas (un terminal cerrado de golpe) se olvida.

### Widgets del panel

![Widgets Agentes de código y Agentes hoy, ilustración generada, no una captura de pantalla](https://raw.githubusercontent.com/William-De71/gladys-coding-agents/main/docs/assets/widgets.es.png)

- **Agentes de código**: cada agente, el más urgente primero: qué espera, el proyecto, desde cuándo. «Vaciar sesiones» vacía las sesiones que quedaron abiertas.
- **Agentes hoy**: tareas, tiempo de trabajo, esperas, espera media y los minutos de trabajo por hora, para todos los agentes o el elegido.

### Escenas

Disparadores (filtro por dispositivo, agente y motivo o resultado):

- **Agente de código: le necesita**: un permiso (con la herramienta) o una respuesta. Variables: agente, ordenador, proyecto, motivo, herramienta, resumen.
- **Agente de código: tarea terminada**: terminada, error o interrumpida, con su duración en segundos.
- **Agente de código: sesión iniciada** y **sesión cerrada**.

Ejemplos:

- Cuando Claude Code le necesita → la lámpara del escritorio se pone naranja y vuelve al blanco cuando «Le espera» vuelve a No.
- Cuando una tarea termina y duró más de 5 minutos (condición sobre la función «Duración de la última tarea») → enviar `{{triggerEvent.data.summary}}` a su móvil.
- Cuando se cierra la última sesión del día → apagar el enchufe de la pantalla.

### Transporte y privacidad

Local: los agentes envían al receptor en su red, nada pasa por Internet (salvo con el webhook de Gladys Plus, retransmitido por Gladys Plus). El receptor descarta todo salvo el tipo de evento, el identificador de sesión, el nombre de la herramienta y el nombre de la carpeta del proyecto antes de que algo llegue a Gladys; desactive «Mostrar los nombres de proyecto» para ocultar también los proyectos.

## Solución de problemas

- **Ningún dispositivo en Descubrimiento**: pulse «Probar el receptor». Luego envíe una prueba desde el ordenador del agente: `curl -s -d '{"event":"start"}' 'http://GLADYS:PORT/generic/TOKEN'` debe mostrar `{}`. 401: token incorrecto. 503: el token aún no está guardado (16 caracteres como mínimo). Nada: un cortafuegos entre el ordenador y Gladys, o el puerto equivocado.
- **«Le espera» sigue encendido**: añada el hook `PostToolUse` (Claude Code, Codex) o `AfterTool` (Gemini). El botón «Vaciar sesiones» del widget vacía las sesiones.
- **Claude Code muestra un error de hook**: el receptor no respondió a tiempo; compruebe la dirección. Un hook rechazado nunca bloquea al agente.
- **Sin nombre de proyecto**: «Mostrar los nombres de proyecto» está desactivado, o el agente no envía carpeta de trabajo.
