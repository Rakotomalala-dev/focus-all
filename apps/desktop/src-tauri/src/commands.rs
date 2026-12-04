use tauri::{command, AppHandle, Manager};
use tauri_plugin_notification::NotificationExt;

/// Ramène la fenêtre principale au premier plan (tray, raccourci global).
pub fn focus_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

#[command]
pub fn show_main_window(app: AppHandle) {
    focus_main_window(&app);
}

/// Notification native de fin de cycle : le Web ne peut pas la déclencher seul.
#[command]
pub fn send_notification(app: AppHandle, title: String, body: String) -> Result<(), String> {
    app.notification()
        .builder()
        .title(title)
        .body(body)
        .show()
        .map_err(|error| error.to_string())
}

#[command]
pub fn quit_app(app: AppHandle) {
    app.exit(0);
}
