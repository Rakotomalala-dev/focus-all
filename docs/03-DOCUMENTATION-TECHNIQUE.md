# 03 — Documentation technique

> **Projet :** Focus
> **Statut :** v1.0 — procédures de référence pour installer, configurer, tester et déployer
> **Public :** développeurs, DevOps, QA, agents IA contributeurs
> **Documents liés :** [01-ARCHITECTURE.md](./01-ARCHITECTURE.md) · [02-CAHIER-DES-CHARGES.md](./02-CAHIER-DES-CHARGES.md) · [04-BEST-PRACTICES.md](./04-BEST-PRACTICES.md) · [05-SKILLS-AND-TOOLS.md](./05-SKILLS-AND-TOOLS.md)

> **Avertissement d'état (2026-11-30).** Le socle **M0** et les domaines **Compte et sécurité**, **Tâches et projets**, **Vues**, **Rappels**, **Consultation hors ligne** et **Écriture hors ligne** de M1 sont implémentés : monorepo pnpm + Turborepo, API NestJS/Fastify avec Prisma, authentification complète, CRUD projets (couleurs, archivage lecture seule, ordre fractionnaire, corbeille), CRUD tâches (sous-tâches, statuts, priorités, échéances et heures, tags, recherche plein texte, rappels absolus et relatifs, récurrence, corbeille), Inbox et filtres combinables, protocole de sync, rappels locaux Android + Expo Push, miroir SQLite en lecture et outbox SQLite rejouée à la reconnexion, avec l'app Expo correspondante. La résolution explicite des conflits (RF-63) est implémentée : les deux versions sont conservées dans `offline_conflicts` et l'utilisateur choisit serveur, local ou fusion de description dans Réglages. La latence de propagation est mesurée à chaque pull et affichée. Les pièces jointes (RF-21), la collaboration (RF-80 : invitations, rôles, commentaires, présence) et son canal temps réel sont implémentés depuis le 2026-12-14 ; Redis/BullMQ restent des cibles (les workers sont in-process). La synchronisation multi-appareils RF-60 est assurée par pull incrémental en foreground.
>
> Vérifications **réellement exécutées** sur ce dépôt : `pnpm install` (lockfile `9.0`), `pnpm typecheck` (2 tâches, code 0), `pnpm lint` (0 avertissement, code 0), `pnpm test` (1 fichier, 2 tests passés, code 0), `pnpm --filter @focus/api build` (code 0), API démarrée puis `GET /health` et `GET /health/ready` → `200` (`database`/`redis` = `not_configured`), et `pnpm --filter @focus/mobile build:web` → `Exported: dist`, 3 routes statiques, code 0.
>
> **Réalignement Node (2026-11-24).** Le poste de développement tourne désormais sous **Node 22.23.5** (nvm-windows 2.0.1, version `default`) et **pnpm 9.15.9** (via Corepack), donc dans la plage `engines` (`>=22.12 <23`, pnpm `>=9 <10`). Vérifications relancées **sans aucun `--config.engine-strict=false`**, `engine-strict=true` restant actif dans `.npmrc` : `pnpm install` → code `0` (lockfile à jour, `Done in 11.9s`, `+23 −61` paquets) ; `pnpm typecheck` → code `0` ; `pnpm lint` → code `0` ; `pnpm test` → code `0` (1 fichier, 2 tests) ; `pnpm build:web` → code `0` (`Exported: dist`, 3 routes statiques). Ces trois premiers contrôles étant revenus du cache Turborepo, ils ont été rejoués avec `turbo run typecheck lint test --force` (0 tâche en cache) → code `0`. L'état « Node 25 hors plage » décrit en §1.3 est donc **clos**.
>
> Limites connues : `docker compose`, l'émulateur Android, le démarrage de Metro et l'ouverture réelle des pages exportées ne sont **pas** vérifiés ; la CI, elle, existe et son exécution a été consultée (voir §9.1) ; l'installation de Node 22 a nécessité un miroir local (voir §1.3) car nvm 2.0.1 impose un délai de téléchargement de 30 s.

---

## 1. Prérequis

### 1.1 Outils obligatoires

| Outil | Version cible | Rôle | Vérification |
|---|---|---|---|
| Node.js | **22 LTS** (`>=22.12 <23`) | runtime API, tooling | `node -v` |
| pnpm | **9.x** | gestionnaire de paquets du monorepo | `pnpm -v` |
| Docker + Docker Compose | 24+ | Postgres, Redis, MinIO, MailHog locaux | `docker compose version` |
| Git | 2.40+ | versionnement | `git --version` |
| Android Studio + SDK 34+ | dernière stable | émulateur et builds Android locaux | `adb version` |
| JDK | 17 | builds Android (Gradle) | `java -version` |
| Rust + toolchain Tauri | stable | app desktop (V1.1 uniquement) | `rustc --version` |

### 1.2 Outils recommandés

| Outil | Rôle |
|---|---|
| VS Code + extensions (ESLint, Prettier, Prisma, Tailwind, Error Lens) | édition |
| TablePlus / DBeaver | inspection PostgreSQL |
| RedisInsight | inspection Redis |
| Expo Go (Android) | test rapide sans build natif |
| Maestro CLI | tests E2E mobile |
| k6 | tests de charge |

### 1.3 Réalignement du poste de développement (fait le 2026-11-24)

```text
Avant  : Node v25.8.1 (MSI global), npm 11.11.0, pnpm absent.
Après  : Node v22.23.5 (nvm-windows 2.0.1, `default`), pnpm 9.15.9, npm 10.x.
```

Node 25 n'est pas une version LTS et n'est pas supporté par les versions stables d'Expo/Nest au moment de la rédaction (doc 01, ADR-016). Procédure de référence :

```bash
# Option A — nvm (macOS/Linux/WSL)
nvm install 22
nvm use 22

# Option B — nvm-windows
nvm install 22
nvm use 22

# Activation de pnpm via Corepack (fourni avec Node)
corepack enable
corepack prepare pnpm@9 --activate
pnpm -v   # doit afficher 9.x
```

Le fichier `.nvmrc` (`22`) et `engines` dans `package.json` verrouillent la contrainte ; `pnpm install` échoue volontairement si la version ne correspond pas (via `engine-strict=true` dans `.npmrc`).

#### 1.3.1 Ce qui a réellement été fait sur le poste Windows

| Étape | Détail |
|---|---|
| Désinstallation de Node 25 | MSI global retiré (`msiexec /x{…} /qn /norestart`, code `0`). nvm-windows exige que le répertoire de lien (`C:\Program Files\nodejs`) **ne soit pas** un répertoire physique occupant. |
| nvm-windows 2.0.1 | Installeur **Inno Setup** : `/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP-` (`/S`, flag NSIS, est ignoré). Racine : `%LOCALAPPDATA%\Author Software\nvm`, `NVM_HOME` posé côté utilisateur. En 2.x, `NVM_SYMLINK` n'existe plus et il n'y a **pas** de sous-commande `nvm root`. |
| `nvm install 22` | La 22 LTS courante est **22.23.5**. nvm 2.0.1 applique un **délai de 30 s** au téléchargement de l'archive : sur un lien lent, `nvm install` échoue avec `context deadline exceeded`. Contournement utilisé : téléchargement de l'archive officielle `node-v22.23.5-win-x64.7z` hors nvm, vérification du **SHA-256** contre `dist/v22.23.5/SHASUMS256.txt`, puis miroir local servi en HTTP et pointé par `nvm config set node_mirror=http://127.0.0.1:<port>/dist` + `allow_insecure_downloads=true`. |
| Remise à l'état par défaut | Après installation : `nvm config set allow_insecure_downloads=false` et `node_mirror=https://nodejs.org/dist`. Aucun miroir ni flag d'insécurité ne reste actif. |
| pnpm | Fourni par Corepack (`pnpm -v` → `9.15.9`, conforme à `packageManager`) : aucune installation globale hors Corepack. |

Une version majeure hors plage reste un **blocage à signaler**, jamais à contourner : `engine-strict=true` doit rester actif. `--config.engine-strict=false` n'est **pas** une procédure de dépannage — uniquement un constat d'état historique, désormais clos.

#### 1.3.2 Contrôle automatique de l'environnement (`pnpm setup`)

Avant tout `pnpm install` sur un poste neuf, lancer :

```bash
pnpm run setup
```

