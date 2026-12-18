import {
  PROJECT_COLORS,
  projectNameSchema,
  type Project,
  type ProjectColor,
} from "@focus/contracts";
import { colors } from "@focus/design-tokens";
import { AppText, Screen, useFocusTheme } from "@focus/ui";
import {
  ActionPill,
  PageHeader,
  Panel,
  PriorityTag,
  RowBox,
  Tabs,
  TagLabel,
} from "../../../components/web/web-kit";
import { Pencil } from "lucide-react-native";
import { useIsMobileLayout } from "../../../components/layout/use-mobile-layout";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import { appErrorMessageKey } from "../../../data/http/app-error";
import { ProjectSharing, WorkspaceMembers } from "../../collaboration";
import type { ProjectPatchInput } from "../../../data/projects/project-repository";
import { formatDueDate } from "../../tasks/utils/format-due-date";
import { useTasks } from "../../tasks/api/use-tasks";
import { projectAccent } from "../utils/project-accent";
import {
  useCreateProjectSection,
  useDeleteProject,
  useDeleteProjectSection,
  useProjectMembers,
  useProjectSections,
  useProjects,
  useRenameProjectSection,
  useUpdateProject,
} from "../api/use-projects";

type ProjectForm = {
  readonly name: string;
  readonly description: string;
  readonly color: ProjectColor | null;
};

type ProjectTaskView = "list" | "board" | "calendar";

const ROLE_KEYS: Record<string, string> = {
  OWNER: "projects.detail.roleOwner",
  MANAGER: "projects.detail.roleManager",
  CONTRIBUTOR: "projects.detail.roleContributor",
  VIEWER: "projects.detail.roleViewer",
};

function relativeDue(
  iso: string,
  labels: { readonly today: string; readonly tomorrow: string },
  locale: string,
): string {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  if (iso === today) return labels.today;
  if (iso === tomorrow) return labels.tomorrow;
  return formatDueDate(iso, locale);
}

export function ProjectDetailScreen({ projectId }: { readonly projectId: string }) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const projectsQuery = useProjects();
  const project =
    projectsQuery.status === "success"
      ? projectsQuery.data.find((item) => item.id === projectId)
      : undefined;

  if (projectsQuery.status === "pending") {
    return (
      <Screen>
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: theme.spacing.sm }}
        >
          <ActivityIndicator color={theme.colors.accent} />
          <AppText tone="muted">{t("projects.loading")}</AppText>
        </View>
      </Screen>
    );
  }

  if (projectsQuery.status === "error") {
    return (
      <Screen>
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: theme.spacing.sm }}
        >
          <AppText tone="title">{t("projects.error.title")}</AppText>
          <AppText tone="muted">{t(appErrorMessageKey(projectsQuery.error))}</AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("projects.error.retry")}
            onPress={() => {
              void projectsQuery.refetch();
            }}
            style={{
              minHeight: 44,
              paddingHorizontal: theme.spacing.lg,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: theme.radii.md,
              borderWidth: theme.border.width,
              borderColor: theme.colors.border,
            }}
          >
            <AppText>{t("projects.error.retry")}</AppText>
          </Pressable>
        </View>
      </Screen>
    );
  }

  if (project === undefined) {
    return (
      <Screen>
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: theme.spacing.xs }}
        >
          <AppText tone="title">{t("projects.notFound.title")}</AppText>
          <AppText tone="muted">{t("projects.notFound.body")}</AppText>
        </View>
      </Screen>
    );
  }

  return (
    <ProjectEditForm
      key={`${project.id}:${project.version}`}
      project={project}
      onDeleted={() => {
        router.back();
      }}
    />
  );
}

