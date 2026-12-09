import { AppText, Screen, useFocusTheme } from "@focus/ui";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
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
  const query = useNotificationCenter();
  const { markRead, markAllRead } = useNotificationCenterActions();

  const pages = query.data?.pages ?? [];
  const items = pages.flatMap((page) => page.items);
  const unreadCount = pages[0]?.unreadCount ?? 0;

  if (query.status === "pending") {
    return (
      <Screen>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: theme.spacing.sm }}>
          <ActivityIndicator color={theme.colors.accent} />
          <AppText tone="muted">{t("notifications.center.loading")}</AppText>
        </View>
      </Screen>
    );
  }

  if (query.status === "error") {
    return (
      <Screen>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: theme.spacing.sm, padding: theme.spacing.xl }}>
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

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: theme.spacing.md, padding: theme.spacing.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: theme.spacing.sm }}>
          <AppText tone="title">{t("notifications.center.title")}</AppText>
          <AppText tone="muted">
            {t("notifications.center.unreadCount", { count: unreadCount })}
          </AppText>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("notifications.center.markAll")}
          accessibilityState={{ disabled: unreadCount === 0 || markAllRead.isPending }}
          disabled={unreadCount === 0 || markAllRead.isPending}
          onPress={() => markAllRead.mutate()}
          style={{
            minHeight: 44,
            alignSelf: "flex-start",
            justifyContent: "center",
            paddingHorizontal: theme.spacing.md,
            borderRadius: theme.radii.pill,
            borderWidth: theme.border.width,
            borderColor: theme.colors.border,
            opacity: unreadCount === 0 ? 0.6 : 1,
          }}
        >
          <AppText>{t("notifications.center.markAll")}</AppText>
        </Pressable>

        {items.length === 0 ? <AppText tone="muted">{t("notifications.center.empty")}</AppText> : null}

        {items.map((item) => {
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
              style={{
                gap: theme.spacing.xs,
                padding: theme.spacing.md,
                borderRadius: theme.radii.md,
                borderWidth: theme.border.width,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.bg.surfaceAlt,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: theme.spacing.sm }}>
                <AppText>{item.title}</AppText>
                <AppText tone="muted">
                  {isUnread ? t("notifications.center.unread") : t("notifications.center.read")}
                </AppText>
              </View>
              {item.body.length > 0 ? <AppText tone="muted">{item.body}</AppText> : null}
              <AppText tone="muted">{formatDate(item.createdAt)}</AppText>
            </Pressable>
          );
        })}

        {query.hasNextPage ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("notifications.center.loadMore")}
            accessibilityState={{ disabled: query.isFetchingNextPage }}
            disabled={query.isFetchingNextPage}
            onPress={() => void query.fetchNextPage()}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <AppText>{t("notifications.center.loadMore")}</AppText>
          </Pressable>
        ) : null}

        {markRead.isError ? (
          <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
            {t(appErrorMessageKey(markRead.error))}
          </AppText>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
