import { useCallback, useRef, useState } from "react";
import { View, type ViewStyle, type LayoutChangeEvent, Text, TouchableOpacity, StyleSheet, type NativeTouchEvent, type NativeSyntheticEvent } from "react-native";

interface CanvasProps {
  children: React.ReactNode;
  style?: ViewStyle;
}

export default function Canvas({ children, style }: CanvasProps) {
  const [zoom, setZoom] = useState(1);
  const [, setPanX] = useState(0);
  const [, setPanY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const lastPointerPosition = useRef<{x: number; y: number} | null>(null);

  // État de la disposition
  const [contentWidth, setContentWidth] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const [viewWidth, setViewWidth] = useState(0);
  const [viewHeight, setViewHeight] = useState(0);

  // Gestion des changements de taille
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setViewWidth(width);
    setViewHeight(height);
  },
  []);

  // Contenu
  const onContentLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setContentWidth(width);
    setContentHeight(height);
  },
  []);

  const onTouchStart = useCallback((event: NativeSyntheticEvent<NativeTouchEvent>) => {
    const touches = event.nativeEvent.touches;
    const touch = touches?.[0];
    if (touch && "clientX" in touch && "clientY" in touch) {
      const clientX = touch.clientX;
      const clientY = touch.clientY;
      if (typeof clientX === "number" && typeof clientY === "number") {
        lastPointerPosition.current = { x: clientX, y: clientY };
        setIsDragging(true);
      }
    }
  },
  []);

  const onTouchMove = useCallback((event: NativeSyntheticEvent<NativeTouchEvent>) => {
    if (isDragging && lastPointerPosition.current) {
      const touches = event.nativeEvent.touches;
      const touch = touches?.[0];
      if (touch && "clientX" in touch && "clientY" in touch) {
        const clientX = touch.clientX;
        const clientY = touch.clientY;
        if (typeof clientX === "number" && typeof clientY === "number") {
          const dx = clientX - lastPointerPosition.current.x;
          const dy = clientY - lastPointerPosition.current.y;
          setPanX(prev => prev + dx / zoom);
          setPanY(prev => prev + dy / zoom);
          lastPointerPosition.current = { x: clientX, y: clientY };
        }
      }
    }
  },
  [isDragging, zoom]);

  const onTouchEnd = useCallback(() => {
    setIsDragging(false);
    lastPointerPosition.current = null;
  },
  []);

  const onTouchCancel = useCallback(() => {
    setIsDragging(false);
    lastPointerPosition.current = null;
  },
  []);

  // Reset de la caméra
  const resetCamera = useCallback(() => {
    setZoom(1);
    setPanX(0);
    setPanY(0);
  },
  []);

  // Fit le contenu dans la vue
  const fitContent = useCallback(() => {
    if (contentWidth > 0 && contentHeight > 0 && viewWidth > 0 && viewHeight > 0) {
      const padding = 40;
      const availableWidth = viewWidth - 2 * padding;
      const availableHeight = viewHeight - 2 * padding;
      const scaleX = availableWidth / contentWidth;
      const scaleY = availableHeight / contentHeight;
      const fitZoom = Math.min(scaleX, scaleY) * 0.9;
      setZoom(Math.max(0.1, Math.min(fitZoom, 5)));
      setPanX(0);
      setPanY(0);
    }
  },
  [contentWidth, contentHeight, viewWidth, viewHeight]);

  return (
    <View style={[styles.container, style]} onLayout={onLayout}>
      <View
        style={styles.canvasView}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchCancel}
      >
        <View style={styles.content} onLayout={onContentLayout}>
          {children}
        </View>
      </View>

      {/* Contrôles */}
      <View style={styles.controls}>
        <TouchableOpacity onPress={fitContent} style={styles.controlButton}>
          <Text style={styles.controlText}>Ajuster</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={resetCamera} style={styles.controlButton}>
          <Text style={styles.controlText}>Réinitialiser</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#1c1d1f",
    overflow: "hidden",
  },
  canvasView: {
    flex: 1,
    backgroundColor: "#1c1d1f",
  },
  content: {
    position: "absolute",
    top: 0,
    left: 0,
    backgroundColor: "transparent",
  },
  controls: {
    position: "absolute",
    bottom: 40,
    right: 20,
    flexDirection: "row",
    gap: 8,
  },
  controlButton: {
    minHeight: 44,
    minWidth: 80,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  controlText: {
    color: "#F5F6FA",
    fontSize: 13,
    fontWeight: "500",
  },
});
