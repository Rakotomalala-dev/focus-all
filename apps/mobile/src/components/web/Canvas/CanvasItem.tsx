import { View, type ViewStyle, StyleSheet } from "react-native";
import { AppText } from "@focus/ui";

interface CanvasItemProps {
  label: string;
  children?: React.ReactNode;
  style?: ViewStyle;
}

export default function CanvasItem({ label, children, style }: CanvasItemProps) {
  return (
    <View style={[styles.item, style]}>
      <AppText tone="muted" style={styles.label}>
        {label}
      </AppText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  item: {
    minHeight: 200,
    padding: 16,
    backgroundColor: "#ffffff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(43, 47, 66, 0.12)",
  },
  label: {
    fontSize: 12,
    color: "#596579",
    marginBottom: 8,
  },
});
