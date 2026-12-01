import { projectNameSchema, type Project } from "@focus/contracts";
import { AppText, Card, Screen, useFocusTheme } from "@focus/ui";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, FlatList, Platform, Pressable, TextInput, View } from "react-native";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, FolderKanban } from "lucide-react-native";
import { DashboardCard } from "../../../components/web/DashboardCard";
import { appErrorMessageKey } from "../../../data/http/app-error";
import { useCreateProject, useProjects, useReorderProjects } from "../api/use-projects";

// RF-10 : liste, création et accès au détail. Les quatre états sont explicites ;
// la création reste en haut de l'écran pour ne pas cacher la liste.
export function ProjectsScreen() {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const projectsQuery = useProjects();
  const createProject = useCreateProject();
  const reorderProjects = useReorderProjects();
  const isWeb = Platform.OS === "web";
  const [name, setName] = useState("");
  const [isNameInvalid, setIsNameInvalid] = useState(false);
  const [reorderMode, setReorderMode] = useState(false);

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
    } catch {
      // L'erreur de mutation est affichée sous le formulaire.
    }
  }

  function renderProjectRow(item: Project, index: number) {
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
        <Card
          style={{
            flex: 1,
            flexDirection: "row",
            alignItems: "center",
            gap: theme.spacing.md,
            padding: theme.spacing.md,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("projects.open", { name: item.name })}
            onPress={() => {
              router.push({ pathname: "/projects/[id]", params: { id: item.id } });
            }}
            onLongPress={() => setReorderMode(true)}
            style={({ pressed }) => ({
              flex: 1,
              minHeight: 44,
              flexDirection: "row",
              alignItems: "center",
              gap: theme.spacing.md,
              opacity: pressed ? 0.75 : 1,
            })}
          >
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: theme.radii.md,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor:
                  item.archivedAt === null ? theme.colors.bg.purple : theme.colors.bg.surfaceAlt,
              }}
            >
              <FolderKanban
                size={20}
                strokeWidth={1.9}
                color={
                  item.archivedAt === null ? theme.colors.text.purple : theme.colors.text.muted
                }
              />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <AppText numberOfLines={1} style={{ fontWeight: "600" }}>
                {item.name}
              </AppText>
              <AppText tone="muted">
                {item.archivedAt === null ? t("projects.active") : t("projects.archived")}
              </AppText>
            </View>
            <ChevronRight size={18} color={theme.colors.text.muted} strokeWidth={1.9} />
          </Pressable>
        </Card>

        {reorderMode ? (
          <View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("projects.reorder.up", { name: item.name })}
              onPress={() => move(index, -1)}
              style={{
                minHeight: 44,
                minWidth: 44,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {isWeb ? <ArrowUp size={16} color={theme.colors.text.muted} /> : <AppText>↑</AppText>}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("projects.reorder.down", { name: item.name })}
              onPress={() => move(index, 1)}
              style={{
                minHeight: 44,
                minWidth: 44,
                alignItems: "center",
                justifyContent: "center",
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
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: theme.spacing.sm }}
        >
          <AppText tone="title">{t("projects.error.title")}</AppText>
          <AppText tone="muted" style={{ textAlign: "center" }}>
            {t(appErrorMessageKey(projectsQuery.error))}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("projects.error.retry")}
            onPress={() => {
              void projectsQuery.refetch();
            }}
            style={{
              minHeight: 44,
              paddingHorizontal: theme.spacing.xl,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: theme.radii.pill,
              backgroundColor: theme.colors.accent,
            }}
          >
            <AppText style={{ color: theme.colors.text.onAccent, fontWeight: "600" }}>
              {t("projects.error.retry")}
            </AppText>
          </Pressable>
        </View>
      );
    }

    if (projectsQuery.data.length === 0) {
      return (
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: theme.spacing.xs }}
        >
          <AppText tone="title">{t("projects.empty.title")}</AppText>
          <AppText tone="muted" style={{ textAlign: "center" }}>
            {t("projects.empty.body")}
          </AppText>
        </View>
      );
    }

    if (isWeb) {
      return (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.md }}>
          {projectsQuery.data.map((item, index) => (
            <View
              key={item.id}
              style={{ flexBasis: "30%", flexGrow: 1, minWidth: 260, maxWidth: 420 }}
            >
              {renderProjectRow(item, index)}
            </View>
          ))}
        </View>
      );
    }

    return (
      <FlatList
        data={projectsQuery.data}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingBottom: theme.spacing.xl, gap: theme.spacing.sm }}
        renderItem={({ item, index }) => renderProjectRow(item, index)}
      />
    );
  }

  return (
    <Screen style={isWeb ? { padding: theme.spacing["2xl"] } : undefined}>
      <View style={{ flex: 1, gap: theme.spacing.lg }}>
        <View style={{ gap: theme.spacing.xs }}>
          <AppText tone="display">{t("projects.title")}</AppText>
        </View>

        <DashboardCard style={{ gap: theme.spacing.md }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: theme.spacing.sm,
            }}
          >
            <AppText tone="title">{t("projects.create.label")}</AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: reorderMode }}
              accessibilityLabel={t("projects.reorder.toggle")}
              onPress={() => setReorderMode((value) => !value)}
              style={{
                minHeight: 40,
                flexDirection: "row",
                alignItems: "center",
                gap: theme.spacing.xs,
                paddingHorizontal: theme.spacing.md,
                borderRadius: theme.radii.pill,
                backgroundColor: reorderMode ? theme.colors.accent : theme.colors.bg.surfaceAlt,
              }}
            >
              <ArrowUpDown
                size={14}
                color={reorderMode ? theme.colors.text.onAccent : theme.colors.text.muted}
                strokeWidth={2}
              />
              <AppText
                style={{
                  fontSize: theme.typography.xs.size,
                  color: reorderMode ? theme.colors.text.onAccent : theme.colors.text.muted,
                  fontWeight: "600",
                }}
              >
                {t("projects.reorder.toggle")}
              </AppText>
            </Pressable>
          </View>

          <View style={{ gap: theme.spacing.xs }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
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
                  minHeight: 48,
                  paddingHorizontal: theme.spacing.md,
                  borderRadius: theme.radii.md,
                  borderWidth: theme.border.width,
                  borderColor: theme.colors.border,
                  backgroundColor: theme.colors.bg.surfaceAlt,
                  color: theme.colors.text.primary,
                  fontFamily: theme.fontFamilies.text,
                  fontSize: theme.typography.md.size,
                  outline :"none"
                }}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("projects.create.submit")}
                disabled={createProject.isPending}
                onPress={() => {
                  void handleCreate();
                }}
                style={{
                  minHeight: 48,
                  minWidth: 44,
                  paddingHorizontal: theme.spacing.xl,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: theme.radii.pill,
                  backgroundColor: theme.colors.accent,
                  opacity: createProject.isPending ? 0.6 : 1,
                }}
              >
                <AppText style={{ color: theme.colors.text.onAccent, fontWeight: "700" }}>
                  {t("projects.create.submit")}
                </AppText>
              </Pressable>
            </View>

            {isNameInvalid ? (
              <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
                {t("projects.create.invalid")}
              </AppText>
            ) : null}
            {createProject.isError ? (
              <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
                {t(appErrorMessageKey(createProject.error))}
              </AppText>
            ) : null}
          </View>
        </DashboardCard>

        {renderBody()}
      </View>
    </Screen>
  );
}
