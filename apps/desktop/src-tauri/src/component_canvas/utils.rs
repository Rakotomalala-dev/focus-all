//! Utilitaires pour le canvas interactif
//!
//! Fonctions utilitaires pour:
//! - Conversion de coordonnées (écran ⇄ monde)
//! - Calculs de transformation
//! - Animations et interpolations

use std::f64::consts::E;

/// Convertit les coordonnées écran en coordonnées monde (avec zoom et pan)
pub fn screen_to_world(
    screen_x: f64,
    screen_y: f64,
    camera: &CanvasCamera,
    viewport_width: f64,
    viewport_height: f64,
) -> (f64, f64) {
    // Centre de la fenêtre en coordonnées monde
    let center_x = viewport_width / 2.0;
    let center_y = viewport_height / 2.0;

    // Transformation inverse : monde = (écran - centre) / zoom + pan
    let world_x = (screen_x - center_x) / camera.zoom + camera.pan_x;
    let world_y = (screen_y - center_y) / camera.zoom + camera.pan_y;

    (world_x, world_y)
}

/// Convertit les coordonnées monde en coordonnées écran
pub fn world_to_screen(
    world_x: f64,
    world_y: f64,
    camera: &CanvasCamera,
    viewport_width: f64,
    viewport_height: f64,
) -> (f64, f64) {
    let center_x = viewport_width / 2.0;
    let center_y = viewport_height / 2.0;

    // Transformation directe : écran = (monde - pan) * zoom + centre
    let screen_x = (world_x - camera.pan_x) * camera.zoom + center_x;
    let screen_y = (world_y - camera.pan_y) * camera.zoom + center_y;

    (screen_x, screen_y)
}

/// Anime une valeur vers une cible avec un facteur d'accélération
pub fn ease_out_cubic(t: f64) -> f64 {
    let t = t.clamp(0.0, 1.0);
    1.0 - (1.0 - t).powi(3)
}

/// Anime une valeur vers une cible avec un facteur de décélération
pub fn ease_in_out_quad(t: f64) -> f64 {
    let t = t.clamp(0.0, 1.0);
    if t < 0.5 {
        2.0 * t * t
    } else {
        1.0 - (-2.0 * t + 2.0).powi(2) / 2.0
    }
}

/// Calcule le zoom pour "fitter" un contenu dans la vue
pub fn calculate_fit_zoom(
    content_width: f64,
    content_height: f64,
    viewport_width: f64,
    viewport_height: f64,
    padding: f64,
) -> f64 {
    if content_width <= 0.0 || content_height <= 0.0 || viewport_width <= 0.0 || viewport_height <= 0.0 {
        return 1.0;
    }

    let available_width = viewport_width - 2.0 * padding;
    let available_height = viewport_height - 2.0 * padding;

    let scale_x = available_width / content_width;
    let scale_y = available_height / content_height;

    let fit_zoom = scale_x.min(scale_y) * 0.9;

    fit_zoom.max(0.1).min(5.0)
}

/// Calcule le point central du contenu pour le centrage
pub fn calculate_content_center(
    items: &[CanvasItem],
    camera: &CanvasCamera,
) -> (f64, f64) {
    if items.is_empty() {
        return (camera.pan_x, camera.pan_y);
    }

    let mut min_x = f64::MAX;
    let mut min_y = f64::MAX;
    let mut max_x = f64::MIN;
    let mut max_y = f64::MIN;

    for item in items {
        min_x = min_x.min(item.x);
        min_y = min_y.min(item.y);
        max_x = max_x.max(item.x + item.width);
        max_y = max_y.max(item.y + item.height);
    }

    let center_x = (min_x + max_x) / 2.0;
    let center_y = (min_y + max_y) / 2.0;

    (center_x, center_y)
}

/// Représentation d'un item dans le canvas (composant à afficher)
#[derive(Debug, Clone)]
pub struct CanvasItem {
    pub id: String,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub group: String,
    pub variant: String,
    pub label: String,
}
