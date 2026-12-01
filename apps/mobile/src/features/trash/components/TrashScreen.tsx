import { AppText, Card, Screen, useFocusTheme } from "@focus/ui";
import { RotateCcw, Trash2 } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Platform, Pressable, ScrollView, View } from "react-native";
import { appErrorMessageKey } from "../../../data/http/app-error";
import { useRestoreProject } from "../../projects/api/use-projects";
import { useRestoreTask, useTrash } from "../../tasks/api/use-tasks";

// RF-29 : toute suppression est réversible pendant 30 jours.
export function TrashScreen() {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const trash = useTrash();
  const restoreTask = useRestoreTask();
  const restoreProject = useRestoreProject();

  if (trash.status === "pending") {
    return (
      <Screen>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator color={theme.colors.accent} />
        </View>
      </Screen>
    );
  }

  if (trash.status === "error") {
    return (
      <Screen>
        <AppText tone="title">{t("trash.error")}</AppText>
        <AppText tone="muted">{t(appErrorMessageKey(trash.error))}</AppText>
      </Screen>
    );
  }

  const isEmpty = trash.data.tasks.length === 0 && trash.data.projects.length === 0;

  return (
    <Screen style={{ padding: 0 }}>
      <ScrollView
        contentContainerStyle={
          Platform.OS === "web"
            ? {
                padding: theme.spacing["2xl"],
                gap: theme.spacing.lg,
                width: "100%",
                maxWidth: 960,
                alignSelf: "center",
              }
            : { padding: theme.spacing.xl, gap: theme.spacing.lg }
        }
      >
        <View style={{ gap: theme.spacing.xs }}>
          <AppText tone="display">{t("trash.title")}</AppText>
          <AppText tone="muted">{t("trash.hint")}</AppText>
        </View>

        {isEmpty ? (
          <Card style={{ alignItems: "center", gap: theme.spacing.sm }}>
            <View
              style={{
                width: 56,
                height: 56,
                borderRadius: theme.radii.pill,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: theme.colors.bg.surfaceAlt,
              }}
            >
              <Trash2 size={24} color={theme.colors.text.muted} strokeWidth={1.8} />
            </View>
            <AppText tone="muted" style={{ textAlign: "center" }}>
              {t("trash.empty")}
            </AppText>
          </Card>
        ) : null}

        {trash.data.projects.length > 0 ? (
          <View style={{ gap: theme.spacing.sm }}>
            <AppText tone="title">{t("trash.projects")}</AppText>
            {trash.data.projects.map((project) => (
              <Row
                key={project.id}
                label={project.name}
                action={t("trash.restore")}
                onPress={() => restoreProject.mutate(project.id)}
              />
            ))}
          </View>
        ) : null}

        {trash.data.tasks.length > 0 ? (
          <View style={{ gap: theme.spacing.sm }}>
            <AppText tone="title">{t("trash.tasks")}</AppText>
            {trash.data.tasks.map((task) => (
              <Row
                key={task.id}
                label={task.title}
                action={t("trash.restore")}
                onPress={() => restoreTask.mutate(task.id)}
              />
            ))}
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function Row({
  label,
  action,
  onPress,
}: {
  readonly label: string;
  readonly action: string;
  readonly onPress: () => void;
}) {
  const theme = useFocusTheme();
  return (
    <Card
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        gap: theme.spacing.sm,
        paddingVertical: theme.spacing.sm,
        paddingHorizontal: theme.spacing.md,
      }}
    >
      <AppText style={{ flex: 1, fontWeight: "600" }}>{label}</AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${action} ${label}`}
        onPress={onPress}
        style={{
          minHeight: 44,
          flexDirection: "row",
          alignItems: "center",
          gap: theme.spacing.xs,
          paddingHorizontal: theme.spacing.md,
          borderRadius: theme.radii.pill,
          backgroundColor: theme.colors.bg.surfaceAlt,
        }}
      >
        <RotateCcw size={14} color={theme.colors.accent} strokeWidth={2.2} />
        <AppText style={{ color: theme.colors.accent, fontWeight: "600" }}>{action}</AppText>
      </Pressable>
    </Card>
  );
}
