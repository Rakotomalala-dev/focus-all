import { AppText, Screen, useFocusTheme } from "@focus/ui";
import {
  ActionPill,
  PageHeader,
  Panel,
  PriorityTag,
  RowBox,
  SoftTag,
  TagLabel,
} from "../../components/web/web-kit";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, View } from "react-native";
import { useIsMobileLayout } from "../../components/layout/use-mobile-layout";
import { appErrorMessageKey } from "../../data/http/app-error";
import { useFocusSessionsList } from "../focus";
import { useHabits } from "../habits/api/use-habits";
import { useProjects } from "../projects";
import { useTasks } from "../tasks";
import { useTimeEntriesList } from "../time-tracking";
import { addDays, computePeriodStats, computeTaskStats, type StatsRange } from "./stats";

const RANGES: readonly StatsRange[] = [7, 30];

function compactDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.round((totalSeconds % 3600) / 60);
  if (hours === 0) return `${minutes} min`;
  return `${hours} h ${String(minutes).padStart(2, "0")}`;
}

function splitSeconds(totalSeconds: number) {
  return {
    hours: Math.floor(totalSeconds / 3600),
    minutes: Math.round((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}

export function StatsScreen() {
  const theme = useFocusTheme();
  const router = useRouter();
  const isMobileLayout = useIsMobileLayout();
  const { t, i18n } = useTranslation();
  const [range, setRange] = useState<StatsRange>(7);
  // Les statistiques comptent aussi les tâches terminées, sinon « Terminées »
  // resterait à zéro quelle que soit l'activité.
  const tasksQuery = useTasks({ limit: 100, sort: "MANUAL", includeCompleted: true });
  const entriesQuery = useTimeEntriesList();
  const focusQuery = useFocusSessionsList();
  const projectsQuery = useProjects();
  const habitsQuery = useHabits();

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
        <View style={{ gap: 18, width: "100%", maxWidth: 1100, alignSelf: "center" }}>
          <PageHeader title={t("stats.title")} subtitle={t("stats.subtitle")} />
          <Panel style={{ gap: theme.spacing.sm }}>
            <AppText tone="title">{t("stats.error.title")}</AppText>
            <AppText tone="muted">{t(appErrorMessageKey(error))}</AppText>
            <View style={{ alignSelf: "flex-start" }}>
              <ActionPill
                label={t("stats.error.retry")}
                onPress={() => {
                  void tasksQuery.refetch();
                  void entriesQuery.refetch();
                  void focusQuery.refetch();
                  void projectsQuery.refetch();
                }}
              />
            </View>
          </Panel>
        </View>
      </Screen>
    );
  }

  const tasks = tasksQuery.data.items;
  const entries = entriesQuery.data.items;
  const sessions = focusQuery.data.items;
  const projects = projectsQuery.data;
  const habits = habitsQuery.status === "success" ? habitsQuery.data.items : [];

  const taskStats = computeTaskStats(tasks);
  const period = computePeriodStats({ tasks, timeEntries: entries, focusSessions: sessions, range });
  const projectNames = new Map(projects.map((project) => [project.id, project.name]));

  const periodSessions = sessions.filter(
    (session) =>
      session.phase === "FOCUS" &&
      session.startedAt.slice(0, 10) >= period.from &&
      session.startedAt.slice(0, 10) <= period.to,
  ).length;

  const today = new Date().toISOString().slice(0, 10);
  const weekFrom = addDays(today, -6);
  const activeHabits = habits.filter((habit) =>
    habit.completedDates.some((date) => date >= weekFrom && date <= today),
  ).length;

  if (tasks.length === 0 && entries.length === 0 && sessions.length === 0) {
    return (
      <Screen>
        <View style={{ gap: 18, width: "100%", maxWidth: 1100, alignSelf: "center" }}>
          <PageHeader title={t("stats.title")} subtitle={t("stats.subtitle")} />
          <Panel style={{ gap: theme.spacing.xs }}>
            <AppText tone="title">{t("stats.empty.title")}</AppText>
            <AppText tone="muted">{t("stats.empty.body")}</AppText>
          </Panel>
        </View>
      </Screen>
    );
  }

  const weekDays = period.days.slice(-7);
  const maxDay = Math.max(1, ...weekDays.map((day) => day.completedCount));
  const dayLetters = weekDays.map((day) =>
    new Intl.DateTimeFormat(i18n.language, { weekday: "narrow" })
      .format(new Date(`${day.date}T00:00:00`))
      .toUpperCase(),
  );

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

  if (isMobileLayout) {
    const mobileProjects = period.byProject.filter((item) => item.projectId !== null).slice(0, 4);
    return (
      <Screen>
        <View style={{ gap: 14, width: "100%", maxWidth: 1100, alignSelf: "center" }}>
          <PageHeader title={t("stats.title")} subtitle={t("stats.mobileSubtitle")} />

          <View style={{ flexDirection: "row", gap: 12 }}>
            <Panel style={{ flex: 1, gap: 4 }}>
              <AppText tone="muted" style={{ fontSize: 12.5, fontWeight: "600" }}>
                {t("stats.completedShort")}
              </AppText>
              <AppText
                style={{
                  fontSize: 26,
                  lineHeight: 32,
                  fontWeight: "700",
                  letterSpacing: -0.5,
                  fontVariant: ["tabular-nums"],
                }}
              >
                {String(taskStats.done)}
              </AppText>
            </Panel>
            <Panel style={{ flex: 1, gap: 4 }}>
              <AppText tone="muted" style={{ fontSize: 12.5, fontWeight: "600" }}>
                {t("stats.focusShort")}
              </AppText>
              <AppText
                style={{
                  fontSize: 26,
                  lineHeight: 32,
                  fontWeight: "700",
                  letterSpacing: -0.5,
                  fontVariant: ["tabular-nums"],
                }}
              >
                {compactDuration(period.focusedSeconds)}
              </AppText>
            </Panel>
          </View>

          <Panel style={{ gap: 12 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <AppText style={{ fontSize: 15, fontWeight: "700" }}>
                {t("stats.weekActivity")}
              </AppText>
              <ActionPill
                label={range === 7 ? t("stats.ranges.weekly") : t(`stats.ranges.${range}`)}
                accessibilityLabel={t("stats.rangeLabel")}
                onPress={() => {
                  setRange((current) => (RANGES.includes(current) && current === 7 ? 30 : 7));
                }}
              />
            </View>
            <View
              style={{
                flexDirection: "row",
                alignItems: "flex-end",
                justifyContent: "space-around",
                height: 130,
                paddingTop: 8,
                gap: 8,
              }}
            >
              {weekDays.map((day, index) => {
                const height = day.completedCount === 0 ? 10 : 22 + (day.completedCount / maxDay) * 74;
                return (
                  <View key={day.date} style={{ alignItems: "center", gap: 6, flex: 1 }}>
                    <View
                      accessibilityLabel={t("stats.barLabel", {
                        day: dayLetters[index] ?? "",
                        count: day.completedCount,
                      })}
                      style={{
                        width: 28,
                        height,
                        borderRadius: 8,
                        backgroundColor:
                          day.completedCount === 0 ? theme.colors.bg.purple : theme.colors.accent,
                      }}
                    />
                    <AppText tone="muted" style={{ fontSize: 11, fontWeight: "600" }}>
                      {dayLetters[index] ?? ""}
                    </AppText>
                  </View>
                );
              })}
            </View>
          </Panel>

          <Panel style={{ gap: 0 }}>
            <AppText style={{ fontSize: 15, fontWeight: "700", paddingBottom: 8 }}>
              {t("stats.byProjectCard")}
            </AppText>
            {mobileProjects.length === 0 ? (
              <AppText tone="muted" style={{ fontSize: 12.5 }}>{t("stats.noData")}</AppText>
            ) : (
              mobileProjects.map((item) => (
                <View
                  key={item.projectId ?? "inbox"}
                  style={{
                    gap: 2,
                    paddingVertical: 12,
                    borderTopWidth: theme.border.width,
                    borderTopColor: theme.colors.border,
                  }}
                >
                  <AppText style={{ fontSize: 15, fontWeight: "600" }} numberOfLines={1}>
                    {item.projectId === null
                      ? t("stats.inbox")
                      : (projectNames.get(item.projectId) ?? t("stats.inbox"))}
                  </AppText>
                  <AppText tone="muted" style={{ fontSize: 12.5 }}>
                    {t("stats.projectTasks", { count: item.count })}
                  </AppText>
                </View>
              ))
            )}
            <View style={{ alignSelf: "flex-start", marginTop: 6 }}>
              <ActionPill
                tone="soft"
                label={t("stats.weeklyLink")}
                onPress={() => {
                  router.push("/weekly");
                }}
              />
            </View>
          </Panel>
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={{ flex: 1, gap: 18, width: "100%", maxWidth: 1100, alignSelf: "center" }}>
        <PageHeader
          title={t("stats.title")}
          subtitle={t("stats.subtitle")}
          right={
            <ActionPill
              label={
                range === 7
                  ? t("stats.ranges.weekly")
                  : t(`stats.ranges.${range}`)
              }
              accessibilityLabel={t("stats.rangeLabel")}
              onPress={() => {
                setRange((current) => (RANGES.includes(current) && current === 7 ? 30 : 7));
              }}
            />
          }
        />

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16 }}>
          <StatCard
            label={t("stats.completedPeriod")}
            value={String(taskStats.done)}
            hint={t("stats.ofTotal", { count: taskStats.total })}
          />
          <StatCard
            label={t("stats.focusCard")}
            value={compactDuration(period.focusedSeconds)}
            hint={t("stats.sessionsCount", { count: periodSessions })}
          />
          <StatCard
            label={t("stats.habits")}
            value={String(activeHabits)}
            hint={t("stats.habitsActive")}
          />
        </View>

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16, alignItems: "flex-start" }}>
          <Panel style={{ flex: 2, minWidth: 320, gap: 14 }}>
            <View style={{ gap: 2 }}>
              <AppText style={{ fontSize: 16, fontWeight: "700" }}>
                {t("stats.weekActivity")}
              </AppText>
              <AppText tone="muted" style={{ fontSize: 12.5 }}>
                {t("stats.tasksPerDay")}
              </AppText>
            </View>
            <View
              style={{
                flexDirection: "row",
                alignItems: "flex-end",
                justifyContent: "space-around",
                height: 130,
                paddingTop: 12,
                gap: 8,
              }}
            >
              {weekDays.map((day, index) => {
                const height = day.completedCount === 0 ? 10 : 24 + (day.completedCount / maxDay) * 76;
                return (
                  <View key={day.date} style={{ alignItems: "center", gap: 6, flex: 1 }}>
                    <View
                      accessibilityLabel={t("stats.barLabel", {
                        day: dayLetters[index] ?? "",
                        count: day.completedCount,
                      })}
                      style={{
                        width: 34,
                        height,
                        borderRadius: 10,
                        backgroundColor: day.completedCount === 0 ? theme.colors.border : theme.colors.accent,
                      }}
                    />
                    <AppText tone="muted" style={{ fontSize: 11, fontWeight: "600" }}>
                      {dayLetters[index] ?? ""}
                    </AppText>
                  </View>
                );
              })}
            </View>
          </Panel>

          <Panel style={{ flex: 1, minWidth: 280, gap: 12 }}>
            <AppText style={{ fontSize: 16, fontWeight: "700" }}>{t("stats.byProjectCard")}</AppText>
            {period.byProject.filter((item) => item.projectId !== null).length === 0 ? (
              <AppText tone="muted">{t("stats.noData")}</AppText>
            ) : (
              period.byProject
                .filter((item) => item.projectId !== null)
                .slice(0, 4)
                .map((item) => (
                <RowBox key={item.projectId ?? "inbox"} style={{ gap: 2 }}>
                  <AppText style={{ fontSize: 14, fontWeight: "600" }} numberOfLines={1}>
                    {item.projectId === null
                      ? t("stats.inbox")
                      : (projectNames.get(item.projectId) ?? t("stats.inbox"))}
                  </AppText>
                  <AppText tone="muted" style={{ fontSize: 12 }}>
                    {t("stats.projectTasks", { count: item.count })}
                  </AppText>
                </RowBox>
              ))
            )}
            <View style={{ alignSelf: "flex-start", marginTop: 4 }}>
              <ActionPill
                tone="soft"
                label={t("stats.weeklyLink")}
                onPress={() => {
                  router.push("/weekly");
                }}
              />
            </View>
          </Panel>
        </View>

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16, alignItems: "flex-start" }}>
          <Panel style={{ flex: 1, minWidth: 280, gap: 10 }}>
            <AppText style={{ fontSize: 16, fontWeight: "700" }}>{t("stats.byPriority")}</AppText>
            {period.byPriority.map((item) => (
              <View
                key={item.priority}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                {item.priority === "NONE" ? (
                  <SoftTag tone="neutral" label={t(`tasks.priority.${item.priority}`)} />
                ) : (
                  <PriorityTag
                    priority={item.priority}
                    label={t(`tasks.priority.${item.priority}`)}
                  />
                )}
                <AppText style={{ fontWeight: "700", fontVariant: ["tabular-nums"] }}>
                  {item.count}
                </AppText>
              </View>
            ))}
          </Panel>

          <Panel style={{ flex: 1, minWidth: 280, gap: 10 }}>
            <AppText style={{ fontSize: 16, fontWeight: "700" }}>{t("stats.period")}</AppText>
            <StatRow label={t("stats.total")} value={String(taskStats.total)} />
            <StatRow label={t("stats.todos")} value={String(taskStats.todo)} />
            <StatRow label={t("stats.active")} value={String(taskStats.inProgress)} />
            <StatRow label={t("stats.overdue")} value={String(taskStats.overdue)} />
            <StatRow label={t("stats.createdPeriod")} value={String(period.createdCount)} />
            <StatRow label={t("stats.timeTracked")} value={formatDuration(period.trackedSeconds)} />
          </Panel>

          <Panel style={{ flex: 1, minWidth: 280, gap: 10 }}>
            <AppText style={{ fontSize: 16, fontWeight: "700" }}>{t("stats.deadlines")}</AppText>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
              <AppText style={{ fontWeight: "700" }}>{deadlineValue}</AppText>
              {deadlineRate === null ? null : (
                <AppText tone="muted" style={{ fontVariant: ["tabular-nums"] }}>
                  {deadlineRate}
                </AppText>
              )}
            </View>
            <AppText tone="muted" style={{ fontSize: 12.5 }}>
              {t("stats.estimateVsReal")}
            </AppText>
            <StatRow label={t("stats.estimated")} value={formatDuration(period.estimateMinutes * 60)} />
            <StatRow label={t("stats.real")} value={formatDuration(period.trackedSeconds)} />
            {period.estimateMinutes === 0 ? (
              <AppText tone="muted">{t("stats.noEstimate")}</AppText>
            ) : null}
          </Panel>
        </View>

        <Panel style={{ gap: 8 }}>
          <AppText style={{ fontSize: 16, fontWeight: "700" }}>{t("stats.daily")}</AppText>
          <AppText tone="muted" style={{ fontSize: 12.5 }}>
            {t("stats.periodRange", { from: period.from, to: period.to })}
          </AppText>
          {period.days.map((day) => {
            const label = new Intl.DateTimeFormat(i18n.language, {
              weekday: "short",
              day: "numeric",
              month: "short",
            }).format(new Date(`${day.date}T00:00:00`));
            return (
              <StatRow
                key={day.date}
                label={label}
                value={t("stats.dayValue", { count: day.completedCount })}
                capitalize
              />
            );
          })}
        </Panel>
      </View>
    </Screen>
  );
}

function StatCard({
  label,
  value,
  hint,
}: {
  readonly label: string;
  readonly value: string;
  readonly hint: string;
}) {
  return (
    <Panel style={{ flex: 1, minWidth: 220, gap: 8 }}>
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
      <TagLabel>{hint}</TagLabel>
    </Panel>
  );
}

function StatRow({
  label,
  value,
  capitalize,
}: {
  readonly label: string;
  readonly value: string;
  readonly capitalize?: boolean;
}) {
  const theme = useFocusTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        minHeight: 30,
        borderTopWidth: theme.border.width,
        borderTopColor: theme.colors.border,
        paddingTop: 6,
      }}
    >
      <AppText
        tone="muted"
        style={{
          fontSize: 12.5,
          flex: 1,
          minWidth: 0,
          ...(capitalize === true ? { textTransform: "capitalize" } : {}),
        }}
      >
        {label}
      </AppText>
      <AppText style={{ fontSize: 12.5, fontWeight: "700", fontVariant: ["tabular-nums"] }}>
        {value}
      </AppText>
    </View>
  );
}
