import type { WeeklyReview } from "@focus/contracts";
import { AppText, Screen, useFocusTheme } from "@focus/ui";
import { useIsMobileLayout } from "../../components/layout/use-mobile-layout";
import {
  ActionPill,
  PageHeader,
  Panel,
  RowBox,
} from "../../components/web/web-kit";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, View } from "react-native";
import { appErrorMessageKey } from "../../data/http/app-error";
import { useFocusSessionsList } from "../focus";
import { useHabits } from "../habits/api/use-habits";
import { useTasks } from "../tasks";
import { useWeeklyReview } from "./api/use-weekly-review";

// Format court `2 h 15` / `45 min` : le détail à la seconde n'a pas sa place
// dans un bilan de semaine.
function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.round((totalSeconds % 3600) / 60);
  if (hours === 0) {
    return `${minutes} min`;
  }
  return `${hours} h ${String(minutes).padStart(2, "0")}`;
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
  const router = useRouter();
  const { t } = useTranslation();
  const isMobileLayout = useIsMobileLayout();
  const review = useWeeklyReview();
  const habitsQuery = useHabits();
  const focusQuery = useFocusSessionsList();
  const tasksQuery = useTasks({ limit: 100, sort: "MANUAL", includeCompleted: true });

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
        <View style={{ gap: 18, width: "100%", maxWidth: 1100, alignSelf: "center" }}>
          <PageHeader
            title={t(isMobileLayout ? "weekly.mobileTitle" : "weekly.title")}
            subtitle={t(isMobileLayout ? "weekly.mobileSubtitle" : "weekly.subtitle")}
          />
          <Panel style={{ gap: theme.spacing.sm }}>
            <AppText tone="title">{t("weekly.error")}</AppText>
            <AppText tone="muted">{t(appErrorMessageKey(review.error))}</AppText>
            <View style={{ alignSelf: "flex-start" }}>
              <ActionPill
                label={t("weekly.retry")}
                onPress={() => {
                  void review.refetch();
                }}
              />
            </View>
          </Panel>
        </View>
      </Screen>
    );
  }

  const data: WeeklyReview = review.data;
  const isEmpty = data.completedTasks === 0 && data.trackedSeconds === 0;
  const sessions = focusQuery.status === "success" ? focusQuery.data.items : [];
  const weekSessions = sessions.filter(
    (session) =>
      session.phase === "FOCUS" &&
      session.startedAt.slice(0, 10) >= data.weekStart &&
      session.startedAt.slice(0, 10) <= data.weekEnd,
  ).length;
  const habits = habitsQuery.status === "success" ? habitsQuery.data.items : [];
  const habitActions = habits.reduce(
    (sum, habit) =>
      sum +
      habit.completedDates.filter((date) => date >= data.weekStart && date <= data.weekEnd).length,
    0,
  );
  const tasks = tasksQuery.status === "success" ? tasksQuery.data.items : [];
  const completedProjectIds = new Set(
    tasks
      .filter(
        (task) =>
          task.status === "DONE" &&
          task.projectId !== null &&
          task.completedAt !== null &&
          task.completedAt.slice(0, 10) >= data.weekStart &&
          task.completedAt.slice(0, 10) <= data.weekEnd,
      )
      .map((task) => task.projectId),
  );
  const projectCount = completedProjectIds.size;

  return (
    <Screen>
      <View style={{ flex: 1, gap: 18, width: "100%", maxWidth: 1100, alignSelf: "center" }}>
        <PageHeader
          title={t(isMobileLayout ? "weekly.mobileTitle" : "weekly.title")}
          subtitle={t(isMobileLayout ? "weekly.mobileSubtitle" : "weekly.subtitle")}
          right={<ActionPill label={t("weekly.previousWeek")} onPress={() => {}} />}
        />

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16 }}>
          <SummaryCard
            compact={isMobileLayout}
            label={t("weekly.completed")}
            value={String(data.completedTasks)}
            hint={t("weekly.thisWeek")}
          />
          <SummaryCard
            compact={isMobileLayout}
            label={t("weekly.focusTitle")}
            value={formatDuration(data.trackedSeconds)}
            hint={t("weekly.sessionsCount", { count: weekSessions })}
          />
          <SummaryCard
            compact={isMobileLayout}
            label={t("weekly.habitsTitle")}
            value={String(habitActions)}
            hint={t("weekly.habitsActions")}
          />
        </View>

        {isEmpty ? (
          <Panel style={{ gap: theme.spacing.xs }}>
            <AppText tone="title">{t("weekly.empty.title")}</AppText>
            <AppText tone="muted">{t("weekly.empty.body")}</AppText>
          </Panel>
        ) : (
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
                  ? { gap: 12, width: "100%" }
                  : { flex: 2, minWidth: 320, gap: 12 }
              }
            >
              <AppText style={{ fontSize: 16, fontWeight: "700" }}>
                {t("weekly.summaryTitle")}
              </AppText>
              <RowBox style={{ gap: 3 }}>
                <AppText style={{ fontSize: 14, fontWeight: "600" }}>
                  {t("weekly.summaryProjects", { count: projectCount })}
                </AppText>
                <AppText tone="muted" style={{ fontSize: 12 }}>
                  {t("weekly.summaryProjectsHint")}
                </AppText>
              </RowBox>
              <RowBox style={{ gap: 3 }}>
                <AppText style={{ fontSize: 14, fontWeight: "600" }}>
                  {t("weekly.summaryFocus")}
                </AppText>
                <AppText tone="muted" style={{ fontSize: 12 }}>
                  {t("weekly.summaryFocusHint", { count: weekSessions })}
                </AppText>
              </RowBox>
              <RowBox
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <AppText style={{ fontSize: 14, fontWeight: "600" }}>
                    {t("weekly.summaryNext")}
                  </AppText>
                  <AppText tone="muted" style={{ fontSize: 12 }}>
                    {t("weekly.summaryNextHint")}
                  </AppText>
                </View>
                <ActionPill
                  tone="link"
                  label={t("weekly.plan")}
                  onPress={() => {
                    router.push("/views/upcoming");
                  }}
                />
              </RowBox>
            </Panel>

            <Panel
              style={
                isMobileLayout
                  ? { gap: 12, width: "100%" }
                  : { flex: 1, minWidth: 260, gap: 12 }
              }
            >
              <AppText style={{ fontSize: 16, fontWeight: "700" }}>
                {t("weekly.nextTitle")}
              </AppText>
              <AppText tone="muted" style={{ fontSize: 13, lineHeight: 20 }}>
                {t("weekly.nextBody")}
              </AppText>
              {isMobileLayout ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("weekly.nextAction")}
                  onPress={() => {
                    router.push("/views/upcoming");
                  }}
                  style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}
                >
                  <AppText
                    style={{
                      fontSize: 14,
                      fontWeight: "600",
                      color: theme.colors.text.link,
                      textDecorationLine: "underline",
                    }}
                  >
                    {t("weekly.nextAction")}
                  </AppText>
                </Pressable>
              ) : (
                <View style={{ alignSelf: "flex-start" }}>
                  <ActionPill
                    tone="soft"
                    label={t("weekly.nextAction")}
                    onPress={() => {
                      router.push("/views/upcoming");
                    }}
                  />
                </View>
              )}
            </Panel>
          </View>
        )}

        <Panel style={{ gap: 8 }}>
          <View style={{ gap: 2 }}>
            <AppText style={{ fontSize: 16, fontWeight: "700" }}>{t("weekly.dayTitle")}</AppText>
            <AppText tone="muted" style={{ fontSize: 12.5 }}>
              {t("weekly.weekLabel", { start: data.weekStart, end: data.weekEnd })}
            </AppText>
          </View>
          {data.days.map((day) => (
            <View
              key={day.date}
              style={{
                minHeight: 34,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: theme.spacing.sm,
                borderTopWidth: theme.border.width,
                borderTopColor: theme.colors.border,
                paddingTop: 6,
              }}
            >
              <AppText style={{ fontSize: 13, textTransform: "capitalize" }}>
                {dayLabel(day.date)}
              </AppText>
              <AppText tone="muted" style={{ fontSize: 12.5, fontVariant: ["tabular-nums"] }}>
                {t("weekly.daySummary", {
                  completed: day.completedTasks,
                  time: formatDuration(day.trackedSeconds),
                })}
              </AppText>
            </View>
          ))}
        </Panel>
      </View>
    </Screen>
  );
}

function SummaryCard({
  compact,
  label,
  value,
  hint,
}: {
  readonly compact: boolean;
  readonly label: string;
  readonly value: string;
  readonly hint: string;
}) {
  return (
    <Panel
      style={
        compact
          ? { flexGrow: 1, flexBasis: "45%", minWidth: 0, gap: 8 }
          : { flex: 1, minWidth: 220, gap: 8 }
      }
    >
      <AppText tone="muted" style={{ fontSize: 12.5, fontWeight: "600" }}>
        {label}
      </AppText>
      <AppText
        style={{
          fontSize: 30,
          lineHeight: 36,
          fontWeight: "700",
          fontVariant: ["tabular-nums"],
          letterSpacing: -0.6,
        }}
      >
        {value}
      </AppText>
      <AppText tone="muted" style={{ fontSize: 11.5, fontWeight: "600" }}>
        {hint}
      </AppText>
    </Panel>
  );
}
