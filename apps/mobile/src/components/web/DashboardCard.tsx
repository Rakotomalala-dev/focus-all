import { AppText, Card, useFocusTheme } from "@focus/ui";
import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

// Surfaces du tableau de bord : la carte est la même sur web et sur natif,
// sinon les sections d'aujourd'hui resteraient des blocs plats sur mobile.
export type DashboardCardProps = {
  readonly children: ReactNode;
  readonly style?: StyleProp<ViewStyle>;
  readonly padded?: boolean;
};

export function DashboardCard({ children, style, padded }: DashboardCardProps) {
  return (
    <Card padded={padded ?? true} style={style}>
      {children}
    </Card>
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
          fontWeight: "700",
          letterSpacing: -1,
          fontVariant: ["tabular-nums"] as const,
          color: theme.colors.text.primary,
        }}
      >
        {value}
      </AppText>
      {hint === undefined ? null : <AppText tone="muted">{hint}</AppText>}
    </View>
  );
}
