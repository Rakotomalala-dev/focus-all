import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  type DueFilter,
  type SavedViewFilters,
  type Task,
  type TaskBulk,
  type TaskListQuery,
  type TaskPriority,
  type TaskSort,
  type TaskStatus,
} from "@focus/contracts";
import { AppText, Card, Screen, useFocusTheme } from "@focus/ui";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  RefreshCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react-native";
import { DashboardCard, DashboardStat } from "../../../components/web/DashboardCard";
import { appErrorMessageKey } from "../../../data/http/app-error";
import { useSession } from "../../auth/api/use-auth";
import { useProjects } from "../../projects/api/use-projects";
import { useEnsureTags, useTags } from "../../tags/api/use-tags";
import {
  useBulkTasks,
  useCreateTask,
  useEmptyInbox,
  useReorderTasks,
  useSetTaskStatus,
  useTasks,
} from "../api/use-tasks";
import { parseQuickTask } from "../utils/parse-quick-task";
import { DraggableTaskRow } from "./DraggableTaskRow";
import { TaskCard } from "./TaskCard";
import { TaskComposer } from "./TaskComposer";
import { useKeyboardShortcuts } from "../../shortcuts";
import { SavedViewsSection } from "../../views/components/SavedViewsSection";
import { moveItem } from "../utils/reorder";
import { nextSelectionIndex } from "../utils/selection";

const SORTS: readonly TaskSort[] = ["MANUAL", "DUE_DATE", "PRIORITY", "CREATED_AT", "TITLE"];
const DUE_FILTERS: readonly DueFilter[] = ["OVERDUE", "TODAY", "NEXT_7_DAYS", "NONE"];

type FilterState = {
  readonly q: string;
  readonly status?: TaskStatus | undefined;
  readonly priority?: TaskPriority | undefined;
  readonly due?: DueFilter | undefined;
  // RF-35 : plusieurs tags se combinent en ET, comme le filtre serveur.
  // Tableau mutable : `TaskListQuery.tagIds` est un `string[]`.
  readonly tagIds: string[];
  readonly projectId?: string | undefined;
  readonly inbox?: boolean | undefined;
};

