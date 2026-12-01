import { AppText, useFocusTheme } from "@focus/ui";
import type { TaskConflict } from "../../../data/offline/offline-store";
import type { ConflictResolution } from "../../../data/offline/conflict-resolution";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, View } from "react-native";
import { conflictHasMergeableLocal } from "../../../data/offline/conflict-resolution";
import { useOfflineConflicts, useResolveConflict } from "../api/use-offline";

// RF-63 : chaque conflit est présenté avec les deux versions et trois issues
// explicites. Aucune action n'est destructive par défaut, et le bouton de
// fusion n'apparaît que lorsqu'une description locale existe.
function descriptionOf(conflict: TaskConflict): string {
  return conflict.localTask?.description ?? "";
}

export function ConflictSection() {
  const theme = useFocusTheme();
  const { t, i18n } = useTranslation();
  const conflicts = useOfflineConflicts();
  const resolve = useResolveConflict();

  if (conflicts.status === "pending") return null;
  if (conflicts.status === "error") {
    return (
      <View style={{ gap: theme.spacing.sm }}>
        <AppText tone="title">{t("offline.conflicts.title")}</AppText>
        <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
          {t("offline.conflicts.error")}
        </AppText>
        <SectionAction
          label={t("offline.conflicts.retry")}
          onPress={() => {
            void conflicts.refetch();
          }}
        />
      </View>
    );
  }
  if (conflicts.data.length === 0) return null;

  function formatDate(iso: string): string {
    return new Intl.DateTimeFormat(i18n.language, {
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(iso));
  }

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <AppText tone="title">{t("offline.conflicts.title")}</AppText>
      <AppText tone="muted">{t("offline.conflicts.hint")}</AppText>

      {conflicts.data.map((conflict) => {
        const title = conflict.serverTask.title;
        const busy = resolve.isPending && resolve.variables?.id === conflict.id;
        const choose = (resolution: ConflictResolution): void => {
          resolve.mutate({ id: conflict.id, resolution });
        };

        return (
          <View
            key={conflict.id}
            style={{
              gap: theme.spacing.sm,
              padding: theme.spacing.md,
              borderWidth: theme.border.width,
              borderColor: theme.colors.border,
              borderRadius: theme.radii.md,
              backgroundColor: theme.colors.bg.surfaceAlt,
            }}
          >
            <AppText>{t("offline.conflicts.item", { title })}</AppText>
            <AppText tone="muted">
              {t("offline.conflicts.detectedAt", { date: formatDate(conflict.createdAt) })}
            </AppText>

            <View style={{ gap: theme.spacing.xs }}>
              <AppText tone="muted">{t("offline.conflicts.serverVersion")}</AppText>
              <AppText>{conflict.serverTask.title}</AppText>
              <AppText tone="muted">
                {conflict.serverTask.description ?? t("offline.conflicts.emptyDescription")}
              </AppText>
            </View>

            <View style={{ gap: theme.spacing.xs }}>
              <AppText tone="muted">{t("offline.conflicts.localVersion")}</AppText>
              {conflict.localTask === null ? (
                <AppText>{t("offline.conflicts.localDeleted")}</AppText>
              ) : (
                <>
                  <AppText>{conflict.localTask.title}</AppText>
                  <AppText tone="muted">
                    {descriptionOf(conflict).length === 0
                      ? t("offline.conflicts.emptyDescription")
                      : descriptionOf(conflict)}
                  </AppText>
                </>
              )}
            </View>

            <View style={{ gap: theme.spacing.xs }}>
              <SectionAction
                label={t("offline.conflicts.actionServer", { title })}
                onPress={() => {
                  choose("server");
                }}
                pending={busy}
              />
              <SectionAction
                label={t("offline.conflicts.actionLocal", { title })}
                onPress={() => {
                  choose("local");
                }}
                pending={busy}
              />
              {conflictHasMergeableLocal(conflict) ? (
                <SectionAction
                  label={t("offline.conflicts.actionMerge", { title })}
                  onPress={() => {
                    choose("merge");
                  }}
                  pending={busy}
                />
              ) : null}
            </View>
          </View>
        );
      })}

      {resolve.isError ? (
        <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
          {t("offline.conflicts.resolveError")}
        </AppText>
      ) : null}
    </View>
  );
}

type SectionActionProps = {
  readonly label: string;
  readonly onPress: () => void;
  readonly pending?: boolean;
};

function SectionAction({ label, onPress, pending }: SectionActionProps) {
  const theme = useFocusTheme();
  const disabled = pending === true;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        minHeight: 48,
        paddingHorizontal: theme.spacing.md,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: theme.radii.pill,
        borderWidth: theme.border.width,
        borderColor: "transparent",
        backgroundColor: theme.colors.bg.surface,
        opacity: disabled ? 0.6 : 1,
      }}
    >
      {disabled ? (
        <ActivityIndicator color={theme.colors.accent} />
      ) : (
        <AppText style={{ fontWeight: "600" }}>{label}</AppText>
      )}
    </Pressable>
  );
}
