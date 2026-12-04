import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import {
  isActivatableTarget,
  isEditableTarget,
  resolveShortcut,
  type ShortcutCommand,
} from "./shortcut-keys";

function isEditableEventTarget(target: EventTarget | null): boolean {
  if (target === null || typeof HTMLElement === "undefined" || !(target instanceof HTMLElement)) {
    return false;
  }

  return isEditableTarget({
    tagName: target.tagName,
    isContentEditable: target.isContentEditable,
  });
}

function isActivatableEventTarget(target: EventTarget | null): boolean {
  if (target === null || typeof HTMLElement === "undefined" || !(target instanceof HTMLElement)) {
    return false;
  }

  return isActivatableTarget({ tagName: target.tagName, role: target.getAttribute("role") });
}

/**
 * RF-36 — écoute le clavier du Web et du bureau (même bundle dans Tauri). Sans
 * effet sur le natif, où le clavier physique n'est pas le mode de saisie.
 *
 * Le dernier gestionnaire est lu par référence : un écran qui se rend souvent
 * ne réabonne pas l'écouteur à chaque rendu.
 */
export function useKeyboardShortcuts(handler: (command: ShortcutCommand) => void): void {
  const latest = useRef(handler);

  useEffect(() => {
    latest.current = handler;
  }, [handler]);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      const command = resolveShortcut(
        {
          key: event.key,
          shiftKey: event.shiftKey,
          ctrlKey: event.ctrlKey,
          metaKey: event.metaKey,
          altKey: event.altKey,
        },
        {
          editable: isEditableEventTarget(event.target),
          activatable: isActivatableEventTarget(event.target),
        },
      );

      if (command === null) {
        return;
      }

      // `?` et `/` ouvrent la recherche rapide du navigateur sur Firefox et
      // Chrome : la commande applicative a la priorité tant qu'aucun champ
      // n'est actif.
      event.preventDefault();
      latest.current(command);
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);
}