export function TasksScreen() {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const { user } = useSession();
  const isWeb = Platform.OS === "web";
  const projectsQuery = useProjects();
  const tagsQuery = useTags();
  const ensureTags = useEnsureTags();
  const [filters, setFilters] = useState<FilterState>({ q: "", tagIds: [] });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sort, setSort] = useState<TaskSort>("MANUAL");
  const [includeCompleted, setIncludeCompleted] = useState(false);
  const [composerText, setComposerText] = useState("");
  const [reorderMode, setReorderMode] = useState(false);
  const [inboxProjectId, setInboxProjectId] = useState<string | null>(null);
  // RF-36 : la sélection au clavier vit dans l'écran. `j`/`k` la déplacent,
  // `x` et Entrée agissent dessus, Échap la retire sans toucher aux filtres.
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // RF-30 : sélection multiple pour les actions groupées.
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<readonly string[]>([]);
  const bulk = useBulkTasks();
  const searchRef = useRef<TextInput>(null);
  const composerRef = useRef<TextInput>(null);

  const query = useMemo<TaskListQuery>(
    () => ({
      limit: 100,
      sort,
      includeCompleted,
      ...(filters.q.trim().length === 0 ? {} : { q: filters.q.trim() }),
      ...(filters.status === undefined ? {} : { status: filters.status }),
      ...(filters.priority === undefined ? {} : { priority: filters.priority }),
      ...(filters.due === undefined ? {} : { due: filters.due }),
      ...(filters.tagIds.length === 0 ? {} : { tagIds: filters.tagIds }),
      ...(filters.projectId === undefined ? {} : { projectId: filters.projectId }),
      ...(filters.inbox === undefined ? {} : { inbox: filters.inbox }),
    }),
    [filters, includeCompleted, sort],
  );

  // RF-14 : la vue sauvegardée reprend exactement les filtres de la liste.
  const savedFilters = useMemo<SavedViewFilters>(
    () => ({
      sort,
      includeCompleted,
      ...(filters.q.trim().length === 0 ? {} : { q: filters.q.trim() }),
      ...(filters.status === undefined ? {} : { status: filters.status }),
      ...(filters.priority === undefined ? {} : { priority: filters.priority }),
      ...(filters.due === undefined ? {} : { due: filters.due }),
      ...(filters.tagIds.length === 0 ? {} : { tagIds: [...filters.tagIds] }),
      ...(filters.projectId === undefined ? {} : { projectId: filters.projectId }),
      ...(filters.inbox === undefined ? {} : { inbox: filters.inbox }),
    }),
    [filters, includeCompleted, sort],
  );

  const tasksQuery = useTasks(query);
  const createTask = useCreateTask();
  const setStatus = useSetTaskStatus();
  const reorder = useReorderTasks();
  const emptyInbox = useEmptyInbox();

  const listItems = tasksQuery.data?.items ?? [];
  const selectedIndex =
    selectedId === null ? -1 : listItems.findIndex((item) => item.id === selectedId);

  function toggleTaskStatus(task: Task): void {
    setStatus.mutate({ task, status: task.status === "DONE" ? "TODO" : "DONE" });
  }

  useKeyboardShortcuts((command) => {
    switch (command.kind) {
      case "move": {
        const index = nextSelectionIndex(listItems.length, selectedIndex, command.delta);
        const next = listItems[index];
        setSelectedId(next === undefined ? null : next.id);
        return;
      }
      case "open": {
        const target = listItems[selectedIndex];
        if (target === undefined) {
          return;
        }
        router.push({ pathname: "/tasks/[id]", params: { id: target.id } });
        return;
      }
      case "complete": {
        const target = listItems[selectedIndex];
        if (target !== undefined) {
          toggleTaskStatus(target);
        }
        return;
      }
      case "create":
        composerRef.current?.focus();
        return;
      case "search":
        searchRef.current?.focus();
        return;
      case "close":
        setSelectedId(null);
        searchRef.current?.blur();
        composerRef.current?.blur();
        return;
      default:
        return;
    }
  });

  // Une tâche terminée ou filtrée sort de la liste : la sélection la suit.
  useEffect(() => {
    if (selectedId === null || tasksQuery.data === undefined) {
      return;
    }

    if (tasksQuery.data.items.some((item) => item.id === selectedId)) {
      return;
    }

    setSelectedId(null);
  }, [selectedId, tasksQuery.data]);

  const parsingEnabled = user?.quickAddParsingEnabled ?? true;
  const quick = useMemo(
    () =>
      parsingEnabled && composerText.trim().length > 0
        ? parseQuickTask(composerText, { now: new Date() })
        : null,
    [composerText, parsingEnabled],
  );

  const preview = useMemo(() => {
    if (quick === null) return [];
    return [
      ...(quick.dueDate === undefined
        ? []
        : [
            t("tasks.quick.due", {
              date:
                quick.dueTime === undefined ? quick.dueDate : `${quick.dueDate} ${quick.dueTime}`,
            }),
          ]),
      ...(quick.priority === "NONE"
        ? []
        : [t("tasks.quick.priority", { priority: t(`tasks.priority.${quick.priority}`) })]),
      ...quick.tagNames.map((name) => t("tasks.quick.tag", { name })),
      ...(quick.projectName === undefined
        ? []
        : [t("tasks.quick.project", { name: quick.projectName })]),
      ...(quick.recurrenceRule === undefined ? [] : [t("tasks.quick.recurrence")]),
    ];
  }, [quick, t]);

  async function handleCreate(input: string): Promise<void> {
    const parsed = parsingEnabled
      ? parseQuickTask(input, { now: new Date() })
      : { title: input.trim(), priority: "NONE" as const, tagNames: [] };

    const project = projectsQuery.data?.find(
      (item) => item.name.toLocaleLowerCase("fr") === parsed.projectName?.toLocaleLowerCase("fr"),
    );
    const title =
      parsed.projectName !== undefined && project === undefined
        ? `${parsed.title} @${parsed.projectName}`.trim()
        : parsed.title;

    // Les tags `#nom` sont créés à la volée : la saisie rapide ne bloque jamais
    // sur un formulaire de tag.
    const ensured =
      parsed.tagNames.length === 0 ? [] : await ensureTags.mutateAsync(parsed.tagNames);
    await createTask.mutateAsync({
      title: title.length === 0 ? input.trim() : title,
      priority: parsed.priority,
      tagIds: ensured.map((tag) => tag.id),
      ...(parsed.dueDate === undefined ? {} : { dueDate: parsed.dueDate }),
      ...("dueTime" in parsed && parsed.dueTime !== undefined ? { dueTime: parsed.dueTime } : {}),
      ...(parsed.recurrenceRule === undefined ? {} : { recurrenceRule: parsed.recurrenceRule }),
      ...(project === undefined ? {} : { projectId: project.id }),
    });
    setComposerText("");
  }

  function toggleSelection(task: Task): void {
    setSelectedIds((current) =>
      current.includes(task.id)
        ? current.filter((id) => id !== task.id)
        : [...current, task.id],
    );
  }

  // RF-30 : une seule requête par action ; la sélection est vidée au succès.
  function runBulk(command: TaskBulk): void {
    if (command.ids.length === 0) {
      return;
    }
    bulk.mutate(command, {
      onSuccess: () => {
        setSelectedIds([]);
        setSelectionMode(false);
      },
    });
  }

  function moveTo(from: number, to: number): void {
    const items = tasksQuery.data?.items ?? [];
    const ids = moveItem(items, from, to).map((item) => item.id);
    if (ids.length !== items.length) return;
    reorder.mutate(ids);
  }

  function move(task: Task, direction: -1 | 1): void {
    const items = tasksQuery.data?.items ?? [];
    const index = items.findIndex((item) => item.id === task.id);
    moveTo(index, index + direction);
  }

  function clearFilters(): void {
    setFilters({ q: "", tagIds: [] });
    setIncludeCompleted(false);
    setSort("MANUAL");
  }

  // RF-14 : appliquer une vue remplace les filtres, jamais les résultats.
  function applySavedView(next: SavedViewFilters): void {
    setFilters({
      q: next.q ?? "",
      tagIds: next.tagIds === undefined ? [] : [...next.tagIds],
      ...(next.status === undefined ? {} : { status: next.status }),
      ...(next.priority === undefined ? {} : { priority: next.priority }),
      ...(next.due === undefined ? {} : { due: next.due }),
      ...(next.projectId === undefined ? {} : { projectId: next.projectId }),
      ...(next.inbox === undefined ? {} : { inbox: next.inbox }),
    });
    setSort(next.sort ?? "MANUAL");
    setIncludeCompleted(next.includeCompleted ?? false);
  }

  function renderBody() {
    if (tasksQuery.status === "pending") {
      return (
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: theme.spacing.sm }}
        >
          <ActivityIndicator color={theme.colors.accent} />
          <AppText tone="muted">{t("tasks.loading")}</AppText>
        </View>
      );
    }

    if (tasksQuery.status === "error") {
      return (
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: theme.spacing.sm }}
        >
          <AppText tone="title">{t("tasks.error.title")}</AppText>
          <AppText tone="muted" style={{ textAlign: "center" }}>
            {t(appErrorMessageKey(tasksQuery.error))}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("tasks.error.retry")}
            onPress={() => void tasksQuery.refetch()}
            style={{ minHeight: 44, paddingHorizontal: theme.spacing.lg, justifyContent: "center" }}
          >
            <AppText>{t("tasks.error.retry")}</AppText>
          </Pressable>
        </View>
      );
    }

    const { items } = tasksQuery.data;
    if (items.length === 0) {
      return (
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: theme.spacing.xs }}
        >
          <AppText tone="title">{t("tasks.empty.title")}</AppText>
          <AppText tone="muted" style={{ textAlign: "center" }}>
            {t("tasks.empty.body")}
          </AppText>
        </View>
      );
    }

    return (
      <Card padded={false} style={{ overflow: "hidden", marginBottom: theme.spacing.xl }}>
        <View style={{ paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.xs }}>
          {items.map((item, index) => (
            <View
              key={item.id}
              style={[
                index === 0
                  ? null
                  : {
                      borderTopWidth: theme.border.width,
                      borderTopColor: theme.colors.border,
                    },
                item.id === selectedId
                  ? {
                      borderRadius: theme.radii.md,
                      borderWidth: theme.border.width,
                      borderColor: theme.colors.accent,
                      backgroundColor: theme.colors.bg.surfaceAlt,
                    }
                  : null,
              ]}
            >
              <DraggableTaskRow
                enabled={reorderMode}
                index={index}
                count={items.length}
                label={t("tasks.reorder.drag", { title: item.title })}
                onMove={moveTo}
              >
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <View style={{ flex: 1 }}>
                    <TaskCard
                      task={item}
                      onToggle={toggleTaskStatus}
                      onOpen={(task) => {
                        router.push({ pathname: "/tasks/[id]", params: { id: task.id } });
                      }}
                      onLongPress={() => setReorderMode(true)}
                      isPending={setStatus.isPending}
                      isSelected={selectedIds.includes(item.id)}
                      onSelect={selectionMode ? toggleSelection : undefined}
                    />
                  </View>
                  {reorderMode ? (
                    <View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t("tasks.reorder.up", { title: item.title })}
                        onPress={() => move(item, -1)}
                        style={{
                          minHeight: 44,
                          minWidth: 44,
                          justifyContent: "center",
                          alignItems: "center",
                        }}
                      >
                        {isWeb ? (
                          <ArrowUp size={16} color={theme.colors.text.muted} />
                        ) : (
                          <AppText>↑</AppText>
                        )}
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t("tasks.reorder.down", { title: item.title })}
                        onPress={() => move(item, 1)}
                        style={{
                          minHeight: 44,
                          minWidth: 44,
                          justifyContent: "center",
                          alignItems: "center",
                        }}
                      >
                        {isWeb ? (
                          <ArrowDown size={16} color={theme.colors.text.muted} />
                        ) : (
                          <AppText>↓</AppText>
                        )}
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              </DraggableTaskRow>
            </View>
          ))}
        </View>
      </Card>
    );
  }

  const projects = projectsQuery.status === "success" ? projectsQuery.data : [];
  const tags = tagsQuery.status === "success" ? tagsQuery.data : [];
  const visibleTasks = tasksQuery.status === "success" ? tasksQuery.data.items : [];
  const doneCount = visibleTasks.filter((task) => task.status === "DONE").length;
  const highPriorityCount = visibleTasks.filter(
    (task) => task.priority === "HIGH" || task.priority === "URGENT",
  ).length;
  const activeProjectCount = projects.filter((project) => project.archivedAt === null).length;

  return (
    <Screen
      style={{ flex: 1 }}
    >
      <View style={{ flex: 1, gap: theme.spacing.md }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-start",
            flexWrap: "wrap",
            gap: theme.spacing.sm,
          }}
        >
          <View style={{ flex: 1, minWidth: 180, gap: theme.spacing.xs }}>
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
              {t("tasks.title")}
            </AppText>
            <AppText tone="muted">
              {t("tasks.count", { count: tasksQuery.data?.items.length ?? 0 })}
            </AppText>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              selectionMode ? t("tasks.selection.stop") : t("tasks.selection.start")
            }
            onPress={() => {
              setSelectionMode((value) => !value);
              setSelectedIds([]);
            }}
            style={{
              minHeight: 44,
              paddingHorizontal: theme.spacing.md,
              justifyContent: "center",
              borderRadius: theme.radii.pill,
              borderWidth: theme.border.width,
              borderColor: selectionMode ? theme.colors.accent : theme.colors.border,
              backgroundColor: selectionMode
                ? theme.colors.bg.surface
                : theme.colors.bg.surfaceAlt,
            }}
          >
            <AppText tone="muted" style={{ fontSize: 13 }}>
              {selectionMode ? t("tasks.selection.stop") : t("tasks.selection.start")}
            </AppText>
          </Pressable>
        </View>

        {isWeb ? null : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={{ flexDirection: "row", gap: theme.spacing.xs }}>
              <HeaderButton
                label={t("views.nav.today")}
                onPress={() => router.push("/views/today")}
              />
              <HeaderButton
                label={t("views.nav.upcoming")}
                onPress={() => router.push("/views/upcoming")}
              />
              <HeaderButton
                label={t("views.nav.calendar")}
                onPress={() => router.push("/views/calendar")}
              />
              <HeaderButton
                label={t("views.nav.kanban")}
                onPress={() => router.push("/views/kanban")}
              />
            </View>
          </ScrollView>
        )}
        {isWeb ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.md }}>
            <DashboardCard style={{ flex: 1, minWidth: 180 }}>
              <DashboardStat label={t("web.stats.visible")} value={visibleTasks.length} />
            </DashboardCard>
            <DashboardCard style={{ flex: 1, minWidth: 180 }}>
              <DashboardStat label={t("web.stats.done")} value={doneCount} />
            </DashboardCard>
            <DashboardCard style={{ flex: 1, minWidth: 180 }}>
              <DashboardStat label={t("web.stats.high")} value={highPriorityCount} />
            </DashboardCard>
            <DashboardCard style={{ flex: 1, minWidth: 180 }}>
              <DashboardStat label={t("web.stats.projects")} value={activeProjectCount} />
            </DashboardCard>
          </View>
        ) : null}
        {/* Création : une zone dédiée, séparée de la recherche et des filtres. */}
        <DashboardCard style={{ gap: theme.spacing.sm }}>
          <TaskComposer
            inputRef={composerRef}
            onCreate={handleCreate}
            isSubmitting={createTask.isPending}
            onTextChange={setComposerText}
            preview={preview}
          />

          {createTask.isError ? (
            <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
              {t(appErrorMessageKey(createTask.error))}
            </AppText>
          ) : null}
        </DashboardCard>

        {/* Recherche et accès aux filtres réunis sur une seule ligne. */}
        <View style={{ gap: theme.spacing.sm }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
            <View
              style={{
                flex: 1,
                minWidth: 0,
                minHeight: 48,
                flexDirection: "row",
                alignItems: "center",
                gap: theme.spacing.sm,
                paddingHorizontal: theme.spacing.lg,
                borderRadius: theme.radii.pill,
                borderColor: theme.colors.border,
                  borderWidth : 1,
                backgroundColor: theme.colors.bg.surfaceAlt,
              }}
            >
              <Search size={18} color={theme.colors.text.muted} />
              <TextInput
                ref={searchRef}
                accessibilityLabel={t("tasks.filters.search")}
                placeholder={t("tasks.filters.search")}
                placeholderTextColor={theme.colors.text.muted}
                value={filters.q}
                onChangeText={(q) => setFilters((current) => ({ ...current, q }))}
                returnKeyType="search"
                style={{
                  flex: 1,
                  minWidth: 0,
                  minHeight: 44,
                  paddingVertical: 0,
                  color: theme.colors.text.primary,
                  outline :"none"
                }}
              />
              {filters.q.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Effacer la recherche"
                  onPress={() => setFilters((current) => ({ ...current, q: "" }))}
                  hitSlop={8}
                >
                  <X size={17} color={theme.colors.text.muted} />
                </Pressable>
              ) : null}
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Afficher les filtres"
              accessibilityState={{ expanded: filtersOpen }}
              onPress={() => setFiltersOpen((value) => !value)}
              style={{
                minHeight: 48,
                minWidth: 85,
                paddingHorizontal: theme.spacing.md,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: theme.spacing.xs,
                borderRadius: theme.radii.pill,
                borderWidth: theme.border.width,
                backgroundColor: filtersOpen ? theme.colors.bg.surface : theme.colors.bg.surfaceAlt,
                borderColor: filtersOpen ? theme.colors.accent : theme.colors.border,
              }}
            >
              {isWeb ? <SlidersHorizontal size={18} color={theme.colors.text.primary} /> : null}
              {isWeb ? <AppText>Filtres</AppText> : null}
              {isWeb ? null : <AppText>Filtres</AppText>}
              {(() => {
                const count =
                  Number(filters.status !== undefined) +
                  Number(filters.priority !== undefined) +
                  Number(filters.due !== undefined) +
                  Number(filters.projectId !== undefined) +
                  Number(filters.inbox === true) +
                  filters.tagIds.length +
                  Number(includeCompleted);
                return count > 0 ? (
                  <View
                    style={{
                      minWidth: 21,
                      height: 21,
                      paddingHorizontal: theme.spacing.xs,
                      borderRadius: 11,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: theme.colors.accent,
                    }}
                  >
                    <AppText style={{ color: theme.colors.text.onAccent }}>{count}</AppText>
                  </View>
                ) : null;
              })()}

              {isWeb ? (
                filtersOpen ? (
                  <ChevronUp size={16} color={theme.colors.text.muted} />
                ) : (
                  <ChevronDown size={16} color={theme.colors.text.muted} />
                )
              ) : null}
            </Pressable>
          </View>

          {filtersOpen ? (
            <DashboardCard style={{ gap: theme.spacing.md }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <View style={{ gap: 2 }}>
                  <AppText tone="title">Filtres des tâches</AppText>
                  <AppText tone="muted">Combinez plusieurs critères pour affiner la liste.</AppText>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("tasks.filters.clear")}
                  onPress={clearFilters}
                  style={{
                    minHeight: 40,
                    justifyContent: "center",
                    paddingHorizontal: theme.spacing.xs,
                  }}
                >
                  {isWeb ? <AppText tone="muted">{t("tasks.filters.clear")}</AppText> : <RefreshCcw color={theme.colors.text.purple} size={20} />}
                  
                </Pressable>
              </View>

              <SavedViewsSection filters={savedFilters} onApply={applySavedView} />

              <View style={{ gap: theme.spacing.xs }}>
                <AppText tone="muted">Statut</AppText>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={{ flexDirection: "row", gap: theme.spacing.xs }}>
                    <Chip
                      label={t("tasks.filters.all")}
                      selected={filters.status === undefined}
                      onPress={() =>
                        setFilters(({ status: _status, ...current }) => current as FilterState)
                      }
                    />
                    {TASK_STATUSES.map((status) => (
                      <Chip
                        key={status}
                        label={t(`tasks.status.${status}`)}
                        selected={filters.status === status}
                        onPress={() => setFilters((current) => ({ ...current, status }))}
                      />
                    ))}
                  </View>
                </ScrollView>
              </View>

              <View style={{ gap: theme.spacing.xs }}>
                <AppText tone="muted">Priorité</AppText>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={{ flexDirection: "row", gap: theme.spacing.xs }}>
                    {TASK_PRIORITIES.filter((priority) => priority !== "NONE").map((priority) => (
                      <Chip
                        key={priority}
                        label={t(`tasks.priority.${priority}`)}
                        selected={filters.priority === priority}
                        onPress={() =>
                          setFilters((current) => ({
                            ...current,
                            ...(current.priority === priority
                              ? { priority: undefined }
                              : { priority }),
                          }))
                        }
                      />
                    ))}
                  </View>
                </ScrollView>
              </View>

              <View style={{ gap: theme.spacing.xs }}>
                <AppText tone="muted">Échéance</AppText>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={{ flexDirection: "row", gap: theme.spacing.xs }}>
                    {DUE_FILTERS.map((due) => (
                      <Chip
                        key={due}
                        label={t(`tasks.filters.due.${due}`)}
                        selected={filters.due === due}
                        onPress={() =>
                          setFilters((current) => ({
                            ...current,
                            ...(current.due === due ? { due: undefined } : { due }),
                          }))
                        }
                      />
                    ))}
                  </View>
                </ScrollView>
              </View>

              <View style={{ gap: theme.spacing.xs }}>
                <AppText tone="muted">Projet</AppText>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={{ flexDirection: "row", gap: theme.spacing.xs }}>
                    {projects.map((project) => (
                      <Chip
                        key={project.id}
                        label={project.name}
                        selected={filters.projectId === project.id}
                        onPress={() =>
                          setFilters((current) => ({
                            ...current,
                            inbox: undefined,
                            ...(current.projectId === project.id
                              ? { projectId: undefined }
                              : { projectId: project.id }),
                          }))
                        }
                      />
                    ))}
                    <Chip
                      label={t("tasks.filters.inbox")}
                      selected={filters.inbox === true}
                      onPress={() =>
                        setFilters((current) => ({
                          ...current,
                          projectId: undefined,
                          inbox: current.inbox === true ? undefined : true,
                        }))
                      }
                    />
                  </View>
                </ScrollView>
              </View>

              {tags.length > 0 ? (
                <View style={{ gap: theme.spacing.xs }}>
                  <AppText tone="muted">Étiquettes</AppText>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View style={{ flexDirection: "row", gap: theme.spacing.xs }}>
                      {tags.map((tag) => (
                        <Chip
                          key={tag.id}
                          label={`#${tag.name}`}
                          selected={filters.tagIds.includes(tag.id)}
                          onPress={() =>
                            setFilters((current) => ({
                              ...current,
                              tagIds: current.tagIds.includes(tag.id)
                                ? current.tagIds.filter((id) => id !== tag.id)
                                : [...current.tagIds, tag.id],
                            }))
                          }
                        />
                      ))}
                    </View>
                  </ScrollView>
                </View>
              ) : null}

              <View style={{ gap: theme.spacing.xs }}>
                <AppText tone="muted">Affichage</AppText>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={{ flexDirection: "row", gap: theme.spacing.xs }}>
                    <Chip
                      label={t("tasks.filters.includeCompleted")}
                      selected={includeCompleted}
                      onPress={() => setIncludeCompleted((value) => !value)}
                    />
                    {SORTS.map((value) => (
                      <Chip
                        key={value}
                        label={t(`tasks.sort.${value}`)}
                        selected={sort === value}
                        onPress={() => setSort(value)}
                      />
                    ))}
                    <Chip
                      label={t("tasks.reorder.toggle")}
                      selected={reorderMode}
                      onPress={() => setReorderMode((value) => !value)}
                    />
                  </View>
                </ScrollView>
              </View>

              {filters.inbox === true && projects.length > 0 ? (
                <View style={{ gap: theme.spacing.xs }}>
                  <AppText tone="muted">{t("tasks.inbox.emptyHint")}</AppText>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View style={{ flexDirection: "row", gap: theme.spacing.xs }}>
                      {projects.map((project) => (
                        <Chip
                          key={project.id}
                          label={project.name}
                          selected={inboxProjectId === project.id}
                          onPress={() => setInboxProjectId(project.id)}
                        />
                      ))}
                      <Chip
                        label={t("tasks.inbox.empty")}
                        selected={false}
                        onPress={() => {
                          if (inboxProjectId !== null) emptyInbox.mutate(inboxProjectId);
                        }}
                      />
                    </View>
                  </ScrollView>
                </View>
              ) : null}
            </DashboardCard>
          ) : null}
        </View>

        {selectionMode ? (
          <DashboardCard style={{ gap: theme.spacing.sm }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: theme.spacing.sm,
              }}
            >
              <AppText tone="title">
                {t("tasks.selection.count", { count: selectedIds.length })}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("tasks.selection.clear")}
                onPress={() => setSelectedIds([])}
                style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: theme.spacing.sm }}
              >
                <AppText tone="muted">{t("tasks.selection.clear")}</AppText>
              </Pressable>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={{ flexDirection: "row", gap: theme.spacing.xs }}>
                <Chip
                  label={t("tasks.selection.complete")}
                  selected={false}
                  onPress={() => runBulk({ action: "COMPLETE", ids: [...selectedIds] })}
                />
                {TASK_PRIORITIES.map((priority) => (
                  <Chip
                    key={priority}
                    label={`${t("tasks.selection.priority")} · ${t(`tasks.priority.${priority}`)}`}
                    selected={false}
                    onPress={() =>
                      runBulk({ action: "PRIORITY", priority, ids: [...selectedIds] })
                    }
                  />
                ))}
                {projects.map((project) => (
                  <Chip
                    key={project.id}
                    label={`${t("tasks.selection.move")} · ${project.name}`}
                    selected={false}
                    onPress={() =>
                      runBulk({ action: "MOVE", projectId: project.id, ids: [...selectedIds] })
                    }
                  />
                ))}
                <Chip
                  label={`${t("tasks.selection.move")} · ${t("tasks.selection.inbox")}`}
                  selected={false}
                  onPress={() => runBulk({ action: "MOVE", projectId: null, ids: [...selectedIds] })}
                />
                <Chip
                  label={t("tasks.selection.delete")}
                  selected={false}
                  onPress={() => runBulk({ action: "DELETE", ids: [...selectedIds] })}
                />
              </View>
            </ScrollView>

            {bulk.isError ? (
              <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
                {t(appErrorMessageKey(bulk.error))}
              </AppText>
            ) : null}
          </DashboardCard>
        ) : null}

        {renderBody()}
      </View>
    </Screen>
  );
}

