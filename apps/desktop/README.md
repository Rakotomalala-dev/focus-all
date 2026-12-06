# Focus Desktop — Coque Tauri v2 (V1.1)

## Statut

**Coquille compilée et lancée en local** — vérifié le 2026-12-05 sur Windows : `cargo check` puis `tauri build --debug` sortent en `EXIT=0`, et `focus-desktop.exe` ouvre la fenêtre « Focus » (`Responding: True`). Notifications natives immédiates et planifiées, autostart pilotable depuis les Réglages, clé publique de mise à jour publiée.

La chaîne de signature des installateurs est en place (import du certificat Windows, identité Developer ID + notarisation macOS, signature GPG Linux, config Tauri transmise par `--config`), mais **aucun installateur signé n'a encore été produit** : les certificats Windows EV et macOS Developer ID n'existent pas sur cette machine et n'ont pas été provisionnés en CI. Tant qu'ils manquent, le workflow construit des bundles non signés et l'indique dans le résumé du job.

## Prérequis

- Rust toolchain (stable, MSVC) : `rustup default stable-x86_64-pc-windows-msvc`
- **Châine C++ MSVC** : Visual Studio 2022 Build Tools avec le workload « Développement Desktop en C++ » et le Windows SDK — sans `link.exe`, `cargo` échoue dès les scripts de build (`proc-macro2`, `serde_core`, …). Sur cette machine : installés dans `D:\BuildTools` (MSVC 14.44, SDK 10.0.22621.0) ; installation silencieuse :
  ```powershell
  vs_BuildTools.exe --quiet --wait --norestart --installPath D:\BuildTools `
    --add Microsoft.VisualStudio.Workload.VCTools `
    --add Microsoft.VisualStudio.Component.Windows11SDK.22621
  ```
- Tauri CLI v2 : `pnpm add -D @tauri-apps/cli` (déjà déclaré en `devDependencies`)
- Node.js 22 LTS + pnpm 9 (voir doc 03 §1)
- WebView2 (Windows), WebKitGTK (Linux), WKWebView (macOS)
- Code signing certificates (Windows EV, macOS Developer ID) pour la distribution

## Build local

```bash
# Développement : Expo dev server sur :8081, chargé par `build.devUrl`
pnpm dev:desktop

# Production : export web puis build Tauri (debug en local)
pnpm --filter @focus/mobile build:web
pnpm --filter @focus/desktop build:debug
```

`bundle.active` est activé : le build normal produit les installateurs non signés, `build:debug` permet de vérifier la compilation sans optimisations longues. Sur cette machine, `build:debug` (2026-12-05) produit `target/debug/focus-desktop.exe`, `bundle/msi/Focus_0.1.0_x64_en-US.msi` (7,82 Mio) et `bundle/nsis/Focus_0.1.0_x64-setup.exe` (4,81 Mio).

`src-tauri/build.rs` (`tauri_build::build()`) est **obligatoire** : sans lui, `tauri::generate_context!` échoue sur `OUT_DIR env var is not set`.

## Sorties

```
apps/desktop/src-tauri/target/release/bundle/
├── msi/        # Windows (.msi)
├── nsis/       # Windows (.exe installer)
├── dmg/        # macOS (.dmg)
├── deb/        # Linux (.deb)
└── appimage/   # Linux (.AppImage)
```

## Configuration

