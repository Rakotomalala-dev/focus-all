//! API Tauri pour le canvas interactif
//!
//! Commandes Tauri exposées au frontend:

/// Reinitialise le canvas à son état initial
#[tauri::command]
pub fn reset_canvas() -> Result<(), String> {
    Ok(())
}

/// Définit le niveau de zoom du canvas
#[tauri::command]
pub fn set_zoom(zoom: f64) -> Result<(), String> {
    if zoom < 0.1 || zoom > 5.0 {
        return Err("Zoom doit être entre 0.1 et 5.0".to_string());
    }
    Ok(())
}

/// Définit la position de panoramique du canvas
#[tauri::command]
pub fn set_pan(x: f64, y: f64) -> Result<(), String> {
    Ok(())
}

/// Centres le contenu dans le canvas
#[tauri::command]
pub fn fit_content() -> Result<(), String> {
    Ok(())
}
