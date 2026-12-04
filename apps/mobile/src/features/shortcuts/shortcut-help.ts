import { VIEW_SHORTCUTS } from "./shortcut-keys";

// RF-36 — contenu de la feuille `?`. Les vues viennent de la table du
// résolveur : un chiffre ajouté là apparaît ici sans second inventaire.

export type ShortcutHelpItem = {
  readonly keys: readonly string[];
  readonly labelKey: string;
};

export type ShortcutHelpGroup = {
  readonly titleKey: string;
  readonly items: readonly ShortcutHelpItem[];
};

export const SHORTCUT_HELP: readonly ShortcutHelpGroup[] = [
  {
    titleKey: "shortcuts.groups.list",
    items: [
      { keys: ["j"], labelKey: "shortcuts.items.next" },
      { keys: ["k"], labelKey: "shortcuts.items.previous" },
      { keys: ["enter"], labelKey: "shortcuts.items.open" },
      { keys: ["x"], labelKey: "shortcuts.items.complete" },
    ],
  },
  {
    titleKey: "shortcuts.groups.actions",
    items: [
      { keys: ["c"], labelKey: "shortcuts.items.create" },
      { keys: ["/"], labelKey: "shortcuts.items.search" },
      { keys: ["escape"], labelKey: "shortcuts.items.close" },
      { keys: ["?"], labelKey: "shortcuts.items.help" },
    ],
  },
  {
    titleKey: "shortcuts.groups.views",
    items: VIEW_SHORTCUTS.map((view) => ({ keys: [view.digit], labelKey: view.labelKey })),
  },
];