function HeaderButton({
  label,
  onPress,
  disabled,
}: {
  readonly label: string;
  readonly onPress: () => void;
  readonly disabled?: boolean;
}) {
  const theme = useFocusTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled === true }}
      disabled={disabled === true}
      onPress={onPress}
      style={{
        minHeight: 44,
        paddingHorizontal: theme.spacing.lg,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: theme.radii.pill,
        backgroundColor: theme.colors.bg.surfaceAlt,
        opacity: disabled === true ? 0.6 : 1,
      }}
    >
      <AppText tone="muted" style={{ fontWeight: "600" }}>
        {label}
      </AppText>
    </Pressable>
  );
}

function Chip({
  label,
  selected,
  onPress,
}: {
  readonly label: string;
  readonly selected: boolean;
  readonly onPress: () => void;
}) {
  const theme = useFocusTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        minHeight: 44,
        paddingHorizontal: theme.spacing.lg,
        justifyContent: "center",
        borderRadius: theme.radii.pill,
        borderWidth: theme.border.width,
        borderColor: selected ? theme.colors.accent : "transparent",
        backgroundColor: selected ? theme.colors.accent : theme.colors.bg.surfaceAlt,
      }}
    >
      <AppText
        style={
          selected
            ? { color: theme.colors.text.onAccent, fontWeight: "700" }
            : { fontWeight: "500" }
        }
      >
        {label}
      </AppText>
    </Pressable>
  );
}

