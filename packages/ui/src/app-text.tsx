import type { Theme } from "@focus/design-tokens";
import { Text, type TextProps, type TextStyle } from "react-native";
import { useFocusTheme } from "./use-focus-theme";

// Quatre tons, pas plus : la hiérarchie prime sur la décoration (UX-1) et un
// écran ne doit pas empiler des styles ad hoc.
export type TextTone = "display" | "title" | "body" | "muted";

export type AppTextProps = TextProps & { readonly tone?: TextTone };

function styleForTone(tone: TextTone, theme: Theme): TextStyle {
  switch (tone) {
    case "display":
      return {
        fontSize: theme.typography.display.size,
        lineHeight: theme.typography.display.lineHeight,
        fontFamily: theme.fontFamilies.display,
        fontWeight: "700",
        letterSpacing: -1.2,
        color: theme.colors.text.primary,
      };
    case "title":
      return {
        fontSize: theme.typography.lg.size,
        lineHeight: theme.typography.lg.lineHeight,
        fontFamily: theme.fontFamilies.display,
        fontWeight: "700",
        letterSpacing: -0.4,
        color: theme.colors.text.primary,
      };
    case "body":
      return {
        fontSize: theme.typography.md.size,
        lineHeight: theme.typography.md.lineHeight,
        fontFamily: theme.fontFamilies.text,
        fontWeight: "400",
        color: theme.colors.text.primary,
      };
    case "muted":
      return {
        fontSize: theme.typography.sm.size,
        lineHeight: theme.typography.sm.lineHeight,
        fontFamily: theme.fontFamilies.text,
        fontWeight: "400",
        color: theme.colors.text.muted,
      };
  }
}

export function AppText({ tone = "body", style, ...rest }: AppTextProps) {
  const theme = useFocusTheme();

  return <Text {...rest} style={[styleForTone(tone, theme), style]} />;
}
