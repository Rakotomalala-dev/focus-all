//! Composants React pour le canvas interactif avec pan/zoom et gestion d'état entraînée.
//!
//! Ce module expose des hooks React personnalisés pour:
//! - Caméra avec transformation (pan, zoom, rotation)
//! - Gestion de la disposition en grille responsive
//! - Support des variantes de composants avec prévisualisation

/// Hook React pour la gestion d'état de la caméra avec smooth animation
pub fn camera_state_hook(init_zoom: f64) -> CameraState {
    CameraState {
        zoom: init_zoom,
        pan_x: 0.0,
        pan_y: 0.0,
        target_zoom: init_zoom,
        target_pan_x: 0.0,
        target_pan_y: 0.0,
        animating: false,
    }
}

/// État de la caméra avec transformation et animations
#[derive(Debug, Clone)]
pub struct CameraState {
    pub zoom: f64,
    pub pan_x: f64,
    pub pan_y: f64,
    target_zoom: f64,
    target_pan_x: f64,
    target_pan_y: f64,
    pub animating: bool,
}

impl CameraState {
    pub fn new(init_zoom: f64) -> Self {
        Self {
            zoom: init_zoom,
            pan_x: 0.0,
            pan_y: 0.0,
            target_zoom: init_zoom,
            target_pan_x: 0.0,
            target_pan_y: 0.0,
            animating: false,
        }
    }

    pub fn set_zoom(&mut self, zoom: f64) {
        self.target_zoom = zoom.clamp(0.1, 5.0);
    }

    pub fn set_pan(&mut self, x: f64, y: f64) {
        self.target_pan_x = x;
        self.target_pan_y = y;
    }

    pub fn reset(&mut self) {
        self.target_zoom = 1.0;
        self.target_pan_x = 0.0;
        self.target_pan_y = 0.0;
    }

    pub fn fit_content(&mut self, content_width: f64, content_height: f64, viewport_w: f64, viewport_h: f64) {
        let scale_x = viewport_w / content_width;
        let scale_y = viewport_h / content_height;
        let fit_zoom = scale_x.min(scale_y) * 0.9;
        self.set_zoom(fit_zoom);
        self.target_pan_x = 0.0;
        self.target_pan_y = 0.0;
    }
}
