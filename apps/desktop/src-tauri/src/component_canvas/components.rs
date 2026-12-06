//! Composants React pour le canvas interactif
//!
//! Composants UI:
//! - CanvasShell: conteneur principal avec fond et gestion du clavier
//! - CanvasGrid: conteneur de la grille avec disposition responsive
//! - CanvasItem: carte d'un composant avec prévisualisation
//! - CanvasControls: barre d'outils (zoom, reset, fit)

use std::collections::HashMap;

/// Conteneur principal du canvas
#[derive(Debug, Clone)]
pub struct CanvasShellProps {
    pub children: Vec<CanvasElement>,
    pub theme: Theme,
}

impl CanvasShellProps {
    pub fn new(children: Vec<CanvasElement>, theme: Theme) -> Self {
        Self { children, theme }
    }
}

/// Élément affiché dans le canvas
#[derive(Debug, Clone)]
pub struct CanvasElement {
    pub id: String,
    pub component_type: ComponentType,
    pub props: HashMap<String, String>,
    pub size: (f64, f64),
}

/// Types de composants supportés
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ComponentType {
    AppText,
    Card,
    Screen,
    DashboardCard,
    DashboardStat,
    BottomBar,
    WebShell,
    PomodoroScreen,
    NotificationsSection,
    Topbar,
    Sidebar,
    CompactHeader,
    Brand,
    NavLink,
    UserProfile,
    ToggleRow,
    SectionAction,
    DurationField,
    ActionButton,
    KeyCap,
    ShortcutSheet,
}

impl ComponentType {
    pub fn label(&self) -> &'static str {
        match self {
            ComponentType::AppText => "AppText",
            ComponentType::Card => "Card",
            ComponentType::Screen => "Screen",
            ComponentType::DashboardCard => "DashboardCard",
            ComponentType::DashboardStat => "DashboardStat",
            ComponentType::BottomBar => "BottomBar",
            ComponentType::WebShell => "WebShell",
            ComponentType::PomodoroScreen => "PomodoroScreen",
            ComponentType::NotificationsSection => "NotificationsSection",
            ComponentType::Topbar => "Topbar",
            ComponentType::Sidebar => "Sidebar",
            ComponentType::CompactHeader => "CompactHeader",
            ComponentType::Brand => "Brand",
            ComponentType::NavLink => "NavLink",
            ComponentType::UserProfile => "UserProfile",
            ComponentType::ToggleRow => "ToggleRow",
            ComponentType::SectionAction => "SectionAction",
            ComponentType::DurationField => "DurationField",
            ComponentType::ActionButton => "ActionButton",
            ComponentType::KeyCap => "KeyCap",
            ComponentType::ShortcutSheet => "ShortcutSheet",
        }
    }
}

/// Thème du canvas (clair/sombre)
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Theme {
    Light,
    Dark,
    System,
}

impl Theme {
    pub fn label(&self) -> &'static str {
        match self {
            Theme::Light => "Clair",
            Theme::Dark => "Sombre",
            Theme::System => "Système",
        }
    }

    pub fn display_name(&self) -> &'static str {
        match self {
            Theme::Light => "Light",
            Theme::Dark => "Dark",
            Theme::System => "System",
        }
    }
}
