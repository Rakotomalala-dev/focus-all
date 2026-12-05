use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use tauri::{command, AppHandle, Manager, State};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_notification::NotificationExt;

/// Tâches de notification planifiées côté Rust : elles survivent au masquage de
/// la fenêtre dans la zone de notification, là où un minuteur du webview peut
/// être ralenti en arrière-plan.
#[derive(Default)]
pub struct NotificationJobs {
    next_id: AtomicU64,
    jobs: Arc<Mutex<HashMap<u64, tauri::async_runtime::JoinHandle<()>>>>,
}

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

/// Notification native immédiate de fin de cycle : le Web ne peut pas la
/// déclencher seul.
#[command]
pub fn send_notification(app: AppHandle, title: String, body: String) -> Result<(), String> {
    app.notification()
        .builder()
        .title(title)
        .body(body)
        .show()
        .map_err(|error| error.to_string())
}

/// Notification native différée ; `id` permet de l'annuler (fin de cycle
/// abandonnée, changement de phase).
#[command]
pub fn schedule_notification(
    app: AppHandle,
    state: State<'_, NotificationJobs>,
    delay_seconds: u64,
    title: String,
    body: String,
) -> Result<u64, String> {
    let id = state.next_id.fetch_add(1, Ordering::Relaxed) + 1;
    let handle = app.clone();
    let jobs = Arc::clone(&state.jobs);
    // Le verrou est tenu pendant le `spawn` pour que la tâche ne puisse pas se
    // terminer et se retirer avant l'insertion (délai de zéro seconde).
    let mut running = state
        .jobs
        .lock()
        .map_err(|_| "notification jobs unavailable".to_string())?;
    let job = tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_secs(delay_seconds)).await;
        let _ = handle
            .notification()
            .builder()
            .title(title)
            .body(body)
            .show();
        if let Ok(mut jobs) = jobs.lock() {
            jobs.remove(&id);
        }
    });
    running.insert(id, job);
    Ok(id)
}

#[command]
pub fn cancel_scheduled_notification(
    state: State<'_, NotificationJobs>,
    id: u64,
) -> Result<(), String> {
    let mut jobs = state
        .jobs
        .lock()
        .map_err(|_| "notification jobs unavailable".to_string())?;
    if let Some(job) = jobs.remove(&id) {
        job.abort();
    }
    Ok(())
}

#[command]
pub fn is_autostart_enabled(app: AppHandle) -> Result<bool, String> {
    app.autolaunch()
        .is_enabled()
        .map_err(|error| error.to_string())
}

#[command]
pub fn set_autostart(app: AppHandle, enabled: bool) -> Result<(), String> {
    let manager = app.autolaunch();
    let result = if enabled {
        manager.enable()
    } else {
        manager.disable()
    };
    result.map_err(|error| error.to_string())
}

#[command]
pub fn quit_app(app: AppHandle) {
    app.exit(0);
}
