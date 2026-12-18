import { AppText, Screen, useFocusTheme } from "@focus/ui";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { ChevronRight } from "lucide-react-native";
import { ActivityIndicator, Pressable, View } from "react-native";
import { useIsMobileLayout } from "../../../components/layout/use-mobile-layout";
import { ActionPill, PageHeader, Panel } from "../../../components/web/web-kit";
import { appErrorMessageKey } from "../../../data/http/app-error";
import { useNotificationCenter, useNotificationCenterActions } from "../api/use-notification-center";

function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString();
}

// RF-53 : historique in-app avec état lu/non lu. Les quatre états d'écran sont
// explicites : chargement, erreur, vide, contenu.
export function NotificationsScreen() {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const isMobileLayout = useIsMobileLayout();
  const query = useNotificationCenter();
  const { markRead, markAllRead } = useNotificationCenterActions();

  const pages = query.data?.pages ?? [];
  const items = pages.flatMap((page) => page.items);
  const unreadCount = pages[0]?.unreadCount ?? 0;

  if (query.status === "pending") {
    return (
      <Screen>
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: theme.spacing.sm }}
        >
          <ActivityIndicator color={theme.colors.accent} />
          <AppText tone="muted">{t("notifications.center.loading")}</AppText>
        </View>
      </Screen>
    );
  }

  if (query.status === "error") {
    return (
      <Screen>
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            gap: theme.spacing.sm,
            padding: theme.spacing.xl,
          }}
        >
          <AppText tone="title">{t("notifications.center.error")}</AppText>
          <AppText tone="muted">{t(appErrorMessageKey(query.error))}</AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("notifications.center.retry")}
            onPress={() => void query.refetch()}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <AppText>{t("notifications.center.retry")}</AppText>
          </Pressable>
        </View>
      </Screen>
    );
  }

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayItems = items.filter(
    (item) => new Date(item.createdAt).getTime() >= todayStart.getTime(),
  );
  const earlierItems = items.filter(
    (item) => new Date(item.createdAt).getTime() < todayStart.getTime(),
  );

  function renderItem(item: (typeof items)[number]) {
    const isUnread = item.readAt === null;
    return (
      <Pressable
        key={item.id}
        accessibilityRole="button"
        accessibilityLabel={`${item.title} · ${isUnread ? t("notifications.center.unread") : t("notifications.center.read")}`}
        accessibilityState={{ disabled: markRead.isPending }}
        onPress={() => {
          if (isUnread) markRead.mutate(item.id);
        }}
        style={
          isMobileLayout
            ? {
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                minHeight: 60,
                paddingVertical: 10,
                borderBottomWidth: theme.border.width,
                borderBottomColor: theme.colors.border,
              }
            : {
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                minHeight: 60,
                paddingHorizontal: 16,
                paddingVertical: 10,
                borderRadius: 14,
                backgroundColor: theme.colors.bg.canvas,
              }
        }
      >
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <AppText style={{ fontSize: 13.5, fontWeight: "600" }}>{item.title}</AppText>
          <AppText tone="muted" style={{ fontSize: 11.5 }}>
            {[item.body.length > 0 ? item.body : null, formatDate(item.createdAt)]
              .filter((part): part is string => part !== null)
              .join(" · ")}
          </AppText>
        </View>
        {isMobileLayout ? (
          <>
            {isUnread ? (
              <View
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 999,
                  backgroundColor: theme.colors.accent,
                }}
              />
            ) : null}
            <ChevronRight size={16} color={theme.colors.text.muted} strokeWidth={2} />
          </>
        ) : (
          <AppText style={{ fontSize: 12.5, fontWeight: "600", color: theme.colors.text.link }}>
            {isUnread ? t("notifications.center.unread") : t("notifications.center.see")}
          </AppText>
        )}
      </Pressable>
    );
  }

  return (
    <Screen>
      <View style={{ flex: 1, width: "100%", maxWidth: 1100, alignSelf: "center", gap: 18 }}>
        <PageHeader
          title={t(isMobileLayout ? "notifications.title" : "notifications.center.title")}
          subtitle={t(
            isMobileLayout ? "notifications.center.mobileSubtitle" : "notifications.center.subtitle"
          )}
          right={
            <ActionPill
              label={t("notifications.center.markAll")}
              disabled={unreadCount === 0 || markAllRead.isPending}
              onPress={() => markAllRead.mutate()}
            />
          }
        />

        <View
          style={{
            flexDirection: isMobileLayout ? "column" : "row",
            flexWrap: "wrap",
            gap: 16,
            alignItems: isMobileLayout ? "stretch" : "flex-start",
          }}
        >
          <Panel
            style={
              isMobileLayout
                ? { gap: 12, padding: 16, width: "100%" }
                : { flex: 2, minWidth: 320, gap: 12 }
            }
          >
            <View
              style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}
            >
              <AppText style={{ fontSize: 15, fontWeight: "700" }}>
                {t("notifications.center.today")}
              </AppText>
              <AppText tone="muted" style={{ fontSize: 12 }}>
                {t("notifications.center.unreadCount", { count: unreadCount })}
              </AppText>
            </View>

            {items.length === 0 ? (
              <AppText tone="muted">{t("notifications.center.empty")}</AppText>
            ) : null}

            {todayItems.map(renderItem)}

            {earlierItems.length > 0 ? (
              <AppText style={{ fontSize: 13, fontWeight: "700", marginTop: 4 }}>
                {t("notifications.center.week")}
              </AppText>
            ) : null}
            {earlierItems.map(renderItem)}

            {query.hasNextPage ? (
              <ActionPill
                label={t("notifications.center.loadMore")}
                tone="link"
                disabled={query.isFetchingNextPage}
                onPress={() => void query.fetchNextPage()}
              />
            ) : null}

            {markRead.isError ? (
              <AppText style={{ color: theme.colors.state.danger }}>
                {t(appErrorMessageKey(markRead.error))}
              </AppText>
            ) : null}
          </Panel>

          {isMobileLayout ? null : (
            <Panel style={{ flex: 1, minWidth: 250, gap: 10 }}>
              <AppText style={{ fontSize: 15, fontWeight: "700" }}>
                {t("notifications.center.rhythmTitle")}
              </AppText>
              <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 19 }}>
                {t("notifications.center.rhythmBody")}
              </AppText>
              <View style={{ alignSelf: "flex-start" }}>
                <ActionPill
                  label={t("notifications.center.manage")}
                  tone="soft"
                  onPress={() => router.push("/settings")}
                />
              </View>
            </Panel>
          )}
        </View>
      </View>
    </Screen>
  );
}