// import {
//   TASK_PRIORITIES,
//   TASK_STATUSES,
//   type DueFilter,
//   type Task,
//   type TaskListQuery,
//   type TaskPriority,
//   type TaskSort,
//   type TaskStatus,
// } from "@focus/contracts";
// import { AppText, Screen, useFocusTheme } from "@focus/ui";
// import { useRouter } from "expo-router";
// import { useMemo, useState } from "react";
// import { useTranslation } from "react-i18next";
// import {
//   ActivityIndicator,
//   FlatList,
//   Platform,
//   Pressable,
//   ScrollView,
//   TextInput,
//   View,
// } from "react-native";
// import { ArrowDown, ArrowUp } from "lucide-react-native";
// import { DashboardCard, DashboardStat } from "../../../components/web/DashboardCard";
// import { appErrorMessageKey } from "../../../data/http/app-error";
// import { useLogout, useSession } from "../../auth/api/use-auth";
// import { useProjects } from "../../projects/api/use-projects";
// import { useEnsureTags, useTags } from "../../tags/api/use-tags";
// import {
//   useCreateTask,
//   useEmptyInbox,
//   useReorderTasks,
//   useSetTaskStatus,
//   useTasks,
// } from "../api/use-tasks";
// import { parseQuickTask } from "../utils/parse-quick-task";
// import { DraggableTaskRow } from "./DraggableTaskRow";
// import { TaskCard } from "./TaskCard";
// import { TaskComposer } from "./TaskComposer";
// import { moveItem } from "../utils/reorder";

