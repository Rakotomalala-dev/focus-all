import { Platform, useWindowDimensions } from "react-native";

// Largeur sous laquelle le web affiche le design mobile (téléphone et tablette
// étroite). Au-delà, le web garde sa barre latérale et ses grilles.
export const MOBILE_LAYOUT_BREAKPOINT = 900;

// Un seul test partagé par le shell et les écrans : natif = mobile ; web étroit
// = même design mobile que les maquettes, pour tester sans émulateur.
export function useIsMobileLayout(): boolean {
  const { width } = useWindowDimensions();
  return Platform.OS !== "web" || width < MOBILE_LAYOUT_BREAKPOINT;
}
