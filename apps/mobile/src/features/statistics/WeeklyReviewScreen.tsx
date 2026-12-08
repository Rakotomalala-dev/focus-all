import type { WeeklyReview } from "@focus/contracts";
import { AppText, Card, Screen, useFocusTheme } from "@focus/ui";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, View } from "react-native";
import { appErrorMessageKey } from "../../data/http/app-error";
import { useWeeklyReview } from "./api/use-weekly-review";

// Format court `2 h 15` / `45 min` : le détail à la seconde n'a pas sa place
// dans un bilan de semaine.
function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.round((totalSeconds % 3600) / 60);
  if (hours === 0) {
    return `${minutes} min`;
  }
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes}`;
}

function dayLabel(date: string): string {
  return new Date(`${date}T00:00:00.000Z`).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function WeeklyReviewScreen() {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const review = useWeeklyReview();

  if (review.status === "pending") {
    return (
      <Screen>
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            gap: theme.spacing.sm,
          }}
        >
          <ActivityIndicator color={theme.colors.accent} />
          <AppText tone="muted">{t("weekly.loading")}</AppText>
        </View>
      </Screen>
    );
  }

  if (review.status === "error") {
    return (
      <Screen>
        <View
          style={{ gap: theme.spacing.md, width: "100%", maxWidth: 720, alignSelf: "center" }}
        >
          <AppText tone="display">{t("weekly.title")}</AppText>
          <Card style={{ gap: theme.spacing.sm }}>
            <AppText tone="title">{t("weekly.error")}</AppText>
            <AppText tone="muted">{t(appErrorMessageKey(review.error))}</AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("weekly.retry")}
              onPress={() => {
                void review.refetch();
              }}
              style={{
                minHeight: 44,
                alignSelf: "flex-start",
                paddingHorizontal: theme.spacing.xl,
                justifyContent: "center",
                borderRadius: theme.radii.pill,
                borderWidth: theme.border.width,
                borderColor: theme.colors.border,
              }}
            >
              <AppText style={{ fontWeight: "600" }}>{t("weekly.retry")}</AppText>
            </Pressable>
          </Card>
        </View>
      </Screen>
    );
  }

  const data: WeeklyReview = review.data;
  const isEmpty = data.completedTasks === 0 && data.trackedSeconds === 0;

  return (
    <Screen>
      <View
        style={{ gap: theme.spacing.lg, width: "100%", maxWidth: 720, alignSelf: "center" }}
      >
        <View style={{ gap: theme.spacing.xs }}>
          <AppText tone="display">{t("weekly.title")}</AppText>
          <AppText tone="muted">
            {t("weekly.weekLabel", { start: data.weekStart, end: data.weekEnd })}
          </AppText>
        </View>

        <Card style={{ gap: theme.spacing.sm }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <AppText tone="muted">{t("weekly.completed")}</AppText>
            <AppText style={{ fontWeight: "700" }}>{String(data.completedTasks)}</AppText>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <AppText tone="muted">{t("weekly.postponed")}</AppText>
            <AppText style={{ fontWeight: "700" }}>
              {String(data.postponedReminders)}
            </AppText>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <AppText tone="muted">{t("weekly.tracked")}</AppText>
            <AppText style={{ fontWeight: "700" }}>
              {formatDuration(data.trackedSeconds)}
            </AppText>
          </View>
        </Card>

        {isEmpty ? (
          <Card style={{ gap: theme.spacing.xs }}>
            <AppText tone="title">{t("weekly.empty.title")}</AppText>
            <AppText tone="muted">{t("weekly.empty.body")}</AppText>
          </Card>
        ) : (
          <View style={{ gap: theme.spacing.xs }}>
            {data.days.map((day) => (
              <View
                key={day.date}
                style={{
                  minHeight: 44,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: theme.spacing.sm,
                  paddingVertical: theme.spacing.xs,
                  borderBottomWidth: theme.border.width,
                  borderBottomColor: theme.colors.border,
                }}
              >
                <AppText style={{ textTransform: "capitalize" }}>{dayLabel(day.date)}</AppText>
                <AppText tone="muted">
                  {t("weekly.daySummary", {
                    completed: day.completedTasks,
                    time: formatDuration(day.trackedSeconds),
                  })}
                </AppText>
              </View>
            ))}
          </View>
        )}
      </View>
    </Screen>
  );
}