// const SORTS: readonly TaskSort[] = ["MANUAL", "DUE_DATE", "PRIORITY", "CREATED_AT", "TITLE"];
// const DUE_FILTERS: readonly DueFilter[] = ["OVERDUE", "TODAY", "NEXT_7_DAYS", "NONE"];

// type FilterState = {
//   readonly q: string;
//   readonly status?: TaskStatus | undefined;
//   readonly priority?: TaskPriority | undefined;
//   readonly due?: DueFilter | undefined;
//   // RF-35 : plusieurs tags se combinent en ET, comme le filtre serveur.
//   // Tableau mutable : `TaskListQuery.tagIds` est un `string[]`.
//   readonly tagIds: string[];
//   readonly projectId?: string | undefined;
//   readonly inbox?: boolean | undefined;
// };

// export function TasksScreen() {
//   const theme = useFocusTheme();
//   const { t } = useTranslation();
//   const router = useRouter();
//   const { user } = useSession();
//   const isWeb = Platform.OS === "web";
//   const logout = useLogout();
//   const projectsQuery = useProjects();
//   const tagsQuery = useTags();
//   const ensureTags = useEnsureTags();
//   const [filters, setFilters] = useState<FilterState>({ q: "", tagIds: [] });
//   const [sort, setSort] = useState<TaskSort>("MANUAL");
//   const [includeCompleted, setIncludeCompleted] = useState(false);
//   const [composerText, setComposerText] = useState("");
//   const [reorderMode, setReorderMode] = useState(false);
//   const [inboxProjectId, setInboxProjectId] = useState<string | null>(null);

