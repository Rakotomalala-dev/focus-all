use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{App, AppHandle};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

use crate::commands;

/// Raccourci global d'ouverture rapide (ADR-004, doc 01 §7).
const QUICK_SHORTCUT: &str = "CmdOrCtrl+Shift+F";

/// Icône de zone de notification : clic gauche et menu ramènent la fenêtre,
/// « Quitter » termine réellement le processus.
pub fn setup_tray(app: &App) -> Result<(), Box<dyn std::error::Error>> {
    let show = MenuItem::with_id(app, "show", "Afficher Focus", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quitter", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &quit])?;

    let mut builder = TrayIconBuilder::with_id("main")
        .tooltip("Focus")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "show" => commands::focus_main_window(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                commands::focus_main_window(tray.app_handle());
            }
        });

    // L'icône du bundle est toujours présente : `generate_context!` la compile
    // depuis `bundle.icon`, donc plus de `unwrap()` qui paniquait au démarrage.
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    builder.build(app)?;
    Ok(())
}

/// Enregistre `CmdOrCtrl+Shift+F` comme raccourci global d'ouverture.
pub fn register_quick_shortcut(app: &AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    app.global_shortcut()
        .on_shortcut(QUICK_SHORTCUT, |app, _shortcut, event| {
            if event.state == ShortcutState::Pressed {
                commands::focus_main_window(app);
            }
        })?;
    Ok(())
}
