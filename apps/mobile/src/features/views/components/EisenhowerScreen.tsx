import type { Task } from "@focus/contracts";
import { colors } from "@focus/design-tokens";
import { AppText, Screen, useFocusTheme } from "@focus/ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { ArrowLeftRight, ChevronDown, X } from "lucide-react-native";
import { useIsMobileLayout } from "../../../components/layout/use-mobile-layout";
import { ActionPill, PageHeader, Panel, PriorityTag } from "../../../components/web/web-kit";
import { formatDueDate, TaskDetailOverlay, useTasks, useUpdateTask } from "../../tasks";
import {
  EISENHOWER_QUADRANTS,
  groupByQuadrant,
  patchForQuadrant,
  type EisenhowerQuadrant,
} from "../eisenhower";
import { ViewEmpty, ViewError, ViewLoading } from "./ViewStates";

type PendingMove = {
  readonly task: Task;
  readonly quadrant: EisenhowerQuadrant;
};

// RF-42 : vue calculée à quatre quadrants. Le déplacement d'une carte ne modifie
// que la priorité et l'échéance, après confirmation explicite.
export function EisenhowerScreen() {
  const theme = useFocusTheme();
  const { t, i18n } = useTranslation();
  const tasksQuery = useTasks({ limit: 100, sort: "MANUAL" });
  const updateTask = useUpdateTask();
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingMove | null>(null);
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const isWeb = !useIsMobileLayout();

  const today = new Date().toISOString().slice(0, 10);

  function confirmMove(): void {
    if (pending === null) return;
    updateTask.mutate(
      { task: pending.task, patch: patchForQuadrant(pending.quadrant, today) },
      {
        onSuccess: () => {
          setPending(null);
          setSelectedTaskId(null);
        },
      },
    );
  }

  function openTask(task: Task): void {
    setOpenTaskId(task.id);
  }

  function renderCard(task: Task, quadrant: EisenhowerQuadrant) {
    const isSelected = selectedTaskId === task.id;
    const isPending = pending !== null && pending.task.id === task.id;
    const pendingPatch = pending === null ? null : patchForQuadrant(pending.quadrant, today);

    return (
      <View
        key={task.id}
        style={{
          gap: 8,
          paddingHorizontal: 12,
          paddingVertical: 10,
          borderRadius: 12,
          backgroundColor: theme.colors.bg.canvas,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("views.eisenhower.open", { title: task.title })}
            onPress={() => openTask(task)}
            style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10 }}
          >
            <View
              style={{
                width: 17,
                height: 17,
                borderRadius: 5,
                borderWidth: 1.5,
                borderColor: colors.checkboxBorder,
              }}
            />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <AppText style={{ fontSize: 13.5, fontWeight: "600" }} numberOfLines={1}>
                {task.title}
              </AppText>
              <AppText tone="muted" style={{ fontSize: 11.5 }}>
                {task.dueDate === undefined
                  ? t("views.eisenhower.noDue")
                  : formatDueDate(task.dueDate, i18n.language)}
              </AppText>
            </View>
          </Pressable>
          {task.priority === "NONE" ? null : (
            <PriorityTag priority={task.priority} label={t(`tasks.priority.${task.priority}`)} />
          )}
          <ActionPill
            label=""
            icon={isSelected ? X : ArrowLeftRight}
            iconOnly
            accessibilityLabel={t("views.eisenhower.move", { title: task.title })}
            tone="link"
            onPress={() => {
              setSelectedTaskId(isSelected ? null : task.id);
              setPending(null);
            }}
          />
        </View>

        {isSelected ? (
          <View style={{ gap: 8 }}>
            {isPending && pendingPatch !== null ? (
              <View style={{ gap: 8 }}>
                <AppText tone="muted" style={{ fontSize: 11.5 }}>
                  {t("views.eisenhower.confirmBody", {
                    priority: t(`tasks.priority.${pendingPatch.priority}`),
                    due:
                      pendingPatch.dueDate === null
                        ? t("views.eisenhower.noDue")
                        : pendingPatch.dueDate,
                  })}
                </AppText>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <ActionPill
                    label={t("views.eisenhower.confirm")}
                    tone="primary"
                    disabled={updateTask.isPending}
                    onPress={confirmMove}
                  />
                  <ActionPill
                    label={t("views.eisenhower.cancel")}
                    onPress={() => {
                      setPending(null);
                      setSelectedTaskId(null);
                    }}
                  />
                </View>
              </View>
            ) : (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {EISENHOWER_QUADRANTS.filter((option) => option !== quadrant).map((option) => (
                  <ActionPill
                    key={option}
                    label={t(`views.eisenhower.quadrant.${option}`)}
                    accessibilityLabel={t("views.eisenhower.target", {
                      quadrant: t(`views.eisenhower.quadrant.${option}`),
                    })}
                    tone="soft"
                    onPress={() => setPending({ task, quadrant: option })}
                  />
                ))}
              </View>
            )}
          </View>
        ) : null}
      </View>
    );
  }

  function renderBody() {
    if (tasksQuery.status === "pending") {
      return <ViewLoading messageKey="views.eisenhower.loading" />;
    }
    if (tasksQuery.status === "error") {
      return (
        <ViewError
          titleKey="views.eisenhower.error.title"
          error={tasksQuery.error}
          onRetry={() => {
            void tasksQuery.refetch();
          }}
        />
      );
    }

    const groups = groupByQuadrant(tasksQuery.data.items, today);
    if (groups.every((group) => group.tasks.length === 0)) {
      return (
        <ViewEmpty titleKey="views.eisenhower.empty.title" bodyKey="views.eisenhower.empty.body" />
      );
    }

    return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16, alignItems: "flex-start" }}>
        {groups.map((group) => (
          <Panel
            key={group.quadrant}
            style={{ flexBasis: isWeb ? "47%" : "100%", flexGrow: 1, minWidth: isWeb ? 300 : 0, gap: 10 }}
          >
            <View style={{ gap: 2 }}>
              <AppText style={{ fontSize: 15, fontWeight: "700", color: theme.colors.text.primary }}>
                {t(`views.eisenhower.quadrant.${group.quadrant}`)}
              </AppText>
              <AppText tone="muted" style={{ fontSize: 12 }}>
                {t("views.eisenhower.count", { count: group.tasks.length })}
              </AppText>
            </View>
            {group.tasks.map((task) => renderCard(task, group.quadrant))}
          </Panel>
        ))}
      </View>
    );
  }

  return (
    <Screen>
      <View style={{ flex: 1, width: "100%", maxWidth: 1100, alignSelf: "center", gap: 18 }}>
        <PageHeader
          title={t("views.eisenhower.title")}
          subtitle={t("views.eisenhower.hint")}
          right={isWeb ? (
            <ActionPill
              label={t("views.eisenhower.allProjects")}
              icon={ChevronDown}
              iconPosition="end"
              onPress={() => undefined}
            />
          ) : undefined}
        />
        {updateTask.isError ? (
          <AppText style={{ color: theme.colors.state.danger }}>
            {t("views.eisenhower.moveError")}
          </AppText>
        ) : null}
        {renderBody()}
      </View>
      <TaskDetailOverlay taskId={openTaskId} onClose={() => setOpenTaskId(null)} />
    </Screen>
  );
}
