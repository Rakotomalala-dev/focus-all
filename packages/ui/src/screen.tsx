import type { ReactNode } from "react";
import { ScrollView, useWindowDimensions, type StyleProp, type ViewStyle } from "react-native";
import { useFocusTheme } from "./use-focus-theme";

export type ScreenProps = {
  readonly children?: ReactNode;
  readonly style?: StyleProp<ViewStyle>;
};

// Largeur de lecture : sur un grand écran, le contenu reste dans une colonne
// bornée et centrée au lieu de s'étirer d'un bord à l'autre. Les écrans qui
// forcent `padding: 0` gardent leur propre mise en page, mais bénéficient du
// même bornage horizontal.
const CONTENT_MAX_WIDTH = 1120;

// Fond applicatif et marge de base : toute surface part de ce composant, donc
// aucun écran n'a besoin d'une couleur littérale (doc 04 §11.2). Le canvas
// teinté laisse les cartes claires respirer.
//
// La marge varie avec la largeur de la fenêtre : compacte sur téléphone,
// confortable sur desktop/web. Le `style` passé par un écran garde la priorité,
// pour que `padding: 0` (contenus bord à bord) continue de fonctionner.
export function Screen({ children, style }: ScreenProps) {
  const theme = useFocusTheme();
  const { width } = useWindowDimensions();
  const horizontalPadding = width >= 1024 ? theme.spacing["2xl"] : theme.spacing.xl;

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      style={[
        {
          flex: 1,
          backgroundColor: theme.colors.bg.canvas,
          paddingHorizontal: horizontalPadding,
          paddingVertical: theme.spacing.xl,
        },
        style,
      ]}
      contentContainerStyle={{
        width: "100%",
        maxWidth: CONTENT_MAX_WIDTH,
        alignSelf: "center",
        flexGrow: 1,
      }}
    >
      {children}
    </ScrollView>
  );
}
