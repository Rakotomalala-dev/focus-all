import { AppText, useFocusTheme } from "@focus/ui";
import type { ReactNode } from "react";
import { Platform, View, type StyleProp, type ViewStyle } from "react-native";

// Surfaces du tableau de bord web. Sur natif, le composant reste un simple
// conteneur : les écrans mobiles gardent exactement leur rendu d'origine.
export type DashboardCardProps = {
  readonly children: ReactNode;
  readonly style?: StyleProp<ViewStyle>;
};

export function DashboardCard({ children, style }: DashboardCardProps) {
  const theme = useFocusTheme();

  if (Platform.OS !== "web") {
    return <View style={style}>{children}</View>;
  }

  return (
    <View
      style={[
        {
          backgroundColor: theme.colors.bg.surface,
          borderRadius: theme.radii.lg,
          borderWidth: theme.border.width,
          borderColor: theme.colors.border,
          padding: theme.spacing.lg,
          gap: theme.spacing.md,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export type DashboardStatProps = {
  readonly label: string;
  readonly value: string | number;
  readonly hint?: string;
};

export function DashboardStat({ label, value, hint }: DashboardStatProps) {
  const theme = useFocusTheme();

  return (
    <View style={{ flex: 1, minWidth: 150, gap: theme.spacing.xs }}>
      <AppText tone="muted">{label}</AppText>
      <AppText
        style={{
          fontFamily: theme.fontFamilies.display,
          fontSize: theme.typography.xl.size,
          lineHeight: theme.typography.xl.lineHeight,
          fontWeight: "600",
          color: theme.colors.text.primary,
        }}
      >
        {value}
      </AppText>
      {hint === undefined ? null : <AppText tone="muted">{hint}</AppText>}
    </View>
  );
}
