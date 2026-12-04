# Focus Desktop — Coque Tauri v2 (V1.1)

## Statut

**Coquille compilée et lancée en local** — vérifié le 2026-12-04 sur Windows : `cargo check` puis `tauri build --debug` sortent en `EXIT=0`, et `focus-desktop.exe` ouvre la fenêtre « Focus ». Restent hors périmètre : la signature des installateurs (certificats externes), la clé de mise à jour et le service Web Push / job serveur de rappel.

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

`bundle.active` est activé : le build normal produit les installateurs non signés, `build:debug` permet de vérifier la compilation sans optimisations longues. Sur cette machine, `build:debug` produit `target/debug/focus-desktop.exe` (21 Mo), `bundle/msi/Focus_0.1.0_x64_en-US.msi` (7,5 Mo) et `bundle/nsis/Focus_0.1.0_x64-setup.exe` (4,8 Mo).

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
- `plugins.updater` : `endpoints: []` et `pubkey: ""` servent de valeurs neutres ; **le bloc est obligatoire**, sinon l'initialisation du plugin échoue au démarrage (`invalid type: null, expected struct Config`).
- Variables d'environnement (CI uniquement) :
  - `TAURI_SIGNING_PRIVATE_KEY` : clé privée de signature des mises à jour
  - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` : mot de passe de la clé
  - `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY` : signature macOS

## Capacités natives

| Capacité | Implémentation | Statut |
|---|---|---|
| Tray (zone de notification) | `src/tray.rs` : icône du bundle, menu Afficher/Quitter, clic gauche | ✅ Fonctionnel |
| Autostart (démarrage au login) | `tauri-plugin-autostart` (`MacosLauncher::LaunchAgent`) | ✅ Configuré |
| Notifications natives | commande `send_notification` via `NotificationExt` | ✅ Fonctionnel |
| Raccourcis globaux | `CmdOrCtrl+Shift+F` → fenêtre au premier plan | ✅ Enregistré au démarrage |
| Mises à jour OTA | `tauri-plugin-updater` enregistré, aucun endpoint tant que la clé n'est pas fournie | ⏳ En attente de la clé |
| Fermeture vers le tray | `on_window_event` cache la fenêtre, « Quitter » termine le processus | ✅ Fonctionnel |

## Prochaines étapes

1. Obtenir les certificats de code signing (Windows EV, macOS Developer ID).
2. Générer la paire de clés de mise à jour (`tauri signer generate`), publier la clé publique dans `plugins.updater.pubkey` et garder la privée en secret CI.
3. Configurer les secrets CI (`.github/workflows/desktop.yml`).
4. Signer et notariser les installateurs, tester sur VM propre (Windows 10/11, macOS 13+, Ubuntu 22.04+).
