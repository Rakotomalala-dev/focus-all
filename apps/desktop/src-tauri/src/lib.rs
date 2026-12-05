pub mod commands;
pub mod tray;

use tauri::WindowEvent;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // L'autostart est configuré côté Rust : `LaunchAgent` sur macOS,
        // tâche planifiée ou entrée de registre ailleurs (ADR-004).
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(commands::NotificationJobs::default())
        .invoke_handler(tauri::generate_handler![
            commands::show_main_window,
            commands::send_notification,
            commands::schedule_notification,
            commands::cancel_scheduled_notification,
            commands::is_autostart_enabled,
            commands::set_autostart,
            commands::quit_app
        ])
        .setup(|app| {
            tray::setup_tray(app)?;
            tray::register_quick_shortcut(app.handle())?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                // Fermer la fenêtre la range dans la zone de notification ; on
                // quitte par le menu du tray, sans quoi l'application resterait
                // sans fenêtre ni issue visible.
                if window.hide().is_ok() {
                    api.prevent_close();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