> **Ne pas taper `pnpm setup` sans `run`.** pnpm possède une commande **intégrée** du même nom, qui configure `PNPM_HOME` et modifie le `PATH` utilisateur — elle n'exécute pas ce script et n'affiche aucun contrôle. `pnpm run setup` appelle bien `scripts/setup.mjs` (vérifié : le builtin écrit `PNPM_HOME` dans `HKCU\Environment`, le script n'écrit rien).

`scripts/setup.mjs` est **en lecture seule** : il n'installe rien et ne modifie aucun fichier. Il contrôle quatre points et sort en code `1` si l'un des deux premiers échoue.

| Contrôle | Règle | En cas d'échec |
|---|---|---|
| Node | version courante contre `engines.node` (`>=22.12 <23`) | sortie `1` + rappel de `nvm use 22` |
| pnpm | version **réellement résolue** contre `engines.pnpm` (`>=9 <10`) | sortie `1` + rappel de `corepack prepare pnpm@9 --activate` |
| Résolution de pnpm | affiche le binaire trouvé (`where pnpm` / `which pnpm`) | avertit si `pnpm` passe par un shim nvm |
| Docker | `docker` puis `docker compose version` | **avertissement seulement** : `docker compose` est requis pour Postgres/Redis/MinIO/MailHog (§2.3), pas pour coder |

Le script n'analyse que la forme de plage utilisée par ce dépôt (`>=X.Y <Z`). Face à une autre forme, il affiche `warn` **« plage non reconnue »** au lieu de considérer la contrainte comme satisfaite : une plage non comprise ne doit jamais passer pour un succès.

#### 1.3.3 Procédure nvm-windows, dans l'ordre (et ses pièges)

1. **Désinstaller tout Node global** (MSI officiel, ou `winget`). nvm-windows ne peut pas poser son lien si `C:\Program Files\nodejs` (ou `%NODE_SYMLINK%`) est un répertoire physique. Contrôle : `node -v` doit échouer avant l'étape 3.
2. **Installer nvm-windows** (2.0.1 au moment de la rédaction). L'installeur est en **Inno Setup** : `nvm-setup.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP-`. Le flag NSIS `/S` est ignoré et donne l'impression d'un blocage.
3. **Installer Node** : `nvm install 22` puis `nvm use 22`, vérifié par `nvm list` (l'étoile doit être sur la 22) et `node -v`.
4. **Exposer pnpm** : Node 22 fournit Corepack → `corepack enable`, puis `pnpm -v` (doit donner `9.15.9`, la version de `packageManager`). Aucune installation globale de pnpm.
5. **Valider** : `pnpm run setup`, puis `pnpm install` (sans aucun `--config.engine-strict=false`).

| Symptôme | Cause réelle | Solution |
|---|---|---|
| `FAILED v>=22.12 <23 : unknown alias …` puis `error: AutoInstallFailed`, y compris pour un simple `node -v` | **Shim de nvm 2.x**, pas Node ni pnpm : dans un dossier dont `package.json` déclare un `engines` (ou un `.nvmrc`) non satisfaisable, le shim intercepte `node` **et** `pnpm`, tente d'installer la version correspondante et échoue avant que Node ne démarre. Message sans rapport avec la vraie cause. | `nvm use 22`, ou vérifier `nvm list`. Pour contourner le shim et voir la vraie erreur : appeler directement `%NVM_HOME%\installs\v22.23.5\node.exe`. |
| `ERR_PNPM_UNSUPPORTED_ENGINE` à `pnpm install` | Comportement **attendu** : c'est `engine-strict=true` qui refuse une version de Node hors `engines`. C'est ce message qu'on voit en CI (sans shim nvm). | `nvm use 22`. Ne jamais contourner avec `--config.engine-strict=false`. |
| `pnpm` répond mais `pnpm setup` signale un binaire sous `%LOCALAPPDATA%\Author Software\nvm\.nodejs\pnpm` | Shim de nvm : c'est le Node **actif** qui répond, pas une installation indépendante. Après un `nvm use` dans un autre terminal, les shims peuvent pointer sur l'ancienne version. | Lancer `nvm use 22` **puis** `corepack enable` dans le même terminal, et revérifier avec `where pnpm`. |
| `nvm install` échoue en `context deadline exceeded` | nvm 2.0.1 impose un **délai de 30 s** au téléchargement de l'archive Node. | Réseau lent : télécharger `node-v<version>-win-x64.7z` depuis `https://nodejs.org/dist/v<version>/`, **vérifier son SHA-256** contre `SHASUMS256.txt`, puis servir un miroir local et pointer `nvm config set node_mirror=…` (voir §1.3.1). Remettre `node_mirror` sur `https://nodejs.org/dist` et `allow_insecure_downloads=false` ensuite. |
| nvm refuse de créer le lien vers `C:\Program Files\nodejs` | Un Node global est encore installé à cet emplacement. | Désinstaller ce Node (étape 1), supprimer le répertoire s'il subsiste, relancer l'installation nvm. |
| `pnpm setup` affiche « Setup complete » et aucun contrôle | C'est le **builtin pnpm**, pas ce dépôt : il pose `PNPM_HOME` et modifie le `PATH` utilisateur. | Utiliser `pnpm run setup` (§1.3.2). Le builtin est sans danger mais n'effectue aucune vérification. |

> Le miroir local de l'étape 3 est un **contournement de réseau**, pas une procédure normale : il ne doit jamais servir à installer une version hors plage `engines`, et la vérification SHA-256 n'est pas optionnelle.

---

## 2. Installation

### 2.1 Clonage et dépendances

```bash
git clone <url-du-depot> focus-all
cd focus-all
pnpm install
```

`pnpm install` exécute les `postinstall` utiles (génération du client Prisma). Sur Windows, si les scripts sont bloqués, utiliser `pnpm install --config.enable-pre-post-scripts=true` — mais la configuration recommandée est `pnpm-workspace.yaml` + scripts explicites, sans dépendre des postinstall.

### 2.2 Mode de résolution des dépendances (pnpm + Expo)

Le `.npmrc` de la racine **doit** contenir `node-linker=hoisted` tant que l'application mobile reste sur **Expo SDK 52** :

```ini
# .npmrc
engine-strict=true
node-linker=hoisted
```

| Point | Détail |
|---|---|
| Contrainte amont | Expo ne supporte les **dépendances isolées** de pnpm qu'à partir du **SDK 54** (voir `docs.expo.dev/guides/monorepos`). Le projet cible le SDK 52 : le layout isolé, défaut de pnpm 9, est hors support. |
| Symptôme si absent | `expo export --platform web` échoue en cascade : `Unable to resolve module @react-navigation/native`, puis `expo-font/build/server`, puis `@babel/runtime`. Avec le layout isolé, Metro ne cherche que dans `nodeModulesPaths` et ne voit pas les dépendances internes d'`expo-router`, situées à côté de lui dans `node_modules/.pnpm/`. |
| Conséquence de `hoisted` | `node_modules` aplati à la racine (proche de npm) : perte de l'isolation stricte de pnpm. Les imports non déclarés redeviennent possibles — la revue de code reste responsable de la propreté des `dependencies`. |
| `metro.config.js` | Ne **pas** activer `config.resolver.disableHierarchicalLookup = true` avec ce linker : la résolution hiérarchique doit rester disponible. `watchFolders` et `nodeModulesPaths` restent nécessaires pour les paquets `@focus/*` du monorepo. |
| Changement de linker | Supprimer tous les `node_modules` (`rm -rf node_modules apps/*/node_modules packages/*/node_modules`) puis `pnpm install` : pnpm refuse de réutiliser une arborescence installée avec un autre linker. |
| Retour au layout isolé | Envisageable seulement après migration vers Expo SDK 54+, à traiter comme une tâche dédiée (réinstallation complète + validation de `pnpm build:web`). |

> **Correction d'une erreur de ce document.** La première version de cette annexe (§13.1) indiquait que `node-linker=hoisted` était « incompatible React Native ». C'est faux pour la combinaison retenue (React Native 0.76 / Expo SDK 52) : l'absence de ce réglage a bloqué l'export web du socle M0.

#### 2.2.1 `query-string` déclaré par l'app mobile

`expo-router` 4.0.x importe `query-string` à l'exécution (`build/fork/getPathFromState.js`) **sans le déclarer** dans ses `dependencies` : il comptait sur `@react-navigation/core`, dont la plage de versions a dérivé et ne le fournit plus. Le paquet doit donc être déclaré par l'application consommatrice :

```jsonc
// apps/mobile/package.json
"dependencies": {
  "query-string": "^7.1.3"
}
```

| Règle | Détail |
|---|---|
| Version | **v7 obligatoire** (CJS). La v9 est ESM-only et casse le `require` interne d'`expo-router` (`TypeError: queryString.stringify is not a function`). |
| Portée | Dépendance de `@focus/mobile` uniquement : ni l'API ni les `packages/*` ne l'utilisent. |
| Durée de vie | À conserver tant qu'`expo-router` 4.x est installé ; à réévaluer lors de la montée de SDK (isolation pnpm supportée et correctif amont). |
| Vérification | `pnpm --filter @focus/mobile build:web` doit produire les routes statiques `/`, `/_sitemap` et `/+not-found` dans `apps/mobile/dist/`, sans erreur de résolution Metro. |

Constaté au déblocage de l'export M0 (2026-11-22, Node 25.8.1 hors plage `engines`) puis **revérifié sous Node 22.23.5 / pnpm 9.15.9** (2026-11-24, `engine-strict=true` actif) : `Exported: dist`, 3 routes statiques, bundle web de 912 kB, code de sortie `0`.

### 2.3 Services locaux

```bash
cp .env.example .env          # puis ajuster si nécessaire
pnpm docker:up                # Postgres + Redis + MinIO + MailHog
```

`docker/compose.yml` (à créer en M0) déclare :

| Service | Image | Ports | Volume |
|---|---|---|---|
| `postgres` | `postgres:16-alpine` | 5432 | `pgdata` |
| `redis` | `redis:7-alpine` (`--appendonly yes`) | 6379 | `redisdata` |
| `minio` | `minio/minio` | 9000, 9001 | `miniodata` |
| `mailhog` | `mailhog/mailhog` | 1025 (SMTP), 8025 (UI) | — |

Vérification :

```bash
docker compose -f docker/compose.yml ps
# postgres, redis, minio, mailhog doivent être "running (healthy)"
```

### 2.4 Base de données

`DATABASE_URL` est lue depuis le `.env` racine (ou `apps/api/.env`) : en développement, `pnpm dev`, `pnpm db:*` et les tests chargent ce fichier via `process.loadEnvFile` (aucune dépendance dotenv). En production et en CI, la variable vient de l'environnement et n'est jamais lue d'un fichier.

```bash
pnpm db:migrate            # prisma migrate dev (création de migration, local)
pnpm db:migrate:deploy     # prisma migrate deploy (CI, staging, production)
pnpm db:generate           # régénère le client après un changement de schéma
pnpm db:seed               # jeu de données de développement
```

Le schéma (`apps/api/prisma/schema.prisma`) contient `User`, `Session`, `Workspace`, `WorkspaceMember`, `Project`, `Task`, `Tag`, `SyncChange`, ainsi que les tables de sécurité (tentatives de connexion, jetons de réinitialisation, audit). La migration initiale (`20261125052005_init`) crée l'extension `citext` pour l'unicité insensible à la casse des e-mails. La migration `20261126090000_add_project_version_soft_delete` ajoute `version` et `deletedAt` à `Project`, ainsi qu'un index unique d'expression `(workspaceId, lower(name))` limité aux projets non supprimés. La migration additive `20261127120000_task_projects_m1` ajoute `Task.startDate`, `Task.reminders` (`String[]` ISO), le mode de récurrence `AFTER_COMPLETION`, `User.quickAddParsingEnabled`, la table `Tag` (`nameNormalized` unique par workspace), la colonne générée `Task.searchVector` et l'index GIN de recherche plein texte adossé à la fonction `focus_unaccent`.

Le seed M0 est volontairement minimal et idempotent :

| Compte | Mot de passe | Contenu |
|---|---|---|
| `demo@focus.local` | `focus-dev-password` | Espace personnel (propriétaire), 1 projet, 3 tâches |
| `sara@focus.local` | `focus-dev-password` | Espace personnel (propriétaire), 1 projet, 3 tâches |
| `lea@focus.local` | `focus-dev-password` | Espace personnel (propriétaire), 1 projet, 3 tâches |

Chaque compte est seul dans son workspace, et la connexion délivre un jeton dont le `workspaceId` est le workspace personnel de l'utilisateur (doc 03 §6). Deux comptes ne partagent donc aucune tâche : c'est le comportement attendu d'un espace personnel.

Le seed crée aussi l'espace d'équipe `Équipe Focus` (non personnel) et son projet partagé `Site vitrine` : `demo` y est propriétaire de l'espace et `MANAGER` du projet, `sara` est membre de l'espace et `MANAGER` du projet, `lea` est membre et `CONTRIBUTOR`. Deux tâches du projet sont assignées à `sara` et à `lea`. L'application ne propose aucune bascule de compte : chaque personne reste sur son propre compte et rejoint `Équipe Focus` par invitation ou par code de partage.

> Ces identifiants sont **strictement locaux**. Le seed reste minimal ; tags, rappels et récurrences se créent via l'API et sont couverts par les tests d'intégration.

### 2.5 Démarrage

```bash
pnpm dev          # API (4000) + Expo (8081) en parallèle via Turborepo
```

| URL | Contenu |
|---|---|
| `http://localhost:4000/api/v1` | API |
| `http://localhost:4000/docs` | Swagger UI (dev uniquement) |
| `http://localhost:4000/health` | liveness |
| `http://localhost:4000/health/ready` | readiness (DB + Redis) |
| `http://localhost:8081` | Expo : web + bundler mobile |
| `http://localhost:8081/--/` | outil de développement Expo |

Dans Expo, `a` ouvre l'émulateur Android, `w` ouvre le web. Le client doit pointer sur l'API via `EXPO_PUBLIC_API_URL` ; sur émulateur Android, `localhost` désigne l'émulateur lui-même → utiliser `http://10.0.2.2:4000` (documenté dans `.env.example`).

### 2.6 Vérification de l'installation

```bash
pnpm typecheck && pnpm lint && pnpm test
curl -s http://localhost:4000/health/ready | jq
```

Attendu : `200` et `{"status":"ok","checks":{"database":"up","redis":"not_configured"}}`. La sonde interroge réellement PostgreSQL (`SELECT 1`, délai maximum 2 s) : une base injoignable donne `503` et `{"status":"degraded","checks":{"database":"down"}}`, pour qu'un orchestrateur retire l'instance du trafic. La liveness `/health` reste `200`. Redis n'a pas encore de module branché, donc il reste `not_configured` plutôt que faussement `up`.

### 2.7 Contrats partagés (`packages/contracts`)

`@focus/contracts` est la **seule** source des schémas entrants/sortants de l'API (doc 01 R2 : dépendance Zod uniquement). L'API et, plus tard, le client mobile consomment ses types inférés — aucun DTO redéfini localement (TS-1).

```bash
pnpm --filter @focus/contracts build      # dist/ + .d.ts (nécessaire avant l'API)
pnpm --filter @focus/contracts test       # schémas : cas nominaux et rejets
```

| Fichier | Contenu |
|---|---|
| `src/error-codes.ts` | `ERROR_CODES` (`as const`) + `errorCodeSchema` : codes **stables** et publics, seuls éléments testables par un client |
| `src/problem-details.ts` | `problemDetailsSchema` (RFC 9457) et `PROBLEM_CONTENT_TYPE` = `application/problem+json` |
| `src/task.ts` | `TASK_STATUSES`, `TASK_PRIORITIES`, `taskDraftSchema` (entrée, valeurs par défaut serveur), `taskSchema` (entité), `pageQuerySchema`/`taskListQuerySchema` (curseur, jamais d'offset) |

Le paquet est compilé en `dist/` (CommonJS, `.d.ts`) : Turborepo garantit l'ordre via `build` avant `typecheck`/`lint`/`build` des applications (`dependsOn: ["^build"]`).

#### 2.7.1 Erreurs HTTP : `application/problem+json`

`ProblemDetailsFilter` (global, `APP_FILTER` dans `AppModule`) applique la RFC 9457 à **toute** exception, y compris les 404 de route inconnue : Nest enregistre lui-même son gestionnaire 404, qui traverse le filtre — inutile et interdit d'appeler `setNotFoundHandler` sur Fastify (erreur `Not found handler already set`).

```json
{"type":"about:blank","title":"Not Found","status":404,
 "code":"NOT_FOUND","instance":"/api/v1/inconnu","requestId":"req-3"}
```

| Statut | `code` |
|---|---|
| 400, 422 | `VALIDATION_FAILED` |
| 401 | `UNAUTHENTICATED` |
| 403 | `FORBIDDEN` |
| 404 | `NOT_FOUND` |
| 409 | `CONFLICT_VERSION` |
| 429 | `RATE_LIMITED` |
| ≥ 500 | `INTERNAL` |
| autre 4xx | `REQUEST_REJECTED` |

Règle de sécurité (N-7) : `detail` est **omis** sur les 5xx — le message interne part dans les logs avec le `requestId`, jamais dans la réponse.

**Erreurs du domaine et clé i18n.** Un refus métier (tâche absente, version obsolète, version absente, curseur illisible, champ invalide) est levé par le service en `DomainError` (`apps/api/src/common/domain-error.ts`) : `code`, `status` et `messageKey` viennent d'un **catalogue indexé par la clé**, et les paramètres sont typés par clé (`{ currentVersion }`, `{ field }`). Le filtre recopie ces éléments dans le problem et **omet `detail`** : aucune phrase ne circule, le client traduit `messageKey` avec `params`. `detail` reste réservé aux erreurs de schéma Zod (liste des champs fautifs, déjà diagnostique) et aux exceptions HTTP hors domaine. Exemple de conflit résolu par la clé :

```json
{"type":"about:blank","title":"Precondition Failed","status":412,
 "code":"CONFLICT_VERSION","instance":"/api/v1/tasks/42","requestId":"req-4",
 "messageKey":"task.version_precondition_failed","params":{"currentVersion":3}}
```

### 2.8 Endpoints tâches, projets et tags

Première feature verticale : `controller → service → repository`, avec validation par `taskDraftSchema` et sortie d'erreur par le filtre problem+json.

| Méthode | Route | Corps / paramètres | Réponse |
|---|---|---|---|
| `POST` | `/api/v1/tasks` | `taskDraftSchema` (seul `title` est obligatoire) | `201` + `taskSchema` |
| `GET` | `/api/v1/tasks` | `taskListQuerySchema` : `limit` (1-100, défaut 50), `cursor`, `sort` (`MANUAL` par défaut), `status`, `priority`, `projectId`, `parentId`, `inbox`, `tagIds` (ET), `due`, `q`, `includeCompleted` | `200` + `{ items, nextCursor }` ; `DONE`/`CANCELLED` masquées sauf `status` explicite ou `includeCompleted=true` |
| `PATCH` | `/api/v1/tasks/order` | `{ ids: [uuid] }` | `200` + tâches réordonnées (ordre fractionnaire persistant) |
| `POST` | `/api/v1/tasks/inbox/empty` | `{ projectId }` | `200` + `{ moved }` ; déplace les tâches sans projet vers le projet cible |
| `GET` | `/api/v1/tasks/trash` | — | `200` + `{ tasks, projects }` (supprimés depuis moins de 30 jours) |
| `POST` | `/api/v1/tasks/:id/restore` | UUID | `200` + `taskSchema` ; restaure aussi les sous-tâches supprimées en cascade |
| `GET` | `/api/v1/tasks/:id` | UUID dans le chemin | `200` + `taskSchema`, sinon `404 NOT_FOUND` / `400 VALIDATION_FAILED` |
| `PATCH` | `/api/v1/tasks/:id` | `taskUpdateSchema` (tout optionnel) + `version` dans le corps **ou** `If-Match` | `200` + `taskSchema` (version incrémentée), `409 CONFLICT_VERSION` si la version ne correspond plus |
| `DELETE` | `/api/v1/tasks/:id` | `?version=` **ou** `If-Match` | `204` sans corps, `409 CONFLICT_VERSION` si la version ne correspond plus |

```bash
curl -s -X POST http://localhost:4000/api/v1/tasks \
  -H 'content-type: application/json' \
  -d '{"title":"  Acheter du pain  ","priority":"HIGH"}'
# 201 → titre rogné, status=TODO, version=0, completedAt=null, tagIds=[]
```

### Projets (RF-10)

| Méthode | Route | Corps / paramètres | Réponse |
|---|---|---|---|
| `POST` | `/api/v1/projects` | `projectDraftSchema` (`name` 1-80, `color` dans la palette de 12, `description` optionnelle) | `201` + `projectSchema`, `409 REQUEST_REJECTED` si le nom existe déjà (insensible à la casse) |
| `GET` | `/api/v1/projects` | — | `200` + `{ items }` (projets vivants, archivés compris) |
| `GET` | `/api/v1/projects/:id` | UUID | `200` + `projectSchema`, `404 NOT_FOUND` sinon |
| `PATCH` | `/api/v1/projects/:id` | `projectUpdateSchema` + `version` ou `If-Match` | `200` + `projectSchema`, `409`/`412 CONFLICT_VERSION`, `409` si renommage vers un nom pris |
| `PATCH` | `/api/v1/projects/order` | `{ ids: [uuid] }` | `200` + projets réordonnés |
| `POST` | `/api/v1/projects/:id/restore` | UUID | `200` + `projectSchema` ; restaure le projet et ses tâches supprimées avec lui |
| `DELETE` | `/api/v1/projects/:id` | `?version=` ou `If-Match` | `204`, soft delete du projet **et de ses tâches** (le nom redevient disponible) |

Archiver/désarchiver passe par `PATCH { "archived": true|false }` ; un projet archivé est en lecture seule (création, déplacement et réordonnancement de ses tâches refusés avec `409 task.project_archived`). `color: null` et `description: null` effacent le champ ; un champ omis reste inchangé. `DELETE` est logique : le projet et **toutes ses tâches vivantes** reçoivent un `deletedAt` dans la même transaction, et `POST /projects/:id/restore` les restaure ensemble. Les éléments restent 30 jours en corbeille avant purge.

### Tags (RF-26/27)

| Méthode | Route | Corps / paramètres | Réponse |
|---|---|---|---|
| `GET` | `/api/v1/tags` | — | `200` + `{ items, nextCursor: null }` |
| `POST` | `/api/v1/tags` | `{ name, color? }` | `201` + `tagSchema`, `409 tag.name_taken` (insensible à la casse) |
| `POST` | `/api/v1/tags/ensure` | `{ names: string[] }` (1-20) | `200` + tags créés ou existants, pour la saisie rapide `#tag` |
| `PATCH` | `/api/v1/tags/:id` | `{ name?, color? }` | `200` + `tagSchema` |
| `DELETE` | `/api/v1/tags/:id` | UUID | `204` ; retire aussi l'identifiant du tableau `Task.tagIds` |

Propriétés importantes :

- **Identifiants UUID v7** générés côté serveur (`src/common/uuid-v7.ts`) : ordonnés dans le temps, comme l'impose ADR-017.
- **Pagination par curseur *keyset*** : le curseur (`base64url`) transporte la **clé de tri** de la dernière tâche vue — `{ sortOrder, id }` —, jamais un rang. Si une tâche est créée ou déplacée entre deux pages, aucune tâche n'est sautée ni répétée. Un curseur illisible, incomplet ou portant un id non UUID renvoie `400 VALIDATION_FAILED`. La réponse porte `nextCursor: null` en fin de parcours.
- **Authentification et workspace de session** : toutes les routes `/api/v1/*` exigent `Authorization: Bearer <jwt>` — seules les sondes `/health` sont publiques (`@Public()`). La garde globale (`AuthGuard`, enregistrée en `APP_GUARD`) vérifie signature, `iss`, `aud` et algorithme (`HS256`) avec `JWT_ACCESS_SECRET` ; un secret absent ou plus court que 32 caractères empêche le démarrage (fail-fast, §4). Elle valide ensuite `sub` et `workspaceId` comme UUID et publie un contexte `{ userId, workspaceId }` : le workspace vient **uniquement** des claims du jeton, jamais du corps ni de la query (N-3/S-2). Le controller le lit via `@CurrentAuth()` et le transmet au service, qui scope le repository. Erreurs : jeton absent ou invalide → `401 UNAUTHENTICATED` (`auth.missing_token` / `auth.invalid_token`) ; jeton expiré → `401 SESSION_EXPIRED` (`auth.session_expired`), distinct pour que le client tente un refresh. `POST /auth/login` et le refresh rotatif (ADR-010) sont implémentés avec Argon2id et la rotation de famille de sessions.
- **Jeton de développement** : sans endpoint de connexion, `pnpm api:token <userId> <workspaceId>` signe un jeton local avec `JWT_ACCESS_SECRET` (`apps/api/scripts/dev-token.cjs`) ; aucun secret n'est commité.
- **Contrôle optimiste obligatoire** : `PATCH` et `DELETE` exigent la version attendue, sous forme de champ `version`, d'en-tête `If-Match` (`3`, `"3"` ou `W/"3"`) ou de query `version`. Sans elle : `400 VALIDATION_FAILED` — jamais d'écrasement silencieux. Si le corps porte une version **et** un `If-Match`, le corps gagne.
- **En-têtes de version** : chaque `POST`, `GET /:id` et `PATCH` publie `ETag: "<version>"` ; `POST` renvoie aussi `Location: /api/v1/tasks/:id`. Le client renvoie l'`ETag` tel quel dans `If-Match`, sans relire `version` dans le corps.
- **Statut en cas de version obsolète** — la tâche n'est jamais modifiée :

| Provenance de la version | Statut HTTP | `code` | `title` |
|---|---|---|---|
| corps (`version`) ou query (`?version=`) | `409 Conflict` | `CONFLICT_VERSION` | `Conflict` |
| en-tête `If-Match` | `412 Precondition Failed` | `CONFLICT_VERSION` | `Precondition Failed` |

  **Décision** : un `If-Match` non satisfait n'est pas un conflit de ressource mais une **précondition HTTP échouée** (RFC 9110 §13.1.1) → `412`. Une version passée dans le corps ou la query n'est pas une précondition (ce n'est pas un ETag) : c'est un conflit applicatif → `409`. Le **code métier reste `CONFLICT_VERSION`** dans les deux cas, pour que le client n'ait qu'une seule branche de traitement des conflits ; seul le statut distingue le mécanisme. Le filtre `problem+json` mappe donc `409` **et** `412` sur `CONFLICT_VERSION`.
- **Cloisonnement (N-3/N-7)** : toute lecture et toute mutation sont scopées par le workspace de la session, jamais par le corps ou la query. Le repository détient un `StoredTask` (entité + `workspaceId`) et ne rend que `Task`, dont le workspace est **absent du contrat public** : une fuite devient une erreur de compilation. Une tâche d'un autre workspace est indistinguable d'une tâche absente — `404`, jamais `403`, et le `404` prime sur le `409` même avec une version obsolète. Couvert par `tasks.security.spec.ts` (tests négatifs exigés par AGENTS §8).
- **Repository en mémoire** (`InMemoryTaskRepository`) : aucune persistance, données perdues au redémarrage, suppression physique. Il implémente le port `TaskRepository` ; passer à Prisma ne changera que le `useClass` du module (et introduira la suppression logique et la transaction du `SyncChange`).

**État Tâches (2026-11-28).** RF-25 : `TaskDetailScreen` propose aujourd'hui, demain, ce week-end, lundi prochain et une date personnalisée ; les filtres d'échéance utilisent la date civile du fuseau `User.timezone` (`localDateIn`), donc une échéance sans heure ne devient jamais en retard à minuit UTC. RF-27 : la recherche plein texte couvre titre **et** description, neutralise les accents (`focus_unaccent`), puis combine texte, projet, statut, priorité, tags et échéance ; les résultats gardent le tri demandé et la pagination keyset. RF-28 : `nextOccurrence` applique `INTERVAL`, `BYDAY`, `BYMONTHDAY`, le nième jour de semaine et le 29 février ; `FIXED` repart de l'échéance, `AFTER_COMPLETION` de la complétion (hebdomadaire terminée mercredi → mercredi suivant), avec un plafond de 500 occurrences virtuelles. RF-29 : `TrashPurgeWorker` purge chaque jour, au démarrage puis toutes les 24 h, les tâches et projets dont `deletedAt` dépasse 30 jours.

Tests : `tasks.service.spec.ts` (cas métier, pagination, erreurs), `tasks.http.spec.ts` et `tasks.mutations.http.spec.ts` (vraie application Nest + Fastify sur un port éphémère, jetons réels, réponses validées par les schémas du contrat : états vide, contenu, erreurs 400/404/409/412, pagination), `tasks.organization.http.spec.ts` (recherche description + filtres combinés, récurrence, purge de corbeille) et `tasks.auth.http.spec.ts` (401 sans jeton, schéma non Bearer, signature étrangère, jeton expiré, claim manquant, `workspaceId` injecté dans le corps ignoré, lecture et mutation refusées entre deux workspaces, sondes publiques). `recurrence.spec.ts`, `local-date.spec.ts` et `trash-purge.service.spec.ts` couvrent les frontières de dates, les RRULE et le cutoff de 30 jours.

### Vues sauvegardées (RF-14)

Une vue sauvegardée est une combinaison de filtres nommée, réutilisable et épinglable (ex. « Urgent sans projet »). Elle ne duplique aucune tâche : elle stocke uniquement les critères de `GET /tasks`, rejoués tels quels par la liste, qui reste la seule source des résultats.

| Méthode | Route | Corps / paramètres | Réponse |
|---|---|---|---|
| `GET` | `/api/v1/saved-views` | — | `200` + `{ items, nextCursor: null }`, épinglées d'abord puis ordre alphabétique |
| `POST` | `/api/v1/saved-views` | `savedViewDraftSchema` : `{ name, filters, pinned? }` | `201` + `savedViewSchema`, `409 REQUEST_REJECTED` si le nom existe déjà dans l'espace |
| `PATCH` | `/api/v1/saved-views/:id` | `savedViewUpdateSchema` (`name`, `filters`, `pinned`, tous optionnels mais au moins un) | `200` + `savedViewSchema`, `400 VALIDATION_FAILED` si vide, `404` si absente |
| `DELETE` | `/api/v1/saved-views/:id` | UUID | `204`, `404` si absente |

Propriétés :

- **Filtres stockés en JSONB** (`SavedView.filters`), validés en écriture **et** en lecture par `savedViewFiltersSchema` : un document corrompu devient une erreur explicite, jamais une vue à moitié appliquée.
- **Nom unique par espace de travail** (index `(workspaceId, name)`) : deux vues homonymes rendraient la liste ambiguë. La violation `P2002` est traduite en `saved.view.name_taken` (`409`).
- **Plafond** `MAX_SAVED_VIEWS = 50` par espace (`409 saved_view.limit_reached`), et lecture toujours scopée par le workspace de session (N-3) : une vue d'un autre espace répond `404`.
- **Côté mobile**, `SavedViewsSection` vit dans le panneau de filtres de la liste : appliquer une vue remplace les filtres et le tri, épingler remonte la vue en tête, supprimer la retire. Les clés i18n `views.saved.*` couvrent `fr` et `en`.
- Migration : `20261208120000_saved_views` (table `SavedView`, clé étrangère en cascade sur `Workspace`).

Couverture : `saved-views.service.spec.ts` (création, doublon, isolation, épingle, 404, patch vide, plafond) et `saved-views.http.spec.ts` (CRUD réel, `409` de nom, `400` de filtre, cloisonnement entre deux workspaces).

---

## 3. Structure du monorepo et commandes

### 3.1 Espaces de travail

```yaml
# pnpm-workspace.yaml
packages:
  - "apps/*"
  - "packages/*"
```

#### 3.1.1 Paquets du monorepo (état réel)

| Paquet | Rôle | Build |
|---|---|---|
| `@focus/contracts` | schémas Zod, types inférés, codes d'erreur, `problem+json` | `tsc` → `dist/` (consommé par Node) |
| `@focus/config` | presets ESLint, Prettier, `tsconfig` Node et React | — |
| `@focus/design-tokens` | `src/tokens.ts` (couleurs, espacements, rayons, typographie, mouvement) et `src/theme.ts` | aucun : consommé **en source**, Metro transpile le TypeScript des paquets du workspace |
| `@focus/ui` | primitives React Native (`Screen`, `AppText`, `useFocusTheme`) | aucun : même raison |

Les valeurs de tokens sont celles du doc 01 §7.5 ; les neutres de texte, non listés par ce document, sont choisis pour tenir le contraste AA. Le mode clair/sombre suit le réglage système (`useColorScheme`), sans store ni préférence persistée. `packages/design-tokens/src/tokens.spec.ts` vérifie le contraste ≥ 4,5:1 du texte sur les deux surfaces, l'échelle 4 px strictement croissante, les six tailles de texte maximum et l'interlignage ≥ 1,4 (doc 04 §11.2). Aucune couleur littérale ne doit apparaître dans un écran : la règle est tenue par `@focus/ui`.

**Refonte visuelle web (2026-12-15).** Les écrans web partagent les briques de `apps/mobile/src/components/web/web-kit.tsx` (`Panel`, `PageHeader`, `ActionPill`, `Tabs`, `Bar`, `PriorityTag`, `SoftTag`, `TagLabel`, `RowBox`) et le logo `BrandMark.tsx` dans la barre latérale, qui affiche le fichier `assets/images/logo.png` comme la page de connexion et la barre de titre desktop. L'accent est le violet `colors.violet`, le rouge reste la marque et l'alerte. Les couleurs ajoutées vivent dans `packages/design-tokens/src/tokens.ts` (ambre, rose, vert, cyan, violet panneau) ; aucun composant ne pose de code hexadécimal. Les écrans Aujourd'hui, Tâches, À venir, Calendrier, Kanban, Eisenhower, Projets, Détail du projet, Détail de la tâche, Tags, Corbeille, Notifications, Habitudes, Focus, Temps, Statistiques, Bilan hebdomadaire et Paramètres suivent ce cadre ; la liste Projets affiche des cartes avec badge PROJET, description, compteur de tâches, barre de progression et dernière activité, et le bouton Nouveau projet ouvre le formulaire de création ; le détail de projet montre les tâches en cartes blanches avec date lisible et libellé de priorité complet, la pastille de priorité courte, et à droite À propos, Progression et Membres du projet ; le détail de tâche web s'ouvre depuis le Kanban, la liste des Tâches, le Calendrier et la Matrice d'Eisenhower dans un panneau flottant superposé (voile semi-opaque, 560 px, coins arrondis, ombre) qui garde le Kanban monté derrière ; il montre des propriétés en pastilles éditables (Priorité, Statut, Projet), la date lisible dans la ligne Échéance (édition au clic), les pièces jointes en cartes, les onglets Sous-tâches / Commentaires / Activité et toutes les options avancées affichées et éditables (Heure, Début, Estimation, Section, Assigné, Tags, Rappels absolus et relatifs, Récurrence) ; la ligne Matrice d'Eisenhower calcule le quadrant en direct (urgence = échéance ≤ 48 h, importance = priorité ≥ haute) et indique Hors matrice pour les statuts Terminée et Annulée, seules les tâches à faire ou en cours entrant dans la matrice (RF-42) ; les tâches web affichent un badge de priorité court et la boîte de réception un bouton « Ajouter une tâche » qui déplie le composer ; la page Corbeille web affiche les éléments supprimés (tâches et projets) en lignes avec type, ancienneté et lien Restaurer, un panneau À savoir et un bouton Vider la corbeille qui rappelle la purge automatique à 30 jours ; la page Tags web affiche des lignes avec nom, nombre de tâches associées et lien Modifier, le bouton Nouveau tag ouvre la création, et la suppression se fait depuis le mode modification ; Paramètres web montre des lignes « libellé / valeur / Modifier » éditables ; Suivi du temps ajoute trois cartes de synthèse et les entrées récentes, Focus une colonne Tâche associée / Aujourd'hui / Historique ; le bandeau de synchronisation n'est plus affiché dans la barre supérieure web. Le rendu natif des écrans qui ont des tests dédiés reste inchangé quand une branche web séparée existe.

**Design mobile (2026-12-17).** Les écrans mobiles reprennent les maquettes du dossier de design : en-tête grand titre avec sous-titre et cloche (`PageHeader`), onglets en contrôle segmenté, cartes blanches sans bordure (`Panel`), barre du bas à deux onglets (Tâches, Réglages) et bouton flottant « + » (`MobileFab.tsx`, piloté par `features/tasks/mobile-composer-store.ts`) qui ouvre la création de tâche. Le détail de tâche utilise le même contenu que le panneau web sur toutes les plateformes, affiché sur mobile dans une feuille modale basse (`TaskDetailOverlay.tsx`). Tâches, Aujourd'hui, Calendrier, Kanban, Eisenhower, À venir, Projets, Tags, Corbeille, Réglages, Focus, Habitudes, Temps et Statistiques ont une mise en page mobile dédiée ; les textes sont traduits en `fr` et `en`. Les specs Vitest remplacent les modules Expo natifs (`expo`, `expo-notifications`, `expo-document-picker`, `expo-file-system`, `expo-sqlite`) par des doublures dans `apps/mobile/test/` via les alias de `vitest.config.mts`.

**Responsive web = design mobile (2026-12-17).** Sans émulateur, le web étroit sert de banc de test au design mobile. Le hook `useIsMobileLayout` (`apps/mobile/src/components/layout/use-mobile-layout.ts`) retourne vrai sur natif et sur le web sous 900 px de large. Dans ce cas, `app/_layout.tsx` n'affiche pas `WebShell` mais la barre d'onglets du bas et le bouton flottant, et `web-kit.tsx` (`Panel`, `PageHeader`, `Tabs`), `TaskCard`, `TaskDetailOverlay`, `TaskDetailScreen`, les vues, Projets, Réglages, Focus, Habitudes, Temps et Statistiques prennent la mise en page mobile. Le web à 900 px et plus garde sa barre latérale et ses grilles.

**Écrans d'authentification et icônes (2026-12-17).** Les écrans de connexion, d'inscription, de mot de passe oublié, de vérification en deux étapes (`AuthScreen.tsx`) et de nouveau mot de passe (`ResetPasswordScreen.tsx`) partagent le cadre `AuthLayout.tsx` : panneau violet à gauche (marque, phrase, aperçu de tâches) et formulaire blanc à droite à partir de 900 px de large, formulaire seul en dessous ; champs avec icône et bouton Afficher/Masquer, indicateur de sécurité du mot de passe à l'inscription, six cases pour le code MFA. Les icônes de l'application (`assets/images/icon.png`, `adaptive-icon.png`, `public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`) sont régénérées à partir de la géométrie de `assets/images/logo.png` ; le fond de l'icône adaptative Android passe à `#5B5BD6` dans `app.config.ts`. Les icônes Tauri du bureau ne changent pas.

### 3.2 Scripts

| Commande | Portée | Description |
|---|---|---|
| `pnpm dev` | racine | `turbo run dev --parallel` |
| `pnpm dev:api` | `apps/api` | `nest start --watch` |
| `pnpm dev:app` | `apps/mobile` | `expo start` |
| `pnpm build` | racine | build de tous les paquets puis apps |
| `pnpm build:api` | `apps/api` | `nest build` → `dist/` |
| `pnpm build:web` | `apps/mobile` | `expo export --platform web` → `apps/mobile/dist/` |
| `pnpm lint` | racine | ESLint sur tout le dépôt |
| `pnpm lint:fix` | racine | corrections automatiques |
| `pnpm format` | racine | Prettier `--write` |
| `pnpm typecheck` | racine | `tsc --noEmit` par paquet |
| `pnpm test` | racine | tests unitaires (Vitest) |
| `pnpm --filter @focus/mobile test:coverage` | `apps/mobile` | couverture V8 avec seuils de non-régression (50/50/35/50) |
| `pnpm a11y:audit` | racine | audit AST des `Pressable`/`TextInput` sans libellé accessible |
| `pnpm --filter @focus/api test -- test/e2e.journey.spec.ts` | `apps/api` | parcours E2E HTTP sur la base configurée |
| `pnpm test:watch` | paquet | mode watch |
| `pnpm api:openapi` | `apps/api` | **existe** — génère `apps/api/openapi.json` depuis les schémas de `@focus/contracts` |
| `pnpm api:openapi:check` | `apps/api` | **existe** — échoue si `openapi.json` a dérivé des schémas (utilisé en CI) |
| `pnpm api:token` | `apps/api` | **existe** — signe un jeton d'accès local (`JWT_ACCESS_SECRET` requis) pour appeler l'API à la main |
| `pnpm test:integration` | `apps/api` | à venir — M1, avec Postgres éphémère (Docker) |
| `pnpm test:e2e:web` | racine | à venir — Playwright pas encore installé |
| `pnpm test:e2e:mobile` | racine | à venir — Maestro pas encore installé |
| `pnpm db:migrate` | `apps/api` | à venir — M1, avec Prisma |
| `pnpm db:deploy` | `apps/api` | à venir — M1, avec Prisma (CI/prod) |
| `pnpm db:seed` | `apps/api` | à venir — M1, avec Prisma |
| `pnpm db:reset` | `apps/api` | à venir — M1, avec Prisma (local uniquement) |
| `pnpm db:studio` | `apps/api` | à venir — M1, avec Prisma |
| `pnpm docker:up` / `docker:down` | racine | services locaux |
| `pnpm ios` / `pnpm android` | `apps/mobile` | build natif local |
| `pnpm desktop:dev` | `apps/desktop` | `tauri dev` (V1.1) |

Un script n'est déclaré dans `package.json` que s'il a une cible : un script racine qui pointe vers un script de paquet inexistant échoue au premier appel et donne l'illusion d'un outillage disponible. Les commandes marquées « à venir » ci-dessus sont donc **absentes** de `package.json` et seront ajoutées avec leur cible (Prisma pour `db:*`, Playwright pour `test:e2e:web`, Postgres éphémère pour `test:integration`).

### 3.3 Configuration Turborepo

```jsonc
// turbo.json (cible)
{
  "$schema": "https://turbo.build/schema.json",
  "tasks": {
    "build": { "dependsOn": ["^build"], "outputs": ["dist/**", ".expo/**"] },
    "dev": { "cache": false, "persistent": true },
    "lint": { "dependsOn": ["^build"] },
    "typecheck": { "dependsOn": ["^build"] },
    "test": { "dependsOn": ["^build"], "outputs": ["coverage/**"] }
  }
}
```

---

## 4. Configuration et variables d'environnement

### 4.1 Principes

| Règle | Détail |
|---|---|
| R1 | `.env` n'est **jamais** commité (déjà couvert par `.gitignore` à compléter) ; `.env.example` documente toutes les clés avec des valeurs factices |
| R2 | Chaque application a son propre fichier : `.env` (API), `apps/mobile/.env` (client Expo) |
| R3 | Les variables préfixées `EXPO_PUBLIC_` sont **embarquées dans le bundle** : jamais de secret |
| R4 | La configuration de l'API est validée au démarrage par un schéma Zod ; une variable manquante ou invalide empêche le boot (fail-fast) |
| R5 | Aucun secret dans les logs, les rapports de crash ou les réponses d'erreur |

### 4.2 Variables de l'API (`apps/api/.env`)

| Variable | Obligatoire | Défaut dev | Description |
|---|---|---|---|
| `NODE_ENV` | oui | `development` | `development` \| `test` \| `production` |
| `PORT` | non | `4000` | port HTTP |
| `API_PREFIX` | non | `/api/v1` | préfixe global |
| `APP_ORIGIN` | oui | `http://localhost:8081` | origine autorisée pour CORS et liens |
| `DATABASE_URL` | oui | `postgresql://focus:focus@localhost:5432/focus_dev?schema=public` | connexion PostgreSQL |
| `REDIS_URL` | oui | `redis://localhost:6379` | cache, files, rate limit |
| `JWT_ACCESS_SECRET` | oui | — | ≥ 32 caractères aléatoires |
| `JWT_ACCESS_TTL` | non | `15m` | durée de l'access token |
| `JWT_REFRESH_TTL` | non | `30d` | durée du refresh token |
| `JWT_ISSUER` | non | `focus-api` | claim `iss` |
| `JWT_AUDIENCE` | non | `focus-clients` | claim `aud` |
| `REALTIME_HEARTBEAT_MS` | non | `30000` | intervalle du `ping` WebSocket ; un client sans `pong` au tour suivant est fermé (RF-80) |
| `ARGON2_MEMORY_KIB` | non | `19456` | coût mémoire Argon2id |
| `ARGON2_TIME_COST` | non | `2` | itérations |
| `CORS_ORIGINS` | oui | `http://localhost:8081,http://tauri.localhost,tauri://localhost` | liste séparée par des virgules (web Expo + webview Tauri Windows/macOS/Linux) |
| `RATE_LIMIT_PER_MINUTE` | non | `120` | quota par utilisateur |
| `S3_ENDPOINT` | non | `http://localhost:9000` | stockage objet |
| `S3_REGION` | non | `us-east-1` | région (MinIO l'ignore) |
| `S3_BUCKET` | non | `focus-dev` | bucket pièces jointes |
| `S3_ACCESS_KEY` / `S3_SECRET_KEY` | non | `minio`/`minio123` | identifiants (MinIO local) |
| `S3_FORCE_PATH_STYLE` | non | `true` | requis par MinIO |
| `SMTP_URL` | non | `smtp://localhost:1025` | Forme URL complète, prioritaire ; MailHog en dev ; absent avec `SMTP_HOST` ⇒ e-mails non envoyés |
| `SMTP_HOST` | non | `localhost` | Forme hôte/port/identifiants (MailHog 1025 en dev) ; `SMTP_PORT` défaut `587`, `465` ⇒ TLS implicite |
| `SMTP_PORT` | non | `1025` | Port de soumission ; `587` avec STARTTLS, `465` en TLS implicite |
| `SMTP_USER` / `SMTP_PASSWORD` | non | vide | Authentification ; une paire incomplète n'active aucune authentification |
| `MAIL_FROM` | non | `Focus <no-reply@focus.local>` | expéditeur des e-mails transactionnels |
| `APP_PUBLIC_URL` | non | `http://localhost:8081` | base des liens de réinitialisation |
| `GOOGLE_CLIENT_ID` | non | — | OAuth Google (RF-05), client « Web ». Absent ⇒ routes OAuth en `503` |
| `GOOGLE_CLIENT_SECRET` | non | — | secret du client Google, jamais envoyé au client |
| `GOOGLE_REDIRECT_URI` | non | — | URL de retour déclarée dans Google Cloud, p. ex. `http://localhost:4000/api/v1/auth/oauth/google/callback` |
| `OAUTH_APP_REDIRECT` | non | `APP_PUBLIC_URL` + `/login` | page ou deep link qui reçoit `?oauthCode=` |
| `MAIL_FROM` | non | `Focus <no-reply@focus.local>` | expéditeur |
| `EXPO_ACCESS_TOKEN` | non | — | envoi de push via Expo (prod) |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | non | — | Web Push (V1.1) |
| `SENTRY_DSN` | non | — | erreurs serveur |
| `LOG_LEVEL` | non | `debug` | `fatal`→`trace` |
| `ATTACHMENT_DRIVER` | non | `local` | stockage des pièces jointes : `local` (disque de l'hôte) ou `cloudinary` |
| `ATTACHMENT_DIR` | non | dossier temporaire système | racine du stockage local, pilote `local` seulement |
| `CLOUDINARY_URL` | si `cloudinary` | — | `cloudinary://<api_key>:<api_secret>@<cloud_name>` ; requis quand `ATTACHMENT_DRIVER=cloudinary` |
| `SYNC_RETENTION_DAYS` | non | `90` | rétention du journal de sync |
| `FEATURE_FLAGS` | non | — | `eisenhower=false,pomodoro=false` (V1.x) |

**Sous-ensemble validé au démarrage (état réel).** `apps/api/src/config/env.schema.ts` valide, via Zod, les seules variables que l'API lit aujourd'hui : `NODE_ENV`, `PORT`, `API_PREFIX`, `CORS_ORIGINS`, `JWT_ACCESS_SECRET`, `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL`, `JWT_ISSUER`, `JWT_AUDIENCE`, `ARGON2_MEMORY_KIB`, `ARGON2_TIME_COST`, `SMTP_URL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`, `APP_PUBLIC_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `OAUTH_APP_REDIRECT`, `ATTACHMENT_DRIVER`, `ATTACHMENT_DIR`, `CLOUDINARY_URL`. `DATABASE_URL` est lue directement par Prisma (client et CLI) et n'est pas dupliquée dans le schéma. Le chargement a lieu une fois, à la création de l'application (`AppConfigModule`) :

- une valeur invalide empêche le boot (fail-fast, R4) ; le message cite la variable et la règle, **jamais sa valeur** (S-5/S-12) ;
- `PORT` vide retombe sur `4000`, mais un `PORT` non numérique échoue (jamais de port arbitraire) ;
- `API_PREFIX` doit commencer par `/` et est réellement appliqué (`src/config/http.ts`, partagé par `main.ts` et les tests d'intégration) ; la valeur par défaut `/api/v1` est celle des chemins d'`openapi.json` — la changer impose de régénérer le contrat ;
- `CORS_ORIGINS` est découpé en liste et nettoyé des entrées vides ; les origines locales de la webview Tauri (`http://tauri.localhost` sur Windows, `tauri://localhost` sur macOS/Linux) sont **toujours ajoutées**, même si la variable ne les liste pas. Un `.env` limité au web Expo ne casse donc pas le client desktop.

Les autres lignes du tableau restent la cible : elles seront ajoutées au schéma avec le module qui les consomme (Redis, stockage, e-mail, observabilité), et deviendront obligatoires à ce moment-là. `APP_ORIGIN` et `REDIS_URL` ne sont donc pas encore validés par le schéma.

### 4.3 Variables du client Expo (`apps/mobile/.env`)

| Variable | Obligatoire | Défaut dev | Description |
|---|---|---|---|
| `EXPO_PUBLIC_API_URL` | oui | `http://localhost:4000/api/v1` | base de l'API (émulateur : `http://10.0.2.2:4000/api/v1`) |
| `EXPO_PUBLIC_WS_URL` | non | `ws://localhost:4000` | WebSocket (V1.3) |
| `EXPO_PUBLIC_APP_SCHEME` | non | `focus` | deep links (`focus://`) |
| `EXPO_PUBLIC_SENTRY_DSN` | non | — | erreurs clientes (public par nature) |
| `EXPO_PUBLIC_ENV` | non | `development` | affichage d'un badge d'environnement |
| `EXPO_PUBLIC_FEATURE_POMODORO` | non | `false` | activation UI conditionnelle |

### 4.4 Variables du desktop Tauri (V1.1)

| Variable | Description |
|---|---|
| `TAURI_SIGNING_PRIVATE_KEY` | signature des mises à jour (CI uniquement, secret) |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | mot de passe de la clé |
| `WINDOWS_CERTIFICATE_BASE64` | certificat PFX Authenticode encodé base64 (CI uniquement, secret) |
| `WINDOWS_CERTIFICATE_PASSWORD` | mot de passe du PFX Windows |
| `APPLE_CERTIFICATE` | certificat Developer ID `.p12` encodé base64 (CI uniquement, secret) |
| `APPLE_CERTIFICATE_PASSWORD` | mot de passe du `.p12` |
| `APPLE_SIGNING_IDENTITY` | identité de signature macOS (`Developer ID Application: …`) |
| `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID` | identifiants `notarytool` (mot de passe d'application, jamais le mot de passe du compte) |
| `LINUX_GPG_PRIVATE_KEY`, `LINUX_GPG_KEY_ID` | clé GPG et identifiant de la clé pour la signature détachée des `.deb`/`.AppImage` |
| `FOCUS_WEB_URL` | URL du bundle chargé par la WebView (`http://localhost:8081` en dev) |

### 4.5 Environnements

| Variable | `local` | `preview` | `staging` | `production` |
|---|---|---|---|---|
| `NODE_ENV` | development | production | production | production |
| Base | Docker locale | base éphémère par PR | copie anonymisée | managée + PITR |
| Secrets | `.env` local | secrets CI | coffre | coffre + rotation 90 j |
| `LOG_LEVEL` | debug | info | info | warn |
| Swagger | activé | activé | désactivé | désactivé |

---

## 5. Base de données

### 5.1 Prisma : conventions de schéma

```prisma
// extrait indicatif — apps/api/prisma/schema.prisma
model Task {
  id             String    @id @db.Uuid
  workspaceId    String    @db.Uuid
  projectId      String?   @db.Uuid
  parentId       String?   @db.Uuid
  title          String    @db.VarChar(500)
  description    String?   @db.Text
  status         TaskStatus   @default(TODO)
  priority       TaskPriority @default(NONE)
  dueDate        DateTime? @db.Date
  dueTime        String?   @db.VarChar(5)
  startDate      DateTime? @db.Date
  reminders      String[]  @default([])
  timezone       String    @default("Europe/Paris") @db.VarChar(64)
  completedAt    DateTime? @db.Timestamptz(3)
  sortOrder      Decimal   @db.Decimal(30, 15)
  recurrenceRule String?   @db.VarChar(400)
  recurrenceMode RecurrenceMode @default(FIXED)
  estimateMinutes Int?
  version        Int       @default(1)
  createdAt      DateTime  @default(now()) @db.Timestamptz(3)
  updatedAt      DateTime  @updatedAt @db.Timestamptz(3)
  deletedAt      DateTime? @db.Timestamptz(3)

  workspace Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  project   Project?  @relation(fields: [projectId], references: [id], onDelete: SetNull)
  parent    Task?     @relation("Subtasks", fields: [parentId], references: [id], onDelete: Cascade)
  subtasks  Task[]    @relation("Subtasks")
  tagIds    String[]  @db.Uuid

  @@index([workspaceId, deletedAt])
  @@index([workspaceId, projectId, status, sortOrder])
  @@index([workspaceId, dueDate])
}
```

### 5.2 Migration : cycle de travail

```bash
# 1. Modifier schema.prisma
pnpm db:migrate -- --name add_task_estimate
# 2. Vérifier le SQL généré dans prisma/migrations/<timestamp>_add_task_estimate/migration.sql
# 3. Régénérer le client si nécessaire
pnpm --filter @focus/api prisma:generate
```

| Règle | Détail |
|---|---|
| Nommage | `snake_case` descriptif (`add_habit_entry_unique_index`) |
| Revue | Toute migration est lue en revue de code, y compris le SQL |
| Destructif | `DROP COLUMN` / `ALTER TYPE` interdits dans la même release que le code qui les utilise (expand/contract) |
| Données | Toute migration de données est accompagnée d'un script de vérification idempotent |
| Prod | `prisma migrate deploy` uniquement, jamais `migrate dev` |

**État au 12 décembre 2026 :** les 17 migrations sont appliquées sur la base cible Neon (`neondb`), y compris `20261211171637_add_collaboration` et `20261212120000_project_members` (additive : `ProjectRole` et `ProjectMember`). La sauvegarde `pg_dump` a été prise hors dépôt avant l'application. `prisma migrate status` répond « Database schema is up to date! » et les volumes n'ont pas changé (42 comptes, 109 tâches, 41 espaces).

### 5.3 Requêtes et performance

- `select` explicite en liste : jamais `include: { tasks: true }` non borné.
- Pagination par curseur (`id > cursor ORDER BY id LIMIT n`), pas d'`OFFSET`.
- Requêtes analytiques (`/stats/*`) en `$queryRaw` avec `Prisma.sql`, isolées dans `stats.repository.ts`.
- `EXPLAIN ANALYZE` obligatoire pour toute requête dépassant 50 ms en test.

### 5.4 Sauvegarde et restauration (local)

```bash
# Sauvegarde
docker exec -t focus-postgres pg_dump -U focus focus_dev > backup_$(date +%Y%m%d).sql

# Restauration
cat backup_20261122.sql | docker exec -i focus-postgres psql -U focus -d focus_dev
```

En production : sauvegarde complète quotidienne + WAL continu (PITR), rétention 30 jours, test de restauration trimestriel sur staging (doc 01 §14.4).

---

## 6. API

### 6.1 Génération de la documentation

```bash
pnpm api:openapi        # écrit apps/api/openapi.json (le fichier est commité)
pnpm api:openapi:check  # échoue si le fichier commité ne correspond plus aux schémas
```

**Chaîne de génération.** `apps/api/scripts/generate-openapi.cjs` convertit les schémas Zod de `@focus/contracts` (seule source, R2/R6) avec `zod-to-json-schema` (seule dépendance ajoutée : réécrire les schémas à la main dans l'OpenAPI recréerait la dérive que ce contrôle existe pour détecter). Les schémas imbriqués sont inlinés (`$refStrategy: "none"`) : chaque composant publié est autonome, sans `$ref` vers un sous-chemin d'un autre composant, et il n'y a donc aucun `#/definitions/*` à réécrire. Un contrôle interne vérifie ensuite que **chaque `$ref` pointe sur un composant émis** — une référence cassée fait échouer la génération au lieu de produire un document invalide.

**Part écrite à la main : la table des routes.** Aucun schéma Zod ne porte de métadonnée HTTP (méthode, chemin, statuts, en-têtes) : `paths` est donc décrit explicitement dans le script. Toute nouvelle route doit y être ajoutée ; les schémas, eux, ne sont jamais dupliqués. Document en **OpenAPI 3.1** (JSON Schema 2020-12, donc `anyOf` + `type: "null"` pour les champs nullables, sans traduction `nullable`).

**Détection de dérive.** `openapi.json` est **commité** : la CI exécute `pnpm api:openapi:check`, qui régénère le document en mémoire et le compare octet pour octet au fichier versionné. Toute divergence échoue avec la première ligne fautive, ce qui rend impossible un contrat modifié sans que le fichier suive.

**Pas encore de Swagger UI** : `@nestjs/swagger` n'est pas installé et `http://localhost:4000/docs` ne sert rien aujourd'hui. Le contrat publiable est le fichier généré ; l'UI interactive viendra avec la première route authentifiée, si elle apporte quelque chose.

### 6.2 Authentification — flux complet

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant A as API /auth
    participant DB as PostgreSQL

    C->>A: POST /auth/login { email, password }
    A->>DB: SELECT user, vérifie Argon2id
    A->>DB: INSERT Session (refreshTokenHash, familyId, deviceId)
    A-->>C: 200 { accessToken (15m), refreshToken (30j) }
    Note over C: accessToken en mémoire<br/>refreshToken en SecureStore (mobile)<br/>ou cookie HttpOnly (web)

    C->>A: GET /tasks (Authorization: Bearer ...)
    A-->>C: 401 SESSION_EXPIRED (token expiré)
    C->>A: POST /auth/refresh { refreshToken } (une seule requête, les autres sont en attente)
    A->>DB: vérifie hash, révocation, expiration
    A->>DB: révoque l'ancien, insère un nouveau (même familyId)
    A-->>C: 200 { accessToken, refreshToken }
    C->>A: rejoue les requêtes en attente
```

**Réutilisation détectée** : si un refresh token déjà consommé est présenté, l'API révoque toutes les sessions de la `familyId`, journalise l'événement et renvoie `401 SESSION_REVOKED`. Aucun token n'est jamais stocké en clair.

**État implémenté (2026-11-27, domaine Compte et sécurité).** Le flux complet est couvert par `auth.http.spec.ts` et `account.http.spec.ts` sur une vraie base : `POST /auth/register` (utilisateur + workspace personnel + session, e-mail `citext` unique, Argon2id), `POST /auth/login`, `POST /auth/refresh` (rotation, détection de réutilisation et révocation de la famille), `POST /auth/logout`, `GET /me`. Les refresh tokens sont stockés hachés en SHA-256 ; leur valeur en clair n'est jamais persistée ni journalisée. `AuthGuard` reste global et vérifie le JWT d'accès (issuer, audience, algorithme), `@Public()` ouvre les routes `register`, `login`, `refresh` et les deux routes de réinitialisation.

**Verrouillage (RF-01).** `LoginAttempt` compte les échecs par e-mail normalisé, y compris pour un compte inexistant. Les paliers sont 1, 5 puis 15 minutes ; la réponse est `429` avec `retryAfterSeconds` et le code `auth.too_many_attempts`. Une connexion réussie efface le compteur. Le verrouillage est persistant, donc partagé entre instances.

**Réinitialisation (RF-02).** `POST /auth/password-reset/request` répond toujours `202`, même pour un e-mail inconnu. Le jeton est 32 octets aléatoires, seul son SHA-256 est stocké, sa durée de vie est de 30 minutes et il est à usage unique. La confirmation révoque toutes les sessions. Le port `MAILER` isole SMTP (`SMTP_URL` ou `SMTP_HOST`/`SMTP_PORT`/`SMTP_USER`/`SMTP_PASSWORD`, `MAIL_FROM`, lien basé sur `APP_PUBLIC_URL`) ; les tests injectent une boîte mémoire et aucun jeton n'est journalisé.

**Profil, préférences et suppression (RF-03/04/06/70).** À l'inscription, le mobile envoie le fuseau détecté par `Intl.DateTimeFormat().resolvedOptions().timeZone` (`detectTimezone()`) ; une valeur absente ou invalide laisse le défaut serveur. `PATCH /me` valide le fuseau IANA et met à jour nom, avatar, langue (`fr`/`en`), début de semaine, format d'heure et thème. `GET /auth/sessions` liste les sessions avec plateforme, appareil et dernière activité (`sid` du JWT identifie la session courante) ; `DELETE /auth/sessions/:id` reste scopé à l'utilisateur. `GET /auth/connections` regroupe l'historique par famille. `DELETE /me` exige le mot de passe et le littéral `DELETE`, révoque sessions et jetons, envoie un e-mail de confirmation et positionne `deletionRequestedAt`. `AccountPurgeWorker` purge les comptes dont `deletedAt` dépasse 30 jours au démarrage puis toutes les 24 h (cascade sur workspaces, tâches, projets, sessions et jetons) ; `pnpm --filter @focus/api db:purge` reste disponible pour un ordonnanceur externe. Couverture : `AuthScreen.spec.ts`, `timezone.spec.ts`, `account-purge.service.spec.ts` et `account.http.spec.ts`.

**Export asynchrone (RF-71).** `POST /me/export` crée un `ExportJob` `PENDING` et répond `202`. `ExportWorker` réclame la ligne de façon atomique, construit le JSON complet (profil, espaces, projets, tâches, tags), le stocke en JSONB et passe le job `READY` avec une expiration à 24 h ; un push Expo est envoyé aux appareils actifs, sans conditionner la disponibilité du fichier. `GET /me/export/:id` renvoie le statut et un lien signé (JWT d'audience `focus-export`, 24 h) ; `GET /me/export/:id/download` accepte ce lien sans session, en `Content-Disposition: attachment`. Un job d'un autre compte reste invisible (`404`) et un jeton falsifié est refusé (`403`). Le téléchargement accepte aussi `&format=csv` : le même lien signé renvoie la projection CSV du payload déjà préparé (`account-export-csv.ts`, une ligne par entité, colonne `type`, échappement RFC 4180 et neutralisation des formules de tableur). Couverture : `export.service.spec.ts`, `account-export-csv.spec.ts` et `exports.http.spec.ts` (job, téléchargement JSON et CSV, expiration, cloisonnement).

**Réimport (RF-71).** `POST /me/import` accepte l'export JSON tel quel **et** le CSV produit par l'export, envoyé comme `{ "format": "csv", "content": "…" }`. Le lecteur `account-import-csv.ts` suit RFC 4180 (guillemets, `""`, CRLF, BOM), retrouve les colonnes de l'export (`type`, `id`, `name`, `projectId`, `dueDate`…), ignore les lignes `user` et `workspace` — l'identité vient de la session — et rend les mêmes lignes que le chemin JSON ; un en-tête incomplet ou un guillemet non fermé donne un `400`. L'import reste idempotent (ids présents ignorés, tags de même nom non dupliqués) et un projet absent de l'espace d'accueil laisse la tâche sans projet. Le mobile reconnaît le CSV à son en-tête `type,` et envoie le corps adapté. Couverture : `account-import-csv.spec.ts` et `import.http.spec.ts` (création, idempotence, CSV invalide).

**Bilan hebdomadaire et résumés automatiques (RF-45/RF-52).** `GET /stats/weekly` calcule le bilan dans le fuseau et le début de semaine de l'utilisateur, sept jours toujours présents. `POST /stats/weekly/email` (authentifié, `202`) envoie ce même bilan au compte connecté par le port `MAILER` (`sendWeeklyReview`) : tâches terminées, rappels reportés, minutes suivies. Les deux routes sont publiées dans `openapi.json` (composant `WeeklyReview`).

`DigestWorker` tourne une fois par heure et appelle `StatsService.sendDueDigests` : à **8 h locales**, chaque compte ayant activé `dailySummaryEnabled` reçoit un résumé du jour (tâches ouvertes à échéance et charge estimée, `sendDailySummary`), et le **lundi** le bilan de la semaine (`sendWeeklyReview`). Le service retient la clé `(utilisateur, jour ou semaine)` en mémoire du processus : un même résumé n'est pas renvoyé deux fois, mais un redémarrage pendant l'heure d'envoi peut produire un doublon — la limite est assumée tant qu'aucune table d'historique n'existe. Le worker ne tourne pas sous `NODE_ENV=test` ; le harnais expose `api.stats.sendDueDigests(date)` pour forcer un instant. Couverture : `stats.service.spec.ts`, `stats.http.spec.ts` et `digest.http.spec.ts` (abonné servi une fois, non-abonné ignoré).

**Pièces jointes (RF-21).** `POST /tasks/:id/attachments` reçoit `{ fileName, mimeType, contentBase64 }` (2 Mo décodés au maximum), vérifie que la tâche vit dans le workspace de la session, écrit les octets dans le port `ATTACHMENT_STORAGE` puis crée la ligne `Attachment` (migration `20261209120000_attachments_notifications`). `GET /tasks/:id/attachments` liste, `GET /attachments/:id` renvoie le contenu base64 avec son type, `DELETE /attachments/:id` supprime la ligne puis le fichier. Une pièce jointe d'un autre espace est un `404`. Le mobile lit le fichier choisi avec `expo-document-picker` et `expo-file-system`, vérifie la taille avant l'envoi. Le corps HTTP est plafonné à 4 Mio (`HTTP_BODY_LIMIT_BYTES`, `config/http.ts`) : la limite Fastify par défaut de 1 Mio refusait un fichier d'environ 750 Ko une fois encodé en base64. `AttachmentCleanupService` supprime les fichiers **avant** la purge définitive de la corbeille (`TrashPurgeService`) et avant la purge d'un compte supprimé (`AccountPurgeService`), y compris ceux des sous-tâches emportées par la cascade ; la suppression d'une pièce jointe retire aussi son fichier. Un échec de suppression fichier est journalisé et ne bloque pas la purge.

Le port `ATTACHMENT_STORAGE` a deux implémentations, choisies par `ATTACHMENT_DRIVER`. `local` (défaut) écrit sous `ATTACHMENT_DIR`. `cloudinary` envoie les octets à Cloudinary : `POST /v1_1/<cloud>/raw/upload` en type `private` (authentification Basic avec la clé et le secret, aucune dépendance ajoutée), relecture par une URL signée valable 60 s, suppression par `raw/destroy`. `CLOUDINARY_URL` (`cloudinary://<api_key>:<api_secret>@<cloud_name>`) porte les identifiants ; le schéma refuse le démarrage si le pilote Cloudinary est demandé sans cette variable. Le `public_id` est la clé du port (`workspaceId/attachmentId`) suffixée `.txt` (Cloudinary refuse l'extension `.bin` et impose une extension aux fichiers `raw`) ; l'extension d'origine reste dans la colonne `fileName`. Limite : avec le pilote `local`, le stockage est propre à l'hôte et non répliqué ; `cloudinary` lève cette limite. Couverture : `attachments.http.spec.ts` (fichier de 1,5 Mo, fichier supprimé à la suppression de la pièce jointe, à la purge de la tâche et à la purge d'un compte supprimé), `cloudinary.storage.spec.ts` (envoi, relecture signée, suppression, sans réseau) et `TaskAttachments.spec.tsx`.

**Centre de notifications (RF-53).** Chaque rappel livré écrit une ligne `Notification` (`kind = REMINDER`) via le port `NOTIFICATION_RECORDER` ; un échec d'écriture ne remet pas en cause la livraison. `GET /notifications` pagine par curseur (UUID v7), accepte `unreadOnly` et renvoie `unreadCount` ; `PATCH /notifications/:id/read` est idempotent ; `POST /notifications/read-all` renvoie le nombre de lignes mises à jour. L'écran mobile `/notifications` couvre les quatre états et marque lu au toucher. Les routes et les schémas sont dans `openapi.json`. Couverture : `notifications.http.spec.ts` et `reminders.spec.ts` (un test vérifie l'écriture de l'historique).

**Télémétrie opt-in (RF-72).** `User.telemetryEnabled` vaut `false` par défaut et s'expose dans `GET /me` / `PATCH /me`. `POST /telemetry/events` n'accepte qu'une liste fermée d'événements et des propriétés scalaires courtes ; sans consentement, la réponse reste `204` mais aucune ligne n'est écrite. `TelemetryEvent` ne contient ni `userId`, ni `workspaceId`, ni IP : l'anonymat est structurel. Le mobile n'émet `app_open` que si le réglage est activé, et un échec réseau est silencieux. Couverture : `telemetry.service.spec.ts`, `telemetry.spec.ts` et `exports.http.spec.ts`.

**Membres et rôles (RF-80).** `GET /workspaces/:id/members` liste les membres pour quiconque appartient à l'espace. Un non-membre reçoit `404`, pour ne pas révéler l'existence du workspace. `PATCH` et `DELETE` exigent `OWNER` ou `ADMIN` : un `MEMBER` ou un `VIEWER` reçoit `403`. Le rôle `OWNER` est immuable (`409`), un `ADMIN` ne peut ni toucher un autre `ADMIN` ni nommer un administrateur, et personne ne change son propre rôle. Code : `apps/api/src/modules/workspaces/*` ; tests : `workspaces.http.spec.ts`. Un `VIEWER` reçoit `403` sur toute écriture de `/tasks` (corbeille et sections de projet comprises), `/projects`, `/tags`, `/habits`, `/views`, `/saved-views`, `/time-entries`, `/focus-sessions` et des commentaires de tâche (`WorkspaceWriteGuard`, monté sur ces contrôleurs) et aucune ligne n'est modifiée. Ses propres notifications, préférences et appareils restent modifiables : ce ne sont pas des données du workspace partagé.

**Invitations (RF-80).** `POST /workspaces/:id/invitations` (OWNER/ADMIN) enregistre une invitation de sept jours et envoie le code par le port `MAILER` ; la base ne garde que l'empreinte SHA-256 du jeton. `GET` liste les invitations avec leur statut (`PENDING`, `ACCEPTED`, `REVOKED`, `EXPIRED`), `DELETE` les révoque. `POST /workspaces/invitations/accept` vérifie que l'adresse du compte connecté est celle invitée (`403` sinon), refuse un code expiré (`410`) ou déjà utilisé (`404`) et crée l'adhésion avec le rôle prévu. Un membre déjà présent ne peut pas être réinvité (`409`).

**Code de partage (RF-80).** `POST /workspaces/:id/invite-code` (OWNER/ADMIN) crée une invitation sans adresse : la réponse rend le code en clair une seule fois (`{ code, invitation }`), la base ne garde que son empreinte SHA-256. Le code vaut sept jours et s'accepte une fois par `POST /workspaces/invitations/accept` avec n'importe quel compte connecté. Personne ne se connecte à la place d'un autre : l'acceptation ajoute seulement une adhésion, avec le rôle choisi à la création (`MEMBER`, `VIEWER` ou `ADMIN`). Il se révoque par `DELETE /workspaces/:id/invitations/:invitationId`. Migration `20261213120000_allow_invitation_without_email` (colonne `email` facultative, additive). Couverture : `collaboration.http.spec.ts` (11 tests) et `WorkspaceMembers.spec.tsx` (6 cas). Dans l'application, l'inviteur copie le code depuis le bloc « Membres de l'espace » du détail d'un projet : le champ n'est plus affiché ensuite.

**Présence (RF-80).** `POST /workspaces/:id/presence` réécrit `WorkspacePresence.lastSeenAt` (204), `GET` rend les cent derniers battements avec `isOnline` (moins de deux minutes). Une ligne par membre, jamais d'historique : la table reste petite, au prix d'un état non partagé entre instances.

**Partage d'un projet (RF-80).** Un projet se partage avec d'autres membres du workspace, avec un rôle propre : `MANAGER` ou `CONTRIBUTOR`. `GET /projects/:id/members` rend la liste et `canManage` ; `POST /projects/:id/members` ajoute par adresse e-mail (`role` par défaut `CONTRIBUTOR`, `400` si l'adresse n'appartient pas à un membre du workspace) ; `PATCH` change le rôle ; `DELETE` retire l'accès. Seuls les gestionnaires du projet (`MANAGER`, ou `OWNER`/`ADMIN` du workspace) gèrent le partage : sinon `403`. Personne ne change ni ne retire son propre rôle (`409`). Le créateur du projet en devient `MANAGER` dans la même transaction. Portée des données : un `OWNER`, `ADMIN` ou `VIEWER` du workspace voit tous les projets ; un `MEMBER` ne voit que les projets partagés avec lui (liste et lecture), ne peut y écrire qu'en tant que `CONTRIBUTOR` ou `MANAGER`, et ne voit dans l'Inbox que les tâches qu'il a créées ou qui lui sont assignées. Le partage ne remplace pas l'invitation à l'espace. Le pull de sync ne transporte que les changements des projets partagés, le snapshot ne contient que leurs tâches, et la corbeille suit la même portée. Code : `apps/api/src/modules/projects/*` ; tests : `project-sharing.http.spec.ts` (8 tests).

**Bascule d'espace (RF-80).** `POST /auth/workspaces/switch` reçoit `{ workspaceId }`, vérifie l'adhésion en base (`404` sinon, sans révéler l'existence de l'espace) et signe un nouveau jeton pour cet espace. La route est conservée pour l'API, mais l'application ne l'appelle plus : ni le bloc « Membres de l'espace » ni la page `/join` n'affichent de bouton « Basculer ». Chaque personne garde son propre compte.

**Assignation et commentaires (RF-80).** `PATCH /tasks/:id` accepte `assigneeId` ; dans un projet partagé, seul un `MANAGER` du projet (ou un gestionnaire du workspace) assigne, et l'assigné doit être membre du projet (`400` sinon) ; `null` retire l'assignation. Pour une tâche sans projet, l'assigné doit être membre du workspace (`400` sinon). `GET`/`POST /tasks/:id/comments` et `DELETE /tasks/:id/comments/:commentId` sont scopés par workspace (tâche absente = `404`) ; un commentaire se supprime par son auteur ou par un `OWNER`/`ADMIN`. Migration `20261211171637_add_collaboration`, additive seulement. Couverture : `collaboration.http.spec.ts` (9 tests) et les 17 tests de `workspaces.http.spec.ts`.

**Partage dans l'application (RF-80).** Le détail d'un projet montre un bloc « Partager le projet » : liste des membres et de leurs rôles, ajout par adresse, changement de rôle et retrait, uniquement quand le serveur répond `canManage`. Les quatre états sont couverts (chargement, erreur avec réessai, vide, contenu), les cibles font 44 px et les textes passent par `fr`/`en`. Le détail d'une tâche propose l'assignation parmi les membres du projet, et le champ n'est envoyé que s'il change. Code : `apps/mobile/src/features/collaboration/components/ProjectSharing.tsx`, `apps/mobile/src/features/projects/api/use-projects.ts`, `apps/mobile/src/features/tasks/components/TaskDetailScreen.tsx`. L'interface n'a été vérifiée ni sur appareil ni dans un navigateur.

**Collaboration dans l'application (RF-80).** `GET /workspaces` donne les espaces du compte avec `isCurrent`. La gestion des membres de l'espace vit désormais dans le détail d'un projet, bloc « Membres de l'espace » : liste des membres et rôles, invitation par e-mail (adresse + rôle `MEMBER`/`VIEWER`/`ADMIN`), code partageable et invitations en cours avec révocation. L'ancienne route `/members` est supprimée. L'acceptation a ses propres pages : `/join` avec un champ de code, et `/invite/:code` pour un lien qui préremplit le code. Chaque page couvre la session fermée (invitation à se connecter), l'erreur avec réessai, l'état vide et le contenu. Un lien ouvert sans session ne perd pas son code : la page passe à `/login?next=<code>` et, la connexion faite, la personne revient sur `/invite/:code` avec le code prérempli (`inviteCodeFromParam` n'accepte qu'un code, jamais un chemin libre). Après acceptation, la personne rejoint l'espace avec son propre compte, sans bascule. Les commentaires apparaissent dans le détail d'une tâche, avec l'auteur, la date, l'ajout et la suppression par l'auteur. Les cibles font 44 px et les textes passent par `fr`/`en`. Code : `apps/mobile/app/{join.tsx,invite/[code].tsx}`, `apps/mobile/src/features/collaboration/*`, `apps/mobile/src/data/{workspaces,comments}/*`. Tests : `WorkspaceMembers.spec.tsx` (6 cas), `JoinScreen.spec.tsx` (4 cas), `invite-return.spec.ts` (4 cas) et la parité des catalogues `i18n`. Ces écrans n'ont été vérifiés ni sur appareil ni dans un navigateur.

**Couleur de projet (RF-10).** Les douze teintes de `PROJECT_COLORS` ont un token dans `packages/design-tokens/src/tokens.ts` (`projectColorTokens`), avec une surface et une encre lisibles en clair comme en sombre. La liste des projets colore la tuile et l'icône du dossier ; le détail affiche une pastille dans le sélecteur et applique la teinte au choix sélectionné. Un projet sans couleur garde la teinte neutre du thème. Aucun code hexadécimal ne vient du client.

**Connexion Google (RF-05).** `GET /auth/oauth/google` redirige vers le consentement Google avec un `state` signé (10 min). Le retour `GET /auth/oauth/google/callback` échange le code côté serveur avec `GOOGLE_CLIENT_SECRET`, lit le profil sur `openidconnect.googleapis.com` et refuse un e-mail non vérifié. La liaison se fait d'abord par l'identité stable (`sub`), puis par l'e-mail vérifié ; sinon un compte est créé avec un mot de passe nul et un espace personnel. Le navigateur repart vers `OAUTH_APP_REDIRECT` avec un jeton d'échange de deux minutes, que `POST /auth/oauth/exchange` convertit en session (ou en défi MFA). Un compte sans mot de passe ne peut pas utiliser `POST /auth/login` ; il en définit un avec `POST /auth/password/change` et le seul `newPassword`, sans mot de passe actuel. La réinitialisation par e-mail reste l'autre chemin. La suppression du compte reste possible : `DELETE /me` n'exige que `confirmation: "DELETE"` quand `passwordHash` est nul, et vérifie le mot de passe quand il existe. `GET /me` expose `hasPassword` ; l'écran Réglages masque le champ mot de passe de la suppression quand il vaut `false`. Couverture : `oauth.http.spec.ts`, `google-oauth.client.spec.ts`, `AuthScreen.spec.tsx`.

**Limites assumées.** La MFA et l'OAuth restent en V1.2/V1.1. L'envoi d'e-mail est synchrone après la réponse HTTP (pas encore de job BullMQ) ; le worker d'export utilise le même polling de 30 s que les rappels, remplaçable par BullMQ. `pnpm api:token` reste disponible en développement pour signer un jeton hors ligne.

### 6.3 Exemples d'appels

**Créer une tâche**

```bash
curl -X POST http://localhost:4000/api/v1/tasks \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: 018f2c3a-9a1e-7b3c-8f2a-1c2d3e4f5a6b" \
  -d '{
    "projectId": null,
    "title": "Préparer la revue de sprint",
    "priority": "HIGH",
    "dueDate": "2026-11-23",
    "dueTime": "09:30",
    "timezone": "Europe/Paris",
    "tagIds": [],
    "reminders": [],
    "recurrenceMode": "FIXED",
    "estimateMinutes": 45
  }'
```

Réponse `201` :

```json
{
  "id": "0192f3ca-7b1d-7c2e-9f4a-2b6c8d0e1f23",
  "workspaceId": "0192f3c0-1a2b-7c3d-8e4f-5a6b7c8d9e0f",
  "projectId": null,
  "title": "Préparer la revue de sprint",
  "status": "TODO",
  "priority": "HIGH",
  "dueDate": "2026-11-23",
  "dueTime": "09:30",
  "timezone": "Europe/Paris",
  "version": 1,
  "createdAt": "2026-11-22T14:05:11.482Z",
  "updatedAt": "2026-11-22T14:05:11.482Z"
}
```

**Lister les tâches d'aujourd'hui**

```bash
curl -s "http://localhost:4000/api/v1/tasks?status=TODO,IN_PROGRESS&dueTo=2026-11-22&limit=50" \
  -H "Authorization: Bearer $ACCESS_TOKEN"
```

**Pousser des mutations hors ligne**

```bash
curl -X POST http://localhost:4000/api/v1/sync/push \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "deviceId": "0192f3d0-1111-7aaa-8bbb-ccccddddeeee",
    "mutations": [
      {
        "clientMutationId": "0192f3d1-2222-7aaa-8bbb-ccccddddeeee",
        "entityType": "task",
        "entityId": "0192f3ca-7b1d-7c2e-9f4a-2b6c8d0e1f23",
        "operation": "UPDATE",
        "baseVersion": 1,
        "payload": { "status": "DONE" }
      }
    ]
  }'
```

Réponse `200` :

```json
{
  "results": [
    {
      "clientMutationId": "0192f3d1-2222-7aaa-8bbb-ccccddddeeee",
      "status": "applied",
      "entityId": "0192f3ca-7b1d-7c2e-9f4a-2b6c8d0e1f23",
      "version": 2,
      "server": { "id": "0192f3ca-...", "status": "DONE", "version": 2, "completedAt": "2026-11-22T14:09:02.001Z" }
    }
  ],
  "cursor": 1058
}
```

Statuts de résultat : `applied`, `conflict` (avec `server` renseigné), `rejected` (avec `code` et `reason`).

**Pull**

```bash
curl -s "http://localhost:4000/api/v1/sync/pull?since=1042&limit=500" \
  -H "Authorization: Bearer $ACCESS_TOKEN"
```

Réponse : `{ "changes": [...], "nextCursor": 1058, "hasMore": false }`. Curseur trop ancien : `410` avec `code: "SYNC_CURSOR_EXPIRED"` → appeler `/sync/snapshot`.

#### 6.3.1 Miroir local hors ligne (M1)

Le client conserve une copie en lecture des tâches, projets et tags (RF-61) et peut la réinitialiser (RF-64).

| Élément | Détail |
|---|---|
| Instantané | `GET /api/v1/sync/snapshot` remplit la collection `tasks` et les métadonnées `cursor`/`lastSyncAt` ; les listes `/projects` et `/tags` complètent le miroir. |
| Base native | `expo-sqlite`, fichier `focus-offline.db` : `offline_entities(collection, id, payload)` + `offline_meta(key, value)`. Une entrée illisible est ignorée et comptée pour guider la réinitialisation. |
| Web | Même contrat via `localStorage` (`focus.offline.*`) : l'export Expo ne charge pas le module natif SQLite. |
| Lecture | `createCachedTaskRepository` sert la copie locale (filtres et tri reproduits, première page) dès qu'une requête échoue sans réponse et qu'un instantané existe. Une réponse serveur en erreur (4xx/5xx) n'est jamais masquée par le miroir. |
| Écriture (RF-62) | `createCachedTaskRepository` applique la mutation au miroir : les créations passent toujours par `offline_outbox` avec un `clientMutationId` UUID v7 et un id client (idempotence), les mises à jour et suppressions y basculent sur erreur réseau. Le rejeu à la reconnexion envoie les mutations dans l'ordre (`CREATE` avant `UPDATE`), aligne `baseVersion` sur la version serveur et retire les entrées appliquées ; les rejets sont retirés et signalés par le bandeau. L'outbox survit à la réinitialisation (RF-64) et au kill de l'app. |
| Conflits (RF-63) | Sur un résultat `conflict`, la version locale complète et la version serveur sont conservées dans `offline_conflicts` (SQLite ou `localStorage`). Réglages → section « Conflits de synchronisation » propose garder le serveur, garder la version locale (re-enqueue `UPDATE` avec `baseVersion` serveur), ou fusionner uniquement la description. Une suppression locale reste un `DELETE` explicite. |
| Bandeau | `ConnectionBanner` affiche en ligne/hors ligne, la dernière synchronisation, la synchronisation en cours et son échec. |
| Réinitialisation | Réglages → « Réinitialiser les données locales » : vide la copie et le curseur, conserve `deviceId` et l'outbox RF-62, puis force un instantané complet. |
| Propagation | RF-60 : en session et en ligne, un pull incrémental `/sync/pull` toutes les 2 s applique les `SyncChange` au miroir (UPSERT/DELETE), avance le curseur puis invalide `tasks`, `projects`, `tags`, `views` et l'état hors ligne. Aucun polling en arrière-plan. Chaque pull calcule `latencyMs` depuis le `changedAt` le plus récent ; la valeur est exposée dans `connection-store` et affichée dans Réglages. Le seuil testé est < 5 s (`sync-watcher.spec.ts`, E2E HTTP). |

Code : `apps/mobile/src/data/offline/*` (`sync-watcher.ts` pour RF-60), `apps/mobile/src/features/offline/*`. Vérifications : `pnpm --filter @focus/mobile test` et `pnpm --filter @focus/mobile typecheck` ; `sync-watcher.spec.ts` couvre UPSERT, DELETE, pagination et payload illisible, `offline-store.spec.ts` l'application du journal et l'avancement du curseur.

### 6.4 Conventions d'erreur et de validation

Le détail du format `application/problem+json` et la liste des codes sont dans doc 01 §10.2. Côté client, l'intercepteur Axios normalise :

```ts
// forme d'erreur manipulée par l'UI — jamais un message brut du serveur
type AppError = {
  code: ErrorCode;          // 'VALIDATION_ERROR' | 'CONFLICT_VERSION' | ...
  status: number;
  message: string;          // clé i18n, pas une phrase
  fields?: Record<string, string>;
  requestId?: string;
};
```

Les messages affichés proviennent **toujours** de la clé i18n, jamais du texte serveur (doc 04 §i18n).

### 6.5 Concurrence et idempotence

| Mécanisme | Usage |
|---|---|
| `If-Match: "3"` | `PATCH` sur une entité ; `409 CONFLICT_VERSION` si la version a changé |
| `Idempotency-Key` | `POST` de création (évite les doublons après retry réseau) ; réponse mise en cache 24 h dans Redis |
| `clientMutationId` | Idempotence du `/sync/push`, persistée avec la mutation appliquée |

### 6.6 WebSocket — temps réel de collaboration (RF-80)

**État implémenté (2026-12-14).** Le canal est monté sur le même serveur HTTP que Fastify (un seul port, un seul certificat) :

```text
ws://<api>/api/v1/realtime?token=<access token>
```

- **Authentification** : jeton d'accès signé (même secret, `iss`, `aud` que `AuthGuard`), vérifié au handshake ; l'adhésion au workspace est relue en base. Un jeton absent, expiré ou non membre ferme le socket en `4401`, et le client ne réessaie pas avec le même jeton.
- **Abonnement** : le workspace vient des claims du jeton, jamais d'un message client (N-3). Le serveur envoie `{"type":"ready","workspaceId":"…"}` puis les événements de cet espace uniquement.
- **Événements** : `task.created`, `task.updated`, `task.deleted`, `comment.created`, `comment.deleted`, `presence.updated` — `{ type, workspaceId, entityId, actorId, at }`, schéma `realtimeEventSchema` de `@focus/contracts`.
- **Client** : `apps/mobile/src/data/realtime` ouvre le socket quand la session est ouverte et invalide les requêtes TanStack concernées (`["tasks"]`, `["views"]`, `["projects"]`, `["comments"]`, `["workspaces"]`). Reconnexion après 3 s. Sur un `4401` (jeton expiré), il rafraîchit la session, puis rouvre le socket avec le nouveau jeton ; une seule tentative, pour ne pas boucler.
- **Battement de cœur** : le serveur envoie un `ping` toutes les `REALTIME_HEARTBEAT_MS` (30 s par défaut). Sans `pong` au tour suivant, le socket est terminé. Le client WebSocket natif répond seul.
- **Limite** : diffusion en mémoire, donc mono-instance. Une seconde instance nécessiterait un bus (Redis Pub/Sub) ; ce n'est pas fait.
- **Dépendance** : `ws` (serveur) est ajouté à l'API. Il n'a aucune dépendance transitive, contrairement à `socket.io`, qui aurait aussi imposé un client côté mobile. Le client utilise le `WebSocket` natif d'Expo/React Native.

Tests : `realtime.ws.spec.ts` (refus du handshake, portée par espace, latence sous 2 s, p95 sur dix créations).

---

## 7. Configuration des clients

### 7.1 Client HTTP (Axios)

Le client réel vit dans `apps/mobile/src/data/http/client.ts` : il valide chaque réponse avec le schéma `@focus/contracts`, normalise les erreurs en `AppError` (clé i18n), injecte le jeton d'accès et sérialise les rafraîchissements 401 concurrents derrière une seule requête `/auth/refresh`.

**Rappels et notifications (2026-11-28).** `TaskDetailScreen` édite les rappels absolus et les décalages relatifs (à l'heure, 5/15/30 min, 1 h, 1 j) dans la limite de cinq par tâche. Après chaque mutation confirmée, `reminderSync` annule puis replanifie les notifications locales Android via `expo-notifications` (canal `reminders`), en reportant hors plage silencieuse avec le texte « Rappel reporté ». L'activation dans Réglages demande la permission au moment de l'usage, enregistre l'appareil (`POST /devices`) avec le jeton Expo quand il est disponible (dans Expo Go, aucun jeton n'est demandé : le push distant y disparaît en SDK 53, la notification locale reste planifiée), et permet de désactiver les notifications par catégorie (rappels, résumé, collaboration), de définir la plage silencieuse et de couper cet appareil. La déconnexion annule les notifications locales et retire le jeton. Code : `apps/mobile/src/data/notifications/*`, `apps/mobile/src/features/notifications/*`, `apps/api/src/modules/reminders/*` ; tests : `reminders.spec.ts` (API), `reminder-planning.spec.ts`, `reminder-sync.spec.ts`, `push-registration.spec.ts`, `push-adapter-instance.native.spec.ts`, `NotificationsSection.spec.tsx`.

**Push distant hors Expo Go (SDK 53).** Expo Go affiche l'avertissement `expo-notifications` et n'enverra plus de push distant à partir du SDK 53 ; l'adaptateur ne demande donc aucun jeton dans Expo Go, seule la notification locale reste planifiée. Pour tester le push distant, utiliser un development build : `pnpm --filter @focus/mobile exec eas build --profile development --platform android` (profil `developmentClient: true` dans `eas.json`), installer l'APK produit, puis lancer `pnpm --filter @focus/mobile exec expo start --dev-client`. Le jeton Expo s'appuie sur le `projectId` EAS déjà déclaré dans `app.config.ts` ; sans lui, `getExpoPushTokenAsync` échoue et l'adaptateur renvoie `null`.

**Écrans Tâches et projets (2026-11-27).** `TasksScreen` combine recherche, statut, priorité, échéance, tags, projet/Inbox, tri et inclusion des terminées dans des puces retirables ; la saisie rapide affiche un aperçu de ce qui sera créé (`demain 9h30 !haute #admin @ClientA *hebdo`). `TaskDetailScreen` édite tous les champs (statut, priorité, projet, dates, heure, estimation, tags, rappels, RRULE, mode de récurrence), prévisualise le Markdown limité et gère les sous-tâches. `TrashScreen` restaure tâches et projets ; `TagsScreen` crée, renomme et supprime les tags. Le réordonnancement se fait par appui long puis flèches haut/bas (le glisser-déposer natif reste une amélioration d'ergonomie, pas un changement de contrat) et appelle les endpoints bulk, donc l'ordre fractionnaire reste persistant et synchronisé.

```ts
// apps/mobile/src/data/http/client.ts — cible
const http = axios.create({
  baseURL: process.env.EXPO_PUBLIC_API_URL,
  timeout: 15_000,
  headers: { "X-Client-Platform": Platform.OS, "X-Client-Version": appVersion },
});

http.interceptors.request.use((config) => {
  const token = useSessionStore.getState().accessToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  config.headers["X-Request-Id"] = uuidv7();
  return config;
});

// file d'attente de refresh : une seule requête /auth/refresh pour N 401 simultanés
```

### 7.2 Exposition du bundle web

```bash
pnpm build:web
# sortie : apps/mobile/dist/
# à servir avec fallback SPA (toutes les routes -> index.html)
```

L'export n'aboutit que si le mode de résolution de §2.2 est respecté (`node-linker=hoisted`) et si `query-string` est déclaré par l'app (§2.2.1) : sinon Metro échoue sur les dépendances internes d'`expo-router`. La sortie `web.output: "static"` génère une page HTML par route (`index.html`, `_sitemap.html`, `+not-found.html`) et un bundle unique dans `_expo/static/js/web/`.

Le service worker (Workbox) met en cache le shell applicatif uniquement ; les données sont gérées par SQLite/`localStorage` applicatif, pas par le service worker (évite les incohérences de cache HTTP sur des données personnelles).

### 7.3 App desktop Tauri (V1.1)

| Étape | Commande |
|---|---|
| Développement | `pnpm dev:desktop` (Expo dev server sur `:8081`, chargé par `build.devUrl`) |
| Build | `pnpm --filter @focus/mobile build:web` puis `pnpm --filter @focus/desktop build` |
| Build de contrôle (sans optimisation longue) | `pnpm --filter @focus/desktop build:debug` |
| Sorties | `src-tauri/target/{debug,release}/bundle/{msi,nsis,dmg,deb,appimage}` |

Configuration de `src-tauri/tauri.conf.json` : `build.devUrl` = `http://localhost:8081`, `build.frontendDist` = `../../mobile/dist` (export `web.output: "static"`), `bundle` actif (icônes `icons/`, catégorie, description), `app.security.csp` sans code distant (`script-src 'self' 'unsafe-inline'`, `connect-src` limité à l'API, `ws:` et `wss:`). Les capacités sont explicites dans `src-tauri/capabilities/default.json` : `core:default`, fenêtre (show/hide/set-focus), `autostart:default`, `notification:default`, `global-shortcut` (register/unregister/is-registered) et `updater:default`. Les icônes sont générées par `pnpm exec tauri icon src-tauri/app-icon.png`.

Côté Rust (`src-tauri/src/`) : le tray (`tray.rs`) utilise l'icône du bundle sans `unwrap()`, un menu Afficher/Quitter et le clic gauche ; la fermeture de fenêtre la range dans le tray (`on_window_event`) ; `CmdOrCtrl+Shift+F` ramène la fenêtre au premier plan (`tauri-plugin-global-shortcut`) ; `commands.rs` enregistre `show_main_window`, `send_notification` (notification native immédiate via `NotificationExt`), `schedule_notification` / `cancel_scheduled_notification` (minuteur Rust qui survit au masquage dans le tray), `is_autostart_enabled` / `set_autostart` (interrupteur des Réglages) et `quit_app`. La clé publique de l'updater est publiée dans `plugins.updater.pubkey` ; restent hors périmètre la signature des installateurs (certificats Windows EV et macOS Developer ID), l'endpoint de mise à jour et le Web Push serveur (application fermée).

Côté notifications Web/Desktop (RF-50/RF-51) : `apps/mobile/public/sw.js` fournit un service worker minimal (affichage, clic qui ramène la fenêtre, gestion `push` prête pour un futur serveur) ; `data/notifications/local-notification.ts` demande la permission navigateur, prépare le service worker à l'activation (même si la permission est déjà accordée) et planifie les rappels ainsi que la fin de cycle Pomodoro. Dans Tauri, les mêmes appels passent par les commandes natives. Le Web Push serveur reste à implémenter (clés VAPID, abonnement durable et job de rappel).

### 7.4 Raccourcis clavier (RF-36)

Les raccourcis font partie du bundle web : ils valent donc dans le navigateur comme dans la coque Tauri V1.1, qui charge le même export. Le natif Android n'écoute pas de clavier physique.

| Touche | Action | Portée |
|---|---|---|
| `j` / `k` | tâche suivante / précédente ; la ligne sélectionnée prend un liseré d'accent | `TasksScreen` |
| `Entrée` | ouvrir la tâche sélectionnée, sauf quand un bouton, un lien ou une case a le focus : ce contrôle garde alors son activation native | `TasksScreen` |
| `x` | terminer ou rouvrir la tâche sélectionnée (`PATCH` versionné, même chemin que la case) | `TasksScreen` |
| `c` | placer le curseur dans la création rapide | `TasksScreen` |
| `/` | placer le curseur dans la recherche | `TasksScreen` |
| `Échap` | fermer la feuille des raccourcis, vider la sélection et les champs | shell + liste |
| `1`–`6` | Mes tâches, Aujourd'hui, À venir, Calendrier, Kanban, Matrice | shell (`WebShell`) |
| `?` | ouvrir la feuille des raccourcis, aussi accessible par le bouton `?` de la barre supérieure | shell |

Architecture : `features/shortcuts/shortcut-keys.ts` porte la table et `resolveShortcut`, une fonction pure testée sans DOM ; `use-keyboard-shortcuts.ts` n'ajoute qu'un écouteur `keydown`, et seulement sur le Web. La saisie est respectée : dès qu'un `input`, un `textarea`, un `select` ou un `contenteditable` a le focus, seule la touche `Échap` est interceptée ; les combinaisons `Ctrl`/`Alt`/`Meta` restent au navigateur et au système. Les vues numérotées, la feuille et la navigation lisent la même table `VIEW_SHORTCUTS`. La sélection de liste est bornée par `nextSelectionIndex` (`features/tasks/utils/selection.ts`). Elle est seulement surlignée : pas de calcul d'offset ni de défilement forcé, la page restant un conteneur de défilement ordinaire, ce qui évite de dépendre de l'imbrication des mesures de mise en page.

Vérifications : `shortcut-keys.spec.ts` (touches de la demande, six vues, neutralisation dans un champ, contrôle focalisé qui garde `Entrée`, combinaisons système, détection des champs et des contrôles activables) et `selection.spec.ts` (bornes de la sélection) ; `pnpm --filter @focus/mobile typecheck`, `lint` et `test`.

---

## 8. Tests

### 8.1 Pyramide et outils

```mermaid
flowchart TB
    e2e["E2E — Playwright (web), Maestro (Android)<br/>~25 scénarios"]
    int["Intégration — Vitest + Postgres éphémère<br/>repositories, modules, sync"]
    unit["Unitaires — Vitest<br/>services, policies, parseurs, hooks, utils"]
    e2e --> int --> unit
```

| Niveau | Outil | Portée | Cible |
|---|---|---|---|
| Unitaire | Vitest | fonctions pures, services isolés, parseur de création rapide, calcul RRULE, politiques de rôle | ≥ 80 % lignes sur le domaine |
| Composant | React Native Testing Library | composants critiques (carte de tâche, formulaire, minuteur) | parcours clés |
| Intégration API | Vitest + `@testcontainers/postgresql` | modules NestJS avec vraie base, migrations appliquées | tous les modules MVP |
| Contrat | Vitest + `openapi.json` | cohérence Zod ↔ OpenAPI | bloquant |
| E2E web | Playwright | inscription → tâche → aujourd'hui → kanban → sync | 25 scénarios |
| E2E mobile | Maestro | création rapide, complétion, hors ligne | 10 scénarios |
| Charge | k6 | `/sync/pull`, `/tasks` | doc 02 RNF-03..06 |

Côté mobile, les tests de composants tournent sous Vitest via `vitest-native` (Vitest 4 dans `apps/mobile` uniquement) : le plugin transforme les sources Flow de React Native, mocke la frontière native et branche RNTL. Les hooks TanStack Query sont mockés au niveau du module (`vi.mock`), ce qui garde les composants testés sans réseau ni cache.

### 8.2 Commandes

```bash
pnpm test                                   # unitaires + intégration HTTP (tout le monorepo)
pnpm --filter @focus/api test:watch         # watch sur l'API
```

Les commandes suivantes arriveront avec leur cible : `test:e2e:web` Playwright, `test:e2e:mobile` Maestro. Elles ne sont volontairement pas déclarées dans `package.json` tant qu'elles échoueraient (voir §3.2).

Les tests HTTP démarrent la vraie application Nest sur un port éphémère et utilisent la **vraie base** : `test/global-setup.ts` vérifie que les migrations sont appliquées (sinon `prisma migrate deploy`), chaque fichier crée ses propres utilisateurs et workspaces (UUID v7) puis les supprime en fin d'exécution. `DATABASE_URL` est donc requis pour `pnpm test`. La CI fournit un service PostgreSQL 16 et le même harnais s'exécute sans Docker local.

### 8.3 Tests de convergence (obligatoires, sync)

Scénarios minimaux, exécutés en intégration et en E2E :

| ID | Scénario | Attendu |
|---|---|---|
| SYNC-01 | Deux clients créent une tâche hors ligne avec le même titre | 2 tâches distinctes (UUID différents), aucun doublon après push |
| SYNC-02 | Client A modifie le statut, client B modifie la priorité, push concurrent | les deux champs sont appliqués (fusion par champ), `version` cohérente |
| SYNC-03 | Client A supprime, client B modifie 10 s plus tard | suppression retenue, modification conservée en `conflictCopy` |
| SYNC-04 | Push du même lot deux fois (retry réseau) | une seule application (idempotence `clientMutationId`) |
| SYNC-05 | Curseur antérieur à la rétention | `410 SYNC_CURSOR_EXPIRED` puis `snapshot` réussi |
| SYNC-06 | 500 mutations aléatoires sur 2 clients | état final identique sur les deux clients et le serveur |
| SYNC-07 | Coupure réseau pendant un push | aucune mutation perdue, reprise sans doublon |

### 8.4 Harnais p95 (RNF-01 à RNF-09)

`apps/api/test/perf/p95.perf.ts` mesure les RNF de latence qui dépendent du serveur, avec le volume cible du cahier des charges.

```bash
# Postgres local migré (doc 03 §2.4), puis :
pnpm --filter @focus/api perf:p95
```

| Élément | Valeur |
|---|---|
| Volume | 10 000 tâches insérées directement (Prisma), hors mesure |
| Chemin mesuré | HTTP → Fastify → Nest → Prisma → Postgres, vraie authentification |
| Échantillons | 30 par mesure, 3 échauffements ignorés |
| RNF-03 lectures | liste paginée, détail, Aujourd'hui, À venir, Kanban, projets + tags — p95 < 200 ms |
| RNF-04 écritures | création, mise à jour `If-Match`, complétion — p95 < 350 ms |
| RNF-05 recherche | `?q=` sélectif (1 % des lignes) et large sur 10 000 tâches — p95 < 150 ms |
| RNF-06 synchronisation | push puis pull contenant la mutation — p95 < 5 s (partie serveur ; l'inter-appareils réel demande deux clients) |

Le harnais refuse une base non locale (`PERF_ALLOW_REMOTE=1` pour une base jetable) : il insère 10 000 lignes et supprime son workspace en sortie (AGENTS O7). Il retourne un code non nul dès qu'un p95 dépasse son seuil : c'est une barrière, pas un rapport consultatif.

Premier passage mesuré (2026-12-08, PostgreSQL 18 local, 10 000 tâches) : détail 9 ms, liste 41 ms, écritures 24 à 31 ms, recherche sélective 19 ms, push → pull 39 ms — sous les seuils. En revanche `views/today` (p95 1 182 ms), `views/upcoming` (899 ms), `views/kanban` (1 096 ms) et la recherche large `tache` (209 ms) dépassent : les trois vues chargeaient toutes les lignes correspondantes sans borne (`prisma-views.repository.ts`), soit 2 500 à 10 000 cartes sérialisées par requête.

Deuxième passage, après bornage des vues (2026-12-08) : **Aujourd'hui 54 ms**, **À venir 6 ms**, **Kanban 42 ms**. Chaque section, jour ou colonne renvoie au plus `VIEW_SECTION_LIMIT = 50` cartes, tandis que `count`, `estimateMinutes` et la charge du jour viennent d'un agrégat SQL sur la même condition : l'affichage est borné, les compteurs restent exacts, et `hasMore` signale la troncature à l'écran.

Troisième passage, après stabilisation de la recherche (2026-12-08) : **les 12 cibles passent, sur trois exécutions consécutives** (code de sortie 0 à chaque fois). Dernière mesure : Aujourd'hui 51 ms, À venir 5 ms, Kanban 72 ms, détail 8 ms, liste 50 ms, recherche sélective 128 ms, **recherche large 98 ms**, écritures 15 à 19 ms, push → pull 24 ms.

Quatrième passage, sur le banc de RF-80 (2026-12-10, PostgreSQL 18 local, 10 000 tâches, sortie de `perf:p95` code 0) : liste paginée p95 24,5 ms, détail 3,1 ms, Aujourd'hui 49,7 ms, À venir 6,6 ms, Kanban 53,1 ms, projets + tags 6,6 ms, création 16,5 ms, mise à jour 16,4 ms, complétion 12,0 ms, recherche sélective 35,3 ms, recherche large 33,6 ms, push → pull 23,7 ms. Les douze mesures sont sous leur seuil.

La recherche large `tache` auparavant mesurée à 209 ms, 2 249 ms puis 136 ms est stable : 88 ms, 68 ms et 98 ms. La cause était la pré-sélection de **tous** les ids (`SELECT "id" ... @@ plainto_tsquery`, ~10 000 lignes) puis un `id IN (...)` de 10 000 valeurs : le plan et la compilation JIT changeaient d'une exécution à l'autre. La page est maintenant calculée en SQL, filtres, tri et curseur compris, et ne rend que `limit + 1` ids (`searchPageIds`, `apps/api/src/modules/tasks/prisma-task.repository.ts`). `tasks.organization.http.spec.ts` couvre recherche + filtre de statut + tri + curseur (`RF-27 — recherche filtrée et paginée`). Un test de parité (`tasks.search-parity.http.spec.ts`) compare, dans un même workspace où le jeton est présent partout, la traversée paginée avec et sans `q` pour les cinq tris et les filtres statut/priorité/échéance/inbox/includeCompleted/projet/tags : toute divergence de filtre, d'ordre ou de curseur entre SQL et Prisma casse l'égalité des ids.

Il ne couvre pas RNF-01 (trace de démarrage Android), RNF-02 (Lighthouse CI), RNF-07 (fps de défilement), RNF-08 (taille APK produite par EAS) ni RNF-09 (mémoire, profilage natif) : ces mesures exigent un appareil, un build ou un profileur, pas une latence serveur. Le rapport les liste à chaque exécution pour qu'aucun de ces seuils ne passe pour vérifié. La cible k6 de la doc 02 reste à écrire pour la charge soutenue sur `/sync/pull` et `/tasks`.

### 8.5 Qualité minimale exigée en CI

| Contrôle | Bloquant |
|---|---|
| `pnpm typecheck` | oui |
| `pnpm lint` (0 warning) | oui |
| Tests unitaires + intégration | oui |
| Couverture du domaine < 80 % | oui |
| `openapi.json` désynchronisé | oui |
| `pnpm audit --audit-level high` | oui |
| E2E web (parcours critiques) | oui sur `main` |
| Lighthouse (performance ≥ 85, a11y ≥ 95) | oui sur le build web |

---

## 9. CI/CD

### 9.0 Exécution observée (M0)

Le workflow `.github/workflows/ci.yml` s'exécute réellement sur le dépôt distant. Run consulté le **9 décembre 2026** via l'API GitHub publique (`/repos/Rakotomalala-dev/focus-all/actions/runs`) :

| Champ | Valeur |
|---|---|
| Run | **#46** (`https://github.com/Rakotomalala-dev/focus-all/actions/runs/48229487461`) |
| Commit | `7a43bb1` (vues sauvegardées, RF-14) |
| Conclusion | `success` |
| Étapes | Install, Typecheck, Lint, Test, Seed, OpenAPI drift check, Build web — toutes `success` |
| Historique | 46 runs, dont 45 sur `main` |

Le numéro de run et le SHA sont la preuve d'exécution : le workflow n'est pas seulement déclaré, il a produit un artefact vert. Le commit `5681ba7` (recherche SQL bornée) n'est pas encore poussé : il n'a donc pas de run propre.

### 9.1 Workflows cibles

| Fichier | Déclencheur | Étapes |
|---|---|---|
| `.github/workflows/ci.yml` | PR + push sur `main` | setup Node 22 + pnpm, cache, service PostgreSQL 16, lint, typecheck, tests (migrations appliquées par le harnais), seed, build API, build web, openapi check, audit |
| `.github/workflows/e2e.yml` | PR (label `e2e`) + `main` | build, Playwright, artefacts |
| `.github/workflows/android.yml` | tag + manuel | EAS Build (profil `preview`/`production`) |
| `.github/workflows/desktop.yml` | tag | matrice `windows-latest`, `macos-latest`, `ubuntu-22.04` → bundles Tauri + signature |
| `.github/workflows/deploy-api.yml` | `main` | image Docker → registry → staging → smoke tests → approbation → production |
| `.github/workflows/deploy-web.yml` | `main` | `expo export` → CDN, invalidation |

### 9.2 Image Docker de l'API

```dockerfile
# cible — apps/api/Dockerfile
FROM node:22-alpine AS base
RUN corepack enable
WORKDIR /app

FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY packages/contracts/package.json packages/contracts/
RUN pnpm install --frozen-lockfile --filter @focus/api...

FROM deps AS build
COPY . .
RUN pnpm --filter @focus/api build && pnpm --filter @focus/api prisma:generate

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=build /app/apps/api/dist ./dist
COPY --from=build /app/apps/api/node_modules ./node_modules
COPY --from=build /app/apps/api/prisma ./prisma
USER node
EXPOSE 4000
CMD ["node", "dist/main.js"]
```

Le worker utilise la même image avec `CMD ["node", "dist/worker.js"]`.

### 9.3 Déploiement de l'API

| Étape | Commande / action |
|---|---|
| 1. Build image | CI, tag = SHA court + version |
| 2. Migrations | `pnpm db:deploy` en tâche de pré-déploiement (staging auto, prod avec approbation) |
| 3. Déploiement | rolling update, 2 instances minimum, readiness `/health/ready` |
| 4. Smoke tests | `/health`, login du compte de test, création + suppression d'une tâche |
| 5. Rollback | image précédente ; les migrations sont additives donc compatibles |

### 9.4 Publication mobile et desktop

| Cible | Outil | Points de vigilance |
|---|---|---|
| Android | EAS Build (`eas build -p android --profile production`) | `versionCode` incrémenté, keystore géré par EAS, test interne avant déploiement |
| OTA | EAS Update (canaux `preview`, `production`) | uniquement du JS/assets ; jamais de changement natif |
| Windows | Tauri + signature Authenticode | certificat à renouveler, smart screen ; `.github/workflows/desktop.yml` importe le PFX et passe `certificateThumbprint`/`timestampUrl` à `tauri build --config` |
| macOS | Tauri + notarisation Apple | identité développeur, `notarytool` : le workflow importe le `.p12` dans un keychain temporaire, signe avec l'identité Developer ID, puis notarise et staple chaque `.dmg` |
| Linux | AppImage + `.deb` | test sur Ubuntu 22.04 et Fedora récent ; signature GPG détachée (`.asc`) produite par le workflow |

---

## 10. Observabilité et exploitation

### 10.1 Logs

Format JSON structuré, une ligne par événement :

```json
{
  "level": "error",
  "time": "2026-11-22T14:12:04.118Z",
  "requestId": "req_01J8ZQ7...",
  "userId": "0192f3c0-...",
  "workspaceId": "0192f3c0-...",
  "route": "PATCH /api/v1/tasks/:id",
  "status": 409,
  "code": "CONFLICT_VERSION",
  "durationMs": 42,
  "msg": "request failed"
}
```

Interdits dans les logs : tokens, mots de passe, corps de requête complet, e-mail en clair (masqué : `a***@example.com`).

### 10.2 Métriques et alertes

| Métrique | Seuil d'alerte |
|---|---|
| Taux 5xx | > 1 % sur 5 min |
| p95 latence | > 500 ms sur 10 min |
| Profondeur file `reminders` | > 1 000 jobs |
| Jobs en échec | > 20 en 15 min |
| Connexions Postgres | > 80 % du pool |
| Mémoire Redis | > 75 % |
| Échecs de refresh token | pic > 50/min (tentative d'abus) |

### 10.3 Runbooks essentiels

| Incident | Première action | Vérification |
|---|---|---|
| API indisponible | vérifier `/health/ready`, logs du conteneur, état Postgres/Redis | rollback image si déploiement récent |
| Rappels non envoyés | inspecter la file BullMQ et le worker | rejouer les jobs échoués (`job.retry`) |
| Sync en boucle / curseur bloqué | vérifier `/sync/pull` et la taille du journal | purger les tombstones, forcer `snapshot` côté client |
| Base saturée | identifier la requête lente (`pg_stat_statements`) | ajouter index ou borner la requête |
| Fuite de secret | rotation immédiate, révocation des sessions, audit des accès | doc 01 §15 |
| Restauration | PITR vers un environnement isolé | vérifier l'intégrité avant bascule |

---

## 11. Dépannage (local)

| Symptôme | Cause probable | Solution |
|---|---|---|
| `pnpm install` échoue sur `engines` | Node ≠ 22 | `nvm use 22` |
| `ERR_PNPM_UNSUPPORTED_ENGINE` sur toute commande | Node hors `>=22.12 <23` avec `engine-strict=true` | `nvm use 22` ; ne pas désactiver `engine-strict` durablement |
| `Unable to resolve module …` pendant `expo export` / `expo start` | layout pnpm isolé (`node-linker` absent de `.npmrc`) ou `query-string` non déclaré | appliquer §2.2 et §2.2.1, supprimer `node_modules`, réinstaller |
| Metro ne résout pas `@focus/contracts` | `watchFolders` mal configuré | vérifier `metro.config.js` (workspaces) |
| `PrismaClientInitializationError` | Postgres non démarré | `pnpm docker:up` |
| `P1001` connexion refusée | `DATABASE_URL` incorrecte / port occupé | `docker compose ps`, vérifier `.env` |
| Migration « drift detected » | base modifiée à la main | `pnpm db:reset` en local |
| Erreur CORS sur le web | `APP_ORIGIN` ≠ origine réelle | aligner `APP_ORIGIN` et `CORS_ORIGINS` |
| `localhost` injoignable depuis l'émulateur Android | réseau de l'émulateur | utiliser `10.0.2.2` |
| Session expirée en boucle | horloge système décalée / refresh révoqué | vérifier l'heure, se reconnecter |
| Notifications absentes sur Android | permissions refusées, économiseur de batterie | vérifier les réglages système, tester avec `expo-notifications` en dev |
| Build Tauri échoue sous Windows | WebView2 ou Rust absent | installer WebView2 Runtime et `rustup` |

---

## 12. Sécurité opérationnelle

| Sujet | Procédure |
|---|---|
| **Rotation des secrets** | Tous les 90 jours (`JWT_*`, `S3_*`, `SMTP_*`) ; rotation sans coupure via double clé pour les JWT (acceptation de l'ancienne pendant 24 h) |
| **Accès** | Principe du moindre privilège ; aucun accès direct en production depuis un poste de développement ; bastion ou tunnel audité |
| **Sauvegardes** | Chiffrées au repos, test de restauration trimestriel documenté |
| **Dépendances** | Renovate hebdomadaire, `pnpm audit` bloquant, revue des changements majeurs |
| **Incident** | Journal d'incident, post-mortem sans blâme sous 5 jours ouvrés |
| **Données personnelles** | Registre de traitement, sous-traitants listés, export/suppression à la demande (doc 02 RF-71/RF-72) |

### 12.1 État de `pnpm audit --prod` (2026-12-10)

`pnpm audit --prod` sort encore des vulnérabilités critiques :

- `@fastify/middie` < 9.3.8, tiré par `@nestjs/platform-fastify` (fastify 4.28.1). Les correctifs n'existent qu'en 9.3.8+, qui exige fastify 5 : la dépendance ne peut donc pas être corrigée sans passer à Nest 11. Le risque réel est nul ici : l'API n'appelle jamais `app.use`, donc Nest ne charge pas le plugin middie — vérifié par `code_search` sur `apps/api/src`. Une tentative d'override en `^9.4.0` a été annulée : elle casse le démarrage (`expected '5.x' fastify version, '4.28.1' is installed`).
- `tar` et `cross-spawn` (3 critiques, 56 hautes), tirés par `expo > @expo/cli` : outillage de build mobile, absent du bundle livré.

Traiter ces points demande une montée Nest 11 / fastify 5 et une mise à jour d'Expo, hors du périmètre de RF-80.

---

## 13. Annexes

### 13.1 Fichiers de configuration attendus (M0)

| Fichier | Rôle |
|---|---|
| `package.json` (racine) | scripts, `engines`, `packageManager` |
| `pnpm-workspace.yaml` | espaces de travail |
| `turbo.json` | graphe de tâches |
| `.npmrc` | `engine-strict=true`, `node-linker=hoisted` (**requis** par Expo SDK 52 — voir §2.2) |
| `.nvmrc` | `22` |
| `.env.example` | toutes les variables, valeurs factices |
| `tsconfig.base.json` | `strict`, `noUncheckedIndexedAccess`, `paths` |
| `apps/api/tsconfig.json`, `nest-cli.json` | API |
| `apps/api/prisma/schema.prisma` | modèle de données |
| `apps/mobile/app.config.ts`, `metro.config.js`, `babel.config.js` | Expo |
| `apps/desktop/src-tauri/tauri.conf.json` | desktop (V1.1) |
| `docker/compose.yml` | services locaux |
| `eslint.config.js` | règles partagées (config plate) |
| `.prettierrc` | formatage |
| `playwright.config.ts` | E2E web |

### 13.2 Matrice de correspondance des ports

| Service | Port | Protocole |
|---|---|---|
| API HTTP | 4000 | HTTP |
| WebSocket | 4000 | WS (`/ws`) |
| Expo / Metro / Web dev | 8081 | HTTP |
| PostgreSQL | 5432 | TCP |
| Redis | 6379 | TCP |
| MinIO API / console | 9000 / 9001 | HTTP |
| MailHog SMTP / UI | 1025 / 8025 | SMTP / HTTP |

---

**Fin du document 03.**
