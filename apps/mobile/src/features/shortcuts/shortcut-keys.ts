import type { Href } from "expo-router";

// RF-36 — raccourcis clavier du Web et du bureau. Le résolveur est pur : la
// feuille d'aide, le shell, la liste des tâches et les tests lisent la même
// table, sans écouteur ni DOM. Aucun raccourci n'agit sur le natif.

/** Vue atteignable par un chiffre, dans l'ordre de la barre latérale. */
export type ViewShortcut = {
  readonly digit: string;
  readonly href: Href;
  readonly labelKey: string;
};

export const VIEW_SHORTCUTS: readonly ViewShortcut[] = [
  { digit: "1", href: "/", labelKey: "tasks.title" },
  { digit: "2", href: "/views/today", labelKey: "views.nav.today" },
  { digit: "3", href: "/views/upcoming", labelKey: "views.nav.upcoming" },
  { digit: "4", href: "/views/calendar", labelKey: "views.nav.calendar" },
  { digit: "5", href: "/views/kanban", labelKey: "views.nav.kanban" },
  { digit: "6", href: "/views/eisenhower", labelKey: "views.nav.eisenhower" },
];

export type ShortcutCommand =
  | { readonly kind: "move"; readonly delta: -1 | 1 }
  | { readonly kind: "create" }
  | { readonly kind: "search" }
  | { readonly kind: "complete" }
  | { readonly kind: "open" }
  | { readonly kind: "close" }
  | { readonly kind: "help" }
  | { readonly kind: "view"; readonly index: number };

/** Sous-ensemble d'un événement clavier, pour tester le résolveur sans DOM. */
export type KeyEventLike = {
  readonly key: string;
  readonly shiftKey?: boolean;
  readonly ctrlKey?: boolean;
  readonly metaKey?: boolean;
  readonly altKey?: boolean;
};

/** Élément qui capture la frappe : les raccourcis y sont neutralisés. */
export type EditableTarget = {
  readonly tagName: string;
  readonly isContentEditable?: boolean;
};

/** Contrôle qui s'active lui-même avec Entrée (bouton, lien, onglet, case). */
export type ActivatableTarget = {
  readonly tagName: string;
  readonly role?: string | null;
};

export function isEditableTarget(target: EditableTarget): boolean {
  if (target.isContentEditable === true) {
    return true;
  }

  const tag = target.tagName.toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select";
}

/**
 * RF-36 — un bouton, un lien ou un onglet focalisé garde son activation native.
 * `react-native-web` rend les `Pressable` en `<div role="button">`, d'où le
 * contrôle par rôle en plus du nom de balise.
 */
export function isActivatableTarget(target: ActivatableTarget): boolean {
  const tag = target.tagName.toLowerCase();
  if (tag === "button" || tag === "a" || tag === "summary") {
    return true;
  }

  const role = target.role;
  return role === "button" || role === "link" || role === "tab" || role === "checkbox";
}

/**
 * Traduit une frappe en commande. `Échap` reste actif depuis un champ de
 * saisie (fermer une feuille) ; toutes les autres combinaisons y sont ignorées
 * pour ne jamais voler une lettre ou un chiffre à l'utilisateur.
 */
export function resolveShortcut(
  event: KeyEventLike,
  options: { readonly editable: boolean; readonly activatable?: boolean },
): ShortcutCommand | null {
  // Les combinaisons avec Ctrl, Alt ou Meta appartiennent au navigateur ou au
  // système (onglets, copier, raccourci global du bureau) : on n'y touche pas.
  if (event.ctrlKey === true || event.metaKey === true || event.altKey === true) {
    return null;
  }

  if (event.key === "Escape") {
    return { kind: "close" };
  }

  if (options.editable) {
    return null;
  }

  if (event.key === "?") {
    return { kind: "help" };
  }

  switch (event.key.toLowerCase()) {
    case "j":
      return { kind: "move", delta: 1 };
    case "k":
      return { kind: "move", delta: -1 };
    case "c":
      return { kind: "create" };
    case "/":
      return { kind: "search" };
    case "x":
      return { kind: "complete" };
    case "enter":
      // Entrée n'appartient au raccourci que hors d'un contrôle focalisé :
      // sinon le bouton ou le lien garde son activation et n'est pas volé.
      return options.activatable === true ? null : { kind: "open" };
    default:
      break;
  }

  const index = VIEW_SHORTCUTS.findIndex((view) => view.digit === event.key);
  return index === -1 ? null : { kind: "view", index };
}
