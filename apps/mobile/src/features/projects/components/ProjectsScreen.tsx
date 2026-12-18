import { projectNameSchema, type Project } from "@focus/contracts";
import { colors } from "@focus/design-tokens";
import { AppText, Screen, useFocusTheme } from "@focus/ui";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, TextInput, View } from "react-native";
import { useIsMobileLayout } from "../../../components/layout/use-mobile-layout";
import { ArrowDown, ArrowUp, ArrowUpDown, Plus } from "lucide-react-native";
import { ActionPill, Bar, PageHeader, Panel, SoftTag } from "../../../components/web/web-kit";
import { appErrorMessageKey } from "../../../data/http/app-error";
import { useCreateProject, useProjects, useReorderProjects } from "../api/use-projects";
import { useTasks } from "../../tasks/api/use-tasks";

// RF-10 : liste, création et accès au détail. Les quatre états sont explicites ;
// la création reste en haut de l'écran pour ne pas cacher la liste.
export function ProjectsScreen() {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const isWeb = !useIsMobileLayout();
  const projectsQuery = useProjects();
  const createProject = useCreateProject();
  const reorderProjects = useReorderProjects();
  const [name, setName] = useState("");
  const [isNameInvalid, setIsNameInvalid] = useState(false);
  const [reorderMode, setReorderMode] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  function move(index: number, direction: -1 | 1): void {
    const items = projectsQuery.data ?? [];
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const ids = items.map((item) => item.id);
    const [moved] = ids.splice(index, 1);
    if (moved === undefined) return;
    ids.splice(target, 0, moved);
    reorderProjects.mutate(ids);
  }

  async function handleCreate(): Promise<void> {
    if (!projectNameSchema.safeParse(name).success) {
      setIsNameInvalid(true);
      return;
    }
    setIsNameInvalid(false);
    try {
      await createProject.mutateAsync({ name });
      setName("");
      setCreateOpen(false);
    } catch {
      // L'erreur de mutation est affichée sous le formulaire.
    }
  }

  function renderProjectCard(item: Project, index: number) {
    return (
      <WebProjectCard
        key={item.id}
        item={item}
        index={index}
        reorderMode={reorderMode}
        onMove={move}
        onReorderStart={() => setReorderMode(true)}
        onOpen={() => {
          router.push({ pathname: "/projects/[id]", params: { id: item.id } });
        }}
      />
    );
  }

  function renderBody() {
    if (projectsQuery.status === "pending") {
      return (
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: theme.spacing.sm }}
        >
          <ActivityIndicator color={theme.colors.accent} />
          <AppText tone="muted">{t("projects.loading")}</AppText>
        </View>
      );
    }

    if (projectsQuery.status === "error") {
      return (
        <Panel style={{ alignItems: "center", gap: 10, paddingVertical: 30 }}>
          <AppText tone="title">{t("projects.error.title")}</AppText>
          <AppText tone="muted" style={{ textAlign: "center" }}>
            {t(appErrorMessageKey(projectsQuery.error))}
          </AppText>
          <ActionPill
            label={t("projects.error.retry")}
            tone="primary"
            onPress={() => {
              void projectsQuery.refetch();
            }}
          />
        </Panel>
      );
    }

    if (projectsQuery.data.length === 0) {
      return (
        <Panel style={{ alignItems: "center", gap: 6, paddingVertical: 30 }}>
          <AppText tone="title">{t("projects.empty.title")}</AppText>
          <AppText tone="muted" style={{ textAlign: "center" }}>
            {t("projects.empty.body")}
          </AppText>
        </Panel>
      );
    }

    return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16 }}>
        {projectsQuery.data.map(renderProjectCard)}
      </View>
    );
  }

  if (isWeb) {
    return (
      <Screen>
        <View style={{ flex: 1, width: "100%", maxWidth: 1100, alignSelf: "center", gap: 18 }}>
          <PageHeader
            title={t("projects.title")}
            subtitle={t("projects.web.subtitle")}
            right={
              <ActionPill
                label={t("projects.web.newProject")}
                icon={Plus}
                onPress={() => setCreateOpen((value) => !value)}
              />
            }
          />
          {createOpen ? (
            <Panel style={{ gap: 10 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <TextInput
                  accessibilityLabel={t("projects.create.label")}
                  placeholder={t("projects.create.placeholder")}
                  placeholderTextColor={theme.colors.text.muted}
                  value={name}
                  onChangeText={setName}
                  editable={!createProject.isPending}
                  maxLength={80}
                  style={{
                    flex: 1,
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
                <ActionPill
                  label={t("projects.create.submit")}
                  accessibilityLabel={t("projects.create.submit")}
                  tone="primary"
                  disabled={createProject.isPending}
                  onPress={() => {
                    void handleCreate();
                  }}
                />
                <ActionPill
                  label={t("projects.web.cancelCreate")}
                  onPress={() => setCreateOpen(false)}
                />
              </View>
              {isNameInvalid ? (
                <AppText style={{ color: theme.colors.state.danger, fontSize: 12 }}>
                  {t("projects.create.invalid")}
                </AppText>
              ) : null}
              {createProject.isError ? (
                <AppText style={{ color: theme.colors.state.danger, fontSize: 12 }}>
                  {t(appErrorMessageKey(createProject.error))}
                </AppText>
              ) : null}
            </Panel>
          ) : null}
          {renderBody()}
        </View>
      </Screen>
    );
  }
  return (
    <Screen>
      <View style={{ flex: 1, width: "100%", maxWidth: 1100, alignSelf: "center", gap: 18 }}>
        <PageHeader
          title={t("projects.title")}
          subtitle={t("projects.subtitle")}
          right={
            <ActionPill
              label={t("projects.reorder.toggle")}
              icon={ArrowUpDown}
              selected={reorderMode}
              onPress={() => setReorderMode((value) => !value)}
            />
          }
        />

        <Panel style={{ gap: 10 }}>
          <AppText style={{ fontSize: 13, fontWeight: "600", color: theme.colors.text.primary }}>
            {t("projects.create.label")}
          </AppText>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <TextInput
              accessibilityLabel={t("projects.create.label")}
              placeholder={t("projects.create.placeholder")}
              placeholderTextColor={theme.colors.text.muted}
              value={name}
              onChangeText={setName}
              editable={!createProject.isPending}
              maxLength={80}
              style={{
                flex: 1,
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
            <ActionPill
              label={t("projects.create.submit")}
              accessibilityLabel={t("projects.create.submit")}
              tone="primary"
              disabled={createProject.isPending}
              onPress={() => {
                void handleCreate();
              }}
            />
          </View>

          {isNameInvalid ? (
            <AppText style={{ color: theme.colors.state.danger, fontSize: 12 }}>
              {t("projects.create.invalid")}
            </AppText>
          ) : null}
          {createProject.isError ? (
            <AppText style={{ color: theme.colors.state.danger, fontSize: 12 }}>
              {t(appErrorMessageKey(createProject.error))}
            </AppText>
          ) : null}
        </Panel>

        {renderBody()}
      </View>
    </Screen>
  );
}


function WebProjectCard({
  item,
  index,
  reorderMode,
  onMove,
  onReorderStart,
  onOpen,
}: {
  readonly item: Project;
  readonly index: number;
  readonly reorderMode: boolean;
  readonly onMove: (index: number, direction: -1 | 1) => void;
  readonly onReorderStart: () => void;
  readonly onOpen: () => void;
}) {
  const { t, i18n } = useTranslation();
  const isWeb = !useIsMobileLayout();
  const tasksQuery = useTasks({
    projectId: item.id,
    includeCompleted: true,
    limit: 100,
    sort: "MANUAL",
  });
  const tasks =
    tasksQuery.status === "success"
      ? tasksQuery.data.items.filter((task) => task.status !== "CANCELLED")
      : [];
  const done = tasks.filter((task) => task.status === "DONE").length;
  const total = tasks.length;
  let latest = item.updatedAt;
  for (const task of tasks) {
    if (task.updatedAt > latest) latest = task.updatedAt;
  }
  const activity = lastActivityWhen(
    latest,
    () => t("projects.web.activityToday"),
    () => t("projects.web.activityYesterday"),
    i18n.language,
  );
  return (
    <View style={{ flexBasis: "30%", flexGrow: 1, minWidth: 260, maxWidth: 420 }}>
      <Panel style={{ gap: 12, padding: 20 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("projects.open", { name: item.name })}
          onPress={onOpen}
          onLongPress={onReorderStart}
          style={({ pressed }) => ({ gap: 12, opacity: pressed ? 0.8 : 1 })}
        >
          <View style={{ flexDirection: "row" }}>
            <SoftTag color={item.color} label={isWeb ? t("projects.web.badge") : t("projects.active")} />
          </View>
          <AppText numberOfLines={1} style={{ fontSize: 15, fontWeight: "700" }}>
            {item.name}
          </AppText>
          <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 18 }} numberOfLines={2}>
            {item.description === null || item.description === undefined
              ? t("projects.detail.noDescription")
              : item.description}
          </AppText>
          <View style={{ gap: 8 }}>
            <AppText style={{ fontSize: 13.5, fontWeight: "700" }}>
              {t("projects.web.tasksCount", { done, total, count: total })}
            </AppText>
            <Bar
              ratio={total === 0 ? 0 : done / total}
              height={6}
              fill={item.color}
              track={colors.mistDeep}
            />
          </View>
          <AppText tone="muted" style={{ fontSize: 11.5 }}>
            {t("projects.web.lastActivity", { when: activity })}
          </AppText>
        </Pressable>
        {reorderMode ? (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <ActionPill
              label=""
              icon={ArrowUp}
              iconOnly
              accessibilityLabel={t("projects.reorder.up", { name: item.name })}
              onPress={() => onMove(index, -1)}
            />
            <ActionPill
              label=""
              icon={ArrowDown}
              iconOnly
              accessibilityLabel={t("projects.reorder.down", { name: item.name })}
              onPress={() => onMove(index, 1)}
            />
          </View>
        ) : null}
      </Panel>
    </View>
  );
}

function lastActivityWhen(
  iso: string,
  today: () => string,
  yesterday: () => string,
  locale: string,
): string {
  const date = new Date(iso);
  const now = new Date();
  const dayStart = (value: Date): number =>
    new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const diffDays = Math.round((dayStart(now) - dayStart(date)) / 86400000);
  if (diffDays <= 0) return today();
  if (diffDays === 1) return yesterday();
  return new Intl.DateTimeFormat(locale, { weekday: "long" }).format(date);
}
