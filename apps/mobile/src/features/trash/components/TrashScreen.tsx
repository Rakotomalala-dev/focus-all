import { AppText, Screen, useFocusTheme } from "@focus/ui";
import { Trash2 } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, View } from "react-native";
import { useIsMobileLayout } from "../../../components/layout/use-mobile-layout";
import { ActionPill, PageHeader, Panel } from "../../../components/web/web-kit";
import { appErrorMessageKey } from "../../../data/http/app-error";
import { useRestoreProject } from "../../projects/api/use-projects";
import { useRestoreTask, useTrash } from "../../tasks/api/use-tasks";

// RF-29 : toute suppression est réversible pendant 30 jours.
export function TrashScreen() {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const isMobileLayout = useIsMobileLayout();
  const trash = useTrash();
  const restoreTask = useRestoreTask();
  const restoreProject = useRestoreProject();
  const [showPurgeInfo, setShowPurgeInfo] = useState(false);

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

  function deletedAgo(iso: string): string {
    const date = new Date(iso);
    const diffDays = Math.floor((Date.now() - date.getTime()) / 86_400_000);
    if (!Number.isFinite(diffDays) || diffDays <= 0) return t("trash.deletedToday");
    return t("trash.deletedAgo", { count: diffDays });
  }

  return (
    <Screen>
      <View style={{ flex: 1, width: "100%", maxWidth: 1100, alignSelf: "center", gap: 18 }}>
                <PageHeader
          title={t("trash.title")}
          subtitle={t(isMobileLayout ? "trash.mobileSubtitle" : "trash.hint")}
          right={
            <ActionPill
              label={t("trash.emptyTrash")}
              onPress={() => setShowPurgeInfo((value) => !value)}
            />
          }
        />

        {showPurgeInfo ? (
          <AppText tone="muted" style={{ fontSize: 12 }} accessibilityLiveRegion="polite">
            {t("trash.emptyTrashInfo")}
          </AppText>
        ) : null}

        <View
          style={{
            flexDirection: isMobileLayout ? "column" : "row",
            flexWrap: "wrap",
            gap: 18,
            alignItems: isMobileLayout ? "stretch" : "flex-start",
          }}
        >
          <Panel
            style={
              isMobileLayout
                ? { gap: 12, padding: 16, width: "100%" }
                : { flex: 2, minWidth: 320, gap: 12, padding: 20 }
            }
          >
            {isMobileLayout ? null : (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  borderBottomWidth: theme.border.width,
                  borderBottomColor: theme.colors.border,
                }}
              >
                <View
                  style={{
                    paddingVertical: 10,
                    borderBottomWidth: 2,
                    borderBottomColor: theme.colors.accent,
                    marginBottom: -1,
                  }}
                >
                  <AppText style={{ fontSize: 13.5, fontWeight: "700" }}>
                    {t("trash.tasksShort")}
                  </AppText>
                </View>
                <AppText tone="muted">·</AppText>
                <View style={{ paddingVertical: 10 }}>
                  <AppText tone="muted" style={{ fontSize: 13.5, fontWeight: "500" }}>
                    {t("trash.projectsShort")}
                  </AppText>
                </View>
              </View>
            )}

            {isEmpty ? (
              <View style={{ alignItems: "center", gap: 10, paddingVertical: 36 }}>
                <View
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: 99,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: theme.colors.bg.canvas,
                  }}
                >
                  <Trash2 size={22} color={theme.colors.text.muted} strokeWidth={1.8} />
                </View>
                <AppText tone="muted" style={{ textAlign: "center" }}>
                  {t("trash.empty")}
                </AppText>
              </View>
            ) : null}

            {trash.data.tasks.map((task) => (
              <Row
                key={task.id}
                label={task.title}
                meta={t("trash.taskMeta", { when: deletedAgo(task.updatedAt) })}
                action={t("trash.restore")}
                onPress={() => restoreTask.mutate(task.id)}
              />
            ))}

            {trash.data.projects.map((project) => (
              <Row
                key={project.id}
                label={project.name}
                meta={t("trash.projectMeta", { when: deletedAgo(project.updatedAt) })}
                action={t("trash.restore")}
                onPress={() => restoreProject.mutate(project.id)}
              />
            ))}
          </Panel>

          {isMobileLayout ? null : (
            <Panel style={{ flex: 1, minWidth: 250, gap: 10, padding: 20 }}>
              <AppText style={{ fontSize: 15, fontWeight: "700", color: theme.colors.text.primary }}>
                {t("trash.aboutTitle")}
              </AppText>
              <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 19 }}>
                {t("trash.aboutBody")}
              </AppText>
            </Panel>
          )}
        </View>
        {isMobileLayout ? (
          <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 19 }}>
            {t("trash.aboutBody")}
          </AppText>
        ) : null}
      </View>
    </Screen>
  );
}

function Row({
  label,
  meta,
  action,
  onPress,
}: {
  readonly label: string;
  readonly meta: string;
  readonly action: string;
  readonly onPress: () => void;
}) {
  const theme = useFocusTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        minHeight: 62,
        paddingVertical: 10,
        borderBottomWidth: theme.border.width,
        borderBottomColor: theme.colors.border,
      }}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <AppText numberOfLines={1} style={{ fontSize: 14.5, fontWeight: "700" }}>
          {label}
        </AppText>
        <AppText tone="muted" style={{ fontSize: 11.5 }}>
          {meta}
        </AppText>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${action} ${label}`}
        onPress={onPress}
        style={{
          minHeight: 38,
          justifyContent: "center",
          paddingHorizontal: 14,
          borderRadius: 10,
          backgroundColor: theme.colors.bg.purple,
        }}
      >
        <AppText style={{ color: theme.colors.text.link, fontSize: 13, fontWeight: "600" }}>
          {action}
        </AppText>
      </Pressable>
    </View>
  );
}
