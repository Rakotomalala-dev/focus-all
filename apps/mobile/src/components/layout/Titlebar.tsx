
import { useEffect, useState } from "react";
import { Platform, Pressable, View } from "react-native";
import { Minus, Square, X } from "lucide-react-native";
import type { Window as TauriWindow } from "@tauri-apps/api/window";
import { useFocusTheme } from "@focus/ui";
import { useTranslation } from "react-i18next";

export default function Titlebar() {
  const [appWindow, setAppWindow] = useState<TauriWindow | null>(null);
  const theme = useFocusTheme();
  const { t } = useTranslation();
  useEffect(() => {
    if (Platform.OS !== "web") return;

    let mounted = true;

    async function initializeWindow() {
      try {
        const { isTauri } = await import("@tauri-apps/api/core");

        if (!isTauri()) return;

        const { getCurrentWindow } = await import("@tauri-apps/api/window");

        if (mounted) {
          setAppWindow(getCurrentWindow());
        }
      } catch (error) {
        console.error("Tauri initialization error:", error);
      }
    }

    initializeWindow();

    return () => {
      mounted = false;
    };
  }, []);

  if (!appWindow) return null;

  return (
    <View
      style={{
        height: 40,
        flexDirection: "row",
        alignItems: "center",
      }}
    >


      {/* Minimiser */}
      <Pressable
        onPress={() => appWindow.minimize()}
        accessibilityRole="button"
        accessibilityLabel={t("app.window.minimize")}
        style={({ hovered, pressed }) => ({
          width: 46,
          height: 40,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor:
            hovered || pressed ? theme.colors.bg.canvas : "transparent",
        })}
      >
        <Minus
          size={16}
          color={theme.colors.text.muted}
        />
      </Pressable>

      {/* Agrandir / Restaurer */}
      <Pressable
        onPress={() => appWindow.toggleMaximize()}
        accessibilityRole="button"
        accessibilityLabel={t("app.window.maximize")}
        style={({ hovered, pressed }) => ({
          width: 46,
          height: 40,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor:
            hovered || pressed ? theme.colors.bg.canvas : "transparent",
        })}
      >
        <Square
          size={14}
          color={theme.colors.text.muted}
        />
      </Pressable>

      {/* Fermer */}
      <Pressable
        onPress={() => appWindow.close()}
        accessibilityRole="button"
        accessibilityLabel={t("app.window.close")}
        style={({ hovered, pressed }) => ({
          width: 46,
          height: 40,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor:
            hovered || pressed ? theme.colors.text.purple : "transparent",
        })}
      >
        {({ hovered, pressed }) => (
          <X
            size={17}
            color={hovered || pressed ? theme.colors.bg.surface : theme.colors.text.muted}
          />
        )}
      </Pressable>
    </View>
  );
}
