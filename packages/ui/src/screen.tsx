import type { ReactNode } from "react";
import { ScrollView, useWindowDimensions, type StyleProp, type ViewStyle } from "react-native";
import { useFocusTheme } from "./use-focus-theme";

export type ScreenProps = {
  readonly children?: ReactNode;
  readonly style?: StyleProp<ViewStyle>;
};

// Point de rupture aligné sur le shell web : `WebShell` rend sa barre latérale
// persistante à partir de 1024 px. En dessous (téléphone et tablette), la marge
// tactile reste celle du mobile ; au-delà, la page respire davantage.
const DESKTOP_BREAKPOINT = 1024;

// Largeur maximale de la colonne de contenu. Au-delà, une ligne de texte devient
// pénible à suivre et les grilles de cartes se disloquent : les écrans web et
// desktop affichent donc une colonne centrée, jamais une page étirée.
export const CONTENT_MAX_WIDTH = 1120;

// Fond applicatif et marge de base : toute surface part de ce composant, donc
// aucun écran n'a besoin d'une couleur littérale (doc 04 §11.2). Le canvas
// teinté laisse les cartes claires respirer.
export function Screen({ children, style }: ScreenProps) {
  const theme = useFocusTheme();
  const { width } = useWindowDimensions();

  const padding = width >= DESKTOP_BREAKPOINT ? theme.spacing["2xl"] : theme.spacing.xl;

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      style={[
        {
          flex: 1,
          backgroundColor: theme.colors.bg.canvas,
          // Un seul raccourci `padding` : un écran qui passe `padding: 0`
          // reprend la main, alors qu'un `paddingHorizontal` l'emporterait
          // toujours sur ce raccourci.
          padding,
        },
        style,
      ]}
      contentContainerStyle={{
        width: "100%",
        maxWidth: CONTENT_MAX_WIDTH,
        alignSelf: "center",
      }}
    >
      {children}
    </ScrollView>
  );
}
