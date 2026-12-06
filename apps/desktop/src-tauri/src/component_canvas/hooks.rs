//! Hooks React pour le canvas interactif
//!
//! Ces hooks fournissent:
//! - `useCanvasCamera`: gestion de l'état de la caméra (pan, zoom)
//! - `useCanvasLayout`: disposition responsive en grille
//! - `useCanvasInteraction`: gestion des événements souris/trackpad/pinch

use std::collections::HashMap;

/// État de la caméra pour le canvas
#[derive(Debug, Clone)]
pub struct CanvasCamera {
    pub zoom: f64,
    pub pan_x: f64,
    pub pan_y: f64,
    pub is_dragging: bool,
    pub last_pointer_position: Option<(f64, f64)>,
}

impl Default for CanvasCamera {
    fn default() -> Self {
        Self {
            zoom: 1.0,
            pan_x: 0.0,
            pan_y: 0.0,
            is_dragging: false,
            last_pointer_position: None,
        }
    }
}

/// Hook pour la gestion de la caméra
pub fn use_canvas_camera(
    width: f64,
    height: f64,
    scroll_delta: Option<f64>,
    pointer_event: Option<CanvasPointerEvent>,
) -> CanvasCamera {
    let mut camera = CanvasCamera::default();

    // Initialisation : centrer sur le contenu
    if width > 0.0 && height > 0.0 {
        camera.zoom = 1.0;
        camera.pan_x = 0.0;
        camera.pan_y = 0.0;
    }

    // Gestion du zoom via molette
    if let Some(delta) = scroll_delta {
        let zoom_factor = 1.0 + delta.abs() * 0.001;
        if delta > 0.0 {
            camera.zoom = (camera.zoom * zoom_factor).min(5.0);
        } else {
            camera.zoom = (camera.zoom / zoom_factor).max(0.1);
        }
    }

    // Gestion du pan via drag
    if let Some(event) = pointer_event {
        match event.event_type {
            PointerEventType::Down => {
                camera.is_dragging = true;
                camera.last_pointer_position = Some((event.x, event.y));
            }
            PointerEventType::Move if camera.is_dragging => {
                if let Some(last) = camera.last_pointer_position {
                    let dx = event.x - last.0;
                    let dy = event.y - last.1;
                    camera.pan_x += dx / camera.zoom;
                    camera.pan_y += dy / camera.zoom;
                    camera.last_pointer_position = Some((event.x, event.y));
                }
            }
            PointerEventType::Up | PointerEventType::Leave => {
                camera.is_dragging = false;
                camera.last_pointer_position = None;
            }
            _ => {}
        }
    }

    camera
}

/// État d'un pointeur pour les événements du canvas
#[derive(Debug, Clone)]
pub struct CanvasPointerEvent {
    pub event_type: PointerEventType,
    pub x: f64,
    pub y: f64,
    pub pointer_id: u32,
}

/// Types d'événements pointeur
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PointerEventType {
    Down,
    Move,
    Up,
    Leave,
}

/// Hook pour la disposition en grille
pub fn use_canvas_layout(
    viewport_width: f64,
    viewport_height: f64,
    padding: f64,
    gap: f64,
    min_column_width: f64,
) -> Vec<GridItem> {
    let available_width = viewport_width - 2.0 * padding;
    let available_height = viewport_height - 2.0 * padding;

    if available_width <= 0.0 || available_height <= 0.0 {
        return vec![];
    }

    let columns = ((available_width + gap) / (min_column_width + gap)).floor() as usize;
    let items_per_row = columns.max(1);

    let mut items = Vec::new();
    let mut current_row = 0;
    let mut current_col = 0;
    let row_height = 200.0; // Hauteur par défaut pour un item

    for i in 0..100 {
        let x = padding + (current_col as f64) * (min_column_width + gap);
        let y = padding + (current_row as f64) * (row_height + gap);

        items.push(GridItem {
            id: i,
            x,
            y,
            width: min_column_width,
            height: row_height,
            row: current_row,
            col: current_col,
        });

        current_col += 1;
        if current_col >= items_per_row {
            current_col = 0;
            current_row += 1;
        }

        if (y + row_height) > available_height {
            break;
        }
    }

    items
}

/// Un item dans la grille du canvas
#[derive(Debug, Clone)]
pub struct GridItem {
    pub id: usize,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub row: usize,
    pub col: usize,
}

impl GridItem {
    pub fn new(id: usize, x: f64, y: f64, width: f64, height: f64, row: usize, col: usize) -> Self {
        Self { id, x, y, width, height, row, col }
    }
}