function ProjectEditForm({
  project,
  onDeleted,
}: {
  readonly project: Project;
  readonly onDeleted: () => void;
}) {
  const theme = useFocusTheme();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const isWebWide = !useIsMobileLayout();
  const updateProject = useUpdateProject();
  const deleteProject = useDeleteProject();
  const [validationKey, setValidationKey] = useState<"projects.errors.name" | null>(null);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  // RF-13 : sections du projet, gérées sur place (création, renommage, retrait).
  const sectionsQuery = useProjectSections(project.id);
  const sections = sectionsQuery.status === "success" ? sectionsQuery.data : [];
  const createSection = useCreateProjectSection(project.id);
  const renameSection = useRenameProjectSection(project.id);
  const deleteSection = useDeleteProjectSection(project.id);
  const [newSection, setNewSection] = useState("");
  const [sectionNames, setSectionNames] = useState<Record<string, string>>({});
  const [confirmingSectionId, setConfirmingSectionId] = useState<string | null>(null);
  const [taskView, setTaskView] = useState<ProjectTaskView>("list");
  const tasksQuery = useTasks({
    projectId: project.id,
    includeCompleted: true,
    limit: 100,
    sort: "MANUAL",
  });
  const tasks =
    tasksQuery.status === "success"
      ? tasksQuery.data.items.filter((task) => task.status !== "CANCELLED")
      : [];
  const doneTasks = tasks.filter((task) => task.status === "DONE").length;
  const totalTasks = tasks.length;
  const membersQuery = useProjectMembers(project.id);
  const members = membersQuery.status === "success" ? membersQuery.data.items : [];

  const { control, handleSubmit } = useForm<ProjectForm>({
    defaultValues: {
      name: project.name,
      description: project.description ?? "",
      color: project.color,
    },
  });

  const submit = handleSubmit(async (values) => {
    if (!projectNameSchema.safeParse(values.name).success) {
      setValidationKey("projects.errors.name");
      return;
    }

    setValidationKey(null);
    const description = values.description.trim();
    const patch: ProjectPatchInput = {
      name: values.name,
      color: values.color,
      description: description.length === 0 ? null : description,
    };

    try {
      await updateProject.mutateAsync({ project, patch });
      router.back();
    } catch {
      // Erreur rendue sous le formulaire, y compris le conflit de version.
    }
  });

  async function toggleArchive(): Promise<void> {
    try {
      await updateProject.mutateAsync({
        project,
        patch: { archived: project.archivedAt === null },
      });
    } catch {
      // L'erreur est rendue par `updateProject.isError`.
    }
  }

  async function confirmDelete(): Promise<void> {
    if (!isConfirmingDelete) {
      setIsConfirmingDelete(true);
      return;
    }
    try {
      await deleteProject.mutateAsync(project);
      onDeleted();
    } catch {
      // Idem : le bouton reste utilisable pour réessayer.
    }
  }

  const messageKey =
    validationKey ??
    (updateProject.isError
      ? appErrorMessageKey(updateProject.error)
      : deleteProject.isError
        ? appErrorMessageKey(deleteProject.error)
        : null);

  const inputStyle = {
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: theme.border.width,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.bg.canvas,
    color: theme.colors.text.primary,
    fontFamily: theme.fontFamilies.text,
    fontSize: 14,
  } as const;

  const taskGroups: readonly { readonly key: string; readonly labelKey: string }[] = [
    { key: "TODO", labelKey: "tasks.status.TODO" },
    { key: "IN_PROGRESS", labelKey: "tasks.status.IN_PROGRESS" },
    { key: "DONE", labelKey: "tasks.status.DONE" },
  ];

  return (
    <Screen style={{ padding: 0 }}>
      <ScrollView
        contentContainerStyle={{
          padding: isWebWide ? 28 : 20,
          gap: 18,
          width: "100%",
          maxWidth: 1100,
          alignSelf: "center",
        }}
      >
        <PageHeader
          title={project.name}
          subtitle={t("projects.detail.subtitle", { count: doneTasks, total: totalTasks })}
          right={
            <ActionPill
              label=""
              icon={Pencil}
              iconOnly
              accessibilityLabel={t("projects.detail.editProject")}
              onPress={() => {
                void submit();
              }}
            />
          }
        />

        <View
          style={{ flexDirection: "row", flexWrap: "wrap", gap: 18, alignItems: "flex-start" }}
        >
          <Panel style={{ flex: 2, minWidth: 320, gap: 14 }}>
            <AppText style={{ fontSize: 16, fontWeight: "700" }}>
              {t("projects.detail.tasksTitle")}
            </AppText>
            <Tabs
              items={[
                {
                  key: "list",
                  label: t("web.tabs.list"),
                  active: taskView === "list",
                  onPress: () => setTaskView("list"),
                },
                {
                  key: "board",
                  label: t("web.tabs.board"),
                  active: taskView === "board",
                  onPress: () => setTaskView("board"),
                },
                {
                  key: "calendar",
                  label: t("web.tabs.calendar"),
                  active: taskView === "calendar",
                  onPress: () => setTaskView("calendar"),
                },
              ]}
            />
            {tasksQuery.status === "pending" ? (
              <ActivityIndicator color={theme.colors.accent} />
            ) : null}
            {tasks.length === 0 && tasksQuery.status === "success" ? (
              <AppText tone="muted">{t("projects.detail.noTasks")}</AppText>
            ) : null}
            {taskView === "board" ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
                {taskGroups.map((group) => (
                  <View key={group.key} style={{ flex: 1, minWidth: 150, gap: 8 }}>
                    <TagLabel>{t(group.labelKey)}</TagLabel>
                    {tasks
                      .filter((task) => task.status === group.key)
                      .map((task) => (
                        <RowBox key={task.id} style={{ gap: 4 }}>
                          <AppText style={{ fontSize: 13, fontWeight: "600" }} numberOfLines={2}>
                            {task.title}
                          </AppText>
                          {task.priority === "NONE" ? null : (
                            <View style={{ alignSelf: "flex-start" }}>
                              <PriorityTag
                                priority={task.priority}
                                label={t(`tasks.priority.${task.priority}`)}
                              />
                            </View>
                          )}
                        </RowBox>
                      ))}
                  </View>
                ))}
              </View>
            ) : taskView === "calendar" ? (
              <View style={{ gap: 8 }}>
                {[...tasks]
                  .sort((left, right) =>
                    (left.dueDate ?? "9999-99-99").localeCompare(right.dueDate ?? "9999-99-99"),
                  )
                  .map((task) => (
                    <RowBox
                      key={task.id}
                      style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
                    >
                      <AppText tone="muted" style={{ fontSize: 12, minWidth: 84 }}>
                        {task.dueDate ?? "—"}
                      </AppText>
                      <AppText style={{ flex: 1, fontSize: 13, fontWeight: "600" }}>
                        {task.title}
                      </AppText>
                    </RowBox>
                  ))}
              </View>
            ) : (
              <View style={{ gap: 12 }}>
                {tasks.map((task) => (
                  <View
                    key={task.id}
                    style={{
                      gap: 6,
                      padding: 14,
                      borderRadius: 14,
                      borderWidth: theme.border.width,
                      borderColor: theme.colors.border,
                      backgroundColor: theme.colors.bg.surface,
                      ...(isWebWide
                        ? { boxShadow: theme.elevation.sm.boxShadow }
                        : theme.elevation.sm.shadow),
                    }}
                  >
                    <AppText style={{ fontSize: 15, fontWeight: "700" }}>{task.title}</AppText>
                    <AppText tone="muted" style={{ fontSize: 12 }}>
                      {task.dueDate === undefined
                        ? t(`tasks.status.${task.status}`)
                        : `${relativeDue(
                            task.dueDate,
                            {
                              today: t("dates.today"),
                              tomorrow: t("dates.tomorrow"),
                            },
                            i18n.language,
                          )} · ${t(`tasks.priority.${task.priority}`)}`}
                    </AppText>
                    {task.priority === "NONE" ? null : (
                      <View style={{ alignSelf: "flex-start" }}>
                        <PriorityTag
                          priority={task.priority}
                          label={t(`tasks.priority.short.${task.priority}`)}
                        />
                      </View>
                    )}
                  </View>
                ))}
              </View>
            )}
          </Panel>

          <Panel style={{ flex: 1, minWidth: 260, gap: 14 }}>
            <View style={{ gap: 6 }}>
              <AppText style={{ fontSize: 16, fontWeight: "700" }}>
                {t("projects.detail.aboutTitle")}
              </AppText>
              <AppText tone="muted" style={{ fontSize: 13, lineHeight: 19 }}>
                {project.description === null || project.description === undefined
                  ? t("projects.detail.noDescription")
                  : project.description}
              </AppText>
            </View>
            <View style={{ gap: 6 }}>
              <AppText style={{ fontSize: 14, fontWeight: "700" }}>
                {t("projects.detail.progression")}
              </AppText>
              <AppText tone="muted" style={{ fontSize: 12.5 }}>
                {t("projects.detail.progressionValue", { done: doneTasks, total: totalTasks })}
              </AppText>
            </View>
            <View style={{ gap: 8 }}>
              <AppText style={{ fontSize: 14, fontWeight: "700" }}>
                {t("projects.detail.membersTitle")}
              </AppText>
              {members.length === 0 ? (
                <AppText tone="muted" style={{ fontSize: 12.5 }}>
                  {t("projects.detail.noMembers")}
                </AppText>
              ) : (
                members.map((member) => (
                  <AppText key={member.userId} tone="muted" style={{ fontSize: 12.5 }}>
                    {member.displayName} · {t(ROLE_KEYS[member.role] ?? "projects.detail.roleContributor")}
                  </AppText>
                ))
              )}
              <View style={{ alignSelf: "flex-start" }}>
                <ActionPill tone="soft" label={t("projects.detail.manageMembers")} onPress={() => {}} />
              </View>
            </View>
          </Panel>
        </View>

        <Panel style={{ gap: 14 }}>
          <AppText style={{ fontSize: 16, fontWeight: "700" }}>
            {t("projects.detail.formTitle")}
          </AppText>

          <View style={{ gap: 6 }}>
            <AppText tone="muted" style={{ fontSize: 12.5 }}>
              {t("projects.detail.fields.name")}
            </AppText>
            <Controller
              control={control}
              name="name"
              render={({ field: { onBlur, onChange, value } }) => (
                <TextInput
                  accessibilityLabel={t("projects.detail.fields.name")}
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  editable={!updateProject.isPending}
                  maxLength={80}
                  style={inputStyle}
                />
              )}
            />
          </View>

          <View style={{ gap: 6 }}>
            <AppText tone="muted" style={{ fontSize: 12.5 }}>
              {t("projects.detail.fields.description")}
            </AppText>
            <Controller
              control={control}
              name="description"
              render={({ field: { onBlur, onChange, value } }) => (
                <TextInput
                  accessibilityLabel={t("projects.detail.fields.description")}
                  multiline
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  editable={!updateProject.isPending}
                  style={{ ...inputStyle, minHeight: 88, paddingVertical: 10, textAlignVertical: "top" }}
                />
              )}
            />
          </View>

          <View style={{ gap: 8 }}>
            <AppText tone="muted" style={{ fontSize: 12.5 }}>
              {t("projects.detail.fields.color")}
            </AppText>
            <Controller
              control={control}
              name="color"
              render={({ field: { onChange, value } }) => (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{ checked: value === null }}
                    aria-checked={value === null}
                    accessibilityLabel={t("projects.colors.none")}
                    onPress={() => onChange(null)}
                    style={{
                      minHeight: 38,
                      paddingHorizontal: 14,
                      alignItems: "center",
                      justifyContent: "center",
                      borderRadius: 999,
                      borderWidth: value === null ? 2 : theme.border.width,
                      borderColor: value === null ? theme.colors.accent : colors.mistDeep,
                      backgroundColor:
                        value === null ? theme.colors.bg.surface : theme.colors.bg.canvas,
                    }}
                  >
                    <AppText tone="muted" style={{ fontSize: 12.5 }}>
                      {t("projects.colors.none")}
                    </AppText>
                  </Pressable>
                  {PROJECT_COLORS.map((color) => {
                    const isSelected = value === color;
                    const accent = projectAccent(color, theme.mode);
                    return (
                      <Pressable
                        key={color}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: isSelected }}
                        aria-checked={isSelected}
                        accessibilityLabel={t(`projects.colors.${color}`)}
                        onPress={() => onChange(color)}
                        style={{
                          minHeight: 38,
                          paddingHorizontal: 14,
                          alignItems: "center",
                          justifyContent: "center",
                          borderRadius: 999,
                          borderWidth: isSelected ? 2 : theme.border.width,
                          borderColor: isSelected ? accent.ink : colors.mistDeep,
                          backgroundColor: isSelected ? accent.surface : theme.colors.bg.canvas,
                        }}
                      >
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                          <View
                            style={{
                              width: 12,
                              height: 12,
                              borderRadius: 999,
                              backgroundColor: accent.ink,
                            }}
                          />
                          <AppText tone={isSelected ? "body" : "muted"} style={{ fontSize: 12.5 }}>
                            {t(`projects.colors.${color}`)}
                          </AppText>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            />
          </View>
        </Panel>

        <Panel style={{ gap: 10 }}>
          <AppText style={{ fontSize: 16, fontWeight: "700" }}>
            {t("projects.sharing.title")}
          </AppText>
          <ProjectSharing projectId={project.id} />
        </Panel>

        <Panel style={{ gap: 10 }}>
          <AppText style={{ fontSize: 16, fontWeight: "700" }}>
            {t("collaboration.members.workspaceTitle")}
          </AppText>
          <AppText tone="muted" style={{ fontSize: 12.5 }}>
            {t("collaboration.members.workspaceHint")}
          </AppText>
          <WorkspaceMembers />
        </Panel>

        <Panel style={{ gap: 10 }}>
          <AppText style={{ fontSize: 16, fontWeight: "700" }}>
            {t("projects.sections.title")}
          </AppText>
          <AppText tone="muted" style={{ fontSize: 12.5 }}>
            {t("projects.sections.hint")}
          </AppText>

          {sections.length === 0 ? (
            <AppText tone="muted">{t("projects.sections.empty")}</AppText>
          ) : null}

          {sections.map((section) => (
            <View key={section.id} style={{ gap: theme.spacing.xs }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
                <TextInput
                  accessibilityLabel={t("projects.sections.rename")}
                  value={sectionNames[section.id] ?? section.name}
                  onChangeText={(value) =>
                    setSectionNames((current) => ({ ...current, [section.id]: value }))
                  }
                  maxLength={60}
                  editable={!renameSection.isPending}
                  style={{ ...inputStyle, flex: 1, minWidth: 0, minHeight: 40 }}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("projects.sections.save")}
                  disabled={renameSection.isPending}
                  onPress={() =>
                    renameSection.mutate({
                      section,
                      name: sectionNames[section.id] ?? section.name,
                    })
                  }
                  style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: theme.spacing.xs }}
                >
                  <AppText tone="muted">{t("projects.sections.save")}</AppText>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("projects.sections.remove")}
                  disabled={deleteSection.isPending}
                  onPress={() => setConfirmingSectionId(section.id)}
                  style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: theme.spacing.xs }}
                >
                  <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
                    {confirmingSectionId === section.id
                      ? t("projects.sections.confirmRemove")
                      : t("projects.sections.remove")}
                  </AppText>
                </Pressable>
              </View>
            </View>
          ))}

          <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
            <TextInput
              accessibilityLabel={t("projects.sections.name")}
              placeholder={t("projects.sections.name")}
              placeholderTextColor={theme.colors.text.muted}
              value={newSection}
              onChangeText={setNewSection}
              maxLength={60}
              editable={!createSection.isPending}
              style={{ ...inputStyle, flex: 1, minWidth: 0, minHeight: 40 }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("projects.sections.add")}
              disabled={createSection.isPending}
              onPress={() => {
                const name = newSection.trim();
                if (name.length === 0) {
                  return;
                }
                createSection.mutate(name, { onSuccess: () => setNewSection("") });
              }}
              style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: theme.spacing.xs }}
            >
              <AppText tone="muted">{t("projects.sections.add")}</AppText>
            </Pressable>
          </View>

          {createSection.isError || renameSection.isError || deleteSection.isError ? (
            <AppText
              accessibilityLiveRegion="polite"
              tone="muted"
              style={{ color: theme.colors.state.danger }}
            >
              {t(
                appErrorMessageKey(
                  createSection.error ?? renameSection.error ?? deleteSection.error,
                ),
              )}
            </AppText>
          ) : null}
        </Panel>

        {messageKey === null ? null : (
          <AppText
            accessibilityLiveRegion="polite"
            tone="muted"
            style={{ color: theme.colors.state.danger }}
          >
            {t(messageKey)}
          </AppText>
        )}

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          <View style={{ flex: 1, minWidth: 180 }}>
            <ActionPill
              tone="primary"
              label={t("projects.detail.save")}
              disabled={updateProject.isPending}
              onPress={() => {
                void submit();
              }}
            />
          </View>
          <ActionPill
            label={
              project.archivedAt === null
                ? t("projects.detail.archive")
                : t("projects.detail.unarchive")
            }
            disabled={updateProject.isPending}
            onPress={() => {
              void toggleArchive();
            }}
          />
          <ActionPill
            label={
              isConfirmingDelete ? t("projects.detail.confirmDelete") : t("projects.detail.delete")
            }
            disabled={deleteProject.isPending}
            onPress={() => {
              void confirmDelete();
            }}
          />
        </View>
      </ScrollView>
    </Screen>
  );
}
