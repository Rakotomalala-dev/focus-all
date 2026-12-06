import { AppText, useFocusTheme } from "@focus/ui";
import { useTranslation } from "react-i18next";
import { Platform, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useConnectionStore } from "../../../data/offline/connection-store";
import { Cable, Unplug } from "lucide-react-native";
import { isTauri } from "@tauri-apps/api/core";

// RF-61 : un bandeau permanent indique l'état de connexion et la date de la
// dernière synchronisation. Il vit hors des écrans pour rester visible partout,
// y compris quand la liste affiche sa copie locale.
export function ConnectionBanner() {
  const theme = useFocusTheme();
  const { t, i18n } = useTranslation();
  const isOnline = useConnectionStore((state) => state.isOnline);
  const lastSyncAt = useConnectionStore((state) => state.lastSyncAt);
  const syncStatus = useConnectionStore((state) => state.syncStatus);

  const lastSync =
    lastSyncAt === null
      ? t("offline.neverSynced")
      : new Intl.DateTimeFormat(i18n.language, {
          dateStyle: "short",
          timeStyle: "short",
        }).format(new Date(lastSyncAt));

  const message =
    syncStatus === "syncing"
      ? t("offline.banner.syncing")
      : !isOnline
        ? t("offline.banner.offline", { date: lastSync })
        : syncStatus === "error"
          ? t("offline.banner.syncError", { date: lastSync })
          : t("offline.banner.online", { date: lastSync });
const isDesktopApp = Platform.OS === "web" && isTauri();
  return (
    <>
     {isDesktopApp ? <SafeAreaView
      edges={["top"]}
      style={{
        paddingHorizontal: theme.spacing.md,
        paddingVertical: theme.spacing.sm,
        borderRadius: 10,
        // Le bandeau vit dans la topbar : il doit pouvoir rétrécir au lieu
        // d'imposer sa largeur de texte à toute la barre.
        flexShrink: 1,
        minWidth: 0,
      }}
    >
      <View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        accessibilityLabel={message}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: theme.spacing.sm,
          justifyContent: "center",
          // Le bandeau vit dans la topbar : il doit pouvoir rétrécir au lieu
          // d'imposer sa largeur de texte à toute la barre.
          flexShrink: 1,
          minWidth: 0,
        }}
      >
        {isOnline ? (
          <Cable size={16} color={theme.colors.accent} strokeWidth={1.9} />
        ) : (
          <Unplug size={16} color={theme.colors.bg.surface} strokeWidth={1.9} />
        )}
        <AppText
          tone="muted"
          numberOfLines={1}
          style={{
            color: isOnline ? theme.colors.text.muted : theme.colors.text.purple,
            flexShrink: 1,
          }}
        >
          {message}
        </AppText>
      </View>
    </SafeAreaView> : <SafeAreaView
      edges={["top"]}
      style={{
        backgroundColor: isOnline ? theme.colors.bg.canvas : theme.colors.state.warning,
        paddingHorizontal: theme.spacing.md,
        paddingVertical: theme.spacing.sm,
        borderRadius: 10,
        // Le bandeau vit dans la topbar : il doit pouvoir rétrécir au lieu
        // d'imposer sa largeur de texte à toute la barre.
        flexShrink: 1,
        minWidth: 0,
      }}
    >
      <View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        accessibilityLabel={message}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: theme.spacing.sm,
          justifyContent: "center",
          // Le bandeau vit dans la topbar : il doit pouvoir rétrécir au lieu
          // d'imposer sa largeur de texte à toute la barre.
          flexShrink: 1,
          minWidth: 0,
        }}
      >
        {isOnline ? (
          <Cable size={16} color={theme.colors.accent} strokeWidth={1.9} />
        ) : (
          <Unplug size={16} color={theme.colors.bg.surface} strokeWidth={1.9} />
        )}
        <AppText
          tone="muted"
          numberOfLines={1}
          style={{
            color: isOnline ? theme.colors.text.muted : theme.colors.bg.surface,
            flexShrink: 1,
          }}
        >
          {message}
        </AppText>
      </View>
    </SafeAreaView>}
    </>
    
  );
}
