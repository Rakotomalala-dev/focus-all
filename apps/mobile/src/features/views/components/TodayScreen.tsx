import type { Task, TodaySection, ViewCard } from "@focus/contracts";
import { colors } from "@focus/design-tokens";
import { AppText, Screen, useFocusTheme } from "@focus/ui";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { useIsMobileLayout } from "../../../components/layout/use-mobile-layout";
import { ArrowRight, CalendarDays, Check, ChevronDown, ChevronRight, Plus, Star } from "lucide-react-native";
import { useSessionStore } from "../../../data/auth/session-store";
import {
  ActionPill,
  Bar,
  PageHeader,
  Panel,
  PriorityTag,
  TagLabel,
} from "../../../components/web/web-kit";
import { useSetViewTaskStatus, useToday, useTogglePin } from "../api/use-views";
import { formatDuration } from "../utils/format-duration";
import { formatDay } from "../utils/format-day";
import { TaskDetailOverlay } from "../../tasks";
import { ViewError, ViewLoading } from "./ViewStates";

// RF-31 : tableau de bord du jour. La progression et les compteurs ouvrent la
// page, la liste « À faire aujourd'hui » garde les sections repliables et
// l'épingle, la colonne de droite propose le prochain pas et le projet du jour.
export function TodayScreen() {
  const theme = useFocusTheme();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const isWeb = !useIsMobileLayout();
  const todayQuery = useToday();
  const setStatus = useSetViewTaskStatus();
  const togglePin = useTogglePin();
  const displayName = useSessionStore((state) => state.user?.displayName ?? "");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const viewDate =
    todayQuery.status === "success" ? todayQuery.data.date : new Date().toISOString().slice(0, 10);

  const sections = todayQuery.status === "success" ? todayQuery.data.sections : [];
  const allCards = sections.flatMap((section) => section.tasks.map((card) => ({ card, section })));
  const doneCount = sections
    .filter((section) => section.key === "COMPLETED")
    .reduce((sum, section) => sum + section.count, 0);
  const totalCount = sections.reduce((sum, section) => sum + section.count, 0);
  const activeSections = sections.filter((section) => section.key !== "COMPLETED");
  const activeCount = activeSections.reduce((sum, section) => sum + section.count, 0);
  const activeCards = activeSections.flatMap((section) => section.tasks);
  const focusMinutes = sections
    .filter((section) => section.key === "COMPLETED")
    .flatMap((section) => section.tasks)
    .reduce((sum, card) => sum + (card.task.estimateMinutes ?? 0), 0);
  const todayCount =
    sections.find((section) => section.key === "TODAY")?.count ?? activeCount;

  const projectGroups = new Map<string, { done: number; total: number }>();
  for (const card of allCards) {
    const name = card.card.projectName;
    if (name === null) continue;
    const entry = projectGroups.get(name) ?? { done: 0, total: 0 };
    entry.total += 1;
    if (card.card.task.status === "DONE") entry.done += 1;
    projectGroups.set(name, entry);
  }
  const topProjectEntry = [...projectGroups.entries()].sort(
    (a, b) => b[1].total - a[1].total,
  )[0];

  function openTask(task: Task): void {
    setOpenTaskId(task.id);
  }

  function isCollapsed(section: TodaySection): boolean {
    return collapsed[section.key] ?? section.collapsedByDefault;
  }

  function renderTask(card: ViewCard) {
    const task = card.task;
    const isDone = task.status === "DONE";
    const dueLabel =
      task.dueDate === undefined
        ? undefined
        : task.dueDate === viewDate
          ? t("views.today.title")
          : formatDay(task.dueDate, i18n.language, { day: "numeric", month: "short" });
    const metaParts = [
      card.projectName,
      dueLabel ?? (isDone ? undefined : t(`tasks.status.${task.status}`)),
    ].filter((part): part is string => part !== undefined && part !== null);

    return (
      <View
        key={task.id}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          paddingVertical: 13,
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
          accessibilityLabel={t("tasks.card.open", { title: task.title })}
          onPress={() => openTask(task)}
          style={({ pressed }) => ({
            flex: 1,
            minWidth: 0,
            gap: 2,
            paddingVertical: 2,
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

          {metaParts.length === 0 ? null : (
            <AppText tone="muted" style={{ fontSize: 11.5 }}>
              {metaParts.join("  ·  ")}
            </AppText>
          )}

          {card.subtaskCount === 0 ? null : (
            <AppText tone="muted" style={{ fontSize: 11.5 }}>
              {t("views.subtasks", {
                done: card.subtaskDoneCount,
                total: card.subtaskCount,
              })}
            </AppText>
          )}
        </Pressable>

        {task.priority === "NONE" ? null : (
          <PriorityTag priority={task.priority} label={t(`tasks.priority.${task.priority}`)} />
        )}

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: task.pinned }}
          accessibilityLabel={t(task.pinned ? "views.today.unpin" : "views.today.pin", {
            title: task.title,
          })}
          onPress={() => togglePin.mutate(task)}
          style={{ width: 30, height: 30, alignItems: "center", justifyContent: "center" }}
        >
          <Star
            size={15}
            strokeWidth={1.6}
            color={task.pinned ? theme.colors.accent : theme.colors.text.muted}
            fill={task.pinned ? theme.colors.accent : "none"}
          />
        </Pressable>
      </View>
    );
  }

  function renderSection(section: TodaySection) {
    const open = !isCollapsed(section);
    return (
      <View key={section.key}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={t(open ? "views.today.collapse" : "views.today.expand", {
            section: t(`views.today.sections.${section.key}`),
          })}
          onPress={() => setCollapsed((current) => ({ ...current, [section.key]: open }))}
          style={{
            minHeight: 40,
            flexDirection: "row",
            alignItems: "center",
            gap: theme.spacing.sm,
            borderTopWidth: 1,
            borderTopColor: theme.colors.border,
          }}
        >
          <AppText
            style={{ flex: 1, fontSize: 12.5, fontWeight: "600", color: theme.colors.text.muted }}
          >
            {t(`views.today.sections.${section.key}`)}
          </AppText>
          <AppText tone="muted" style={{ fontSize: 11, fontVariant: ["tabular-nums"] }}>
            {t("views.today.sectionMeta", {
              count: section.count,
              duration: formatDuration(section.estimateMinutes),
            })}
          </AppText>
          {open ? (
            <ChevronDown size={15} strokeWidth={1.7} color={theme.colors.text.muted} />
          ) : (
            <ChevronRight size={15} strokeWidth={1.7} color={theme.colors.text.muted} />
          )}
        </Pressable>
        {open ? <View>{section.tasks.map(renderTask)}</View> : null}
      </View>
    );
  }

  function renderEmpty() {
    return (
      <Panel style={{ gap: theme.spacing.md, alignItems: "flex-start" }}>
        <View style={{ gap: 4 }}>
          <AppText tone="title" style={{ fontWeight: "600" }}>
            {t("views.today.empty.title")}
          </AppText>
          <AppText tone="muted">{t("views.today.empty.body")}</AppText>
        </View>

        <ActionPill
          label={t("views.today.empty.action")}
          tone="primary"
          icon={ArrowRight}
          onPress={() => router.push("/")}
        />
      </Panel>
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

    const progressRatio = totalCount === 0 ? 0 : doneCount / totalCount;
    const loadText = t("views.today.load", {
      count: todayQuery.data.loadTaskCount,
      duration: formatDuration(todayQuery.data.loadMinutes),
    });
    const projectDone = topProjectEntry === undefined ? 0 : topProjectEntry[1].done;
    const projectTotal = topProjectEntry === undefined ? 0 : topProjectEntry[1].total;

    return (
      <View style={{ gap: isWeb ? 18 : 12 }}>
        <View
          style={{
            flexDirection: isWeb ? "row" : "column",
            flexWrap: isWeb ? "wrap" : "nowrap",
            gap: isWeb ? 16 : 12,
            alignItems: "stretch",
          }}
        >
          <View
            style={{
              flex: isWeb ? 1.5 : undefined,
              minWidth: isWeb ? 280 : 0,
              width: isWeb ? undefined : "100%",
              borderRadius: 18,
              padding: isWeb ? 24 : 20,
              gap: 8,
              backgroundColor: colors.violet,
            }}
          >
            <AppText style={{ fontSize: 13, color: colors.whiteMuted }}>
              {t("views.today.progressTag")}
            </AppText>
            <AppText
              style={{
                fontFamily: theme.fontFamilies.display,
                fontSize: 27,
                lineHeight: 34,
                fontWeight: "700",
                letterSpacing: -0.6,
                color: colors.white,
              }}
            >
              {t("views.today.progress", { count: doneCount, done: doneCount, total: totalCount })}
            </AppText>
            <View style={{ marginTop: 6 }}>
              <Bar
                ratio={progressRatio}
                height={7}
                fill={colors.white}
                track={colors.whiteTrack}
              />
            </View>
          </View>

          <View
            style={{
              flex: isWeb ? 1 : undefined,
              minWidth: isWeb ? 180 : 0,
              flexDirection: "row",
              alignItems: isWeb ? "stretch" : "flex-start",
              gap: isWeb ? 16 : 12,
            }}
          >
            <Panel style={{ flex: 1, minWidth: 0, gap: 4 }}>
              {isWeb ? (
                <View
                  style={{
                    width: 28,
                    height: 4,
                    borderRadius: 99,
                    backgroundColor: colors.violet,
                    marginBottom: 10,
                  }}
                />
              ) : null}
              <AppText style={{ fontSize: 13, color: theme.colors.text.muted }}>
                {t("views.today.focus")}
              </AppText>
              <AppText
                style={{
                  fontFamily: theme.fontFamilies.display,
                  fontSize: 26,
                  lineHeight: 32,
                  fontWeight: "700",
                  color: theme.colors.text.primary,
                }}
              >
                {formatDuration(focusMinutes)}
              </AppText>
              {isWeb ? (
                <AppText style={{ fontSize: 11.5, color: theme.colors.text.muted }}>
                  {t("views.today.focusSub")}
                </AppText>
              ) : null}
            </Panel>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("views.today.upcoming")}
              disabled={isWeb}
              onPress={() => router.push("/views/upcoming")}
              style={{ flex: 1, minWidth: 0 }}
            >
              <Panel style={{ gap: 4 }}>
                {isWeb ? (
                  <View
                    style={{
                      width: 28,
                      height: 4,
                      borderRadius: 99,
                      backgroundColor: colors.red,
                      marginBottom: 10,
                    }}
                  />
                ) : null}
                <AppText style={{ fontSize: 13, color: theme.colors.text.muted }}>
                  {t("views.today.upcoming")}
                </AppText>
                <AppText
                  style={{
                    fontFamily: theme.fontFamilies.display,
                    fontSize: 26,
                    lineHeight: 32,
                    fontWeight: "700",
                    color: theme.colors.text.primary,
                  }}
                >
                  {t("views.today.upcomingCount", { count: todayCount })}
                </AppText>
                {isWeb ? (
                  <AppText style={{ fontSize: 11.5, color: theme.colors.text.muted }}>
                    {t("views.today.upcomingSub")}
                  </AppText>
                ) : null}
              </Panel>
            </Pressable>
          </View>
        </View>

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16, alignItems: "flex-start" }}>
          <Panel style={{ flex: 1.7, minWidth: isWeb ? 340 : 0, gap: 6 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <AppText
                style={{
                  fontFamily: theme.fontFamilies.display,
                  fontSize: 17,
                  fontWeight: "700",
                  color: theme.colors.text.primary,
                }}
              >
                {t("views.today.todoTitle")}
              </AppText>
              <ActionPill
                label={t("views.today.seeAll")}
                icon={ArrowRight}
                iconPosition="end"
                tone="link"
                onPress={() => router.push("/views/upcoming")}
              />
            </View>

            <View style={{ gap: 2 }}>
              <AppText tone="muted" style={{ fontSize: 12.5 }}>
                {t("views.today.todoCount", { count: activeCount })}
              </AppText>
              <AppText tone="muted" style={{ fontSize: 11.5 }}>
                {loadText}
              </AppText>
            </View>

            <View style={{ marginTop: 6 }}>
              {activeSections.map(renderSection)}
              {sections.filter((section) => section.key === "COMPLETED").map(renderSection)}
            </View>

            <View style={{ marginTop: 12 }}>
              <ActionPill
                label={t("views.today.addTask")}
                icon={Plus}
                tone="link"
                onPress={() => router.push("/")}
              />
            </View>

            {sections.some((section) => section.hasMore) ? (
              <AppText tone="muted" style={{ fontSize: 11.5 }}>
                {t("views.truncated", {
                  shown: activeCards.length,
                  total: totalCount,
                })}
              </AppText>
            ) : null}
          </Panel>

          {isWeb ? (
          <View style={{ flex: 1, minWidth: 270, gap: 16 }}>
            <Panel style={{ gap: 10 }}>
              <TagLabel>{t("views.today.nextStepTag")}</TagLabel>
              <AppText
                style={{ fontSize: 15.5, fontWeight: "600", color: theme.colors.text.primary }}
              >
                {t("views.today.nextStepTitle")}
              </AppText>
              <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 19 }}>
                {t("views.today.nextStepBody")}
              </AppText>
              <View style={{ alignSelf: "flex-start", marginTop: 2 }}>
                <ActionPill
                  label={t("views.today.startSession")}
                  icon={ArrowRight}
                  iconPosition="end"
                  tone="soft"
                  onPress={() => router.push("/focus")}
                />
              </View>
            </Panel>

            {topProjectEntry === undefined ? null : (
              <Panel style={{ gap: 10 }}>
                <View
                  style={{
                    alignSelf: "flex-start",
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 9,
                    backgroundColor: colors.violetSoft,
                  }}
                >
                  <TagLabel>{t("views.today.projectOfDay")}</TagLabel>
                </View>
                <AppText
                  style={{ fontSize: 15.5, fontWeight: "600", color: theme.colors.text.primary }}
                >
                  {topProjectEntry[0]}
                </AppText>
                <AppText
                  style={{ fontSize: 13, fontWeight: "600", color: theme.colors.text.primary }}
                >
                  {t("views.today.projectTasks", { done: projectDone, total: projectTotal })}
                </AppText>
                <Bar ratio={projectTotal === 0 ? 0 : projectDone / projectTotal} height={6} />
              </Panel>
            )}
          </View>
          ) : null}
        </View>
      </View>
    );
  }

  const header = (
    <PageHeader
      title={
        displayName.length > 0
          ? t("views.today.greeting", { name: displayName })
          : t("views.today.greetingAnon")
      }
      subtitle={`${formatDay(viewDate, i18n.language, {
        weekday: "long",
        day: "numeric",
        month: "long",
      }).replace(/^./, (character) => character.toUpperCase())} · ${t("views.today.subtitle")}`}
      right={isWeb ? (
        <ActionPill
                  label={t("views.today.personalize")}
                  icon={CalendarDays}
                  onPress={() => router.push("/settings")}
                />
      ) : undefined}
    />
  );

  return (
    <Screen>
      <View style={{ flex: 1, width: "100%", maxWidth: 1100, alignSelf: "center", gap: 18 }}>
        {header}

        {togglePin.isError ? (
          <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
            {t("views.today.pinError")}
          </AppText>
        ) : null}

        {renderBody()}
      </View>
      <TaskDetailOverlay taskId={openTaskId} onClose={() => setOpenTaskId(null)} />
    </Screen>
  );
}