//   const query = useMemo<TaskListQuery>(
//     () => ({
//       limit: 100,
//       sort,
//       includeCompleted,
//       ...(filters.q.trim().length === 0 ? {} : { q: filters.q.trim() }),
//       ...(filters.status === undefined ? {} : { status: filters.status }),
//       ...(filters.priority === undefined ? {} : { priority: filters.priority }),
//       ...(filters.due === undefined ? {} : { due: filters.due }),
//       ...(filters.tagIds.length === 0 ? {} : { tagIds: filters.tagIds }),
//       ...(filters.projectId === undefined ? {} : { projectId: filters.projectId }),
//       ...(filters.inbox === undefined ? {} : { inbox: filters.inbox }),
//     }),
//     [filters, includeCompleted, sort],
//   );

//   const tasksQuery = useTasks(query);
//   const createTask = useCreateTask();
//   const setStatus = useSetTaskStatus();
//   const reorder = useReorderTasks();
//   const emptyInbox = useEmptyInbox();

//   const parsingEnabled = user?.quickAddParsingEnabled ?? true;
//   const quick = useMemo(
//     () =>
//       parsingEnabled && composerText.trim().length > 0
//         ? parseQuickTask(composerText, { now: new Date() })
//         : null,
//     [composerText, parsingEnabled],
//   );

//   const preview = useMemo(() => {
//     if (quick === null) return [];
//     return [
//       ...(quick.dueDate === undefined
//         ? []
//         : [
//             t("tasks.quick.due", {
//               date: quick.dueTime === undefined ? quick.dueDate : `${quick.dueDate} ${quick.dueTime}`,
//             }),
//           ]),
//       ...(quick.priority === "NONE"
//         ? []
//         : [t("tasks.quick.priority", { priority: t(`tasks.priority.${quick.priority}`) })]),
//       ...quick.tagNames.map((name) => t("tasks.quick.tag", { name })),
//       ...(quick.projectName === undefined
//         ? []
//         : [t("tasks.quick.project", { name: quick.projectName })]),
//       ...(quick.recurrenceRule === undefined ? [] : [t("tasks.quick.recurrence")]),
//     ];
//   }, [quick, t]);

//   async function handleCreate(input: string): Promise<void> {
//     const parsed = parsingEnabled
//       ? parseQuickTask(input, { now: new Date() })
//       : { title: input.trim(), priority: "NONE" as const, tagNames: [] };

//     const project = projectsQuery.data?.find(
//       (item) => item.name.toLocaleLowerCase("fr") === parsed.projectName?.toLocaleLowerCase("fr"),
//     );
//     const title =
//       parsed.projectName !== undefined && project === undefined
//         ? `${parsed.title} @${parsed.projectName}`.trim()
//         : parsed.title;

//     // Les tags `#nom` sont créés à la volée : la saisie rapide ne bloque jamais
//     // sur un formulaire de tag.
//     const ensured =
//       parsed.tagNames.length === 0 ? [] : await ensureTags.mutateAsync(parsed.tagNames);
//     await createTask.mutateAsync({
//       title: title.length === 0 ? input.trim() : title,
//       priority: parsed.priority,
//       tagIds: ensured.map((tag) => tag.id),
//       ...(parsed.dueDate === undefined ? {} : { dueDate: parsed.dueDate }),
//       ...("dueTime" in parsed && parsed.dueTime !== undefined ? { dueTime: parsed.dueTime } : {}),
//       ...(parsed.recurrenceRule === undefined
//         ? {}
//         : { recurrenceRule: parsed.recurrenceRule }),
//       ...(project === undefined ? {} : { projectId: project.id }),
//     });
//     setComposerText("");
//   }

//   function moveTo(from: number, to: number): void {
//     const items = tasksQuery.data?.items ?? [];
//     const ids = moveItem(items, from, to).map((item) => item.id);
//     if (ids.length !== items.length) return;
//     reorder.mutate(ids);
//   }

//   function move(task: Task, direction: -1 | 1): void {
//     const items = tasksQuery.data?.items ?? [];
//     const index = items.findIndex((item) => item.id === task.id);
//     moveTo(index, index + direction);
//   }

//   function clearFilters(): void {
//     setFilters({ q: "", tagIds: [] });
//     setIncludeCompleted(false);
//     setSort("MANUAL");
//   }

//   function renderBody() {
//     if (tasksQuery.status === "pending") {
//       return (
//         <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: theme.spacing.sm }}>
//           <ActivityIndicator color={theme.colors.accent} />
//           <AppText tone="muted">{t("tasks.loading")}</AppText>
//         </View>
//       );
//     }

//     if (tasksQuery.status === "error") {
//       return (
//         <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: theme.spacing.sm }}>
//           <AppText tone="title">{t("tasks.error.title")}</AppText>
//           <AppText tone="muted" style={{ textAlign: "center" }}>
//             {t(appErrorMessageKey(tasksQuery.error))}
//           </AppText>
//           <Pressable
//             accessibilityRole="button"
//             accessibilityLabel={t("tasks.error.retry")}
//             onPress={() => void tasksQuery.refetch()}
//             style={{ minHeight: 44, paddingHorizontal: theme.spacing.lg, justifyContent: "center" }}
//           >
//             <AppText>{t("tasks.error.retry")}</AppText>
//           </Pressable>
//         </View>
//       );
//     }

//     const { items } = tasksQuery.data;
//     if (items.length === 0) {
//       return (
//         <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: theme.spacing.xs }}>
//           <AppText tone="title">{t("tasks.empty.title")}</AppText>
//           <AppText tone="muted" style={{ textAlign: "center" }}>
//             {t("tasks.empty.body")}
//           </AppText>
//         </View>
//       );
//     }

