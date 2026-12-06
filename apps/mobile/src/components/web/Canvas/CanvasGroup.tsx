import { useRef } from "react";
import { View, type ViewStyle } from "react-native";
import { AppText, useFocusTheme } from "@focus/ui";

interface CanvasGroupProps {
  titleKey: string;
  children: React.ReactNode;
}

export default function CanvasGroup({ titleKey, children }: CanvasGroupProps) {
  const theme = useFocusTheme();
  const groupRef = useRef<View>(null);
  const titleStyle: ViewStyle = {
    height: 24,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: theme.spacing.md,
    marginBottom: 8,
  };

  return (
    <View
      ref={groupRef}
      style={[
        styles.group,
        {
          padding: theme.spacing.lg,
          borderRadius: theme.radii.lg,
          borderWidth: 1,
          borderColor: "rgba(43, 47, 66, 0.25)",
          backgroundColor: theme.colors.bg.surface,
        },
      ]}
    >
      <View style={titleStyle}>
        <AppText
          tone="muted"
          style={{
            fontSize: theme.typography.sm.size,
            fontWeight: "500",
          }}
        >
          {titleKey}
        </AppText>
      </View>

      <View
        style={{
          flex: 1,
          gap: theme.spacing.lg,
          paddingTop: 8,
        }}
      >
        {children}
      </View>
    </View>
  );
}

const styles = {
  group: {
    // Appliqué via props
  } as ViewStyle,
};
