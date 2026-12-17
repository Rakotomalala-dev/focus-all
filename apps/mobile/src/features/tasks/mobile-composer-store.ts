import { create } from "zustand";

// État d'interface non persisté : le bouton flottant « + » demande l'ouverture
// du compositeur de tâche à l'écran Tâches, quel que soit l'écran courant.
type MobileComposerState = {
  readonly isRequested: boolean;
  request: () => void;
  consume: () => void;
};

export const useMobileComposerStore = create<MobileComposerState>((set) => ({
  isRequested: false,
  request: () => set({ isRequested: true }),
  consume: () => set({ isRequested: false }),
}));
