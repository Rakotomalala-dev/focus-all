import type { Task } from "@focus/contracts";
import { AppText, Card, Screen, useFocusTheme } from "@focus/ui";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { formatDueDate, useTasks, useUpdateTask } from "../../tasks";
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
  const router = useRouter();
  const tasksQuery = useTasks({ limit: 100, sort: "MANUAL" });
  const updateTask = useUpdateTask();
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingMove | null>(null);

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

  function renderCard(task: Task, quadrant: EisenhowerQuadrant) {
    const isSelected = selectedTaskId === task.id;
    const isPending = pending !== null && pending.task.id === task.id;
    const pendingPatch = pending === null ? null : patchForQuadrant(pending.quadrant, today);

    return (
      <View
        key={task.id}
        style={{
          gap: theme.spacing.xs,
          padding: theme.spacing.md,
          borderRadius: theme.radii.md,
          borderWidth: theme.border.width,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.bg.surface,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("views.eisenhower.open", { title: task.title })}
          onPress={() => router.push({ pathname: "/tasks/[id]", params: { id: task.id } })}
          style={{ minHeight: 44, justifyContent: "center", gap: 2 }}
        >
          <AppText>{task.title}</AppText>
          <AppText tone="muted">
            {[
              t(`tasks.priority.${task.priority}`),
              task.dueDate === undefined
                ? t("views.eisenhower.noDue")
                : formatDueDate(task.dueDate, i18n.language),
            ].join(" · ")}
          </AppText>
        </Pressable>

        {isSelected ? (
          <View style={{ gap: theme.spacing.xs }}>
            {isPending && pendingPatch !== null ? (
              <View style={{ gap: theme.spacing.xs }}>
                <AppText tone="muted">
                  {t("views.eisenhower.confirmBody", {
                    priority: t(`tasks.priority.${pendingPatch.priority}`),
                    due:
                      pendingPatch.dueDate === null
                        ? t("views.eisenhower.noDue")
                        : pendingPatch.dueDate,
                  })}
                </AppText>
                <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("views.eisenhower.confirm")}
                    disabled={updateTask.isPending}
                    onPress={confirmMove}
                    style={{
                      minHeight: 44,
                      paddingHorizontal: theme.spacing.lg,
                      justifyContent: "center",
                      borderRadius: theme.radii.pill,
                      backgroundColor: theme.colors.accent,
                      opacity: updateTask.isPending ? 0.6 : 1,
                    }}
                  >
                    <AppText style={{ color: theme.colors.text.onAccent, fontWeight: "700" }}>
                      {t("views.eisenhower.confirm")}
                    </AppText>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("views.eisenhower.cancel")}
                    onPress={() => {
                      setPending(null);
                      setSelectedTaskId(null);
                    }}
                    style={{
                      minHeight: 44,
                      paddingHorizontal: theme.spacing.lg,
                      justifyContent: "center",
                      borderRadius: theme.radii.pill,
                      borderWidth: theme.border.width,
                      borderColor: theme.colors.border,
                    }}
                  >
                    <AppText style={{ fontWeight: "600" }}>{t("views.eisenhower.cancel")}</AppText>
                  </Pressable>
                </View>
              </View>
            ) : (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.xs }}>
                {EISENHOWER_QUADRANTS.filter((option) => option !== quadrant).map((option) => (
                  <Pressable
                    key={option}
                    accessibilityRole="button"
                    accessibilityLabel={t("views.eisenhower.target", {
                      quadrant: t(`views.eisenhower.quadrant.${option}`),
                    })}
                    onPress={() => setPending({ task, quadrant: option })}
                    style={{
                      minHeight: 44,
                      paddingHorizontal: theme.spacing.md,
                      justifyContent: "center",
                      borderRadius: theme.radii.pill,
                      borderWidth: theme.border.width,
                      borderColor: theme.colors.border,
                    }}
                  >
                    <AppText tone="muted">
                      {t(`views.eisenhower.quadrant.${option}`)}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("views.eisenhower.move", { title: task.title })}
            onPress={() => {
              setSelectedTaskId(task.id);
              setPending(null);
            }}
            style={{
              minHeight: 44,
              alignSelf: "flex-start",
              paddingHorizontal: theme.spacing.lg,
              justifyContent: "center",
              borderRadius: theme.radii.pill,
              borderWidth: theme.border.width,
              borderColor: theme.colors.border,
            }}
          >
            <AppText style={{ fontWeight: "600" }}>{t("views.eisenhower.moveShort")}</AppText>
          </Pressable>
        )}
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
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.md }}>
        {groups.map((group) => (
          <View
            key={group.quadrant}
            style={{
              flexGrow: 1,
              flexBasis: 280,
              gap: theme.spacing.sm,
              padding: theme.spacing.md,
              borderRadius: theme.radii.lg,
              borderWidth: theme.border.width,
              borderColor: theme.colors.border,
              backgroundColor: theme.colors.bg.surfaceAlt,
            }}
          >
            <View
              style={{
                gap: theme.spacing.xs,
                paddingBottom: theme.spacing.xs,
                borderBottomWidth: theme.border.width,
                borderBottomColor: theme.colors.border,
              }}
            >
              <AppText tone="title">{t(`views.eisenhower.quadrant.${group.quadrant}`)}</AppText>
              <AppText tone="muted">
                {t("views.eisenhower.count", { count: group.tasks.length })}
              </AppText>
            </View>
            {group.tasks.map((task) => renderCard(task, group.quadrant))}
          </View>
        ))}
      </View>
    );
  }

  return (
    <Screen>
      <View style={{ flex: 1, gap: theme.spacing.md }}>
        <View style={{ gap: theme.spacing.xs }}>
          <AppText tone="display">{t("views.eisenhower.title")}</AppText>
          <AppText tone="muted">{t("views.eisenhower.hint")}</AppText>
        </View>
        {updateTask.isError ? (
          <Card style={{ gap: theme.spacing.xs }}>
            <AppText style={{ color: theme.colors.state.danger }}>
              {t("views.eisenhower.moveError")}
            </AppText>
          </Card>
        ) : null}
        {renderBody()}
      </View>
    </Screen>
  );
}
