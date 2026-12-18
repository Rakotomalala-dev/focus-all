import type { CalendarMode, ViewCard } from "@focus/contracts";
import { colors } from "@focus/design-tokens";
import { AppText, Screen, useFocusTheme } from "@focus/ui";
import { useRouter } from "expo-router";
import { Check, ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, View } from "react-native";
import { useIsMobileLayout } from "../../../components/layout/use-mobile-layout";
import { PageHeader, Panel, PriorityTag, SoftTag, Tabs } from "../../../components/web/web-kit";
import { TaskDetailOverlay } from "../../tasks";
import { useCalendar, useSetViewTaskStatus } from "../api/use-views";
import { formatDuration } from "../utils/format-duration";
import { dayOfMonth, formatDay } from "../utils/format-day";
import { ViewError, ViewLoading } from "./ViewStates";

const WEEK_LENGTH = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_DAYS = ["LUN", "MAR", "MER", "JEU", "VEN", "SAM", "DIM"] as const;

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function shiftMonth(anchor: string, delta: number): string {
  const date = new Date(`${anchor}T00:00:00.000Z`);
  const shifted = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + delta, 1));
  return shifted.toISOString().slice(0, 10);
}

function shiftDays(anchor: string, delta: number): string {
  return new Date(new Date(`${anchor}T00:00:00.000Z`).getTime() + delta * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

function leadingBlanks(from: string): number {
  const weekday = new Date(`${from}T00:00:00.000Z`).getUTCDay();
  return (weekday + 6) % 7;
}

// RF-33 : lecture seule au MVP. Mois = grille avec compteurs par jour ; semaine = colonnes par jour,
// l'heure triée quand elle existe. Les occurrences récurrentes viennent déjà calculées par le serveur.
export function CalendarScreen() {
  const theme = useFocusTheme();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const [mode, setMode] = useState<CalendarMode>("MONTH");
  const [anchor, setAnchor] = useState(todayIso);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const calendarQuery = useCalendar({ mode, anchor });
  const setStatus = useSetViewTaskStatus();
  const isWeb = !useIsMobileLayout();

  const data = calendarQuery.status === "success" ? calendarQuery.data : undefined;
  const selected = selectedDate ?? data?.from ?? todayIso();
  const selectedDay = data?.days.find((day) => day.date === selected);
  const totalTasks = data?.days.reduce((sum, day) => sum + day.count, 0) ?? 0;

  function openTask(card: ViewCard): void {
    setOpenTaskId(card.task.id);
  }

  function renderHeader() {
    return (
      <View style={{ gap: 14 }}>
        <PageHeader
          title={t("views.calendar.title")}
          subtitle={isWeb ? t("views.calendar.subtitle") : t("views.calendar.mobileSubtitle")}
          right={isWeb ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                          {isWeb ? (
                            <AppText tone="muted" style={{ fontSize: 12 }}>
                              {t("views.calendar.periodLoad", {
                                count: totalTasks,
                                duration: formatDuration(
                                  data?.days.reduce((sum, day) => sum + day.estimateMinutes, 0) ?? 0,
                                ),
                              })}
                            </AppText>
                          ) : null}
                        </View>
          ) : undefined}
        />
        <Tabs
          items={[
            {
              key: "list",
              label: t("web.tabs.list"),
              active: false,
              onPress: () => router.push("/"),
            },
            {
              key: "board",
              label: t("web.tabs.board"),
              active: false,
              onPress: () => router.push("/views/kanban"),
            },
            {
              key: "calendar",
              label: t("views.nav.calendar"),
              active: true,
              onPress: () => undefined,
            },
          ]}
        />
      </View>
    );
  }

  function renderMonthGrid() {
    if (data === undefined) return null;
    const blanks = leadingBlanks(data.from);
    if (!isWeb) {
      return (
        <View>
          <View style={{ flexDirection: "row", paddingBottom: 6 }}>
            {WEEK_DAYS.map((label) => (
              <View key={label} style={{ width: `${100 / 7}%`, alignItems: "center" }}>
                <AppText
                  style={{
                    fontSize: 11,
                    fontWeight: "600",
                    color: theme.colors.text.muted,
                  }}
                >
                  {t(`views.calendar.weekdaysShort.${label}`)}
                </AppText>
              </View>
            ))}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
            {Array.from({ length: blanks }, (_, index) => (
              <View key={`blank-${index}`} style={{ width: `${100 / 7}%`, height: 44 }} />
            ))}
            {data.days.map((day) => {
              const isSelected = day.date === selected;
              return (
                <Pressable
                  key={day.date}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={t("views.calendar.dayLabel", {
                    date: formatDay(day.date, i18n.language),
                    count: day.count,
                  })}
                  onPress={() => setSelectedDate(day.date)}
                  style={{
                    width: `${100 / 7}%`,
                    height: 44,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <View
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 10,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: isSelected ? colors.violet : "transparent",
                    }}
                  >
                    <AppText
                      style={
                        isSelected
                          ? { color: colors.white, fontWeight: "700", fontSize: 13 }
                          : { fontWeight: "500", fontSize: 13, color: theme.colors.text.primary }
                      }
                    >
                      {dayOfMonth(day.date)}
                    </AppText>
                  </View>
                  {day.count > 0 ? (
                    <View
                      style={{
                        width: 4,
                        height: 4,
                        borderRadius: 99,
                        marginTop: 2,
                        backgroundColor: colors.red,
                      }}
                    />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      );
    }
    return (
      <View>
        <View style={{ flexDirection: "row", paddingBottom: 10 }}>
          {WEEK_DAYS.map((label) => (
            <View key={label} style={{ width: `${100 / 7}%`, paddingHorizontal: 10 }}>
              <AppText style={{ fontSize: 10, fontWeight: "600", letterSpacing: 0.6, color: theme.colors.text.muted }}>
                {t(`views.calendar.weekdays.${label}`)}
              </AppText>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
          {Array.from({ length: blanks }, (_, index) => (
            <View
              key={`blank-${index}`}
              style={{
                width: `${100 / 7}%`,
                height: isWeb ? 104 : 60,
                borderWidth: theme.border.width,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.bg.canvas,
              }}
            />
          ))}
          {data.days.map((day) => {
            const isSelected = day.date === selected;
            const projects = day.tasks
              .map((card) => card.projectName)
              .filter((name): name is string => name !== null);
            const uniqueProjects = [...new Set(projects)].slice(0, 2);
            return (
              <View
                key={day.date}
                style={{
                  width: `${100 / 7}%`,
                  borderLeftWidth: theme.border.width,
                  borderTopWidth: theme.border.width,
                  borderColor: theme.colors.border,
                }}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={t("views.calendar.dayLabel", {
                    date: formatDay(day.date, i18n.language),
                    count: day.count,
                  })}
                  onPress={() => setSelectedDate(day.date)}
                  style={{
                    minHeight: isWeb ? 104 : 60,
                    padding: 8,
                    gap: 6,
                    backgroundColor: isSelected ? theme.colors.bg.purple : theme.colors.bg.surface,
                  }}
                >
                  <AppText
                    style={
                      isSelected
                        ? { color: theme.colors.text.link, fontWeight: "700", fontSize: 12 }
                        : { fontWeight: "500", fontSize: 12, color: theme.colors.text.primary }
                    }
                  >
                    {dayOfMonth(day.date)}
                  </AppText>
                  {uniqueProjects.map((name) => (
                    <SoftTag key={name} label={name} />
                  ))}
                  {day.count > 0 && uniqueProjects.length === 0 ? (
                    <AppText tone="muted" style={{ fontSize: 10.5 }}>
                      {t("views.calendar.dot", { count: day.count })}
                    </AppText>
                  ) : null}
                </Pressable>
              </View>
            );
          })}
        </View>
      </View>
    );
  }

  function renderWeekColumns() {
    if (data === undefined) return null;
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={{ flexDirection: "row", gap: 10 }}>
          {data.days.map((day) => (
            <View
              key={day.date}
              style={{
                width: 200,
                gap: 8,
                padding: 14,
                borderWidth: theme.border.width,
                borderColor: theme.colors.border,
                borderRadius: 14,
                backgroundColor: theme.colors.bg.canvas,
              }}
            >
              <AppText style={{ fontSize: 13.5, fontWeight: "700" }}>
                {formatDay(day.date, i18n.language, { weekday: "short", day: "numeric" })}
              </AppText>
              <AppText tone="muted" style={{ fontSize: 11.5 }}>
                {t("views.calendar.dayMeta", {
                  count: day.count,
                  duration: formatDuration(day.estimateMinutes),
                })}
              </AppText>
              {day.tasks.length === 0 ? (
                <AppText tone="muted" style={{ fontSize: 12 }}>
                  {t("views.calendar.emptyDay")}
                </AppText>
              ) : (
                day.tasks.map((card) => (
                  <Pressable
                    key={`${card.task.id}:${card.occurrenceDate ?? day.date}`}
                    accessibilityRole="button"
                    accessibilityLabel={t("views.calendar.open", { title: card.task.title })}
                    onPress={() => openTask(card)}
                    style={{
                      gap: 2,
                      padding: 10,
                      borderRadius: 10,
                      backgroundColor: theme.colors.bg.surface,
                    }}
                  >
                    {card.task.dueTime === undefined ? null : (
                      <AppText tone="muted" style={{ fontSize: 10.5 }}>
                        {card.task.dueTime}
                      </AppText>
                    )}
                    <AppText style={{ fontSize: 12.5, fontWeight: "600" }}>{card.task.title}</AppText>
                    {card.projectName === null ? null : (
                      <AppText tone="muted" style={{ fontSize: 10.5 }}>
                        {card.projectName}
                      </AppText>
                    )}
                  </Pressable>
                ))
              )}
            </View>
          ))}
        </View>
      </ScrollView>
    );
  }

  function renderSelection() {
    if (data === undefined) return null;
    if (!isWeb) {
      return (
        <Panel style={{ gap: 4 }}>
          <AppText style={{ fontSize: 15, fontWeight: "700", marginBottom: 4 }}>
            {formatDay(selected, i18n.language, { weekday: "long", day: "numeric", month: "long" })}
          </AppText>
          {selectedDay === undefined || selectedDay.tasks.length === 0 ? (
            <AppText tone="muted" style={{ fontSize: 12.5 }}>
              {t("views.calendar.emptyDay")}
            </AppText>
          ) : (
            selectedDay.tasks.map((card) => {
              const task = card.task;
              const isDone = task.status === "DONE";
              const meta = [
                card.projectName,
                task.dueTime,
                t(`tasks.priority.${task.priority}`),
              ]
                .filter((part): part is string => part !== null && part !== undefined && part.length > 0)
                .join(" · ");
              return (
                <View
                  key={`${task.id}:${card.occurrenceDate ?? selected}`}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                    paddingVertical: 10,
                    borderTopWidth: 1,
                    borderTopColor: theme.colors.border,
                  }}
                >
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: isDone, disabled: setStatus.isPending }}
                    accessibilityLabel={
                      isDone
                        ? t("tasks.card.reopen", { title: task.title })
                        : t("tasks.card.markDone", { title: task.title })
                    }
                    disabled={setStatus.isPending}
                    onPress={() => {
                      setStatus.mutate({ task, status: isDone ? "TODO" : "DONE" });
                    }}
                    style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}
                  >
                    <View
                      style={{
                        width: 18,
                        height: 18,
                        borderRadius: 5,
                        borderWidth: 1.5,
                        alignItems: "center",
                        justifyContent: "center",
                        borderColor: isDone ? colors.violet : colors.checkboxBorder,
                        backgroundColor: isDone ? colors.violet : "transparent",
                      }}
                    >
                      {isDone ? <Check size={11} color={colors.white} strokeWidth={2.6} /> : null}
                    </View>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("views.calendar.open", { title: task.title })}
                    onPress={() => openTask(card)}
                    style={({ pressed }) => ({
                      flex: 1,
                      minWidth: 0,
                      gap: 2,
                      opacity: pressed ? 0.7 : 1,
                    })}
                  >
                    <AppText
                      style={
                        isDone
                          ? {
                              fontSize: 13.5,
                              fontWeight: "600",
                              textDecorationLine: "line-through",
                              color: theme.colors.text.muted,
                            }
                          : { fontSize: 14, fontWeight: "600", color: theme.colors.text.primary }
                      }
                    >
                      {task.title}
                    </AppText>
                    {meta.length === 0 ? null : (
                      <AppText tone="muted" style={{ fontSize: 11.5 }}>
                        {meta}
                      </AppText>
                    )}
                  </Pressable>
                  {task.priority === "NONE" ? null : (
                    <PriorityTag
                      priority={task.priority}
                      label={t(`tasks.priority.short.${task.priority}`)}
                    />
                  )}
                </View>
              );
            })
          )}
        </Panel>
      );
    }
    return (
      <Panel style={{ gap: 10 }}>
        <AppText style={{ fontSize: 14.5, fontWeight: "700" }}>
          {formatDay(selected, i18n.language, { weekday: "long", day: "numeric", month: "long" })}
        </AppText>
        {selectedDay === undefined || selectedDay.tasks.length === 0 ? (
          <AppText tone="muted" style={{ fontSize: 12.5 }}>
            {t("views.calendar.emptyDay")}
          </AppText>
        ) : (
          selectedDay.tasks.map((card) => (
            <Pressable
              key={`${card.task.id}:${card.occurrenceDate ?? selected}`}
              accessibilityRole="button"
              accessibilityLabel={t("views.calendar.open", { title: card.task.title })}
              onPress={() => openTask(card)}
              style={{
                gap: 2,
                paddingHorizontal: 14,
                paddingVertical: 10,
                borderRadius: 12,
                backgroundColor: theme.colors.bg.canvas,
              }}
            >
              <AppText style={{ fontSize: 13, fontWeight: "600" }}>{card.task.title}</AppText>
              <AppText tone="muted" style={{ fontSize: 11.5 }}>
                {[card.task.dueTime, t(`tasks.priority.${card.task.priority}`)]
                  .filter((part): part is string => part !== undefined)
                  .join(" · ")}
              </AppText>
            </Pressable>
          ))
        )}
      </Panel>
    );
  }

  function renderBody() {
    if (calendarQuery.status === "pending") {
      return <ViewLoading messageKey="views.calendar.loading" />;
    }
    if (calendarQuery.status === "error") {
      return (
        <ViewError
          titleKey="views.calendar.error.title"
          error={calendarQuery.error}
          onRetry={() => {
            void calendarQuery.refetch();
          }}
        />
      );
    }

    const periodLabel =
      data === undefined
        ? ""
        : formatDay(data.from, i18n.language, { month: "long", year: "numeric" });

    return (
      <View style={{ gap: 16 }}>
        <Panel style={{ gap: 14, padding: isWeb ? 20 : 16 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            <AppText style={{ fontSize: 15, fontWeight: "700" }}>{periodLabel}</AppText>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <NavButton
                label={t("views.calendar.previous")}
                icon={ChevronLeft}
                onPress={() =>
                  setAnchor(
                    mode === "MONTH" ? shiftMonth(anchor, -1) : shiftDays(anchor, -WEEK_LENGTH),
                  )
                }
              />
              <NavButton
                label={t("views.calendar.today")}
                onPress={() => {
                  setAnchor(todayIso());
                  setSelectedDate(todayIso());
                }}
              />
              <NavButton
                label={t("views.calendar.next")}
                icon={ChevronRight}
                onPress={() =>
                  setAnchor(
                    mode === "MONTH" ? shiftMonth(anchor, 1) : shiftDays(anchor, WEEK_LENGTH),
                  )
                }
              />
            </View>
          </View>

          <View style={{ flexDirection: "row", gap: 6 }}>
            {(["MONTH", "WEEK"] as const).map((value) => (
              <NavButton
                key={value}
                label={t(`views.calendar.modes.${value}`)}
                selected={mode === value}
                onPress={() => setMode(value)}
              />
            ))}
          </View>

          {mode === "MONTH" ? renderMonthGrid() : renderWeekColumns()}
        </Panel>

        {totalTasks === 0 ? (
          <AppText tone="muted">{t("views.calendar.emptyPeriod")}</AppText>
        ) : null}

        {renderSelection()}
      </View>
    );
  }

  return (
    <Screen>
      <View style={{ flex: 1, width: "100%", maxWidth: 1100, alignSelf: "center", gap: 16 }}>
        {renderHeader()}
        {renderBody()}
      </View>
      <TaskDetailOverlay taskId={openTaskId} onClose={() => setOpenTaskId(null)} />
    </Screen>
  );
}

function NavButton({
  label,
  onPress,
  selected,
  icon,
}: {
  readonly label: string;
  readonly onPress: () => void;
  readonly selected?: boolean;
  readonly icon?: LucideIcon;
}) {
  const theme = useFocusTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: selected === true }}
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        minHeight: icon === undefined ? 32 : 44,
        minWidth: icon === undefined ? 0 : 44,
        paddingHorizontal: icon === undefined ? 12 : 0,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 8,
        backgroundColor:
          selected === true ? theme.colors.bg.purple : "transparent",
      }}
    >
      {icon === undefined ? (
        <AppText
          style={
            selected === true
              ? { color: theme.colors.text.link, fontWeight: "600", fontSize: 12.5 }
              : { color: theme.colors.text.muted, fontWeight: "500", fontSize: 12.5 }
          }
        >
          {label}
        </AppText>
      ) : (
        (() => {
          const Icon = icon;
          return <Icon size={17} color={theme.colors.text.muted} strokeWidth={2} />;
        })()
      )}
    </Pressable>
  );
}
