# Gladys AI Coding Agents

[English](README.md) · **Français** · [Deutsch](README.de.md) · [Español](README.es.md)

[![Licence : Apache-2.0](https://img.shields.io/badge/licence-Apache--2.0-blue.svg)](LICENSE)
[![Dernière version](https://img.shields.io/github/v/release/William-De71/gladys-coding-agents?sort=semver)](https://github.com/William-De71/gladys-coding-agents/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-coding-agents/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-coding-agents/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![AI Coding Agents pour Gladys Assistant](cover.jpg)

Intégration externe [Gladys Assistant](https://gladysassistant.com) pour les **agents de code IA** : **Claude Code**, **Codex CLI**, **Gemini CLI** et tout autre outil. Votre maison sait quand un agent travaille, quand il attend votre accord et quand il a fini : une lampe passe à l’orange, votre téléphone sonne, les lumières du bureau s’éteignent en fin de journée.

Documentation utilisateur : [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Non affiliée à Anthropic, OpenAI ni Google. Écrite d’après la documentation officielle des hooks de chaque agent ; testée de bout en bout avec un vrai Claude Code 2.1.337 (hooks HTTP) et avec les contenus de Codex et Gemini CLI tels que documentés.

## Fonctionnalités

- **Depuis les hooks des agents** : Claude Code envoie lui-même ses événements (hooks HTTP) ; Codex CLI et Gemini CLI lancent `curl` ; tout script peut utiliser un format générique.
- **Un récepteur de hooks sur votre réseau** : un second petit conteneur de l’intégration écoute sur un port de l’ordinateur de Gladys ; avec Gladys Plus, un webhook marche de partout.
- **Un appareil Gladys par agent et par ordinateur** : état, au travail, vous attend, sessions ouvertes, durée de la dernière tâche, tâches et temps de travail du jour.
- **Confidentielle par construction** : seuls l’événement, la session, le nom de l’outil et le nom du dossier du projet atteignent Gladys ; jamais les prompts, réponses, code ni commandes.
- **4 déclencheurs de scène** et **2 widgets** (ci-dessous), un bouton **Tester le récepteur**.
- Gladys ne répond jamais à un agent : aucune action de scène ne peut autoriser un outil.
- Aucune dépendance d’exécution hors le SDK de Gladys. Quatre langues partout : anglais, français, allemand, espagnol.

## Fonctionnement

![Architecture : les agents envoient leurs hooks au conteneur récepteur, qui en garde un résumé et le relaie au conteneur de l’intégration par un lien privé ; l’intégration publie appareils, états et événements de scène vers Gladys (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  C[Claude Code] -- "hook HTTP POST /claude/TOKEN" --> R[conteneur récepteur, port choisi par Gladys]
  X[Codex CLI / Gemini CLI] -- "curl POST /codex|gemini/TOKEN" --> R
  R -- "lien privé, résumé seul" --> I[conteneur gladys-coding-agents]
  P[webhook Gladys Plus] -- "de partout" --> I
  I -- "REST /api/integration/v1/* + WebSocket : appareils, états, événements, widgets" --> G[(Gladys)]
  S[(/data/state.json)] -- "agents, sessions, journée" --> I
```

D’un accord demandé à la lampe :

```mermaid
sequenceDiagram
  participant A as Claude Code
  participant R as Récepteur
  participant I as Intégration
  participant G as Gladys
  participant U as Utilisateur
  A->>R: SessionStart, UserPromptSubmit (hooks)
  R->>I: session_start, turn_start
  I->>G: appareil découvert « Claude Code – laptop »
  U->>G: Découverte, ajout de l’appareil
  A->>R: PermissionRequest (Bash)
  R->>I: attention permission Bash
  I->>G: état Vous attend = Oui, événement needs_attention
  G->>G: scène : lampe du bureau orange
  U->>A: accepte dans le terminal
  A->>R: PostToolUse, puis Stop
  I->>G: Vous attend = Non, événement turn_finished (600 s)
```

### Transport et confidentialité

Local : les agents envoient au récepteur sur le réseau de la maison ; rien ne passe par Internet, sauf avec le webhook Gladys Plus (relayé par Gladys Plus). Le récepteur garde le type d’événement, l’identifiant de session, le nom de l’outil et le nom du dossier du projet, et jette le reste avant que quoi que ce soit n’atteigne Gladys.

## Appareils et fonctionnalités

| Fonctionnalité             | Catégorie / type             | Unité    |
| -------------------------- | ---------------------------- | -------- |
| État                       | `text` / `text`              | —        |
| Au travail                 | `unknown` / `binary`         | —        |
| Vous attend                | `unknown` / `binary`         | —        |
| Sessions ouvertes          | `counter-sensor` / `integer` | —        |
| Durée de la dernière tâche | `duration` / `integer`       | secondes |
| Tâches du jour             | `counter-sensor` / `integer` | —        |
| Temps de travail du jour   | `duration` / `integer`       | minutes  |

Toutes les fonctionnalités sont en lecture seule. L’identifiant externe de l’appareil est `ext:<selector>:agent:<agent>-<ordinateur>`.

## Déclencheurs, actions de scène et widgets

![Widgets Agents de code et Agents aujourd’hui, illustration générée, pas une capture d’écran](docs/assets/widgets.fr.png)

- Déclencheurs : **vous attend** (accord ou réponse, avec l’outil), **tâche terminée** (terminée, erreur, interrompue, avec sa durée), **session ouverte**, **session fermée** ; filtres par appareil, agent, motif ou issue ; un texte `summary` prêt à envoyer.
- Widgets : **Agents de code** (le plus urgent d’abord, depuis quand, « Vider les sessions ») et **Agents aujourd’hui** (tâches, temps de travail, attentes, minutes par heure).
- Aucune action de scène : autoriser un outil depuis une scène lancerait des commandes sans personne pour regarder.

Exemples : quand Claude Code vous attend → lampe du bureau orange ; quand une tâche de plus de 5 minutes est finie → notification avec `{{triggerEvent.data.summary}}` ; quand la dernière session se ferme → prise de l’écran coupée.

## Prérequis

- Gladys 5.3.0 ou plus récent (les instances plus anciennes ne peuvent pas installer l’intégration).
- Claude Code avec les hooks HTTP, Codex CLI (hooks ou `notify`), Gemini CLI (hooks), ou tout outil capable d’envoyer du JSON ; `curl` pour Codex et Gemini.

## Installation

- **Store** : Intégrations → AI Coding Agents → Installer (le conteneur récepteur démarre avec).
- **Depuis l’URL du dépôt** : Intégrations → ajouter une intégration depuis un dépôt, `https://github.com/William-De71/gladys-coding-agents`.
- **Mode développeur** : lancez `node index.js` avec les variables fournies par Gladys, et `node src/receiver-main.js` pour le récepteur.

## Configuration

| Champ                       | Type    | Usage                                                            |
| --------------------------- | ------- | ---------------------------------------------------------------- |
| Jeton                       | secret  | Le secret des URL des hooks, 16 caractères au moins.             |
| Afficher les noms de projet | booléen | Le dossier du projet dans les états, widgets et scènes (activé). |
| Langue des textes           | liste   | Noms des fonctionnalités et textes des scènes (automatique).     |

L’écran de configuration affiche l’adresse du récepteur (`http://<gladys>:<port>/`). Les blocs à copier dans chaque agent sont dans la [documentation](docs/fr.md#claude-code).

## Utilisation

Choisissez le jeton, ajoutez les hooks à vos agents, utilisez un agent une fois, puis ajoutez son appareil depuis Découverte et créez vos scènes.

## Développement

```bash
npm install
npm test                       # node --test ; les tests du récepteur restent sur 127.0.0.1
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg depuis docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
```

En local, le SDK lit `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` et `GLADYS_INTEGRATION_SELECTOR` ; le programme principal trouve le récepteur à `CODING_AGENTS_RECEIVER_HOST` (par défaut `receiver`, l’alias DNS du sous-conteneur) et `CODING_AGENTS_RECEIVER_PORT` (8791). `TZ` fixe la journée des chiffres.

Les tests couvrent les hooks de chaque agent, le suivi (sessions, attentes, fins en double, sessions muettes, la journée dans le fuseau de Gladys), le vrai récepteur et le vrai lien sur 127.0.0.1 (jetons, refus, un corps de 3 Mo, la mémoire tampon quand le conteneur principal est absent), les widgets (`validateWidgetContent`), le manifeste, les quatre langues, le script de release, et toute l’intégration face au faux Gladys du SDK. `test/structure.test.js` fige toutes les clés que les utilisateurs enregistrent.

## Processus de release

![Pipeline de release (illustration)](docs/assets/release-pipeline.svg)

Chaque fusion sur `main` lance la CI, puis calcule la version à partir des [Conventional Commits](https://www.conventionalcommits.org/) depuis le dernier tag : `feat` → mineure, `fix` / `perf` → correctif, `!` ou `BREAKING CHANGE` → majeure (une mineure avant 1.0.0) ; `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` seuls ne publient rien. La section du changelog est générée, le tag poussé, l’image multi-architecture construite (le sous-conteneur récepteur suit la même image), puis `main` reçoit le commit de release, la GitHub Release est créée et un dernier job vérifie l’image publique, le validateur du store et le topic.

- Le titre de la pull request devient le commit squash, puis la ligne du changelog : écrivez-le en anglais, pour l’utilisateur (`pr-title.yml` le vérifie). Ne modifiez jamais `CHANGELOG.md` à la main.
- 1.0.0 est une décision : Actions → Release → Run workflow avec `release-as: 1.0.0`. `dry-run` montre la version et les notes sans publier.
- **Branche protégée** : des rulesets imposent une pull request sur `main` et verrouillent les tags `v*` ; seuls le mainteneur et les deploy keys passent. La release pousse avec la deploy key de l’environnement `release` (secret `RELEASE_DEPLOY_KEY`, `main` seulement) : un run d’une autre branche ne l’obtient jamais. `build.yml` et `github-release.yml` ne démarrent pas sur un tag : la release les appelle, ou lancez-les à la main (Actions → Run workflow, avec `version` pour l’image) pour finir une release.
- Après la première release, rendez public le package `ghcr.io` (Package settings → Change visibility), sinon Gladys ne peut pas le télécharger.

## Dépannage

Voir [docs/fr.md](docs/fr.md#dépannage). Signalez un problème avec les versions de Gladys, de l’intégration et de l’agent, le résultat de « Tester le récepteur » et les journaux de l’intégration, jamais le jeton.

## Contribuer

Issues et pull requests bienvenues. Lancez `npm run format:check && npm run lint && npm test` avant d’ouvrir une pull request, et gardez inchangés tous les identifiants externes et clés enregistrées (voir [CLAUDE.md](CLAUDE.md)).

## Sécurité

Voir [SECURITY.md](SECURITY.md) : signalez les failles en privé. Le récepteur n’accepte que les requêtes portant le jeton, répond `{}` et ne transmet jamais prompts ni code. Gardez son port sur votre réseau local ; de l’extérieur, utilisez le webhook Gladys Plus (dont l’URL est un secret) ou un VPN.

## Captures à venir

Les images ci-dessus sont des illustrations, pas des captures d’écran. Les vraies captures iront dans `docs/assets/screenshots/` (PNG, 1280 × 800) : `configuration.png` (l’adresse du récepteur et le jeton), `discovery.png` (un agent trouvé), `device.png` (ses fonctionnalités pendant qu’il vous attend), `scene.png` (la lampe quand un agent vous attend).

## Licence

[Licence Apache 2.0](LICENSE) — voir aussi [NOTICE](NOTICE). L’architecture du sous-conteneur récepteur est adaptée de [guim31/gladys-geofency](https://github.com/guim31/gladys-geofency) (Apache-2.0). Claude Code, Codex et Gemini sont des marques de leurs propriétaires, citées ici seulement pour dire avec quels outils l’intégration fonctionne. Merci à la documentation et au SDK de Gladys.
