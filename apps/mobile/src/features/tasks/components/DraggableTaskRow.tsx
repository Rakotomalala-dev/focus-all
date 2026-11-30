import { useFocusTheme } from "@focus/ui";
import { GripVertical } from "lucide-react-native";
import { useMemo, useRef, type ReactNode } from "react";
import { Animated, PanResponder, View } from "react-native";

// RF-12 : vrai geste de glisser sur une poignée dédiée (pas un mode avec
// flèches). Le déplacement n'est appliqué qu'au relâchement, avec une animation
// de retour ; les flèches restent disponibles comme alternative accessible.
export type DraggableTaskRowProps = {
  readonly children: ReactNode;
  readonly enabled: boolean;
  readonly index: number;
  readonly count: number;
  readonly label: string;
  readonly onMove: (from: number, to: number) => void;
};

export function DraggableTaskRow({
  children,
  enabled,
  index,
  count,
  label,
  onMove,
}: DraggableTaskRowProps) {
  const theme = useFocusTheme();
  const dragY = useRef(new Animated.Value(0)).current;
  const rowHeight = useRef(88);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gesture) =>
          enabled && Math.abs(gesture.dy) > 4,
        onPanResponderGrant: () => {
          dragY.setValue(0);
        },
        onPanResponderMove: (_event, gesture) => {
          dragY.setValue(gesture.dy);
        },
        onPanResponderRelease: (_event, gesture) => {
          const offset = Math.round(gesture.dy / rowHeight.current);
          const target = Math.max(0, Math.min(count - 1, index + offset));
          if (target !== index) {
            onMove(index, target);
          }
          Animated.spring(dragY, {
            toValue: 0,
            useNativeDriver: true,
            speed: 24,
            bounciness: 0,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(dragY, {
            toValue: 0,
            useNativeDriver: true,
            speed: 24,
            bounciness: 0,
          }).start();
        },
      }),
    [count, dragY, enabled, index, onMove],
  );

  return (
    <Animated.View
      onLayout={(event) => {
        rowHeight.current = Math.max(44, event.nativeEvent.layout.height);
      }}
      style={{ flexDirection: "row", alignItems: "center", transform: [{ translateY: dragY }] }}
    >
      <View style={{ flex: 1 }}>{children}</View>
      {enabled ? (
        <View
          {...responder.panHandlers}
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          style={{
            minHeight: 44,
            minWidth: 44,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: theme.radii.sm,
          }}
        >
          <GripVertical size={18} color={theme.colors.text.muted} strokeWidth={1.9} />
        </View>
      ) : null}
    </Animated.View>
  );
}
