import { KANBAN_STATUSES, type KanbanStatus, type ViewCard } from "@focus/contracts";
import { AppText, Screen, useFocusTheme } from "@focus/ui";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, ScrollView, View } from "react-native";
import { ArrowLeft, ArrowRight, Check, Clock, Plus } from "lucide-react-native";
import { PageHeader, Panel, PriorityTag, SoftTag, Tabs } from "../../../components/web/web-kit";
import { useIsMobileLayout } from "../../../components/layout/use-mobile-layout";
import { TaskDetailOverlay } from "../../tasks";
import { useProjects } from "../../projects/api/use-projects";
import { useTags } from "../../tags/api/use-tags";
import { formatDueDate } from "../../tasks/utils/format-due-date";
import { useKanban, useMoveCard } from "../api/use-views";
import { ViewEmpty, ViewError, ViewLoading } from "./ViewStates";

// RF-34 : trois colonnes fixes par projet. Le déplacement se fait par les
// flèches (le glisser-déposer est V1.1) ; il envoie statut + position au
// serveur, qui écrit le journal de synchronisation dans la même transaction.
export function KanbanScreen() {
  const theme = useFocusTheme();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const projectsQuery = useProjects();
  const tagsQuery = useTags();
  const [chosenProjectId, setChosenProjectId] = useState<string | null>(null);
  const [activeStatus, setActiveStatus] = useState<KanbanStatus>("TODO");
  const moveCard = useMoveCard();
  const isWeb = !useIsMobileLayout();
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);

  const projects = (projectsQuery.data ?? []).filter((project) => project.archivedAt === null);
  const projectId = chosenProjectId ?? projects[0]?.id ?? null;
  const kanbanQuery = useKanban(projectId);
  const data = kanbanQuery.status === "success" ? kanbanQuery.data : undefined;
  const tagById = new Map((tagsQuery.data ?? []).map((tag) => [tag.id, tag]));

  function openTask(card: ViewCard): void {
    setOpenTaskId(card.task.id);
  }

  function move(card: ViewCard, direction: -1 | 1): void {
    if (data === undefined) return;
    const index = KANBAN_STATUSES.indexOf(card.task.status as KanbanStatus);
    const target = KANBAN_STATUSES[index + direction];
    if (target === undefined) return;
    moveCard.mutate({
      projectId: data.projectId,
      taskId: card.task.id,
      status: target,
      version: card.task.version,
    });
  }

  function renderProjects() {
    if (projects.length === 0) return null;
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={{ flexDirection: "row", gap: theme.spacing.xs }}>
          {projects.map((project) => (
            <Pressable
              key={project.id}
              accessibilityRole="button"
              accessibilityState={{ selected: project.id === projectId }}
              accessibilityLabel={t("views.kanban.project", { name: project.name })}
              onPress={() => {
                setChosenProjectId(project.id);
                setOpenTaskId(null);
              }}
              style={{
                minHeight: 44,
                paddingHorizontal: theme.spacing.lg,
                justifyContent: "center",
                borderRadius: theme.radii.pill,
                borderWidth: theme.border.width,
                borderColor: project.id === projectId ? theme.colors.accent : "transparent",
                backgroundColor:
                  project.id === projectId ? theme.colors.accent : theme.colors.bg.surfaceAlt,
              }}
            >
              <AppText
                style={
                  project.id === projectId
                    ? { color: theme.colors.text.onAccent, fontWeight: "700" }
                    : undefined
                }
              >
                {project.name}
              </AppText>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    );
  }

  function renderMoveButtons(card: ViewCard, index: number) {
    const previous = KANBAN_STATUSES[index - 1];
    const next = KANBAN_STATUSES[index + 1];
    const buttonStyle = {
      minHeight: 32,
      minWidth: 32,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      borderRadius: 8,
      backgroundColor: theme.colors.bg.canvas,
    };
    return (
      <>
        {previous === undefined ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("views.kanban.moveTo", {
              title: card.task.title,
              status: t(`tasks.status.${previous}`),
            })}
            disabled={moveCard.isPending}
            onPress={() => move(card, -1)}
            style={buttonStyle}
          >
            <ArrowLeft size={14} color={theme.colors.text.muted} />
          </Pressable>
        )}
        {next === undefined ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("views.kanban.moveTo", {
              title: card.task.title,
              status: t(`tasks.status.${next}`),
            })}
            disabled={moveCard.isPending}
            onPress={() => move(card, 1)}
            style={buttonStyle}
          >
            <ArrowRight size={14} color={theme.colors.text.muted} />
          </Pressable>
        )}
      </>
    );
  }

  function renderCard(card: ViewCard) {
    const index = KANBAN_STATUSES.indexOf(card.task.status as KanbanStatus);
    const isDone = card.task.status === "DONE";
    const percent =
      card.task.status === "DONE"
        ? 100
        : card.task.status === "IN_PROGRESS"
          ? card.subtaskCount === 0
            ? 50
            : Math.round((card.subtaskDoneCount / card.subtaskCount) * 100)
          : card.subtaskCount === 0
            ? 0
            : Math.round((card.subtaskDoneCount / card.subtaskCount) * 50);
    const tags = card.task.tagIds
      .map((id) => tagById.get(id))
      .filter((tag): tag is NonNullable<typeof tag> => tag !== undefined);
    const dueLabel =
      card.task.dueDate === undefined ? null : formatDueDate(card.task.dueDate, i18n.language);
    const meta = [
      dueLabel,
      card.task.tagIds.length === 0
        ? null
        : t("views.kanban.tags", { count: card.task.tagIds.length }),
      card.subtaskCount === 0
        ? null
        : t("views.kanban.subtasks", {
            done: card.subtaskDoneCount,
            total: card.subtaskCount,
          }),
    ].filter((part): part is string => part !== null);
    const cardShadow =
      Platform.OS === "web"
        ? { boxShadow: theme.elevation.sm.boxShadow }
        : theme.elevation.sm.shadow;

    if (!isWeb) {
      return (
        <View
          key={card.task.id}
          style={{
            gap: 8,
            padding: 16,
            borderRadius: 18,
            backgroundColor: theme.colors.bg.surface,
            ...cardShadow,
          }}
        >
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {card.task.priority === "NONE" ? null : (
              <PriorityTag
                priority={card.task.priority}
                label={t(`tasks.priority.short.${card.task.priority}`)}
              />
            )}
            {card.projectName === null ? null : <SoftTag label={card.projectName} />}
            {tags.slice(0, 2).map((tag) => (
              <SoftTag key={tag.id} label={tag.name} />
            ))}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("views.kanban.open", { title: card.task.title })}
            onPress={() => openTask(card)}
            style={{ gap: 2 }}
          >
            <AppText style={{ fontSize: 15, fontWeight: "700" }}>{card.task.title}</AppText>
            {meta.length === 0 ? null : (
              <AppText tone="muted" style={{ fontSize: 12 }}>
                {meta.join(" · ")}
              </AppText>
            )}
          </Pressable>

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: theme.spacing.xs,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              {renderMoveButtons(card, index)}
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              {isDone ? (
                <Check size={13} color={theme.colors.state.success} strokeWidth={2.5} />
              ) : (
                <Clock size={13} color={theme.colors.text.link} />
              )}
              <AppText
                style={{
                  fontSize: 12,
                  fontWeight: "600",
                  color: isDone ? theme.colors.state.success : theme.colors.text.link,
                }}
              >
                {t("views.kanban.progressPercent", { percent })}
              </AppText>
            </View>
          </View>
        </View>
      );
    }

    return (
      <View
        key={card.task.id}
        style={{
          gap: theme.spacing.xs,
          padding: theme.spacing.md,
          borderRadius: theme.radii.md,
          borderWidth: theme.border.width,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.bg.surface,
          ...cardShadow,
        }}
      >
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {card.task.priority === "NONE" ? null : (
            <PriorityTag
              priority={card.task.priority}
              label={t(`tasks.priority.short.${card.task.priority}`)}
            />
          )}
          {tags.slice(0, 2).map((tag) => (
            <SoftTag key={tag.id} label={tag.name} />
          ))}
          {tags.length > 2 ? (
            <SoftTag label={t("views.kanban.tags", { count: tags.length })} tone="neutral" />
          ) : null}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("views.kanban.open", { title: card.task.title })}
          onPress={() => openTask(card)}
          style={{ gap: 2 }}
        >
          <AppText style={{ fontSize: 14, fontWeight: "700" }}>{card.task.title}</AppText>
          {meta.length === 0 ? null : (
            <AppText tone="muted" style={{ fontSize: 11.5 }}>
              {meta.join(" · ")}
            </AppText>
          )}
        </Pressable>

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: theme.spacing.xs,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            {dueLabel ? <Clock size={13} color={theme.colors.text.muted} /> : null}
            <AppText tone="muted" style={{ fontSize: 11.5 }}>
              {dueLabel ?? t("views.kanban.noDueDate")}
            </AppText>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            {isDone ? (
              <Check size={13} color={theme.colors.state.success} strokeWidth={2.5} />
            ) : (
              <Clock size={13} color={theme.colors.text.link} />
            )}
            <AppText
              style={{
                fontSize: 11.5,
                fontWeight: "600",
                color: isDone ? theme.colors.state.success : theme.colors.text.link,
              }}
            >
              {t("views.kanban.progressPercent", { percent })}
            </AppText>
          </View>
        </View>

        <View style={{ flexDirection: "row", gap: theme.spacing.xs }}>
          {renderMoveButtons(card, index)}
        </View>
      </View>
    );
  }

  function renderMobileBoard() {
    if (data === undefined) return null;
    const activeColumn = data.columns.find((column) => column.status === activeStatus);
    if (activeColumn === undefined) return null;
    return (
      <View style={{ gap: 12 }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "stretch",
            gap: 4,
            padding: 4,
            borderRadius: 12,
            backgroundColor: theme.colors.bg.surfaceAlt,
          }}
        >
          {data.columns.map((column) => {
            const active = column.status === activeStatus;
            const label = t(`views.kanban.statusTabs.${column.status}`);
            return (
              <Pressable
                key={column.status}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${label} (${column.count})`}
                onPress={() => setActiveStatus(column.status)}
                style={{
                  flex: 1,
                  minHeight: 38,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 5,
                  paddingHorizontal: 6,
                  borderRadius: 9,
                  backgroundColor: active ? theme.colors.bg.surface : "transparent",
                  ...(active ? theme.elevation.sm.shadow : {}),
                }}
              >
                <AppText
                  numberOfLines={1}
                  style={{
                    fontSize: 12.5,
                    fontWeight: active ? "700" : "500",
                    color: active ? theme.colors.text.primary : theme.colors.text.muted,
                  }}
                >
                  {label}
                </AppText>
                <AppText
                  style={{
                    fontSize: 12.5,
                    fontWeight: "600",
                    color: active ? theme.colors.text.primary : theme.colors.text.muted,
                  }}
                >
                  {column.count}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        {activeColumn.hasMore ? (
          <AppText tone="muted" style={{ fontSize: 11.5 }}>
            {t("views.truncated", {
              shown: activeColumn.tasks.length,
              total: activeColumn.count,
            })}
          </AppText>
        ) : null}

        {activeColumn.tasks.map(renderCard)}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("views.kanban.addToColumn", {
            status: t(`tasks.status.${activeColumn.status}`),
          })}
          onPress={() => router.push({ pathname: "/tasks", params: { projectId: data.projectId } })}
          style={{
            minHeight: 44,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
            borderRadius: 14,
            borderWidth: 1,
            borderStyle: "dashed",
            borderColor: theme.colors.border,
          }}
        >
          <Plus size={14} color={theme.colors.text.muted} />
          <AppText tone="muted" style={{ fontSize: 12.5, fontWeight: "600" }}>
            {t("views.kanban.addTask")}
          </AppText>
        </Pressable>
      </View>
    );
  }

  function renderBody() {
    if (projectsQuery.status === "pending") {
      return <ViewLoading messageKey="views.kanban.loading" />;
    }
    if (projectsQuery.status === "error") {
      return (
        <ViewError
          titleKey="views.kanban.error.title"
          error={projectsQuery.error}
          onRetry={() => {
            void projectsQuery.refetch();
          }}
        />
      );
    }
    if (projects.length === 0) {
      return (
        <ViewEmpty
          titleKey="views.kanban.emptyProject.title"
          bodyKey="views.kanban.emptyProject.body"
        />
      );
    }
    if (kanbanQuery.status === "pending") {
      return <ViewLoading messageKey="views.kanban.loading" />;
    }
    if (kanbanQuery.status === "error") {
      return (
        <ViewError
          titleKey="views.kanban.error.title"
          error={kanbanQuery.error}
          onRetry={() => {
            void kanbanQuery.refetch();
          }}
        />
      );
    }
    if (data === undefined) {
      return null;
    }
    if (data.columns.every((column) => column.count === 0)) {
      return <ViewEmpty titleKey="views.kanban.empty.title" bodyKey="views.kanban.empty.body" />;
    }

    if (!isWeb) {
      return renderMobileBoard();
    }

    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={{ flexDirection: "row", gap: 14, alignItems: "flex-start" }}>
          {data.columns.map((column) => (
            <View
              key={column.status}
              style={{
                width: 320,
                gap: 10,
                padding: 14,
                borderRadius: 18,
                borderWidth: theme.border.width,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.bg.surfaceAlt,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  paddingHorizontal: 2,
                  paddingBottom: 8,
                  borderBottomWidth: theme.border.width,
                  borderBottomColor: theme.colors.border,
                }}
              >
                <AppText style={{ fontSize: 13.5, fontWeight: "700" }}>
                  {t(`tasks.status.${column.status}`)}
                </AppText>
                <View
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 2,
                    borderRadius: 999,
                    backgroundColor: theme.colors.bg.canvas,
                  }}
                >
                  <AppText tone="muted" style={{ fontSize: 11, fontWeight: "600" }}>
                    {column.count}
                  </AppText>
                </View>
              </View>
              {column.hasMore ? (
                <AppText tone="muted" style={{ fontSize: 11.5 }}>
                  {t("views.truncated", {
                    shown: column.tasks.length,
                    total: column.count,
                  })}
                </AppText>
              ) : null}
              {column.tasks.map(renderCard)}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("views.kanban.addToColumn", {
                  status: t(`tasks.status.${column.status}`),
                })}
                onPress={() => router.push({ pathname: "/tasks", params: { projectId: data.projectId } })}
                style={{
                  paddingVertical: 8,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                }}
              >
                <Plus size={14} color={theme.colors.text.muted} />
                <AppText tone="muted" style={{ fontSize: 12.5, fontWeight: "600" }}>
                  {t("views.kanban.addTask")}
                </AppText>
              </Pressable>
            </View>
          ))}
        </View>
      </ScrollView>
    );
  }

  return (
    <Screen>
      <View style={{ flex: 1, width: "100%", maxWidth: 1100, alignSelf: "center", gap: 16 }}>
        <PageHeader
          title={t("views.kanban.title")}
          subtitle={isWeb ? t("views.kanban.subtitle") : t("views.kanban.mobileSubtitle")}
        />
        <Tabs
          items={[
            { key: "list", label: t("web.tabs.list"), active: false, onPress: () => router.push("/tasks") },
            { key: "board", label: t("web.tabs.board"), active: true, onPress: () => undefined },
            { key: "calendar", label: t("web.tabs.calendar"), active: false, onPress: () => router.push("/views/calendar") },
          ]}
        />
        {isWeb ? (
          <Panel padded={false} style={{ padding: 14 }}>
            {renderProjects()}
          </Panel>
        ) : (
          renderProjects()
        )}
        {moveCard.isError ? (
          <AppText style={{ color: theme.colors.state.danger }}>
            {t("views.kanban.moveError")}
          </AppText>
        ) : null}
        {renderBody()}
      </View>
      <TaskDetailOverlay taskId={openTaskId} onClose={() => setOpenTaskId(null)} />
    </Screen>
  );
}
