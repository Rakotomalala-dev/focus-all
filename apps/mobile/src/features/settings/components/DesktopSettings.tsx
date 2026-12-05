import { AppText, Card, useFocusTheme } from "@focus/ui";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, Switch, View } from "react-native";
import { invokeDesktop, isTauriRuntime } from "../../../data/desktop/desktop-bridge";
import { showLocalNotification } from "../../../data/notifications/local-notification";

// RF-51 / ADR-004 — réglages propres à la coque Tauri. Le composant ne rend
// rien dans le navigateur ou sur mobile : il n'existe que dans le bureau.
export function DesktopSettings() {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const [autostart, setAutostart] = useState<boolean | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const [tested, setTested] = useState(false);

  useEffect(() => {
    if (!isTauriRuntime()) {
      return;
    }
    let cancelled = false;
    void invokeDesktop("is_autostart_enabled")
      .then((value) => {
        if (!cancelled && typeof value === "boolean") {
          setAutostart(value);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!isTauriRuntime()) {
    return null;
  }

  async function toggleAutostart(enabled: boolean): Promise<void> {
    setPending(true);
    setError(false);
    try {
      await invokeDesktop("set_autostart", { enabled });
      setAutostart(enabled);
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  async function sendTestNotification(): Promise<void> {
    setTested(
      await showLocalNotification({
        title: t("settings.desktop.testTitle"),
        body: t("settings.desktop.testBody"),
      }),
    );
  }

  return (
    <Card style={{ gap: theme.spacing.md }}>
      <AppText tone="title">{t("settings.desktop.title")}</AppText>
      <View
        style={{
          minHeight: 44,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: theme.spacing.sm,
        }}
      >
        <AppText style={{ flex: 1 }}>{t("settings.desktop.autostart")}</AppText>
        {autostart === null || pending ? (
          <ActivityIndicator color={theme.colors.accent} />
        ) : (
          <Switch
            accessibilityLabel={t("settings.desktop.autostart")}
            accessibilityRole="switch"
            value={autostart}
            onValueChange={(value) => {
              void toggleAutostart(value);
            }}
          />
        )}
      </View>
      <AppText tone="muted">{t("settings.desktop.autostartHint")}</AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("settings.desktop.test")}
        onPress={() => {
          void sendTestNotification();
        }}
        style={{
          minHeight: 44,
          paddingHorizontal: theme.spacing.md,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: theme.radii.pill,
          backgroundColor: theme.colors.bg.surfaceAlt,
        }}
      >
        <AppText style={{ fontWeight: "600" }}>{t("settings.desktop.test")}</AppText>
      </Pressable>
      {tested ? <AppText tone="muted">{t("settings.desktop.testSent")}</AppText> : null}
      {error ? (
        <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
          {t("settings.desktop.error")}
        </AppText>
      ) : null}
    </Card>
  );
}