- `tauri.conf.json` : fenêtre `main`, `build.devUrl`, `build.frontendDist` vers `../../mobile/dist`, CSP restreinte, `bundle` (cibles, icônes, identité, description).
- `capabilities/default.json` : capacités explicites (fenêtre, autostart, notifications, raccourcis globaux, updater).
- `icons/` : générés par `pnpm exec tauri icon src-tauri/app-icon.png` depuis la source `app-icon.png`.
- `Cargo.toml` : plugins Tauri (`autostart`, `notification`, `global-shortcut`, `updater`).
- `plugins.updater` : **le bloc est obligatoire**, sinon l'initialisation du plugin échoue au démarrage (`invalid type: null, expected struct Config`). `pubkey` contient la clé publique générée par `tauri signer generate` ; `endpoints` reste vide tant que l'hébergement des mises à jour n'est pas choisi. La clé privée correspondante ne doit jamais être commitée : la conserver hors dépôt et l'injecter en CI via `TAURI_SIGNING_PRIVATE_KEY`.
- Variables d'environnement (CI uniquement) :
  - `TAURI_SIGNING_PRIVATE_KEY` : contenu de la clé privée de signature des mises à jour (pas un chemin)
  - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` : mot de passe de la clé (obligatoire, la clé générée est chiffrée)
  - `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY` : signature macOS

### Clé privée de l'updater

La clé privée (`*.key`) reste **hors du dépôt**. `.gitignore` couvre déjà `*.key`, et aucun fichier de clé n'est suivi par Git. La copie locale actuelle est dans le dossier temporaire de l'utilisateur : la déplacer vers un emplacement durable avant de la stocker en CI.

1. Déplacer la paire hors dépôt, par exemple sous `%USERPROFILE%\.tauri\focus-updater.key` (droits limités au compte utilisateur), en conservant le `.pub` à côté pour vérifier l'empreinte.
2. Vérifier qu'aucun fichier de clé n'est suivi : `git ls-files | grep -Ei '\.(key|pem)$'` ne doit rien retourner.
3. Stocker le **contenu** de la clé et son mot de passe comme secrets du dépôt, sans les afficher :

   ```bash
   gh secret set TAURI_SIGNING_PRIVATE_KEY < "$HOME/.tauri/focus-updater.key"
   read -rsp "Mot de passe de la clé updater : " TAURI_KEY_PASSWORD
   printf '%s' "$TAURI_KEY_PASSWORD" | gh secret set TAURI_SIGNING_PRIVATE_KEY_PASSWORD
   unset TAURI_KEY_PASSWORD
   ```

4. Contrôler seulement les noms : `gh secret list | grep TAURI_SIGNING`.

Le workflow desktop injecte ces deux secrets dans les builds Windows, macOS et Linux. Ne jamais les mettre dans `.env`, dans un log ou dans un argument de commande. Une rotation de clé exige une version intermédiaire signée avec l'ancienne clé, car les clients installés font confiance à la clé publique déjà embarquée.

## Capacités natives

| Capacité | Implémentation | Statut |
|---|---|---|
| Tray (zone de notification) | `src/tray.rs` : icône du bundle, menu Afficher/Quitter, clic gauche | ✅ Fonctionnel |
| Autostart (démarrage au login) | `tauri-plugin-autostart` (`MacosLauncher::LaunchAgent`) + commandes `is_autostart_enabled` / `set_autostart`, interrupteur dans Réglages | ✅ Pilotable |
| Notifications natives | `send_notification` (immédiat) et `schedule_notification` / `cancel_scheduled_notification` via `NotificationExt` | ✅ Fonctionnel |
| Raccourcis globaux | `CmdOrCtrl+Shift+F` → fenêtre au premier plan | ✅ Enregistré au démarrage |
| Mises à jour OTA | `tauri-plugin-updater` enregistré, clé publique publiée, endpoint encore vide | ⏳ En attente de l'hébergement |
| Fermeture vers le tray | `on_window_event` cache la fenêtre, « Quitter » termine le processus | ✅ Fonctionnel |

## Signature des installateurs

Le workflow `.github/workflows/desktop.yml` importe les certificats, les transmet à `tauri build --config` et signe les sorties :

| Plateforme | Signature | Secrets |
|---|---|---|
| Windows | Authenticode (`certificateThumbprint`, SHA-256, horodatage DigiCert) | `WINDOWS_CERTIFICATE_BASE64` (PFX en base64), `WINDOWS_CERTIFICATE_PASSWORD` |
| macOS | Developer ID + runtime durci (`entitlements.plist`) + notarisation `notarytool` puis `stapler` | `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID` |
| Linux | GPG détaché sur `.deb` et `.AppImage` (`.asc`) | `LINUX_GPG_PRIVATE_KEY`, `LINUX_GPG_KEY_ID` |
| Mises à jour | Artefacts `.sig` du plugin updater | `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` |

Sans ces secrets, le workflow reste exécutable : les étapes de signature sont ignorées et le résumé du job affiche `false` pour chaque plateforme. Les valeurs ne doivent jamais être affichées, commitées ni passées en argument de commande.

## Prochaines étapes

1. Obtenir les certificats de code signing (Windows EV, macOS Developer ID) et les stocker en secrets du dépôt.
2. Choisir l'hébergement des mises à jour et renseigner `plugins.updater.endpoints`.
3. Configurer les secrets CI (`.github/workflows/desktop.yml`), dont la clé privée de mise à jour.
4. Signer et notariser les installateurs, tester sur VM propre (Windows 10/11, macOS 13+, Ubuntu 22.04+).
