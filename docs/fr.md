# AI Coding Agents

## Présentation

Cette intégration dit à Gladys ce que font vos agents de code IA : **Claude Code**, **Codex CLI**, **Gemini CLI**, ou tout autre outil grâce à un petit format générique. Chaque agent appelle un _hook_ à chaque étape (tâche lancée, accord demandé, tâche terminée) ; dirigez ces hooks vers Gladys et chaque agent de chaque ordinateur devient un appareil.

Pour quoi faire : une lampe qui clignote quand l’agent attend votre accord, une notification sur votre téléphone quand une longue tâche est finie, la lampe du bureau qui s’éteint quand toutes les sessions sont fermées, le temps de travail du jour sur le tableau de bord.

Gladys ne fait qu’observer : elle ne répond jamais à un agent et n’autorise rien. Seuls le type d’événement, l’identifiant de session, le nom de l’outil et le nom du dossier du projet sont gardés : jamais vos prompts, les réponses de l’agent, votre code ni les commandes qu’il lance.

## Prérequis

- Gladys 5.3.0 ou plus récent.
- Un agent avec des hooks : Claude Code (hooks HTTP), Codex CLI (hooks, ou l’ancien réglage `notify`), Gemini CLI (hooks). Codex et Gemini lancent une commande : `curl` doit être installé (il l’est sous Linux, macOS et Windows 10 ou plus récent).
- L’ordinateur de l’agent sur le réseau de Gladys. D’ailleurs : Gladys Plus (webhook) ou un VPN.

## Configuration

1. Installez l’intégration. Elle démarre un second conteneur, le **récepteur des hooks**, qui écoute sur un port de l’ordinateur de Gladys choisi par Gladys : l’écran de configuration affiche l’adresse complète, `http://<gladys>:<port>/`.
2. Saisissez un **jeton** d’au moins 16 caractères (un secret de votre choix) et enregistrez.
3. Ajoutez les hooks à vos agents (ci-dessous), en remplaçant `GLADYS:PORT` par l’adresse affichée et `TOKEN` par votre jeton. `machine=laptop` nomme l’ordinateur : un appareil par agent et par ordinateur.
4. Utilisez l’agent une fois, puis ouvrez **Découverte** et ajoutez l’appareil.

| Champ                       | Usage                                                                           |
| --------------------------- | ------------------------------------------------------------------------------- |
| Jeton                       | Le secret des URL des hooks (16 caractères au moins).                           |
| Afficher les noms de projet | Le dossier où travaille l’agent, dans les états, widgets et scènes.             |
| Langue des textes           | Noms des fonctionnalités et textes des scènes. Automatique : celle des widgets. |

« Tester le récepteur » indique si le récepteur répond, son port, si Gladys Plus est lié et les agents vus.

### Claude Code

Dans `~/.claude/settings.json` (tous les projets) ou `.claude/settings.json` (un projet), des hooks HTTP : Claude Code envoie lui-même son événement, rien à installer.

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

`PostToolUse` dit à Gladys que vous avez répondu (l’outil a tourné) : sans lui, « Vous attend » reste allumé jusqu’à la fin de la tâche. Pour garder le jeton hors du fichier, mettez `http://GLADYS:PORT/claude?machine=laptop` comme URL, `"headers": { "Authorization": "Bearer $GLADYS_AGENTS_TOKEN" }` et `"allowedEnvVars": ["GLADYS_AGENTS_TOKEN"]`.

### Codex CLI

Les hooks de Codex lancent une commande qui reçoit l’événement sur son entrée standard. Dans `~/.codex/hooks.json` :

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

Le récepteur répond toujours `{}`, que Codex accepte comme sortie d’un hook. Codex vous demande d’approuver les nouveaux hooks (`/hooks`). Seulement la fin des tâches : le réglage `notify` de `~/.codex/config.toml` suffit (Codex ajoute l’événement en dernier argument, après `-d`) :

```toml
notify = ["curl", "-s", "-m", "5", "-H", "Content-Type: application/json", "http://GLADYS:PORT/codex/TOKEN?machine=laptop", "-d"]
```

### Gemini CLI

Dans `~/.gemini/settings.json` (le délai est en millisecondes) :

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

### Autres outils

Tout script, tâche de CI ou agent peut envoyer `{"event": "…"}` à `/generic/TOKEN`, avec en option `session`, `project` et `tool` :

```bash
curl -s -H 'Content-Type: application/json' -d '{"event": "working", "session": "build-42", "project": "site"}' 'http://GLADYS:PORT/generic/TOKEN?machine=ci'
```

