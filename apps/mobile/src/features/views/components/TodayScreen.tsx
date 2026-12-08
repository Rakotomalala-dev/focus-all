import type { Task, TodaySection, ViewCard } from "@focus/contracts";
import { AppText, Card, Screen, useFocusTheme } from "@focus/ui";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { CalendarDays, Check, ChevronDown, ChevronRight, Star } from "lucide-react-native";
import { useSetViewTaskStatus, useToday, useTogglePin } from "../api/use-views";
import { formatDuration } from "../utils/format-duration";
import { formatDay } from "../utils/format-day";
import { ViewError, ViewLoading } from "./ViewStates";

// RF-31 : quatre sections actives + une section repliée « Accomplies », une
// charge globale, et l'épingle sur chaque carte pour garder une tâche sans
// échéance dans Aujourd'hui.
//
// Mise en page : une seule feuille (une page de carnet), largeur bornée pour la
// lisibilité et alignée à gauche, un filet entre les sections au lieu d'une
// carte par section, et un filet de marge continu devant les tâches. La charge
// n'est écrite qu'une fois : les anciennes cartes de statistiques redisaient la
// même information que l'en-tête.
const SHEET_MAX_WIDTH = 880;

export function TodayScreen() {
  const theme = useFocusTheme();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const todayQuery = useToday();
  const setStatus = useSetViewTaskStatus();
  const togglePin = useTogglePin();
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const viewDate =
    todayQuery.status === "success" ? todayQuery.data.date : new Date().toISOString().slice(0, 10);

  function openTask(task: Task): void {
    router.push({ pathname: "/tasks/[id]", params: { id: task.id } });
  }

  function isCollapsed(section: TodaySection): boolean {
    return collapsed[section.key] ?? section.collapsedByDefault;
  }

  function renderTask(card: ViewCard) {
    const task = card.task;
    const isDone = task.status === "DONE";
    const overdue = task.dueDate !== undefined && !isDone && task.dueDate < viewDate;
    const meta =
      task.priority === "NONE"
        ? t("tasks.card.meta", { status: t(`tasks.status.${task.status}`) })
        : t("tasks.card.metaWithPriority", {
            status: t(`tasks.status.${task.status}`),
            priority: t(`tasks.priority.${task.priority}`),
          });

    return (
      <View
        key={task.id}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: theme.spacing.sm,
          minHeight: 56,
          paddingRight: theme.spacing.lg,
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
            setStatus.mutate({
              task,
              status: isDone ? "TODO" : "DONE",
            });
          }}
          style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
        >
          <View
            style={{
              width: 20,
              height: 20,
              borderRadius: theme.radii.pill,
              borderWidth: 1.5,
              alignItems: "center",
              justifyContent: "center",
              borderColor: isDone ? theme.colors.state.success : theme.colors.border,
              backgroundColor: isDone ? theme.colors.state.success : "transparent",
            }}
          >
            {isDone ? (
              <Check size={12} color={theme.colors.text.onAccent} strokeWidth={2.4} />
            ) : null}
          </View>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("tasks.card.open", { title: task.title })}
          onPress={() => openTask(task)}
          style={({ pressed }) => ({
            flex: 1,
            minWidth: 0,
            gap: 2,
            minHeight: 44,
            justifyContent: "center",
            paddingVertical: theme.spacing.xs,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <AppText
            style={
              isDone
                ? {
                    textDecorationLine: "line-through",
                    color: theme.colors.text.muted,
                  }
                : { fontWeight: "500" }
            }
          >
            {task.title}
          </AppText>

          <AppText tone="muted" style={{ fontSize: theme.typography.xs.size }}>
            {meta}
          </AppText>

          {card.subtaskCount === 0 ? null : (
            <AppText tone="muted" style={{ fontSize: theme.typography.xs.size }}>
              {t("views.subtasks", {
                done: card.subtaskDoneCount,
                total: card.subtaskCount,
              })}
            </AppText>
          )}

          {task.dueDate === undefined ? null : (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: theme.spacing.xs,
                marginTop: 2,
              }}
            >
              <CalendarDays
                size={16}
                strokeWidth={1.5}
                color={overdue ? theme.colors.state.danger : theme.colors.text.muted}
              />
              <AppText
                style={{
                  fontSize: theme.typography.xs.size,
                  lineHeight: theme.typography.xs.lineHeight,
                  fontVariant: ["tabular-nums"] as const,
                  color: overdue ? theme.colors.state.danger : theme.colors.text.muted,
                }}
              >
                {t("tasks.dueDate", {
                  date: formatDay(task.dueDate, i18n.language, { day: "numeric", month: "short" }),
                })}
              </AppText>
            </View>
          )}
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: task.pinned }}
          accessibilityLabel={t(task.pinned ? "views.today.unpin" : "views.today.pin", {
            title: task.title,
          })}
          onPress={() => togglePin.mutate(task)}
          style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
        >
          <Star
            size={16}
            strokeWidth={1.5}
            color={task.pinned ? theme.colors.accent : theme.colors.text.muted}
            fill={task.pinned ? theme.colors.accent : "none"}
          />
        </Pressable>
      </View>
    );
  }

  function renderSection(section: TodaySection, index: number) {
    const open = !isCollapsed(section);
    return (
      <View
        key={section.key}
        style={
          index === 0
            ? undefined
            : {
                borderTopWidth: theme.border.width,
                borderTopColor: theme.colors.border,
              }
        }
      >
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={t(open ? "views.today.collapse" : "views.today.expand", {
            section: t(`views.today.sections.${section.key}`),
          })}
          onPress={() => setCollapsed((current) => ({ ...current, [section.key]: open }))}
          style={{
            minHeight: 44,
            flexDirection: "row",
            alignItems: "center",
            gap: theme.spacing.md,
            paddingHorizontal: theme.spacing.lg,
          }}
        >
          <AppText style={{ flex: 1, fontWeight: "500" }}>
            {t(`views.today.sections.${section.key}`)}
          </AppText>

          <AppText
            tone="muted"
            style={{
              fontSize: theme.typography.xs.size,
              fontVariant: ["tabular-nums"] as const,
            }}
          >
            {t("views.today.sectionMeta", {
              count: section.count,
              duration: formatDuration(section.estimateMinutes),
            })}
          </AppText>

          {section.hasMore ? (
            <AppText tone="muted" style={{ fontSize: theme.typography.xs.size }}>
              {t("views.truncated", {
                shown: section.tasks.length,
                total: section.count,
              })}
            </AppText>
          ) : null}

          {/* Colonne de 44 px : le chevron s'aligne sur l'étoile d'épingle des lignes. */}
          <View style={{ width: 44, alignItems: "center", justifyContent: "center" }}>
            {open ? (
              <ChevronDown size={16} strokeWidth={1.5} color={theme.colors.text.muted} />
            ) : (
              <ChevronRight size={16} strokeWidth={1.5} color={theme.colors.text.muted} />
            )}
          </View>
        </Pressable>

        {open ? (
          <View
            style={{
              marginLeft: theme.spacing.lg,
              paddingBottom: theme.spacing.xs,
            }}
          >
            {section.tasks.map(renderTask)}
          </View>
        ) : null}
      </View>
    );
  }

  function renderEmpty() {
    return (
      <Card style={{ gap: theme.spacing.md, alignItems: "flex-start" }}>
        <View style={{ gap: theme.spacing.xs }}>
          <AppText tone="title" style={{ fontWeight: "500" }}>
            {t("views.today.empty.title")}
          </AppText>
          <AppText tone="muted">{t("views.today.empty.body")}</AppText>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("views.today.empty.action")}
          onPress={() => router.push("/")}
          style={({ hovered, pressed }) => ({
            minHeight: 44,
            justifyContent: "center",
            paddingHorizontal: theme.spacing.lg,
            borderRadius: theme.radii.md,
            borderWidth: theme.border.width,
            borderColor: theme.colors.border,
            backgroundColor:
              hovered === true || pressed ? theme.colors.bg.canvas : theme.colors.bg.surfaceAlt,
          })}
        >
          <AppText style={{ fontWeight: "500" }}>{t("views.today.empty.action")}</AppText>
        </Pressable>
      </Card>
    );
  }

  function renderBody() {
    if (todayQuery.status === "pending") {
      return <ViewLoading messageKey="views.today.loading" />;
    }
    if (todayQuery.status === "error") {
      return (
        <ViewError
          titleKey="views.today.error.title"
          error={todayQuery.error}
          onRetry={() => {
            void todayQuery.refetch();
          }}
        />
      );
    }
    if (todayQuery.data.sections.length === 0) {
      return renderEmpty();
    }

    return (
      <Card padded={false} style={{ overflow: "hidden" }}>
        {todayQuery.data.sections.map(renderSection)}
      </Card>
    );
  }

  return (
    <Screen>
      <View
        style={{
          flex: 1,
          width: "100%",
          maxWidth: SHEET_MAX_WIDTH,
          alignSelf: "flex-start",
          gap: theme.spacing.lg,
        }}
      >
        <View style={{ gap: theme.spacing.xs }}>
          <AppText
            tone="muted"
            style={{
              fontSize: theme.typography.xs.size,
              lineHeight: theme.typography.xs.lineHeight,
            }}
          >
            {formatDay(viewDate, i18n.language, {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </AppText>

          <AppText
            style={{
              fontFamily: theme.fontFamilies.display,
              fontSize: theme.typography.xl.size,
              lineHeight: theme.typography.xl.lineHeight,
              fontWeight: "500",
              letterSpacing: -0.4,
              color: theme.colors.text.primary,
            }}
          >
            {t("views.today.title")}
          </AppText>

          {todayQuery.status === "success" ? (
            <AppText tone="muted">
              {t("views.today.load", {
                count: todayQuery.data.loadTaskCount,
                duration: formatDuration(todayQuery.data.loadMinutes),
              })}
            </AppText>
          ) : null}
        </View>

        {togglePin.isError ? (
          <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
            {t("views.today.pinError")}
          </AppText>
        ) : null}

        {renderBody()}
      </View>
    </Screen>
  );
}
