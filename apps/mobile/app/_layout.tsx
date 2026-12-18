import "../src/i18n";
import { QueryClientProvider } from "@tanstack/react-query";
import { AppText, FocusThemeProvider, useFocusTheme } from "@focus/ui";
import { Stack, usePathname } from "expo-router";
import { useFonts } from "expo-font";
import { StatusBar } from "expo-status-bar";
import { createElement, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Image, Platform, View } from "react-native";
import { BottomBar } from "../src/components/native/BottomBar";
import { MobileFab } from "../src/components/native/MobileFab";
import { useIsMobileLayout } from "../src/components/layout/use-mobile-layout";
import { WebShell } from "../src/components/web/WebShell";
import { hydrateSession } from "../src/data/auth/auth-service";
import { useSessionStore } from "../src/data/auth/session-store";
import { startConnectionWatcher } from "../src/data/offline/connection-store";
import { useRealtime } from "../src/data/realtime/use-realtime";
import { queryClient } from "../src/data/query-client";
import { trackTelemetry } from "../src/data/telemetry/telemetry";
import { useFocusCycleExpiry } from "../src/features/focus";
import { useOfflineSync } from "../src/features/offline";
import Titlebar from "../src/components/layout/Titlebar";
import { isTauri } from "@tauri-apps/api/core";
import Logo from "../assets/images/logo.png";

// Le bootstrap hors ligne vit sous le QueryClientProvider : il publie l'état
// de synchronisation lu par le bandeau global.
function OfflineBridge() {
  useOfflineSync();
  return null;
}

// La fin de cycle Pomodoro doit être enregistrée quel que soit l'écran affiché.
function FocusCycleBridge() {
  useFocusCycleExpiry();
  return null;
}

// Le canal temps réel des espaces partagés (RF-80) vit tant que la session est
// ouverte, quel que soit l'écran.
function RealtimeBridge() {
  useRealtime();
  return null;
}

