import type { HabitFrequency, HabitSummary } from "@focus/contracts";
import { colors } from "@focus/design-tokens";
import { AppText, Screen, useFocusTheme } from "@focus/ui";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, TextInput, View } from "react-native";
import { useIsMobileLayout } from "../../components/layout/use-mobile-layout";
import { ActionPill, PageHeader, Panel } from "../../components/web/web-kit";
import { appErrorMessageKey } from "../../data/http/app-error";
import {
  useCheckHabitMutation,
  useCreateHabitMutation,
  useHabits,
  useUncheckHabitMutation,
} from "./api/use-habits";

const FREQUENCIES: readonly HabitFrequency[] = ["DAILY", "WEEKDAYS", "WEEKLY_TARGET"];
const DAY_MS = 24 * 60 * 60 * 1000;

export function HabitsScreen() {
  const theme = useFocusTheme();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const isMobileLayout = useIsMobileLayout();
  const habitsQuery = useHabits();
  const createMutation = useCreateHabitMutation();
  const checkMutation = useCheckHabitMutation();
  const uncheckMutation = useUncheckHabitMutation();

  const [name, setName] = useState("");
  const [frequency, setFrequency] = useState<HabitFrequency>("DAILY");
  const [targetCount, setTargetCount] = useState(3);
  const [showForm, setShowForm] = useState(false);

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
          style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: theme.spacing.sm }}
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
        <View style={{ gap: theme.spacing.md, width: "100%", maxWidth: 1100, alignSelf: "center" }}>
          <PageHeader title={t("habits.title")} subtitle={t("habits.hint")} />
          <Panel style={{ gap: theme.spacing.sm }}>
            <AppText tone="title">{t("habits.error")}</AppText>
            <AppText tone="muted">{t(appErrorMessageKey(habitsQuery.error))}</AppText>
            <View style={{ alignSelf: "flex-start" }}>
              <ActionPill
                label={t("habits.retry")}
                onPress={() => {
                  void habitsQuery.refetch();
                }}
              />
            </View>
          </Panel>
        </View>
      </Screen>
    );
  }

  const habits = habitsQuery.data.items;
  // Semaine courante du lundi au dimanche, comme la maquette (L M M J V S D).
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const mondayOffset = (now.getUTCDay() + 6) % 7;
  const mondayMs = todayUtc - mondayOffset * DAY_MS;
  const weekDays = Array.from({ length: 7 }, (_, index) =>
    new Date(mondayMs + index * DAY_MS).toISOString().slice(0, 10),
  );
  const weekdayLabels = weekDays.map((iso) => {
    const label = new Intl.DateTimeFormat(i18n.language, { weekday: "short" }).format(
      new Date(`${iso}T00:00:00.000Z`),
    );
    return label.replace(".", "").toUpperCase();
  });

  const formPanel = showForm ? (
          <Panel style={{ gap: 10 }}>
            <AppText style={{ fontSize: 15, fontWeight: "700" }}>{t("habits.form.title")}</AppText>
            <TextInput
              accessibilityLabel={t("habits.form.nameLabel")}
              value={name}
              onChangeText={setName}
              placeholder={t("habits.form.namePlaceholder")}
              placeholderTextColor={theme.colors.text.muted}
              returnKeyType="done"
              onSubmitEditing={handleCreate}
              style={{
                minHeight: 42,
                paddingHorizontal: 12,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: colors.fieldBorder,
                backgroundColor: colors.white,
                color: theme.colors.text.primary,
                fontFamily: theme.fontFamilies.text,
                fontSize: 13,
                outline: "none",
              }}
            />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {FREQUENCIES.map((option) => (
                <ActionPill
                  key={option}
                  label={t(`habits.form.frequencies.${option}`)}
                  tone={frequency === option ? "soft" : "outline"}
                  selected={frequency === option}
                  onPress={() => setFrequency(option)}
                />
              ))}
            </View>
            {frequency === "WEEKLY_TARGET" ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <AppText tone="muted">{t("habits.form.targetLabel")}</AppText>
                <ActionPill
                  label="−"
                  accessibilityLabel={t("habits.form.targetDecrease")}
                  disabled={targetCount <= 1}
                  onPress={() => setTargetCount((value) => Math.max(1, value - 1))}
                />
                <AppText style={{ fontWeight: "700" }}>{String(targetCount)}</AppText>
                <ActionPill
                  label="+"
                  accessibilityLabel={t("habits.form.targetIncrease")}
                  disabled={targetCount >= 7}
                  onPress={() => setTargetCount((value) => Math.min(7, value + 1))}
                />
              </View>
            ) : null}
            <View style={{ alignSelf: "flex-start" }}>
              <ActionPill
                label={
                  createMutation.isPending ? t("habits.form.creating") : t("habits.form.submit")
                }
                tone="primary"
                disabled={name.trim() === "" || createMutation.isPending}
                onPress={handleCreate}
              />
            </View>
          </Panel>
  ) : null;

  if (isMobileLayout) {
    return (
      <Screen>
        <View style={{ gap: 14, width: "100%", maxWidth: 1100, alignSelf: "center" }}>
          <PageHeader
            title={t("habits.title")}
            subtitle={t("habits.subtitle")}
            right={
              <ActionPill
                label={`+ ${t("habits.new")}`}
                selected={showForm}
                onPress={() => setShowForm((value) => !value)}
              />
            }
          />

          {mutationError === null ? null : (
            <AppText accessibilityLiveRegion="polite" style={{ color: theme.colors.state.danger }}>
              {t(appErrorMessageKey(mutationError))}
            </AppText>
          )}

          {formPanel}

          <Panel style={{ gap: 0 }}>
            {habits.length === 0 ? (
              <View style={{ gap: 4, paddingVertical: 6 }}>
                <AppText style={{ fontSize: 15, fontWeight: "700" }}>{t("habits.empty.title")}</AppText>
                <AppText tone="muted" style={{ fontSize: 12.5 }}>{t("habits.empty.body")}</AppText>
              </View>
            ) : (
              habits.map((habit, habitIndex) => {
                const subtitle =
                  habit.frequency === "WEEKLY_TARGET"
                    ? t("habits.weeklyTargetDays", { count: habit.targetCount })
                    : t(`habits.mobileFreq.${habit.frequency}`);
                return (
                  <Pressable
                    key={habit.id}
                    accessibilityRole="checkbox"
                    accessibilityLabel={
                      habit.checkedToday
                        ? t("habits.uncheck", { name: habit.name })
                        : t("habits.check", { name: habit.name })
                    }
                    accessibilityState={{ checked: habit.checkedToday }}
                    onPress={() => toggle(habit)}
                    style={{
                      gap: 10,
                      paddingVertical: 14,
                      borderTopWidth: habitIndex === 0 ? 0 : theme.border.width,
                      borderTopColor: theme.colors.border,
                    }}
                  >
                    <View style={{ gap: 2 }}>
                      <AppText style={{ fontSize: 15, fontWeight: "700" }} numberOfLines={1}>
                        {habit.name}
                      </AppText>
                      <AppText tone="muted" style={{ fontSize: 12.5 }}>
                        {subtitle}
                      </AppText>
                    </View>
                    <View style={{ flexDirection: "row", gap: 6 }}>
                      {weekDays.map((iso, dayIndex) => {
                        const done = habit.completedDates.includes(iso);
                        return (
                          <View
                            key={iso}
                            style={{
                              width: 28,
                              height: 28,
                              borderRadius: 8,
                              alignItems: "center",
                              justifyContent: "center",
                              backgroundColor: done ? colors.violet : theme.colors.bg.canvas,
                            }}
                          >
                            <AppText
                              style={{
                                fontSize: 11.5,
                                fontWeight: "700",
                                color: done ? colors.white : theme.colors.text.muted,
                              }}
                            >
                              {weekdayLabels[dayIndex]?.slice(0, 1) ?? ""}
                            </AppText>
                          </View>
                        );
                      })}
                    </View>
                  </Pressable>
                );
              })
            )}
          </Panel>
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={{ flex: 1, width: "100%", maxWidth: 1100, alignSelf: "center", gap: 18 }}>
        <PageHeader
          title={t("habits.title")}
          subtitle={t("habits.hint")}
          right={
            <ActionPill
              label={`+ ${t("habits.new")}`}
              selected={showForm}
              onPress={() => setShowForm((value) => !value)}
            />
          }
        />

        {mutationError === null ? null : (
          <AppText accessibilityLiveRegion="polite" style={{ color: theme.colors.state.danger }}>
            {t(appErrorMessageKey(mutationError))}
          </AppText>
        )}

        {formPanel}

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16, alignItems: "flex-start" }}>
          <Panel style={{ flex: 2, minWidth: 320, gap: 12 }}>
            <AppText style={{ fontSize: 15, fontWeight: "700" }}>{t("habits.week")}</AppText>

            {habits.length === 0 ? (
              <View style={{ gap: 4 }}>
                <AppText tone="title">{t("habits.empty.title")}</AppText>
                <AppText tone="muted">{t("habits.empty.body")}</AppText>
              </View>
            ) : (
              <>
                <View style={{ flexDirection: "row", paddingLeft: 14, paddingRight: 14 }}>
                  <View style={{ flex: 1 }} />
                  <View style={{ flexDirection: "row", gap: 10 }}>
                    {weekdayLabels.map((label, index) => (
                      <AppText
                        key={`${label}-${weekDays[index] ?? index}`}
                        style={{
                          width: 20,
                          textAlign: "center",
                          fontSize: 9.5,
                          fontWeight: "600",
                          color: theme.colors.text.muted,
                        }}
                      >
                        {label}
                      </AppText>
                    ))}
                  </View>
                </View>

                {habits.map((habit) => (
                  <Pressable
                    key={habit.id}
                    accessibilityRole="checkbox"
                    accessibilityLabel={
                      habit.checkedToday
                        ? t("habits.uncheck", { name: habit.name })
                        : t("habits.check", { name: habit.name })
                    }
                    accessibilityState={{ checked: habit.checkedToday }}
                    onPress={() => toggle(habit)}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                      minHeight: 60,
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                      borderRadius: 14,
                      backgroundColor: theme.colors.bg.canvas,
                    }}
                  >
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <AppText style={{ fontSize: 13.5, fontWeight: "600" }} numberOfLines={1}>
                        {habit.name}
                      </AppText>
                      <AppText tone="muted" style={{ fontSize: 11.5 }}>
                        {habit.frequency === "WEEKLY_TARGET"
                          ? `${t("habits.weeklyStreak", { count: habit.streak })} · ${t("habits.weeklyTarget", { count: habit.targetCount })}`
                          : t("habits.streak", { count: habit.streak })}
                      </AppText>
                    </View>
                    <View style={{ flexDirection: "row", gap: 10 }}>
                      {weekDays.map((iso) => {
                        const done = habit.completedDates.includes(iso);
                        return (
                          <View
                            key={iso}
                            style={{
                              width: 20,
                              height: 20,
                              borderRadius: 99,
                              borderWidth: 1.5,
                              alignItems: "center",
                              justifyContent: "center",
                              borderColor: done ? colors.violet : colors.checkboxBorder,
                              backgroundColor: done ? colors.violetSoft : "transparent",
                            }}
                          >
                            {done ? (
                              <AppText
                                style={{ fontSize: 10, fontWeight: "800", color: colors.violet }}
                              >
                                ✓
                              </AppText>
                            ) : null}
                          </View>
                        );
                      })}
                    </View>
                  </Pressable>
                ))}
              </>
            )}
          </Panel>

          <Panel style={{ flex: 1, minWidth: 250, gap: 10 }}>
            <AppText style={{ fontSize: 15, fontWeight: "700" }}>{t("habits.regularity")}</AppText>
            <AppText
              style={{
                fontFamily: theme.fontFamilies.display,
                fontSize: 26,
                lineHeight: 32,
                fontWeight: "700",
                color: theme.colors.text.primary,
              }}
            >
              {t("habits.activeCount", { count: habits.length })}
            </AppText>
            <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 19 }}>
              {t("habits.regularityBody")}
            </AppText>
            <View style={{ alignSelf: "flex-start" }}>
              <ActionPill
                label={t("habits.seeStats")}
                tone="soft"
                onPress={() => router.push("/stats")}
              />
            </View>
          </Panel>
        </View>
      </View>
    </Screen>
  );
}
