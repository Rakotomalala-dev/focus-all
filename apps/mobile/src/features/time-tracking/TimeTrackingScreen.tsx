import { AppText, Card, Screen, useFocusTheme } from "@focus/ui";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, View } from "react-native";
import { appErrorMessageKey } from "../../data/http/app-error";
import { useTasks } from "../tasks";
import {
  useStartTimerMutation,
  useStopTimerMutation,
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

export function TimeTrackingScreen() {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const activeQuery = useTimeEntryActive();
  const tasksQuery = useTasks({ limit: 50, sort: "MANUAL" });
  const startMutation = useStartTimerMutation();
  const stopMutation = useStopTimerMutation();
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  const activeEntry = activeQuery.data ?? null;
  const activeStartedAt =
    activeEntry !== null && activeEntry.endedAt === null ? activeEntry.startedAt : null;
  const elapsed = useElapsedSeconds(activeStartedAt);
  const tasks = tasksQuery.data?.items ?? [];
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

  if (activeQuery.status === "pending" || tasksQuery.status === "pending") {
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

  if (activeQuery.status === "error" || tasksQuery.status === "error") {
    return (
      <Screen>
        <View style={{ gap: theme.spacing.md, width: "100%", maxWidth: 720, alignSelf: "center" }}>
          <AppText tone="display">{t("time.title")}</AppText>
          <Card style={{ gap: theme.spacing.sm }}>
            <AppText tone="title">{t("time.error")}</AppText>
            <AppText tone="muted">
              {t(appErrorMessageKey(activeQuery.error ?? tasksQuery.error))}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("time.retry")}
              onPress={() => {
                void activeQuery.refetch();
                void tasksQuery.refetch();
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
          </Card>
        </View>
      </Screen>
    );
  }

  if (tasks.length === 0) {
    return (
      <Screen>
        <View style={{ gap: theme.spacing.md, width: "100%", maxWidth: 720, alignSelf: "center" }}>
          <AppText tone="display">{t("time.title")}</AppText>
          <Card style={{ gap: theme.spacing.xs }}>
            <AppText tone="title">{t("time.empty.title")}</AppText>
            <AppText tone="muted">{t("time.empty.body")}</AppText>
          </Card>
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={{ gap: theme.spacing.lg, width: "100%", maxWidth: 720, alignSelf: "center" }}>
        <View style={{ gap: theme.spacing.xs }}>
          <AppText tone="display">{t("time.title")}</AppText>
          <AppText tone="muted">{t("time.hint")}</AppText>
        </View>

        {activeStartedAt !== null ? (
          <Card style={{ gap: theme.spacing.md, alignItems: "center" }}>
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
          </Card>
        ) : (
          <Card style={{ gap: theme.spacing.sm }}>
            <AppText tone="title">{t("time.chooseTask")}</AppText>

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
          </Card>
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