export default function RootLayout() {
  const { t } = useTranslation();
  const [fontsLoaded] = useFonts({
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Outfit: require("../assets/fonts/Outfit-Regular.ttf"),
  });
  const theme = useSessionStore((state) => state.user?.theme ?? "SYSTEM");
  const telemetryEnabled = useSessionStore((state) => state.user?.telemetryEnabled ?? false);
  const sessionStatus = useSessionStore((state) => state.status);
  const pathname = usePathname();
  // Le hook doit être appelé avant le retour anticipé du chargement des polices.
  const themes = useFocusTheme();
  const isWeb = Platform.OS === "web";
  const isMobileLayout = useIsMobileLayout();
  const isAuthRoute = pathname === "/login" || pathname === "/reset-password";
  const withWebShell =
    isWeb && !isMobileLayout && sessionStatus === "signedIn" && !isAuthRoute;
  const hydrationStarted = useRef(false);
  const isDesktopApp = Platform.OS === "web" && isTauri();

  const isAuthenticated = useSessionStore(
    (state) => state.tokens !== null
  );
  useEffect(() => {
    if (hydrationStarted.current) {
      return;
    }
    hydrationStarted.current = true;
    void hydrateSession();
  }, []);

  useEffect(() => startConnectionWatcher(), []);

  useEffect(() => {
    if (telemetryEnabled) {
      void trackTelemetry("app_open");
    }
  }, [telemetryEnabled]);

  // Le web large garde sa barre latérale ; le natif et le web étroit naviguent
  // par la barre d'onglets fixe en bas, comme les maquettes mobiles.
  const withBottomBar =
    (!isWeb || isMobileLayout) && sessionStatus === "signedIn" && !isAuthRoute;

  // Hook appelé avant le retour anticipé du chargement des polices (règle des hooks).
  useEffect(() => {
    if (Platform.OS !== "web" || !isTauri()) return;

    const preventContextMenu = (event: MouseEvent) => {
      event.preventDefault();
    };

    document.addEventListener("contextmenu", preventContextMenu);

    return () => {
      document.removeEventListener("contextmenu", preventContextMenu);
    };
  }, []);

  if (!fontsLoaded) {
    return null;
  }

  const stack = (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" options={{ title: t("app.name") }} />
      <Stack.Screen name="login" options={{ headerShown: false }} />
      <Stack.Screen name="reset-password" options={{ headerShown: false }} />
      <Stack.Screen name="settings" options={{ title: t("settings.title") }} />
      <Stack.Screen name="trash" options={{ title: t("trash.title") }} />
      <Stack.Screen name="tags" options={{ title: t("tags.title") }} />
      <Stack.Screen name="focus" options={{ title: t("focus.pomodoro") }} />
      <Stack.Screen name="time" options={{ title: t("time.title") }} />
      <Stack.Screen name="habits" options={{ title: t("habits.title") }} />
      <Stack.Screen name="weekly" options={{ title: t("weekly.title") }} />
      <Stack.Screen name="stats" options={{ title: t("stats.title") }} />
      <Stack.Screen name="tasks/[id]" options={{ title: t("tasks.detail.title") }} />
      <Stack.Screen name="views/today" options={{ title: t("views.today.title") }} />
      <Stack.Screen name="views/upcoming" options={{ title: t("views.upcoming.title") }} />
      <Stack.Screen name="views/calendar" options={{ title: t("views.calendar.title") }} />
      <Stack.Screen name="views/kanban" options={{ title: t("views.kanban.title") }} />
      <Stack.Screen name="views/eisenhower" options={{ title: t("views.eisenhower.title") }} />
      <Stack.Screen name="projects/index" options={{ title: t("projects.title") }} />
      <Stack.Screen name="projects/[id]" options={{ title: t("projects.detail.title") }} />
      <Stack.Screen name="join" options={{ title: t("collaboration.accept.title") }} />
      <Stack.Screen name="invite/[code]" options={{ title: t("collaboration.accept.title") }} />
    </Stack>
  );

  return (
    <QueryClientProvider client={queryClient}>
      <FocusThemeProvider mode={theme}>
        <StatusBar
          style={"auto"}
          backgroundColor={themes.colors.bg.surface}
          translucent={false}
          hidden={false}
        />
        <View style={{ flex: 1 }}>
          <OfflineBridge />
          <RealtimeBridge />
          {isDesktopApp && !isAuthenticated &&
            <View>
              {/* Zone de déplacement native Tauri */}
              {createElement("div", {
                "data-tauri-drag-region": "",
                style: {
                  height: 50,
                  maxWidth: "91%",
                  cursor: "default",
                  userSelect: "none",
                  marginBottom: -50,
                  zIndex: 50
                },
              })}
              <View style={{ width: "100%", flexDirection: "row", justifyContent: "space-between" }}>


                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: themes.spacing.md,
                    minHeight: 40,
                    paddingLeft: 5
                  }}
                >

                  <Image
                    source={Logo}
                    style={{ width: 26, height: 26, }}
                    resizeMode="contain"
                  />

                  <View style={{ flex: 1, minWidth: 0 }}>
                    <AppText tone="title" style={{ fontSize: 13 }}>
                      {t("app.name")}
                    </AppText>

                    <AppText tone="muted" style={{ fontSize: 9, marginTop: -10, color: themes.colors.text.purple }}>
                      authentification
                    </AppText>
                  </View>
                </View>
                <View style={{marginLeft:-50}}>
                  <Titlebar />
                </View>

              </View>
            </View>}
          <FocusCycleBridge />
          {/* Zone de déplacement native Tauri : `div` n'existe pas sur mobile,
              donc elle n'est montée que dans la coque desktop. */}
          {isDesktopApp &&
            createElement("div", {
              "data-tauri-drag-region": "",
              style: {
                height: 20,
                maxWidth: "91%",
                cursor: "default",
                userSelect: "none",
                marginBottom: -20,
                zIndex: 50
              },
            })}
          {withWebShell ? (
            <WebShell>{stack}</WebShell>
          ) : (
            <View style={{ flex: 1 }}>
              {stack}
              {withBottomBar ? <MobileFab /> : null}
              {withBottomBar ? <BottomBar /> : null}
            </View>
          )}
        </View>
      </FocusThemeProvider>
    </QueryClientProvider>
  );
}
