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
import { colors } from "@focus/design-tokens";
import { AppText, Screen, useFocusTheme } from "@focus/ui";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Modal, Pressable, ScrollView, TextInput, View } from "react-native";
import { TaskDetailOverlay } from "./TaskDetailOverlay";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react-native";
import { ActionPill, PageHeader, Panel, Tabs } from "../../../components/web/web-kit";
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
import { useMobileComposerStore } from "../mobile-composer-store";
import { nextSelectionIndex } from "../utils/selection";
import { useIsMobileLayout } from "../../../components/layout/use-mobile-layout";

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
  const isWeb = !useIsMobileLayout();
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const projectsQuery = useProjects();
  const tagsQuery = useTags();
  const ensureTags = useEnsureTags();
  const [filters, setFilters] = useState<FilterState>({ q: "", tagIds: [] });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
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
  const composerRequested = useMobileComposerStore((state) => state.isRequested);
  const consumeComposerRequest = useMobileComposerStore((state) => state.consume);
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

  function openTask(taskId: string): void {
    setOpenTaskId(taskId);
  }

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
        openTask(target.id);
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

  // Le bouton flottant « + » demande l'ouverture du compositeur.
  useEffect(() => {
    if (!composerRequested) return;
    setComposerOpen(true);
    consumeComposerRequest();
  }, [composerRequested, consumeComposerRequest]);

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
      <Panel padded={false} style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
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
                      projectName={projects.find((project) => project.id === item.projectId)?.name}
                      onToggle={toggleTaskStatus}
                      onOpen={(task) => {
                        openTask(task.id);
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
      </Panel>
    );
  }

  const projects = projectsQuery.status === "success" ? projectsQuery.data : [];
  const tags = tagsQuery.status === "success" ? tagsQuery.data : [];
  const visibleTasks = tasksQuery.status === "success" ? tasksQuery.data.items : [];
  const doneCount = visibleTasks.filter((task) => task.status === "DONE").length;
  if (isWeb) {
    const remainingCount = visibleTasks.filter((task) => task.status !== "DONE").length;
    const noProjectCount = visibleTasks.filter(
      (task) => task.projectId === undefined || task.projectId === null,
    ).length;
    const activeFilterCount =
      Number(filters.status !== undefined) +
      Number(filters.priority !== undefined) +
      Number(filters.due !== undefined) +
      Number(filters.projectId !== undefined) +
      Number(filters.inbox === true) +
      filters.tagIds.length +
      Number(includeCompleted);

    return (
      <Screen>
        <View style={{ flex: 1, width: "100%", maxWidth: 1100, alignSelf: "center", gap: 16 }}>
          <PageHeader
            title={t("tasks.webTitle")}
            subtitle={t("tasks.subtitle")}
            right={

              <View style={{ display: "flex", flexDirection: "row", alignItems: "center" }}>
                <ActionPill
                  label={`${t("tasks.filters.title")}${activeFilterCount > 0 ? ` · ${activeFilterCount}` : ""}`}
                  accessibilityLabel={t("tasks.filters.title")}
                  selected={filtersOpen}
                  onPress={() => setFiltersOpen((value) => !value)}
                />
              </View>
            }
          />

          <Tabs
            items={[
              {
                key: "list",
                label: t("web.tabs.list"),
                active: true,
                onPress: () => undefined,
              },
              {
                key: "board",
                label: t("web.tabs.board"),
                active: false,
                onPress: () => router.push("/views/kanban"),
              },
              {
                key: "calendar",
                label: t("web.tabs.calendar"),
                active: false,
                onPress: () => router.push("/views/calendar"),
              },
            ]}
          />

          <View
            style={{ flexDirection: "row", flexWrap: "wrap", gap: 16, alignItems: "flex-start" }}
          >
            <Panel style={{ flex: 2, minWidth: 360, gap: 10 }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                }}
              >
                <AppText
                  style={{
                    fontFamily: theme.fontFamilies.display,
                    fontSize: 17,
                    fontWeight: "700",
                  }}
                >
                  {t("tasks.inbox.title")}
                </AppText>
                <View style={{ display: "flex", flexDirection: "row", alignItems: "center" }}>
                  <ActionPill
                    label={`${t("tasks.sort.title")}`}
                    tone="link"
                    onPress={() => setFiltersOpen((value) => !value)}
                  />
                  <ChevronDown size={16} color={theme.colors.text.link} />
                </View>
              </View>
              <AppText tone="muted" style={{ fontSize: 12.5 }}>
                {t("tasks.inbox.subtitle")}
              </AppText>

              <View style={{ gap: 6 }}>
                {composerOpen ? (
                  <TaskComposer
                    inputRef={composerRef}
                    onCreate={handleCreate}
                    isSubmitting={createTask.isPending}
                    onTextChange={setComposerText}
                    preview={preview}
                  />
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("tasks.inbox.add")}
                    onPress={() => setComposerOpen(true)}
                    style={{
                      alignSelf: "flex-start",
                      minHeight: 38,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                      paddingHorizontal: 14,
                      borderRadius: 999,
                      backgroundColor: theme.colors.bg.purple,
                    }}
                  >
                    <Plus size={15} color={theme.colors.text.link} strokeWidth={2.2} />
                    <AppText
                      style={{ fontSize: 12.5, fontWeight: "600", color: theme.colors.text.link }}
                    >
                      {t("tasks.inbox.add")}
                    </AppText>
                  </Pressable>
                )}
                {createTask.isError ? (
                  <AppText style={{ color: theme.colors.state.danger, fontSize: 12 }}>
                    {t(appErrorMessageKey(createTask.error))}
                  </AppText>
                ) : null}
              </View>

              <View
                style={{
                  height: 40,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  paddingHorizontal: 12,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                  backgroundColor: theme.colors.bg.surface,
                }}
              >
                <Search size={15} color={theme.colors.text.muted} />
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
                    height: 38,
                    color: theme.colors.text.primary,
                    fontFamily: theme.fontFamilies.text,
                    fontSize: 13,
                    outline: "none",
                  }}
                />
                {filters.q.length > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Effacer la recherche"
                    onPress={() => setFilters((current) => ({ ...current, q: "" }))}
                    hitSlop={8}
                  >
                    <X size={15} color={theme.colors.text.muted} />
                  </Pressable>
                ) : null}
              </View>

              {filtersOpen ? (
                <View
                  style={{
                    gap: 10,
                    padding: 14,
                    borderRadius: 14,
                    backgroundColor: theme.colors.bg.canvas,
                  }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <AppText style={{ fontSize: 13, fontWeight: "600" }}>
                      {t("tasks.filters.title")}
                    </AppText>
                    <ActionPill
                      label={t("tasks.filters.clear")}
                      tone="link"
                      onPress={clearFilters}
                    />
                  </View>
                  <SavedViewsSection filters={savedFilters} onApply={applySavedView} />
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                    <Chip
                      label={t("tasks.filters.all")}
                      selected={filters.status === undefined}
                      onPress={() =>
                        setFilters(({ status: _status, ...current }) => current)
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
                    {TASK_PRIORITIES.filter((priority) => priority !== "NONE").map((priority) => (
                      <Chip
                        key={priority}
                        label={t(`tasks.priority.${priority}`)}
                        selected={filters.priority === priority}
                        onPress={() =>
                          setFilters((current) => ({
                            ...current,
                            ...(current.priority === priority ? { priority: undefined } : { priority }),
                          }))
                        }
                      />
                    ))}
                    <Chip
                      label={t("tasks.filters.includeCompleted")}
                      selected={includeCompleted}
                      onPress={() => setIncludeCompleted((value) => !value)}
                    />
                    <Chip
                      label={t("tasks.reorder.toggle")}
                      selected={reorderMode}
                      onPress={() => setReorderMode((value) => !value)}
                    />
                  </View>
                </View>
              ) : null}

              {selectionMode ? (
                <View
                  style={{
                    gap: 8,
                    padding: 12,
                    borderRadius: 14,
                    backgroundColor: theme.colors.bg.canvas,
                  }}
                >
                  <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                    <AppText style={{ fontSize: 13, fontWeight: "600" }}>
                      {t("tasks.selection.count", { count: selectedIds.length })}
                    </AppText>
                    <ActionPill
                      label={t("tasks.selection.clear")}
                      tone="link"
                      onPress={() => setSelectedIds([])}
                    />
                  </View>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                    <Chip
                      label={t("tasks.selection.complete")}
                      selected={false}
                      onPress={() => runBulk({ action: "COMPLETE", ids: [...selectedIds] })}
                    />
                    <Chip
                      label={t("tasks.selection.delete")}
                      selected={false}
                      onPress={() => runBulk({ action: "DELETE", ids: [...selectedIds] })}
                    />
                  </View>
                </View>
              ) : null}

              {renderBody()}
            </Panel>

            <Panel style={{ flex: 1, minWidth: 250, gap: 10 }}>
              <AppText
                style={{
                  fontFamily: theme.fontFamilies.display,
                  fontSize: 15.5,
                  fontWeight: "700",
                }}
              >
                {t("tasks.quickFilters")}
              </AppText>

              <QuickFilterRow
                label={t("tasks.quick.all")}
                count={visibleTasks.length}
                active={activeFilterCount === 0}
                onPress={clearFilters}
              />
              <QuickFilterRow
                label={t("tasks.quick.todo")}
                count={remainingCount}
                active={filters.status === "TODO"}
                onPress={() => setFilters((current) => ({ ...current, status: "TODO" }))}
              />
              <QuickFilterRow
                label={t("tasks.quick.done")}
                count={doneCount}
                active={filters.status === "DONE"}
                onPress={() => setFilters((current) => ({ ...current, status: "DONE" }))}
              />
              <QuickFilterRow
                label={t("tasks.quick.noProject")}
                count={noProjectCount}
                active={filters.inbox === true}
                onPress={() =>
                  setFilters((current) => ({
                    ...current,
                    inbox: current.inbox === true ? undefined : true,
                  }))
                }
              />

              {projects.length > 0 ? (
                <>
                  <View
                    style={{
                      height: 1,
                      backgroundColor: theme.colors.border,
                      marginVertical: 4,
                    }}
                  />
                  <AppText
                    style={{
                      fontSize: 10.5,
                      fontWeight: "700",
                      letterSpacing: 0.8,
                      textTransform: "uppercase",
                      color: theme.colors.text.muted,
                    }}
                  >
                    {t("tasks.quick.projects")}
                  </AppText>
                  {projects.map((project) => (
                    <Pressable
                      key={project.id}
                      accessibilityRole="button"
                      accessibilityLabel={project.name}
                      onPress={() =>
                        setFilters((current) => ({
                          ...current,
                          inbox: undefined,
                          ...(current.projectId === project.id
                            ? { projectId: undefined }
                            : { projectId: project.id }),
                        }))
                      }
                      style={{
                        minHeight: 30,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <View
                        style={{
                          width: 5,
                          height: 5,
                          borderRadius: 99,
                          backgroundColor:
                            filters.projectId === project.id
                              ? theme.colors.accent
                              : theme.colors.text.primary,
                        }}
                      />
                      <AppText
                        style={{
                          fontSize: 12.5,
                          fontWeight: filters.projectId === project.id ? "700" : "500",
                          color:
                            filters.projectId === project.id
                              ? theme.colors.text.link
                              : theme.colors.text.primary,
                        }}
                      >
                        {project.name}
                      </AppText>
                    </Pressable>
                  ))}
                </>
              ) : null}
            </Panel>
          </View>
        </View>
        <TaskDetailOverlay taskId={openTaskId} onClose={() => setOpenTaskId(null)} />
      </Screen>
    );
  }

  return (
    <Screen style={{ flex: 1 }}>
      <View style={{ flex: 1, gap: 14 }}>
        <PageHeader title={t("tasks.mobileTitle")} subtitle={t("tasks.mobileSubtitle")} />
        <Tabs
          items={[
            {
              key: "list",
              label: t("web.tabs.list"),
              active: true,
              onPress: () => undefined,
            },
            {
              key: "board",
              label: t("web.tabs.board"),
              active: false,
              onPress: () => router.push("/views/kanban"),
            },
            {
              key: "calendar",
              label: t("web.tabs.calendar"),
              active: false,
              onPress: () => router.push("/views/calendar"),
            },
          ]}
        />

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View
            style={{
              flex: 1,
              minWidth: 0,
              height: 44,
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              paddingHorizontal: 14,
              borderRadius: 12,
              backgroundColor: theme.colors.bg.surface,
              borderWidth: theme.border.width,
              borderColor: theme.colors.border,
            }}
          >
            <Search size={17} color={theme.colors.text.muted} />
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
                height: 42,
                paddingVertical: 0,
                color: theme.colors.text.primary,
                fontFamily: theme.fontFamilies.text,
                fontSize: 13,
                outline: "none",
              }}
            />
            {filters.q.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Effacer la recherche"
                onPress={() => setFilters((current) => ({ ...current, q: "" }))}
                hitSlop={8}
              >
                <X size={16} color={theme.colors.text.muted} />
              </Pressable>
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("tasks.filters.title")}
            accessibilityState={{ expanded: filtersOpen }}
            onPress={() => setFiltersOpen((value) => !value)}
            style={{
              height: 44,
              width: 44,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 12,
              backgroundColor: filtersOpen ? theme.colors.bg.purple : theme.colors.bg.surface,
              borderWidth: theme.border.width,
              borderColor: filtersOpen ? theme.colors.accent : theme.colors.border,
            }}
          >
            <SlidersHorizontal
              size={17}
              color={filtersOpen ? theme.colors.text.link : theme.colors.text.primary}
            />
          </Pressable>
        </View>

        {filtersOpen ? (
          <Panel style={{ gap: 10 }}>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <AppText style={{ fontSize: 14, fontWeight: "700" }}>
                {t("tasks.filters.title")}
              </AppText>
              <ActionPill label={t("tasks.filters.clear")} tone="link" onPress={clearFilters} />
            </View>
            <SavedViewsSection filters={savedFilters} onApply={applySavedView} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={{ flexDirection: "row", gap: 6 }}>
                <Chip
                  label={t("tasks.filters.all")}
                  selected={filters.status === undefined}
                  onPress={() => setFilters(({ status: _status, ...current }) => current)}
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
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={{ flexDirection: "row", gap: 6 }}>
                {TASK_PRIORITIES.filter((priority) => priority !== "NONE").map((priority) => (
                  <Chip
                    key={priority}
                    label={t(`tasks.priority.${priority}`)}
                    selected={filters.priority === priority}
                    onPress={() =>
                      setFilters((current) => ({
                        ...current,
                        ...(current.priority === priority ? { priority: undefined } : { priority }),
                      }))
                    }
                  />
                ))}
              </View>
            </ScrollView>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={{ flexDirection: "row", gap: 6 }}>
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
                {SORTS.map((value) => (
                  <Chip
                    key={value}
                    label={t(`tasks.sort.${value}`)}
                    selected={sort === value}
                    onPress={() => setSort(value)}
                  />
                ))}
                <Chip
                  label={t("tasks.filters.includeCompleted")}
                  selected={includeCompleted}
                  onPress={() => setIncludeCompleted((value) => !value)}
                />
                <Chip
                  label={t("tasks.reorder.toggle")}
                  selected={reorderMode}
                  onPress={() => setReorderMode((value) => !value)}
                />
              </View>
            </ScrollView>
            {projects.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ flexDirection: "row", gap: 6 }}>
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
            ) : null}
            {tags.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ flexDirection: "row", gap: 6 }}>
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
            ) : null}
            {filters.inbox === true && projects.length > 0 ? (
              <View style={{ gap: 6 }}>
                <AppText tone="muted" style={{ fontSize: 12 }}>
                  {t("tasks.inbox.emptyHint")}
                </AppText>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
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
              </View>
            ) : null}
          </Panel>
        ) : null}

        {selectionMode ? (
          <Panel style={{ gap: 8 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <AppText style={{ fontSize: 13, fontWeight: "700" }}>
                {t("tasks.selection.count", { count: selectedIds.length })}
              </AppText>
              <ActionPill
                label={t("tasks.selection.clear")}
                tone="link"
                onPress={() => setSelectedIds([])}
              />
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              <Chip
                label={t("tasks.selection.complete")}
                selected={false}
                onPress={() => runBulk({ action: "COMPLETE", ids: [...selectedIds] })}
              />
              <Chip
                label={t("tasks.selection.delete")}
                selected={false}
                onPress={() => runBulk({ action: "DELETE", ids: [...selectedIds] })}
              />
            </View>
          </Panel>
        ) : null}

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <AppText tone="muted" style={{ fontSize: 12.5 }}>
            {t("tasks.count", { count: visibleTasks.length })}
          </AppText>
          <ActionPill
            label={selectionMode ? t("tasks.selection.stop") : t("tasks.selection.start")}
            accessibilityLabel={
              selectionMode ? t("tasks.selection.stop") : t("tasks.selection.start")
            }
            tone="link"
            onPress={() => {
              setSelectionMode((value) => !value);
              setSelectedIds([]);
            }}
          />
        </View>

        {renderBody()}
      </View>

      <Modal
        visible={composerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setComposerOpen(false)}
      >
        <View style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: "flex-end" }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("tasks.detail.cancel")}
            onPress={() => setComposerOpen(false)}
            style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
          />
          <View
            style={{
              backgroundColor: theme.colors.bg.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 20,
              paddingBottom: 28,
              gap: 14,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <AppText style={{ fontSize: 18, fontWeight: "700", color: theme.colors.text.primary }}>
                {t("tasks.inbox.title")}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("tasks.detail.cancel")}
                onPress={() => setComposerOpen(false)}
                style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}
              >
                <X size={20} color={theme.colors.text.primary} />
              </Pressable>
            </View>
            <TaskComposer
              inputRef={composerRef}
              onCreate={async (input) => {
                await handleCreate(input);
                setComposerOpen(false);
              }}
              isSubmitting={createTask.isPending}
              onTextChange={setComposerText}
              preview={preview}
            />
            {createTask.isError ? (
              <AppText style={{ color: theme.colors.state.danger, fontSize: 12 }}>
                {t(appErrorMessageKey(createTask.error))}
              </AppText>
            ) : null}
          </View>
        </View>
      </Modal>

      <TaskDetailOverlay taskId={openTaskId} onClose={() => setOpenTaskId(null)} />
    </Screen>
  );
}

function QuickFilterRow({
  label,
  count,
  active,
  onPress,
}: {
  readonly label: string;
  readonly count: number;
  readonly active: boolean;
  readonly onPress: () => void;
}) {
  const theme = useFocusTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        minHeight: 30,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
      }}
    >
      <AppText
        style={{
          fontSize: 12.5,
          fontWeight: active ? "700" : "500",
          color: active ? theme.colors.text.link : theme.colors.text.primary,
        }}
      >
        {label}
      </AppText>
      <AppText tone="muted" style={{ fontSize: 12, fontVariant: ["tabular-nums"] }}>
        {count}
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
