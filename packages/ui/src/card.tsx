import type { ReactNode } from "react";
import { Platform, View, type StyleProp, type ViewStyle } from "react-native";
import { useFocusTheme } from "./use-focus-theme";

export type CardProps = {
  readonly children?: ReactNode;
  readonly style?: StyleProp<ViewStyle>;
  /** `false` pour poser la carte sans marge intérieure (listes, tableaux). */
  readonly padded?: boolean;
};

// Surface de base du design system : blanc, rayon généreux, bordure fine et
// ombre douce. Tous les blocs de contenu passent par ici pour rester cohérents.
export function Card({ children, style, padded = true }: CardProps) {
  const theme = useFocusTheme();

  return (
    <View
      style={[
        {
          backgroundColor: theme.colors.bg.surface,
          borderRadius: theme.radii.lg,
          borderWidth: theme.border.width,
          borderColor: theme.colors.border,
          ...(padded ? { padding: theme.spacing.lg } : {}),
        },
        Platform.OS === "web"
          ? { boxShadow: theme.elevation.sm.boxShadow }
          : theme.elevation.sm.shadow,
        style,
      ]}
    >
      {children}
    </View>
  );
}
