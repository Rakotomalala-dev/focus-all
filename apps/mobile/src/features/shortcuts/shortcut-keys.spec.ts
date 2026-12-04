import { describe, expect, it } from "vitest";
import {
  isActivatableTarget,
  isEditableTarget,
  resolveShortcut,
  VIEW_SHORTCUTS,
} from "./shortcut-keys";

const IDLE = { shiftKey: false, ctrlKey: false, metaKey: false, altKey: false } as const;
const BROWSING = { editable: false } as const;
const TYPING = { editable: true } as const;

describe("raccourcis clavier (RF-36)", () => {
  it("mappe les touches de navigation et d'action de la demande", () => {
    expect(resolveShortcut({ ...IDLE, key: "j" }, BROWSING)).toEqual({ kind: "move", delta: 1 });
    expect(resolveShortcut({ ...IDLE, key: "k" }, BROWSING)).toEqual({ kind: "move", delta: -1 });
    expect(resolveShortcut({ ...IDLE, key: "c" }, BROWSING)).toEqual({ kind: "create" });
    expect(resolveShortcut({ ...IDLE, key: "/" }, BROWSING)).toEqual({ kind: "search" });
    expect(resolveShortcut({ ...IDLE, key: "x" }, BROWSING)).toEqual({ kind: "complete" });
    expect(resolveShortcut({ ...IDLE, key: "Enter" }, BROWSING)).toEqual({ kind: "open" });
    expect(resolveShortcut({ ...IDLE, key: "Escape" }, BROWSING)).toEqual({ kind: "close" });
    expect(resolveShortcut({ ...IDLE, key: "?" }, BROWSING)).toEqual({ kind: "help" });
  });

  it("associe les six chiffres aux vues, dans l'ordre de la barre latérale", () => {
    expect(VIEW_SHORTCUTS).toHaveLength(6);
    expect(VIEW_SHORTCUTS.map((view) => view.digit)).toEqual(["1", "2", "3", "4", "5", "6"]);

    VIEW_SHORTCUTS.forEach((view, index) => {
      expect(resolveShortcut({ ...IDLE, key: view.digit }, BROWSING)).toEqual({
        kind: "view",
        index,
      });
    });

    expect(resolveShortcut({ ...IDLE, key: "7" }, BROWSING)).toBeNull();
  });

  it("ignore la frappe dans un champ, sauf Échap", () => {
    expect(resolveShortcut({ ...IDLE, key: "j" }, TYPING)).toBeNull();
    expect(resolveShortcut({ ...IDLE, key: "?" }, TYPING)).toBeNull();
    expect(resolveShortcut({ ...IDLE, key: "/" }, TYPING)).toBeNull();
    expect(resolveShortcut({ ...IDLE, key: "5" }, TYPING)).toBeNull();
    expect(resolveShortcut({ ...IDLE, key: "Escape" }, TYPING)).toEqual({ kind: "close" });
  });

  it("laisse un contrôle focalisé s'activer avec Entrée", () => {
    const focused = { editable: false, activatable: true } as const;

    expect(resolveShortcut({ ...IDLE, key: "Enter" }, focused)).toBeNull();
    // Les autres raccourcis restent disponibles : seul Entrée est ambigu.
    expect(resolveShortcut({ ...IDLE, key: "x" }, focused)).toEqual({ kind: "complete" });
    expect(resolveShortcut({ ...IDLE, key: "j" }, focused)).toEqual({ kind: "move", delta: 1 });
    expect(resolveShortcut({ ...IDLE, key: "Escape" }, focused)).toEqual({ kind: "close" });
  });

  it("reconnaît les contrôles activables au clavier", () => {
    expect(isActivatableTarget({ tagName: "BUTTON" })).toBe(true);
    expect(isActivatableTarget({ tagName: "a" })).toBe(true);
    expect(isActivatableTarget({ tagName: "SUMMARY" })).toBe(true);
    // react-native-web rend un Pressable en <div role="button">.
    expect(isActivatableTarget({ tagName: "DIV", role: "button" })).toBe(true);
    expect(isActivatableTarget({ tagName: "DIV", role: "link" })).toBe(true);
    expect(isActivatableTarget({ tagName: "DIV", role: "checkbox" })).toBe(true);
    expect(isActivatableTarget({ tagName: "DIV" })).toBe(false);
    expect(isActivatableTarget({ tagName: "DIV", role: null })).toBe(false);
  });

  it("laisse passer les combinaisons du système", () => {
    expect(resolveShortcut({ ...IDLE, key: "c", ctrlKey: true }, BROWSING)).toBeNull();
    expect(resolveShortcut({ ...IDLE, key: "x", metaKey: true }, BROWSING)).toBeNull();
    expect(resolveShortcut({ ...IDLE, key: "j", altKey: true }, BROWSING)).toBeNull();
    expect(resolveShortcut({ ...IDLE, key: "Escape", ctrlKey: true }, BROWSING)).toBeNull();
  });

  it("reconnaît les champs de saisie sans dépendre du DOM", () => {
    expect(isEditableTarget({ tagName: "INPUT" })).toBe(true);
    expect(isEditableTarget({ tagName: "textarea" })).toBe(true);
    expect(isEditableTarget({ tagName: "SELECT" })).toBe(true);
    expect(isEditableTarget({ tagName: "DIV", isContentEditable: true })).toBe(true);
    expect(isEditableTarget({ tagName: "DIV" })).toBe(false);
    expect(isEditableTarget({ tagName: "BUTTON" })).toBe(false);
  });
});