//     return (
//       <FlatList
//         data={items}
//         keyExtractor={(item) => item.id}
//         renderItem={({ item, index }) => (
//           <DraggableTaskRow
//             enabled={reorderMode}
//             index={index}
//             count={items.length}
//             label={t("tasks.reorder.drag", { title: item.title })}
//             onMove={moveTo}
//           >
//             <View style={{ flexDirection: "row", alignItems: "center" }}>
//               <View style={{ flex: 1 }}>
//                 <TaskCard
//                   task={item}
//                   onToggle={(task) => {
//                     setStatus.mutate({ task, status: task.status === "DONE" ? "TODO" : "DONE" });
//                   }}
//                   onOpen={(task) => {
//                     router.push({ pathname: "/tasks/[id]", params: { id: task.id } });
//                   }}
//                   onLongPress={() => setReorderMode(true)}
//                   isPending={setStatus.isPending}
//                 />
//               </View>
//               {reorderMode ? (
//                 <View>
//                   <Pressable
//                     accessibilityRole="button"
//                     accessibilityLabel={t("tasks.reorder.up", { title: item.title })}
//                     onPress={() => move(item, -1)}
//                     style={{ minHeight: 44, minWidth: 44, justifyContent: "center", alignItems: "center" }}
//                   >
//                     {isWeb ? (
//                       <ArrowUp size={16} color={theme.colors.text.muted} />
//                     ) : (
//                       <AppText>↑</AppText>
//                     )}
//                   </Pressable>
//                   <Pressable
//                     accessibilityRole="button"
//                     accessibilityLabel={t("tasks.reorder.down", { title: item.title })}
//                     onPress={() => move(item, 1)}
//                     style={{ minHeight: 44, minWidth: 44, justifyContent: "center", alignItems: "center" }}
//                   >
//                     {isWeb ? (
//                       <ArrowDown size={16} color={theme.colors.text.muted} />
//                     ) : (
//                       <AppText>↓</AppText>
//                     )}
//                   </Pressable>
//                 </View>
//               ) : null}
//             </View>
//           </DraggableTaskRow>
//         )}
//         contentContainerStyle={{ paddingBottom: theme.spacing.xl }}
//       />
//     );
//   }

//   const projects = projectsQuery.status === "success" ? projectsQuery.data : [];
//   const tags = tagsQuery.status === "success" ? tagsQuery.data : [];
//   const visibleTasks = tasksQuery.status === "success" ? tasksQuery.data.items : [];
//   const doneCount = visibleTasks.filter((task) => task.status === "DONE").length;
//   const highPriorityCount = visibleTasks.filter(
//     (task) => task.priority === "HIGH" || task.priority === "URGENT",
//   ).length;
//   const activeProjectCount = projects.filter((project) => project.archivedAt === null).length;

//   return (
//     <Screen style={isWeb ? { padding: theme.spacing["2xl"] } : undefined}>
//       <View style={{ flex: 1, gap: theme.spacing.md }}>
//         <View style={{ flexDirection: "row", alignItems: "flex-start", flexWrap: "wrap", gap: theme.spacing.sm }}>
//           <View style={{ flex: 1, minWidth: 180, gap: theme.spacing.xs }}>
//             <AppText tone="display">{t("tasks.title")}</AppText>
//             {user === null ? null : (
//               <AppText tone="muted">{t("auth.greeting", { name: user.displayName })}</AppText>
//             )}
//             <AppText tone="muted">
//               {t("tasks.count", { count: tasksQuery.data?.items.length ?? 0 })}
//             </AppText>
//           </View>
//           {isWeb ? null : (
//             <>
//               {/* Toutes ces destinations vivent dans la barre d'onglets ou dans
//                   Réglages : l'en-tête ne garde que la déconnexion. */}
//               <HeaderButton
//                 label={t("auth.logout")}
//                 disabled={logout.isPending}
//                 onPress={() => logout.mutate()}
//               />
//             </>
//           )}
//         </View>

//         {isWeb ? (
//           <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.md }}>
//             <DashboardCard style={{ flex: 1, minWidth: 180 }}>
//               <DashboardStat label={t("web.stats.visible")} value={visibleTasks.length} />
//             </DashboardCard>
//             <DashboardCard style={{ flex: 1, minWidth: 180 }}>
//               <DashboardStat label={t("web.stats.done")} value={doneCount} />
//             </DashboardCard>
//             <DashboardCard style={{ flex: 1, minWidth: 180 }}>
//               <DashboardStat label={t("web.stats.high")} value={highPriorityCount} />
//             </DashboardCard>
//             <DashboardCard style={{ flex: 1, minWidth: 180 }}>
//               <DashboardStat label={t("web.stats.projects")} value={activeProjectCount} />
//             </DashboardCard>
//           </View>
//         ) : null}

//         {isWeb ? null : (
//           <ScrollView horizontal showsHorizontalScrollIndicator={false}>
//             <View style={{ flexDirection: "row", gap: theme.spacing.xs }}>
//               <HeaderButton
//                 label={t("views.nav.today")}
//                 onPress={() => router.push("/views/today")}
//               />
//               <HeaderButton
//                 label={t("views.nav.upcoming")}
//                 onPress={() => router.push("/views/upcoming")}
//               />
//               <HeaderButton
//                 label={t("views.nav.calendar")}
//                 onPress={() => router.push("/views/calendar")}
//               />
//               <HeaderButton
//                 label={t("views.nav.kanban")}
//                 onPress={() => router.push("/views/kanban")}
//               />
//             </View>
//           </ScrollView>
//         )}

//         <DashboardCard style={{ gap: theme.spacing.md }}>
//           <TaskComposer
//           onCreate={handleCreate}
//           isSubmitting={createTask.isPending}
//           onTextChange={setComposerText}
//           preview={preview}
//         />

//         {createTask.isError ? (
//           <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
//             {t(appErrorMessageKey(createTask.error))}
//           </AppText>
//         ) : null}

//         <TextInput
//           accessibilityLabel={t("tasks.filters.search")}
//           placeholder={t("tasks.filters.search")}
//           placeholderTextColor={theme.colors.text.muted}
//           value={filters.q}
//           onChangeText={(q) => setFilters((current) => ({ ...current, q }))}
//           style={{
//             minHeight: 44,
//             paddingHorizontal: theme.spacing.md,
//             borderRadius: theme.radii.md,
//             borderWidth: theme.border.width,
//             borderColor: theme.colors.border,
//             color: theme.colors.text.primary,
//           }}
//         />

