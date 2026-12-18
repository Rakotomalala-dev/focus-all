import { AppText, Screen, useFocusTheme } from "@focus/ui";
import { PageHeader, Panel } from "../../components/web/web-kit";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, View } from "react-native";
import { useIsMobileLayout } from "../../components/layout/use-mobile-layout";
import { appErrorMessageKey } from "../../data/http/app-error";
import { useProjects } from "../projects";
import { useTasks } from "../tasks";
import {
  useStartTimerMutation,
  useStopTimerMutation,
  useTimeEntriesList,
  useTimeEntryActive,
} from "./api/use-time-entries";

function useElapsedSeconds(startedAt: string | null): number {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (startedAt === null) {
      setElapsed(0);
      return;
    }
    const start = new Date(startedAt).getTime();
    const update = (): void => {
      setElapsed(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [startedAt]);

  return elapsed;
}

function formatElapsed(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number): string => String(value).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

function compactSeconds(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.round((totalSeconds % 3600) / 60);
  if (hours === 0) return `${minutes} min`;
  return `${hours} h ${String(minutes).padStart(2, "0")}`;
}

function TimeStatCard({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <Panel style={{ flex: 1, minWidth: 180, gap: 8 }}>
      <AppText tone="muted" style={{ fontSize: 12.5, fontWeight: "600" }}>
        {label}
      </AppText>
      <AppText
        style={{
          fontSize: 28,
          lineHeight: 34,
          fontWeight: "700",
          letterSpacing: -0.4,
          fontVariant: ["tabular-nums"],
        }}
      >
        {value}
      </AppText>
    </Panel>
  );
}

export function TimeTrackingScreen() {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const isMobileLayout = useIsMobileLayout();
  const activeQuery = useTimeEntryActive();
  const tasksQuery = useTasks({ limit: 100, sort: "MANUAL", includeCompleted: true });
  const entriesQuery = useTimeEntriesList();
  const projectsQuery = useProjects();
  const startMutation = useStartTimerMutation();
  const stopMutation = useStopTimerMutation();
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  const activeEntry = activeQuery.data ?? null;
  const activeStartedAt =
    activeEntry !== null && activeEntry.endedAt === null ? activeEntry.startedAt : null;
  const elapsed = useElapsedSeconds(activeStartedAt);
  const tasks = tasksQuery.data?.items ?? [];
  const entries = entriesQuery.data?.items ?? [];
  const projects = projectsQuery.status === "success" ? projectsQuery.data : [];
  const projectNames = new Map(projects.map((project) => [project.id, project.name]));
  const taskById = new Map(tasks.map((task) => [task.id, task]));
  const todayIso = new Date().toISOString().slice(0, 10);
  const weekStartMs = Date.now() - 6 * 24 * 60 * 60 * 1000;
  const finishedEntries = entries.filter((entry) => entry.endedAt !== null);
  const weekEntries = finishedEntries.filter(
    (entry) => new Date(entry.startedAt).getTime() >= weekStartMs,
  );
  const weekSeconds = weekEntries.reduce((sum, entry) => sum + entry.durationSeconds, 0);
  const todaySeconds = finishedEntries
    .filter((entry) => entry.startedAt.slice(0, 10) === todayIso)
    .reduce((sum, entry) => sum + entry.durationSeconds, 0);
  const recentEntries = [...finishedEntries]
    .sort((left, right) => right.startedAt.localeCompare(left.startedAt))
    .slice(0, 6);
  const activeTask =
    activeEntry === null ? undefined : tasks.find((task) => task.id === activeEntry.taskId);
  const message = startMutation.isError
    ? appErrorMessageKey(startMutation.error)
    : stopMutation.isError
      ? appErrorMessageKey(stopMutation.error)
      : null;

  const handleStart = (): void => {
    if (selectedTaskId === null) {
      return;
    }
    startMutation.mutate({ taskId: selectedTaskId, source: "TIMER" });
  };

  const handleStop = (): void => {
    if (activeEntry === null) {
      return;
    }
    stopMutation.mutate(activeEntry.id);
  };

  if (
    activeQuery.status === "pending" ||
    tasksQuery.status === "pending" ||
    entriesQuery.status === "pending"
  ) {
    return (
      <Screen>
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: theme.spacing.sm }}
        >
          <ActivityIndicator color={theme.colors.accent} />
          <AppText tone="muted">{t("time.loading")}</AppText>
        </View>
      </Screen>
    );
  }

  if (
    activeQuery.status === "error" ||
    tasksQuery.status === "error" ||
    entriesQuery.status === "error"
  ) {
    return (
      <Screen>
        <View style={{ gap: theme.spacing.md, width: "100%", maxWidth: 900, alignSelf: "center" }}>
          <PageHeader title={t("time.title")} subtitle={t("time.hint")} />
          <Panel style={{ gap: theme.spacing.sm }}>
            <AppText tone="title">{t("time.error")}</AppText>
            <AppText tone="muted">
              {t(appErrorMessageKey(activeQuery.error ?? tasksQuery.error ?? entriesQuery.error))}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("time.retry")}
              onPress={() => {
                void activeQuery.refetch();
                void tasksQuery.refetch();
                void entriesQuery.refetch();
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
              <AppText style={{ fontWeight: "600" }}>{t("time.retry")}</AppText>
            </Pressable>
          </Panel>
        </View>
      </Screen>
    );
  }

  if (tasks.length === 0) {
    return (
      <Screen>
        <View style={{ gap: theme.spacing.md, width: "100%", maxWidth: 900, alignSelf: "center" }}>
          <PageHeader title={t("time.title")} subtitle={t("time.hint")} />
          <Panel style={{ gap: theme.spacing.sm }}>
            <AppText tone="title">{t("time.empty.title")}</AppText>
            <AppText tone="muted">{t("time.empty.body")}</AppText>
          </Panel>
        </View>
      </Screen>
    );
  }

  if (isMobileLayout) {
    return (
      <Screen>
        <View style={{ gap: 14, width: "100%", maxWidth: 900, alignSelf: "center" }}>
          <PageHeader title={t("time.mobileTitle")} subtitle={t("time.subtitle")} />

          <View style={{ flexDirection: "row", gap: 12 }}>
            <Panel style={{ flex: 1, gap: 4 }}>
              <AppText tone="muted" style={{ fontSize: 12.5, fontWeight: "600" }}>
                {t("time.week")}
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
                {compactSeconds(weekSeconds)}
              </AppText>
            </Panel>
            <Panel style={{ flex: 1, gap: 4 }}>
              <AppText tone="muted" style={{ fontSize: 12.5, fontWeight: "600" }}>
                {t("time.today")}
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
                {compactSeconds(todaySeconds)}
              </AppText>
            </Panel>
          </View>

          <Panel style={{ gap: 0 }}>
            <AppText style={{ fontSize: 15, fontWeight: "700", paddingBottom: 6 }}>
              {t("time.recent")}
            </AppText>
            {recentEntries.length === 0 ? (
              <AppText tone="muted" style={{ fontSize: 12.5 }}>{t("time.empty.body")}</AppText>
            ) : (
              recentEntries.map((entry, entryIndex) => {
                const task = taskById.get(entry.taskId);
                const projectName =
                  task?.projectId === undefined || task?.projectId === null
                    ? undefined
                    : projectNames.get(task.projectId);
                const day =
                  entry.startedAt.slice(0, 10) === todayIso
                    ? t("time.today")
                    : new Date(entry.startedAt).toLocaleDateString(undefined, {
                        day: "numeric",
                        month: "short",
                      });
                return (
                  <View
                    key={entry.id}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 12,
                      paddingVertical: 12,
                      borderTopWidth: theme.border.width,
                      borderTopColor: theme.colors.border,
                      marginTop: entryIndex === 0 ? 6 : 0,
                    }}
                  >
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <AppText numberOfLines={1} style={{ fontSize: 15, fontWeight: "600" }}>
                        {task?.title ?? t("time.unknownTask")}
                      </AppText>
                      <AppText tone="muted" style={{ fontSize: 12.5 }}>
                        {projectName === undefined
                          ? day
                          : t("time.entryMeta", { day, project: projectName })}
                      </AppText>
                    </View>
                    <AppText style={{ fontSize: 14, fontWeight: "700" }}>
                      {compactSeconds(entry.durationSeconds)}
                    </AppText>
                  </View>
                );
              })
            )}
          </Panel>

          {activeStartedAt !== null ? (
            <Panel style={{ gap: 10, alignItems: "center", paddingVertical: 22 }}>
              <AppText tone="muted" style={{ fontSize: 12.5 }}>
                {t("time.active")}
              </AppText>
              <AppText style={{ fontSize: 15, fontWeight: "700", textAlign: "center" }}>
                {activeTask?.title ?? t("time.unknownTask")}
              </AppText>
              <AppText
                accessibilityLabel={t("time.elapsed", { time: formatElapsed(elapsed) })}
                style={{
                  fontSize: 52,
                  lineHeight: 60,
                  fontFamily: theme.fontFamilies.display,
                  fontWeight: "700",
                  letterSpacing: -2,
                  fontVariant: ["tabular-nums"],
                }}
              >
                {formatElapsed(elapsed)}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("time.stop")}
                accessibilityState={{ disabled: stopMutation.isPending }}
                disabled={stopMutation.isPending}
                onPress={handleStop}
                style={{
                  alignSelf: "stretch",
                  minHeight: 48,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 14,
                  backgroundColor: theme.colors.state.danger,
                  opacity: stopMutation.isPending ? 0.6 : 1,
                }}
              >
                <AppText style={{ color: theme.colors.text.onAccent, fontWeight: "700", fontSize: 15 }}>
                  {stopMutation.isPending ? t("time.stopping") : t("time.stop")}
                </AppText>
              </Pressable>
            </Panel>
          ) : (
            <Panel style={{ gap: 4 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
                <AppText style={{ fontSize: 15, fontWeight: "700" }}>{t("time.chooseTask")}</AppText>
              </View>
              {tasks.map((task) => {
                const isSelected = selectedTaskId === task.id;
                return (
                  <Pressable
                    key={task.id}
                    accessibilityRole="button"
                    accessibilityLabel={t("time.select", { title: task.title })}
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => setSelectedTaskId(task.id)}
                    style={{
                      minHeight: 48,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                      paddingVertical: 10,
                      borderBottomWidth: theme.border.width,
                      borderBottomColor: theme.colors.border,
                    }}
                  >
                    <View
                      style={{
                        width: 18,
                        height: 18,
                        borderRadius: 999,
                        borderWidth: 2,
                        borderColor: isSelected ? theme.colors.accent : theme.colors.border,
                        backgroundColor: isSelected ? theme.colors.accent : "transparent",
                      }}
                    />
                    <AppText
                      numberOfLines={1}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        fontSize: 14.5,
                        fontWeight: isSelected ? "600" : "400",
                        color: isSelected ? theme.colors.text.link : theme.colors.text.primary,
                      }}
                    >
                      {task.title}
                    </AppText>
                  </Pressable>
                );
              })}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("time.start")}
                accessibilityState={{ disabled: selectedTaskId === null || startMutation.isPending }}
                disabled={selectedTaskId === null || startMutation.isPending}
                onPress={handleStart}
                style={{
                  minHeight: 48,
                  marginTop: 12,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 14,
                  backgroundColor: theme.colors.accent,
                  opacity: selectedTaskId === null ? 0.5 : 1,
                }}
              >
                <AppText style={{ color: theme.colors.text.onAccent, fontWeight: "700", fontSize: 15 }}>
                  {startMutation.isPending ? t("time.starting") : t("time.start")}
                </AppText>
              </Pressable>
            </Panel>
          )}

          {message === null ? null : (
            <AppText accessibilityLiveRegion="polite" style={{ color: theme.colors.state.danger }}>
              {t(message)}
            </AppText>
          )}
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={{ gap: theme.spacing.lg, width: "100%", maxWidth: 900, alignSelf: "center" }}>
        <PageHeader title={t("time.title")} subtitle={t("time.hint")} />

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}>
          <TimeStatCard label={t("time.week")} value={compactSeconds(weekSeconds)} />
          <TimeStatCard label={t("time.today")} value={compactSeconds(todaySeconds)} />
          <TimeStatCard label={t("time.sessions")} value={String(weekEntries.length)} />
        </View>

        {recentEntries.length === 0 ? null : (
          <Panel style={{ gap: 10 }}>
            <AppText style={{ fontSize: 16, fontWeight: "700" }}>{t("time.recent")}</AppText>
            {recentEntries.map((entry) => {
              const task = taskById.get(entry.taskId);
              const projectName =
                task?.projectId === undefined || task?.projectId === null
                  ? undefined
                  : projectNames.get(task.projectId);
              const day =
                entry.startedAt.slice(0, 10) === todayIso
                  ? t("time.today")
                  : new Date(entry.startedAt).toLocaleDateString(undefined, {
                      day: "numeric",
                      month: "short",
                    });
              return (
                <View
                  key={entry.id}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    paddingHorizontal: 16,
                    paddingVertical: 12,
                    borderRadius: 14,
                    backgroundColor: theme.colors.bg.canvas,
                  }}
                >
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <AppText numberOfLines={1} style={{ fontSize: 14, fontWeight: "600" }}>
                      {task?.title ?? t("time.unknownTask")}
                    </AppText>
                    <AppText tone="muted" style={{ fontSize: 12 }}>
                      {projectName === undefined
                        ? day
                        : t("time.entryMeta", { day, project: projectName })}
                    </AppText>
                  </View>
                  <AppText style={{ fontSize: 12.5, fontWeight: "700", color: theme.colors.text.link }}>
                    {compactSeconds(entry.durationSeconds)}
                  </AppText>
                </View>
              );
            })}
          </Panel>
        )}

        {activeStartedAt !== null ? (
          <Panel style={{ gap: theme.spacing.md, alignItems: "center", paddingVertical: 26 }}>
            <AppText tone="muted">{t("time.active")}</AppText>
            <AppText tone="title" style={{ textAlign: "center" }}>
              {activeTask?.title ?? t("time.unknownTask")}
            </AppText>
            <AppText
              accessibilityLabel={t("time.elapsed", { time: formatElapsed(elapsed) })}
              style={{
                fontSize: theme.typography.display.size,
                lineHeight: theme.typography.display.lineHeight,
                fontFamily: theme.fontFamilies.display,
                fontWeight: "700",
                fontVariant: ["tabular-nums"],
              }}
            >
              {formatElapsed(elapsed)}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("time.stop")}
              accessibilityState={{ disabled: stopMutation.isPending }}
              disabled={stopMutation.isPending}
              onPress={handleStop}
              style={{
                minHeight: 44,
                paddingHorizontal: theme.spacing.xl,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: theme.radii.pill,
                backgroundColor: theme.colors.state.danger,
                opacity: stopMutation.isPending ? 0.6 : 1,
              }}
            >
              <AppText style={{ color: theme.colors.text.onAccent, fontWeight: "700" }}>
                {stopMutation.isPending ? t("time.stopping") : t("time.stop")}
              </AppText>
            </Pressable>
          </Panel>
        ) : (
          <Panel style={{ gap: theme.spacing.sm }}>
            <AppText style={{ fontSize: 15, fontWeight: "700" }}>{t("time.chooseTask")}</AppText>

            {tasks.map((task) => {
              const isSelected = selectedTaskId === task.id;
              return (
                <Pressable
                  key={task.id}
                  accessibilityRole="button"
                  accessibilityLabel={t("time.select", { title: task.title })}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => setSelectedTaskId(task.id)}
                  style={{
                    minHeight: 44,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: theme.spacing.sm,
                    paddingHorizontal: theme.spacing.md,
                    paddingVertical: theme.spacing.sm,
                    borderRadius: theme.radii.md,
                    borderWidth: theme.border.width,
                    borderColor: isSelected ? theme.colors.accent : theme.colors.border,
                    backgroundColor: isSelected
                      ? theme.colors.bg.purple
                      : theme.colors.bg.surfaceAlt,
                  }}
                >
                  <View
                    style={{
                      width: 16,
                      height: 16,
                      borderRadius: theme.radii.pill,
                      borderWidth: 2,
                      borderColor: isSelected ? theme.colors.accent : theme.colors.text.muted,
                      backgroundColor: isSelected ? theme.colors.accent : "transparent",
                    }}
                  />
                  <AppText
                    numberOfLines={1}
                    style={{ flex: 1, minWidth: 0, fontWeight: isSelected ? "600" : "400" }}
                  >
                    {task.title}
                  </AppText>
                </Pressable>
              );
            })}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("time.start")}
              accessibilityState={{
                disabled: selectedTaskId === null || startMutation.isPending,
              }}
              disabled={selectedTaskId === null || startMutation.isPending}
              onPress={handleStart}
              style={{
                minHeight: 48,
                marginTop: theme.spacing.xs,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: theme.radii.pill,
                backgroundColor: theme.colors.accent,
                opacity: selectedTaskId === null ? 0.5 : 1,
              }}
            >
              <AppText style={{ color: theme.colors.text.onAccent, fontWeight: "700" }}>
                {startMutation.isPending ? t("time.starting") : t("time.start")}
              </AppText>
            </Pressable>
          </Panel>
        )}

        {message === null ? null : (
          <AppText accessibilityLiveRegion="polite" style={{ color: theme.colors.state.danger }}>
            {t(message)}
          </AppText>
        )}
      </View>
    </Screen>
  );
}