| `event`      | Sens                                   |
| ------------ | -------------------------------------- |
| `start`      | Une session s’ouvre.                   |
| `working`    | Une tâche commence.                    |
| `permission` | L’outil attend un accord (`tool`).     |
| `waiting`    | L’outil attend une réponse.            |
| `done`       | La tâche est terminée.                 |
| `failed`     | La tâche s’est arrêtée sur une erreur. |
| `end`        | La session se ferme.                   |

### Hors de la maison

L’adresse du récepteur ne marche que sur le réseau de la maison. Avec Gladys Plus, le bas de l’écran de configuration affiche l’URL du webhook « Hooks des agents de code, de partout » : utilisez-la à la place, suivie de `?agent=claude&machine=laptop` (`codex`, `gemini`, `generic`), sans jeton : cette URL est le secret, gardez-la pour vous.

## Utilisation

### Appareils

Un appareil par agent et par ordinateur (« Claude Code – laptop ») :

| Fonctionnalité             | Valeur                                                         |
| -------------------------- | -------------------------------------------------------------- |
| État                       | Au travail, Attend votre accord : Bash, Au repos… et le projet |
| Au travail                 | Oui pendant une tâche                                          |
| Vous attend                | Oui tant que l’agent attend un accord ou une réponse           |
| Sessions ouvertes          | Sessions ouvertes et pas encore fermées                        |
| Durée de la dernière tâche | En secondes                                                    |
| Tâches du jour             | Tâches terminées depuis minuit                                 |
| Temps de travail du jour   | En minutes                                                     |

Une session muette depuis 3 heures (un terminal fermé brutalement) est oubliée.

### Widgets du tableau de bord

![Widgets Agents de code et Agents aujourd’hui, illustration générée, pas une capture d’écran](https://raw.githubusercontent.com/William-De71/gladys-coding-agents/main/docs/assets/widgets.fr.png)

- **Agents de code** : chaque agent, le plus urgent d’abord : ce qu’il attend, le projet, depuis quand. « Vider les sessions » vide les sessions restées ouvertes.
- **Agents aujourd’hui** : tâches, temps de travail, attentes, attente moyenne et minutes de travail par heure, pour tous les agents ou celui choisi.

### Scènes

Déclencheurs (filtre par appareil, agent et motif ou issue) :

- **Agent de code : vous attend** : un accord (avec l’outil) ou une réponse. Variables : agent, ordinateur, projet, motif, outil, résumé.
- **Agent de code : tâche terminée** : terminée, erreur ou interrompue, avec sa durée en secondes.
- **Agent de code : session ouverte** et **session fermée**.

Exemples :

- Quand Claude Code vous attend → la lampe du bureau passe à l’orange, et revient au blanc quand « Vous attend » repasse à Non.
- Quand une tâche est terminée et qu’elle a duré plus de 5 minutes (condition sur la fonctionnalité « Durée de la dernière tâche ») → envoyer `{{triggerEvent.data.summary}}` sur votre téléphone.
- Quand la dernière session de la journée se ferme → éteindre la prise de l’écran.

### Transport et confidentialité

Local : les agents envoient au récepteur sur votre réseau, rien ne passe par Internet (sauf avec le webhook Gladys Plus, relayé par Gladys Plus). Le récepteur jette tout sauf le type d’événement, l’identifiant de session, le nom de l’outil et le nom du dossier du projet avant que quoi que ce soit n’atteigne Gladys ; désactivez « Afficher les noms de projet » pour masquer aussi les projets.

## Dépannage

- **Aucun appareil dans Découverte** : appuyez sur « Tester le récepteur ». Puis envoyez un test depuis l’ordinateur de l’agent : `curl -s -d '{"event":"start"}' 'http://GLADYS:PORT/generic/TOKEN'` doit afficher `{}`. 401 : mauvais jeton. 503 : le jeton n’est pas encore enregistré (16 caractères au moins). Rien : un pare-feu entre l’ordinateur et Gladys, ou le mauvais port.
- **« Vous attend » reste allumé** : ajoutez le hook `PostToolUse` (Claude Code, Codex) ou `AfterTool` (Gemini). Le bouton « Vider les sessions » du widget vide les sessions.
- **Claude Code affiche une erreur de hook** : le récepteur n’a pas répondu dans le délai ; vérifiez l’adresse. Un hook refusé ne bloque jamais l’agent.
- **Pas de nom de projet** : « Afficher les noms de projet » est désactivé, ou l’agent n’envoie pas de dossier de travail.