//         <ScrollView horizontal showsHorizontalScrollIndicator={false}>
//           <View style={{ flexDirection: "row", gap: theme.spacing.xs }}>
//             <Chip
//               label={t("tasks.filters.all")}
//               selected={filters.status === undefined}
//                 onPress={() =>
//                   setFilters(({ status: _status, ...current }) => current as FilterState)
//                 }
//             />
//             {TASK_STATUSES.map((status) => (
//               <Chip
//                 key={status}
//                 label={t(`tasks.status.${status}`)}
//                 selected={filters.status === status}
//                 onPress={() =>
//                   setFilters((current) => ({ ...current, status }))
//                 }
//               />
//             ))}
//             {TASK_PRIORITIES.filter((priority) => priority !== "NONE").map((priority) => (
//               <Chip
//                 key={priority}
//                 label={t(`tasks.priority.${priority}`)}
//                 selected={filters.priority === priority}
//                 onPress={() =>
//                   setFilters((current) => ({
//                     ...current,
//                     ...(current.priority === priority
//                       ? { priority: undefined }
//                       : { priority }),
//                   }))
//                 }
//               />
//             ))}
//             {DUE_FILTERS.map((due) => (
//               <Chip
//                 key={due}
//                 label={t(`tasks.filters.due.${due}`)}
//                 selected={filters.due === due}
//                 onPress={() =>
//                   setFilters((current) => ({
//                     ...current,
//                     ...(current.due === due ? { due: undefined } : { due }),
//                   }))
//                 }
//               />
//             ))}
//           </View>
//         </ScrollView>

//         <ScrollView horizontal showsHorizontalScrollIndicator={false}>
//           <View style={{ flexDirection: "row", gap: theme.spacing.xs }}>
//             <Chip
//               label={t("tasks.filters.includeCompleted")}
//               selected={includeCompleted}
//               onPress={() => setIncludeCompleted((value) => !value)}
//             />
//             {SORTS.map((value) => (
//               <Chip
//                 key={value}
//                 label={t(`tasks.sort.${value}`)}
//                 selected={sort === value}
//                 onPress={() => setSort(value)}
//               />
//             ))}
//             <Chip
//               label={t("tasks.reorder.toggle")}
//               selected={reorderMode}
//               onPress={() => setReorderMode((value) => !value)}
//             />
//             <Chip label={t("tasks.filters.clear")} selected={false} onPress={clearFilters} />
//           </View>
//         </ScrollView>

//         <ScrollView horizontal showsHorizontalScrollIndicator={false}>
//           <View style={{ flexDirection: "row", gap: theme.spacing.xs }}>
//             {projects.map((project) => (
//               <Chip
//                 key={project.id}
//                 label={project.name}
//                 selected={filters.projectId === project.id}
//                 onPress={() =>
//                   setFilters((current) => ({
//                     ...current,
//                     inbox: undefined,
//                     ...(current.projectId === project.id
//                       ? { projectId: undefined }
//                       : { projectId: project.id }),
//                   }))
//                 }
//               />
//             ))}
//             <Chip
//               label={t("tasks.filters.inbox")}
//                 selected={filters.inbox === true}
//               onPress={() =>
//                 setFilters((current) => ({
//                   ...current,
//                     projectId: undefined,
//                     inbox: current.inbox === true ? undefined : true,
//                 }))
//               }
//             />
//           </View>
//         </ScrollView>

//         {tags.length === 0 ? null : (
//           <ScrollView horizontal showsHorizontalScrollIndicator={false}>
//             <View style={{ flexDirection: "row", gap: theme.spacing.xs }}>
//               {tags.map((tag) => (
//                 <Chip
//                   key={tag.id}
//                   label={`#${tag.name}`}
//                   selected={filters.tagIds.includes(tag.id)}
//                   onPress={() =>
//                     setFilters((current) => ({
//                       ...current,
//                       tagIds: current.tagIds.includes(tag.id)
//                         ? current.tagIds.filter((id) => id !== tag.id)
//                         : [...current.tagIds, tag.id],
//                     }))
//                   }
//                 />
//               ))}
//             </View>
//           </ScrollView>
//         )}

//         {filters.inbox === true && projects.length > 0 ? (
//           <View style={{ gap: theme.spacing.xs }}>
//             <AppText tone="muted">{t("tasks.inbox.emptyHint")}</AppText>
//             <ScrollView horizontal showsHorizontalScrollIndicator={false}>
//               <View style={{ flexDirection: "row", gap: theme.spacing.xs }}>
//                 {projects.map((project) => (
//                   <Chip
//                     key={project.id}
//                     label={project.name}
//                     selected={inboxProjectId === project.id}
//                     onPress={() => setInboxProjectId(project.id)}
//                   />
//                 ))}
//                 <Chip
//                   label={t("tasks.inbox.empty")}
//                   selected={false}
//                   onPress={() => {
//                     if (inboxProjectId !== null) emptyInbox.mutate(inboxProjectId);
//                   }}
//                 />
//               </View>
//             </ScrollView>
//           </View>
//         ) : null}
//         </DashboardCard>

//         {isWeb ? (
//           <DashboardCard
//             style={{
//               flex: 1,
//               minHeight: 0,
//               padding: theme.spacing.sm,
//               gap: 0,
//             }}
//           >
//             {renderBody()}
//           </DashboardCard>
//         ) : (
//           renderBody()
//         )}
//       </View>
//     </Screen>
//   );
// }

// function HeaderButton({
//   label,
//   onPress,
//   disabled,
// }: {
//   readonly label: string;
//   readonly onPress: () => void;
//   readonly disabled?: boolean;
// }) {
//   const theme = useFocusTheme();
//   return (
//     <Pressable
//       accessibilityRole="button"
//       accessibilityLabel={label}
//       accessibilityState={{ disabled: disabled === true }}
//       disabled={disabled === true}
//       onPress={onPress}
//       style={{
//         minHeight: 44,
//         paddingHorizontal: theme.spacing.md,
//         alignItems: "center",
//         justifyContent: "center",
//         borderRadius: theme.radii.md,
//         borderWidth: theme.border.width,
//         borderColor: theme.colors.border,
//         opacity: disabled === true ? 0.6 : 1,
//       }}
//     >
//       <AppText tone="muted">{label}</AppText>
//     </Pressable>
//   );
// }

// function Chip({
//   label,
//   selected,
//   onPress,
// }: {
//   readonly label: string;
//   readonly selected: boolean;
//   readonly onPress: () => void;
// }) {
//   const theme = useFocusTheme();
//   return (
//     <Pressable
//       accessibilityRole="button"
//       accessibilityState={{ selected }}
//       accessibilityLabel={label}
//       onPress={onPress}
//       style={{
//         minHeight: 44,
//         paddingHorizontal: theme.spacing.md,
//         justifyContent: "center",
//         borderRadius: theme.radii.md,
//         borderWidth: theme.border.width,
//         borderColor: selected ? theme.colors.accent : theme.colors.border,
//         backgroundColor: selected ? theme.colors.accent : undefined,
//       }}
//     >
//       <AppText style={selected ? { color: theme.colors.text.onAccent } : undefined}>{label}</AppText>
//     </Pressable>
//   );
// }
