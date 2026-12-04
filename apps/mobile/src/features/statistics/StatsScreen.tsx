import { AppText, Card, Screen, useFocusTheme } from "@focus/ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, View } from "react-native";
import { appErrorMessageKey } from "../../data/http/app-error";
import { useFocusSessionsList } from "../focus";
import { useProjects } from "../projects";
import { useTasks } from "../tasks";
import { useTimeEntriesList } from "../time-tracking";
import { computePeriodStats, computeTaskStats, type StatsRange } from "./stats";

const RANGES: readonly StatsRange[] = [7, 30];

function splitSeconds(totalSeconds: number) {
  return {
    hours: Math.floor(totalSeconds / 3600),
    minutes: Math.round((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}

export function StatsScreen() {
  const theme = useFocusTheme();
  const { t, i18n } = useTranslation();
  const [range, setRange] = useState<StatsRange>(7);
  // Les statistiques comptent aussi les tâches terminées, sinon « Terminées »
  // resterait à zéro quelle que soit l'activité.
  const tasksQuery = useTasks({ limit: 100, sort: "MANUAL", includeCompleted: true });
  const entriesQuery = useTimeEntriesList();
  const focusQuery = useFocusSessionsList();
  const projectsQuery = useProjects();

  const formatDuration = (totalSeconds: number): string => {
    const { hours, minutes, seconds } = splitSeconds(totalSeconds);
    if (hours > 0) return t("stats.duration", { hours, minutes });
    if (minutes > 0) return t("stats.durationMinutes", { minutes });
    return t("stats.durationSeconds", { seconds });
  };

  if (
    tasksQuery.status === "pending" ||
    entriesQuery.status === "pending" ||
    focusQuery.status === "pending" ||
    projectsQuery.status === "pending"
  ) {
    return (
      <Screen>
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: theme.spacing.sm }}
        >
          <ActivityIndicator color={theme.colors.accent} />
          <AppText tone="muted">{t("stats.loading")}</AppText>
        </View>
      </Screen>
    );
  }

  if (
    tasksQuery.status === "error" ||
    entriesQuery.status === "error" ||
    focusQuery.status === "error" ||
    projectsQuery.status === "error"
  ) {
    const error =
      tasksQuery.error ?? entriesQuery.error ?? focusQuery.error ?? projectsQuery.error;
    return (
      <Screen>
        <View style={{ gap: theme.spacing.md, width: "100%", maxWidth: 720, alignSelf: "center" }}>
          <AppText tone="display">{t("stats.title")}</AppText>
          <Card style={{ gap: theme.spacing.sm }}>
            <AppText tone="title">{t("stats.error.title")}</AppText>
            <AppText tone="muted">{t(appErrorMessageKey(error))}</AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("stats.error.retry")}
              onPress={() => {
                void tasksQuery.refetch();
                void entriesQuery.refetch();
                void focusQuery.refetch();
                void projectsQuery.refetch();
              }}
              style={{
                minHeight: 44,
                alignSelf: "flex-start",
                paddingHorizontal: theme.spacing.xl,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: theme.radii.pill,
                borderWidth: theme.border.width,
                borderColor: theme.colors.border,
              }}
            >
              <AppText style={{ fontWeight: "600" }}>{t("stats.error.retry")}</AppText>
            </Pressable>
          </Card>
        </View>
      </Screen>
    );
  }

  const tasks = tasksQuery.data.items;
  const entries = entriesQuery.data.items;
  const sessions = focusQuery.data.items;
  const projects = projectsQuery.data;

  if (tasks.length === 0 && entries.length === 0 && sessions.length === 0) {
    return (
      <Screen>
        <View style={{ gap: theme.spacing.md, width: "100%", maxWidth: 720, alignSelf: "center" }}>
          <AppText tone="display">{t("stats.title")}</AppText>
          <Card style={{ gap: theme.spacing.xs }}>
            <AppText tone="title">{t("stats.empty.title")}</AppText>
            <AppText tone="muted">{t("stats.empty.body")}</AppText>
          </Card>
        </View>
      </Screen>
    );
  }

  const taskStats = computeTaskStats(tasks);
  const period = computePeriodStats({ tasks, timeEntries: entries, focusSessions: sessions, range });
  const projectNames = new Map(projects.map((project) => [project.id, project.name]));

  const taskCards = [
    { key: "stats.total", value: taskStats.total },
    { key: "stats.completed", value: taskStats.done },
    { key: "stats.todos", value: taskStats.todo },
    { key: "stats.active", value: taskStats.inProgress },
    { key: "stats.overdue", value: taskStats.overdue },
  ] as const;

  const periodRows = [
    { key: "stats.completedPeriod", value: String(period.completedCount) },
    { key: "stats.createdPeriod", value: String(period.createdCount) },
    { key: "stats.timeTracked", value: formatDuration(period.trackedSeconds) },
    { key: "stats.focusTime", value: formatDuration(period.focusedSeconds) },
  ] as const;

  const deadlineValue =
    period.deadlines.total === 0
      ? t("stats.deadlinesEmpty")
      : t("stats.deadlinesValue", {
          onTime: period.deadlines.onTime,
          total: period.deadlines.total,
        });
  const deadlineRate =
    period.deadlines.rate === null
      ? null
      : t("stats.deadlinesRate", { rate: period.deadlines.rate });

  return (
    <Screen>
      <View style={{ gap: theme.spacing.lg, width: "100%", maxWidth: 720, alignSelf: "center" }}>
        <View style={{ gap: theme.spacing.xs }}>
          <AppText tone="display">{t("stats.title")}</AppText>
          <AppText tone="muted">{t("stats.hint")}</AppText>
        </View>

        <Card style={{ gap: theme.spacing.md }}>
          <AppText tone="title">{t("stats.tasks")}</AppText>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.sm }}>
            {taskCards.map((item) => (
              <View
                key={item.key}
                style={{
                  flexGrow: 1,
                  minWidth: 96,
                  gap: theme.spacing.xs,
                  padding: theme.spacing.md,
                  borderRadius: theme.radii.md,
                  backgroundColor: theme.colors.bg.surfaceAlt,
                }}
              >
                <AppText
                  style={{
                    fontSize: theme.typography.xl.size,
                    lineHeight: theme.typography.xl.lineHeight,
                    fontFamily: theme.fontFamilies.display,
                    fontWeight: "700",
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {item.value}
                </AppText>
                <AppText tone="muted">{t(item.key)}</AppText>
              </View>
            ))}
          </View>
        </Card>

        <Card style={{ gap: theme.spacing.sm }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
            <AppText tone="title" style={{ flex: 1 }}>
              {t("stats.period")}
            </AppText>
            {RANGES.map((option) => {
              const isSelected = option === range;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={t(`stats.range.${option}`)}
                  onPress={() => setRange(option)}
                  style={{
                    minHeight: 44,
                    paddingHorizontal: theme.spacing.lg,
                    justifyContent: "center",
                    borderRadius: theme.radii.pill,
                    borderWidth: theme.border.width,
                    borderColor: isSelected ? theme.colors.accent : theme.colors.border,
                    backgroundColor: isSelected ? theme.colors.accent : "transparent",
                  }}
                >
                  <AppText
                    style={{
                      fontWeight: "600",
                      color: isSelected ? theme.colors.text.onAccent : theme.colors.text.primary,
                    }}
                  >
                    {t(`stats.range.${option}`)}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          {periodRows.map((row) => (
            <View
              key={row.key}
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: theme.spacing.md,
                minHeight: 32,
                paddingVertical: theme.spacing.xs,
                borderTopWidth: theme.border.width,
                borderTopColor: theme.colors.border,
              }}
            >
              <AppText tone="muted">{t(row.key)}</AppText>
              <AppText style={{ fontWeight: "700", fontVariant: ["tabular-nums"] }}>
                {row.value}
              </AppText>
            </View>
          ))}
        </Card>

        <Card style={{ gap: theme.spacing.sm }}>
          <AppText tone="title">{t("stats.byProject")}</AppText>
          {period.byProject.length === 0 ? (
            <AppText tone="muted">{t("stats.noData")}</AppText>
          ) : (
            period.byProject.map((item) => (
              <View
                key={item.projectId ?? "inbox"}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: theme.spacing.md,
                  minHeight: 32,
                  borderTopWidth: theme.border.width,
                  borderTopColor: theme.colors.border,
                }}
              >
                <AppText tone="muted" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>
                  {item.projectId === null
                    ? t("stats.inbox")
                    : (projectNames.get(item.projectId) ?? t("stats.inbox"))}
                </AppText>
                <AppText style={{ fontWeight: "700", fontVariant: ["tabular-nums"] }}>
                  {item.count}
                </AppText>
              </View>
            ))
          )}
        </Card>

        <Card style={{ gap: theme.spacing.sm }}>
          <AppText tone="title">{t("stats.byPriority")}</AppText>
          {period.byPriority.map((item) => (
            <View
              key={item.priority}
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: theme.spacing.md,
                minHeight: 32,
                borderTopWidth: theme.border.width,
                borderTopColor: theme.colors.border,
              }}
            >
              <AppText tone="muted">{t(`tasks.priority.${item.priority}`)}</AppText>
              <AppText style={{ fontWeight: "700", fontVariant: ["tabular-nums"] }}>
                {item.count}
              </AppText>
            </View>
          ))}
        </Card>

        <Card style={{ gap: theme.spacing.sm }}>
          <AppText tone="title">{t("stats.estimateVsReal")}</AppText>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              minHeight: 32,
              borderTopWidth: theme.border.width,
              borderTopColor: theme.colors.border,
            }}
          >
            <AppText tone="muted">{t("stats.estimated")}</AppText>
            <AppText style={{ fontWeight: "700", fontVariant: ["tabular-nums"] }}>
              {formatDuration(period.estimateMinutes * 60)}
            </AppText>
          </View>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              minHeight: 32,
              borderTopWidth: theme.border.width,
              borderTopColor: theme.colors.border,
            }}
          >
            <AppText tone="muted">{t("stats.real")}</AppText>
            <AppText style={{ fontWeight: "700", fontVariant: ["tabular-nums"] }}>
              {formatDuration(period.trackedSeconds)}
            </AppText>
          </View>
          {period.estimateMinutes === 0 ? (
            <AppText tone="muted">{t("stats.noEstimate")}</AppText>
          ) : null}
        </Card>

        <Card style={{ gap: theme.spacing.sm }}>
          <AppText tone="title">{t("stats.deadlines")}</AppText>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: theme.spacing.sm }}>
            <AppText style={{ fontWeight: "700" }}>{deadlineValue}</AppText>
            {deadlineRate === null ? null : (
              <AppText tone="muted" style={{ fontVariant: ["tabular-nums"] }}>
                {deadlineRate}
              </AppText>
            )}
          </View>
        </Card>

        <Card style={{ gap: theme.spacing.sm }}>
          <View style={{ gap: theme.spacing.xs }}>
            <AppText tone="title">{t("stats.daily")}</AppText>
            <AppText tone="muted">
              {t("stats.periodRange", { from: period.from, to: period.to })}
            </AppText>
          </View>
          {period.days.map((day) => {
            const label = new Intl.DateTimeFormat(i18n.language, {
              weekday: "short",
              day: "numeric",
              month: "short",
            }).format(new Date(`${day.date}T00:00:00`));
            return (
              <View
                key={day.date}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: theme.spacing.md,
                  minHeight: 32,
                  borderTopWidth: theme.border.width,
                  borderTopColor: theme.colors.border,
                }}
              >
                <AppText tone="muted" style={{ textTransform: "capitalize" }}>
                  {label}
                </AppText>
                <AppText style={{ fontWeight: "700", fontVariant: ["tabular-nums"] }}>
                  {t("stats.dayValue", { count: day.completedCount })}
                </AppText>
              </View>
            );
          })}
        </Card>
      </View>
    </Screen>
  );
}
