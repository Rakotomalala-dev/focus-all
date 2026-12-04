import { AppText, Card, Screen, useFocusTheme } from "@focus/ui";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, TextInput, View } from "react-native";
import { appErrorMessageKey } from "../../data/http/app-error";
import { useTasks } from "../tasks";
import { useFocusSessionStore } from "./focus-session.store";
import {
  MAX_DURATION_SECONDS,
  cyclePosition,
  formatClock,
  nextPhaseAfter,
} from "./focus-timer";

const MAX_MINUTES = MAX_DURATION_SECONDS / 60;

function minutesOf(seconds: number): string {
  return String(Math.round(seconds / 60));
}

export function PomodoroScreen() {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const {
    startedAt,
    plannedSeconds,
    phase,
    completed,
    taskId,
    durations,
    focusCyclesCompleted,
    lastCompletedPhase,
    start,
    complete,
    abandon,
    nextPhase,
    reset,
    setDurations,
  } = useFocusSessionStore();
  const tasksQuery = useTasks({ limit: 50, sort: "MANUAL" });

  const [now, setNow] = useState(() => Date.now());
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(taskId);
  const [focusDraft, setFocusDraft] = useState(() => minutesOf(durations.focusSeconds));
  const [shortDraft, setShortDraft] = useState(() => minutesOf(durations.shortBreakSeconds));
  const [longDraft, setLongDraft] = useState(() => minutesOf(durations.longBreakSeconds));
  const [durationsError, setDurationsError] = useState(false);
  const [durationsSaved, setDurationsSaved] = useState(false);

  // L'horodatage absolu reste la seule source de vérité : le battement ne sert
  // qu'à rafraîchir l'affichage, jamais à décompter (AGENTS §3).
  useEffect(() => {
    if (startedAt === null) {
      return;
    }
    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [startedAt]);

  const isActive = startedAt !== null;
  const elapsedSeconds =
    startedAt === null ? 0 : Math.max(0, Math.floor((now - startedAt) / 1000));
  const remainingSeconds = Math.max(0, (plannedSeconds ?? 0) - elapsedSeconds);
  const tasks = tasksQuery.data?.items ?? [];
  const activeTask = taskId === null ? undefined : tasks.find((task) => task.id === taskId);

  const phaseLabel =
    phase === "FOCUS"
      ? t("focus.focus")
      : phase === "LONG_BREAK"
        ? t("focus.longBreak")
        : phase === "SHORT_BREAK"
          ? t("focus.break")
          : completed
            ? t("focus.done")
            : t("focus.ready");

  // Hors cycle actif, le cadran annonce la durée de concentration configurée.
  const displaySeconds = isActive ? remainingSeconds : completed ? 0 : durations.focusSeconds;

  const handleStart = (): void => {
    if (selectedTaskId === null) return;
    start({ taskId: selectedTaskId, phase: "FOCUS" });
  };

  const saveDurations = (): void => {
    const focus = Number.parseInt(focusDraft, 10);
    const shortBreak = Number.parseInt(shortDraft, 10);
    const longBreak = Number.parseInt(longDraft, 10);
    const isValid = [focus, shortBreak, longBreak].every(
      (minutes) => Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_MINUTES,
    );
    if (!isValid) {
      setDurationsError(true);
      setDurationsSaved(false);
      return;
    }
    setDurations({
      focusSeconds: focus * 60,
      shortBreakSeconds: shortBreak * 60,
      longBreakSeconds: longBreak * 60,
    });
    setDurationsError(false);
    setDurationsSaved(true);
  };

  if (tasksQuery.status === "pending") {
    return (
      <Screen>
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: theme.spacing.sm }}
        >
          <ActivityIndicator color={theme.colors.accent} />
          <AppText tone="muted">{t("focus.loading")}</AppText>
        </View>
      </Screen>
    );
  }

  if (tasksQuery.status === "error") {
    return (
      <Screen>
        <View style={{ gap: theme.spacing.md, width: "100%", maxWidth: 720, alignSelf: "center" }}>
          <AppText tone="display">{t("focus.pomodoro")}</AppText>
          <Card style={{ gap: theme.spacing.sm }}>
            <AppText tone="title">{t("focus.error")}</AppText>
            <AppText tone="muted">{t(appErrorMessageKey(tasksQuery.error))}</AppText>
            <View style={{ alignSelf: "flex-start" }}>
              <ActionButton
                label={t("focus.retry")}
                variant="outline"
                onPress={() => {
                  void tasksQuery.refetch();
                }}
              />
            </View>
          </Card>
        </View>
      </Screen>
    );
  }

  if (tasks.length === 0) {
    return (
      <Screen>
        <View style={{ gap: theme.spacing.md, width: "100%", maxWidth: 720, alignSelf: "center" }}>
          <AppText tone="display">{t("focus.pomodoro")}</AppText>
          <Card style={{ gap: theme.spacing.xs }}>
            <AppText tone="title">{t("focus.noTasks.title")}</AppText>
            <AppText tone="muted">{t("focus.noTasks.body")}</AppText>
          </Card>
        </View>
      </Screen>
    );
  }

  const upcomingPhase = nextPhaseAfter(lastCompletedPhase, focusCyclesCompleted);
  const upcomingLabel =
    upcomingPhase === "FOCUS" ? t("focus.startFocus") : t("focus.startBreak");

  return (
    <Screen>
      <View style={{ gap: theme.spacing.lg, width: "100%", maxWidth: 720, alignSelf: "center" }}>
        <View style={{ gap: theme.spacing.xs }}>
          <AppText tone="display">{t("focus.pomodoro")}</AppText>
          <AppText tone="muted">{t("focus.hint")}</AppText>
        </View>

        <Card style={{ gap: theme.spacing.lg, alignItems: "center" }}>
          <View
            style={{
              paddingHorizontal: theme.spacing.md,
              paddingVertical: theme.spacing.xs,
              borderRadius: theme.radii.pill,
              backgroundColor: theme.colors.bg.purple,
            }}
          >
            <AppText style={{ color: theme.colors.text.purple, fontWeight: "600" }}>
              {phaseLabel}
            </AppText>
          </View>

          <AppText
            accessibilityLabel={t("focus.remaining", { time: formatClock(displaySeconds) })}
            style={{
              fontSize: theme.typography.display.size,
              lineHeight: theme.typography.display.lineHeight,
              fontFamily: theme.fontFamilies.display,
              fontWeight: "700",
              fontVariant: ["tabular-nums"],
              color: theme.colors.text.primary,
            }}
          >
            {formatClock(displaySeconds)}
          </AppText>

          {activeTask === undefined ? null : (
            <AppText tone="muted" style={{ textAlign: "center" }}>
              {activeTask.title}
            </AppText>
          )}

          {isActive && phase === "FOCUS" ? (
            <AppText tone="muted">
              {t("focus.cycleProgress", { current: cyclePosition(focusCyclesCompleted) })}
            </AppText>
          ) : null}

          {isActive ? (
            <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
              <ActionButton label={t("focus.complete")} onPress={() => complete()} />
              <ActionButton
                label={t("focus.abandon")}
                variant="outline"
                onPress={() => abandon()}
              />
            </View>
          ) : completed ? (
            <View style={{ gap: theme.spacing.sm, alignItems: "center" }}>
              <AppText tone="title">{t("focus.cycleDone")}</AppText>
              <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
                <ActionButton label={upcomingLabel} onPress={() => nextPhase()} />
                <ActionButton label={t("focus.restart")} variant="outline" onPress={() => reset()} />
              </View>
            </View>
          ) : (
            <ActionButton
              label={t("focus.start")}
              disabled={selectedTaskId === null}
              onPress={handleStart}
            />
          )}
        </Card>

        {isActive || completed ? null : (
          <Card style={{ gap: theme.spacing.sm }}>
            <AppText tone="title">{t("focus.chooseTask")}</AppText>
            {tasks.map((task) => {
              const isSelected = selectedTaskId === task.id;
              return (
                <Pressable
                  key={task.id}
                  accessibilityRole="button"
                  accessibilityLabel={t("focus.select", { title: task.title })}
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
          </Card>
        )}

        <Card style={{ gap: theme.spacing.sm }}>
          <AppText tone="title">{t("focus.durations.title")}</AppText>
          <View style={{ flexDirection: "row", gap: theme.spacing.sm, flexWrap: "wrap" }}>
            <DurationField
              label={t("focus.durations.focus")}
              value={focusDraft}
              onChangeText={setFocusDraft}
            />
            <DurationField
              label={t("focus.durations.short")}
              value={shortDraft}
              onChangeText={setShortDraft}
            />
            <DurationField
              label={t("focus.durations.long")}
              value={longDraft}
              onChangeText={setLongDraft}
            />
          </View>
          <View style={{ alignSelf: "flex-start" }}>
            <ActionButton
              label={t("focus.durations.save")}
              variant="outline"
              onPress={saveDurations}
            />
          </View>
          {durationsError ? (
            <AppText accessibilityLiveRegion="polite" style={{ color: theme.colors.state.danger }}>
              {t("focus.durations.invalid")}
            </AppText>
          ) : durationsSaved ? (
            <AppText accessibilityLiveRegion="polite" tone="muted">
              {t("focus.durations.saved")}
            </AppText>
          ) : null}
        </Card>
      </View>
    </Screen>
  );
}

type ActionButtonProps = {
  readonly label: string;
  readonly onPress: () => void;
  readonly variant?: "primary" | "outline";
  readonly disabled?: boolean;
};

function ActionButton({ label, onPress, variant = "primary", disabled = false }: ActionButtonProps) {
  const theme = useFocusTheme();
  const isPrimary = variant === "primary";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        minHeight: 44,
        paddingHorizontal: theme.spacing.xl,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: theme.radii.pill,
        borderWidth: isPrimary ? 0 : theme.border.width,
        borderColor: theme.colors.border,
        backgroundColor: isPrimary ? theme.colors.accent : "transparent",
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <AppText
        style={{
          fontWeight: "700",
          color: isPrimary ? theme.colors.text.onAccent : theme.colors.text.primary,
        }}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

type DurationFieldProps = {
  readonly label: string;
  readonly value: string;
  readonly onChangeText: (value: string) => void;
};

function DurationField({ label, value, onChangeText }: DurationFieldProps) {
  const theme = useFocusTheme();

  return (
    <View style={{ gap: theme.spacing.xs, flexGrow: 1, minWidth: 140 }}>
      <AppText tone="muted">{label}</AppText>
      <TextInput
        accessibilityLabel={label}
        keyboardType="number-pad"
        inputMode="numeric"
        value={value}
        onChangeText={onChangeText}
        style={{
          minHeight: 44,
          paddingHorizontal: theme.spacing.md,
          borderRadius: theme.radii.md,
          borderWidth: theme.border.width,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.bg.surfaceAlt,
          color: theme.colors.text.primary,
          fontFamily: theme.fontFamilies.text,
          fontSize: theme.typography.md.size,
        }}
      />
    </View>
  );
}
