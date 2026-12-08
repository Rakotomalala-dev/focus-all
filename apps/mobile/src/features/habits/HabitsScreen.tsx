import type { HabitFrequency, HabitSummary } from "@focus/contracts";
import { AppText, Card, Screen, useFocusTheme } from "@focus/ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, TextInput, View } from "react-native";
import { appErrorMessageKey } from "../../data/http/app-error";
import {
  useCheckHabitMutation,
  useCreateHabitMutation,
  useHabits,
  useUncheckHabitMutation,
} from "./api/use-habits";

const FREQUENCIES: readonly HabitFrequency[] = [
  "DAILY",
  "WEEKDAYS",
  "WEEKLY_TARGET",
];

function formatRate(habit: HabitSummary): string {
  return habit.rate.rate === null
    ? "—"
    : `${Math.round(habit.rate.rate * 100)} %`;
}

export function HabitsScreen() {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const habitsQuery = useHabits();
  const createMutation = useCreateHabitMutation();
  const checkMutation = useCheckHabitMutation();
  const uncheckMutation = useUncheckHabitMutation();

  const [name, setName] = useState("");
  const [frequency, setFrequency] = useState<HabitFrequency>("DAILY");
  const [targetCount, setTargetCount] = useState(3);

  const mutationError = createMutation.isError
    ? createMutation.error
    : checkMutation.isError
      ? checkMutation.error
      : uncheckMutation.isError
        ? uncheckMutation.error
        : null;

  const handleCreate = (): void => {
    const trimmed = name.trim();
    if (trimmed === "") {
      return;
    }
    createMutation.mutate(
      {
        name: trimmed,
        frequency,
        ...(frequency === "WEEKLY_TARGET" ? { targetCount } : {}),
      },
      { onSuccess: () => setName("") },
    );
  };

  const toggle = (habit: HabitSummary): void => {
    if (habit.checkedToday) {
      uncheckMutation.mutate({ id: habit.id });
    } else {
      checkMutation.mutate({ id: habit.id });
    }
  };

  if (habitsQuery.status === "pending") {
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
          <AppText tone="muted">{t("habits.loading")}</AppText>
        </View>
      </Screen>
    );
  }

  if (habitsQuery.status === "error") {
    return (
      <Screen>
        <View
          style={{
            gap: theme.spacing.md,
            width: "100%",
            maxWidth: 720,
            alignSelf: "center",
          }}
        >
          <AppText tone="display">{t("habits.title")}</AppText>
          <Card style={{ gap: theme.spacing.sm }}>
            <AppText tone="title">{t("habits.error")}</AppText>
            <AppText tone="muted">
              {t(appErrorMessageKey(habitsQuery.error))}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("habits.retry")}
              onPress={() => {
                void habitsQuery.refetch();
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
              <AppText style={{ fontWeight: "600" }}>{t("habits.retry")}</AppText>
            </Pressable>
          </Card>
        </View>
      </Screen>
    );
  }

  const habits = habitsQuery.data.items;

  return (
    <Screen>
      <View
        style={{
          gap: theme.spacing.lg,
          width: "100%",
          maxWidth: 720,
          alignSelf: "center",
        }}
      >
        <View style={{ gap: theme.spacing.xs }}>
          <AppText tone="display">{t("habits.title")}</AppText>
          <AppText tone="muted">{t("habits.hint")}</AppText>
        </View>

        <Card style={{ gap: theme.spacing.sm }}>
          <AppText tone="title">{t("habits.form.title")}</AppText>

          <AppText tone="muted">{t("habits.form.nameLabel")}</AppText>
          <TextInput
            accessibilityLabel={t("habits.form.nameLabel")}
            value={name}
            onChangeText={setName}
            placeholder={t("habits.form.namePlaceholder")}
            placeholderTextColor={theme.colors.text.muted}
            returnKeyType="done"
            onSubmitEditing={handleCreate}
            style={{
              minHeight: 44,
              paddingHorizontal: theme.spacing.md,
              borderRadius: theme.radii.md,
              borderWidth: theme.border.width,
              borderColor: theme.colors.border,
              backgroundColor: theme.colors.bg.surfaceAlt,
              color: theme.colors.text.primary,
            }}
          />

          <AppText tone="muted">{t("habits.form.frequencyLabel")}</AppText>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.xs }}>
            {FREQUENCIES.map((option) => {
              const isSelected = frequency === option;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="button"
                  accessibilityLabel={t(`habits.form.frequencies.${option}`)}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => setFrequency(option)}
                  style={{
                    minHeight: 44,
                    paddingHorizontal: theme.spacing.md,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: theme.radii.pill,
                    borderWidth: theme.border.width,
                    borderColor: isSelected
                      ? theme.colors.accent
                      : theme.colors.border,
                    backgroundColor: isSelected
                      ? theme.colors.bg.purple
                      : theme.colors.bg.surfaceAlt,
                  }}
                >
                  <AppText
                    style={{ fontWeight: isSelected ? "600" : "400" }}
                  >
                    {t(`habits.form.frequencies.${option}`)}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          {frequency === "WEEKLY_TARGET" ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: theme.spacing.sm,
              }}
            >
              <AppText tone="muted">{t("habits.form.targetLabel")}</AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("habits.form.targetDecrease")}
                accessibilityState={{ disabled: targetCount <= 1 }}
                disabled={targetCount <= 1}
                onPress={() => setTargetCount((value) => Math.max(1, value - 1))}
                style={{
                  width: 44,
                  height: 44,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: theme.radii.pill,
                  borderWidth: theme.border.width,
                  borderColor: theme.colors.border,
                  opacity: targetCount <= 1 ? 0.5 : 1,
                }}
              >
                <AppText>−</AppText>
              </Pressable>
              <AppText
                accessibilityLiveRegion="polite"
                style={{ fontVariant: ["tabular-nums"], fontWeight: "600" }}
              >
                {String(targetCount)}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("habits.form.targetIncrease")}
                accessibilityState={{ disabled: targetCount >= 7 }}
                disabled={targetCount >= 7}
                onPress={() => setTargetCount((value) => Math.min(7, value + 1))}
                style={{
                  width: 44,
                  height: 44,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: theme.radii.pill,
                  borderWidth: theme.border.width,
                  borderColor: theme.colors.border,
                  opacity: targetCount >= 7 ? 0.5 : 1,
                }}
              >
                <AppText>+</AppText>
              </Pressable>
            </View>
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("habits.form.submit")}
            accessibilityState={{
              disabled: name.trim() === "" || createMutation.isPending,
            }}
            disabled={name.trim() === "" || createMutation.isPending}
            onPress={handleCreate}
            style={{
              minHeight: 48,
              marginTop: theme.spacing.xs,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: theme.radii.pill,
              backgroundColor: theme.colors.accent,
              opacity: name.trim() === "" ? 0.5 : 1,
            }}
          >
            <AppText
              style={{ color: theme.colors.text.onAccent, fontWeight: "700" }}
            >
              {createMutation.isPending
                ? t("habits.form.creating")
                : t("habits.form.submit")}
            </AppText>
          </Pressable>
        </Card>

        {mutationError === null ? null : (
          <AppText
            accessibilityLiveRegion="polite"
            style={{ color: theme.colors.state.danger }}
          >
            {t(appErrorMessageKey(mutationError))}
          </AppText>
        )}

        {habits.length === 0 ? (
          <Card style={{ gap: theme.spacing.xs }}>
            <AppText tone="title">{t("habits.empty.title")}</AppText>
            <AppText tone="muted">{t("habits.empty.body")}</AppText>
          </Card>
        ) : (
          <View style={{ gap: theme.spacing.sm }}>
            {habits.map((habit) => (
              <Card key={habit.id} style={{ gap: theme.spacing.xs }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: theme.spacing.sm,
                  }}
                >
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <AppText tone="title" numberOfLines={1}>
                      {habit.name}
                    </AppText>
                    <AppText tone="muted">
                      {habit.frequency === "WEEKLY_TARGET"
                        ? t("habits.weeklyTarget", { count: habit.targetCount })
                        : t(`habits.form.frequencies.${habit.frequency}`)}
                    </AppText>
                  </View>

                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityLabel={
                      habit.checkedToday
                        ? t("habits.uncheck", { name: habit.name })
                        : t("habits.check", { name: habit.name })
                    }
                    accessibilityState={{ checked: habit.checkedToday }}
                    onPress={() => toggle(habit)}
                    style={{
                      width: 44,
                      height: 44,
                      alignItems: "center",
                      justifyContent: "center",
                      borderRadius: theme.radii.md,
                      borderWidth: 2,
                      borderColor: habit.checkedToday
                        ? theme.colors.accent
                        : theme.colors.border,
                      backgroundColor: habit.checkedToday
                        ? theme.colors.accent
                        : "transparent",
                    }}
                  >
                    <AppText
                      style={{
                        color: habit.checkedToday
                          ? theme.colors.text.onAccent
                          : theme.colors.text.muted,
                        fontWeight: "700",
                      }}
                    >
                      {habit.checkedToday ? "✓" : ""}
                    </AppText>
                  </Pressable>
                </View>

                <AppText tone="muted">
                  {habit.frequency === "WEEKLY_TARGET"
                    ? t("habits.weeklyStreak", { count: habit.streak })
                    : t("habits.streak", { count: habit.streak })}
                  {" · "}
                  {t("habits.rate", { percent: formatRate(habit) })}
                </AppText>
              </Card>
            ))}
          </View>
        )}
      </View>
    </Screen>
  );
}
