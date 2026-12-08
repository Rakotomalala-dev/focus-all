import type { SavedViewFilters } from "@focus/contracts";
import { AppText, useFocusTheme } from "@focus/ui";
import { Star, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, TextInput, View } from "react-native";
import { appErrorMessageKey } from "../../../data/http/app-error";
import {
  useCreateSavedView,
  useDeleteSavedView,
  useSavedViews,
  useUpdateSavedView,
} from "../api/use-saved-views";

type Props = {
  readonly filters: SavedViewFilters;
  readonly onApply: (filters: SavedViewFilters) => void;
};

// RF-14 : une combinaison de filtres nommée, épinglable et réutilisable. La
// vue ne stocke aucune tâche : l'appliquer remplace les filtres de la liste,
// qui reste la seule source des résultats.
export function SavedViewsSection({ filters, onApply }: Props) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const views = useSavedViews();
  const create = useCreateSavedView();
  const update = useUpdateSavedView();
  const remove = useDeleteSavedView();
  const [name, setName] = useState("");

  const error =
    views.status === "error"
      ? views.error
      : (create.error ?? update.error ?? remove.error);

  function submit(): void {
    const trimmed = name.trim();
    if (trimmed.length === 0) return;
    create.mutate({ name: trimmed, filters }, { onSuccess: () => setName("") });
  }

  function renderList() {
    if (views.status === "pending") {
      return (
        <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
          <ActivityIndicator color={theme.colors.accent} />
          <AppText tone="muted">{t("views.saved.loading")}</AppText>
        </View>
      );
    }

    if (views.status === "error") {
      return (
        <View style={{ gap: theme.spacing.xs }}>
          <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
            {t("views.saved.error")}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("views.saved.retry")}
            onPress={() => {
              void views.refetch();
            }}
            style={{
              minHeight: 44,
              alignSelf: "flex-start",
              justifyContent: "center",
              paddingHorizontal: theme.spacing.md,
              borderRadius: theme.radii.pill,
              borderWidth: theme.border.width,
              borderColor: theme.colors.border,
            }}
          >
            <AppText style={{ fontWeight: "600" }}>{t("views.saved.retry")}</AppText>
          </Pressable>
        </View>
      );
    }

    if (views.data.length === 0) {
      return <AppText tone="muted">{t("views.saved.empty")}</AppText>;
    }

    return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.xs }}>
        {views.data.map((view) => (
          <View
            key={view.id}
            style={{
              flexDirection: "row",
              alignItems: "center",
              borderRadius: theme.radii.pill,
              borderWidth: theme.border.width,
              borderColor: view.pinned ? theme.colors.accent : theme.colors.border,
              backgroundColor: theme.colors.bg.surfaceAlt,
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("views.saved.apply", { name: view.name })}
              onPress={() => onApply(view.filters)}
              style={{
                minHeight: 44,
                maxWidth: 220,
                justifyContent: "center",
                paddingLeft: theme.spacing.lg,
                paddingRight: theme.spacing.xs,
              }}
            >
              <AppText numberOfLines={1} style={{ fontWeight: view.pinned ? "700" : "500" }}>
                {view.name}
              </AppText>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: view.pinned }}
              accessibilityLabel={t(view.pinned ? "views.saved.unpin" : "views.saved.pin", {
                name: view.name,
              })}
              disabled={update.isPending}
              onPress={() => update.mutate({ id: view.id, patch: { pinned: !view.pinned } })}
              style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
            >
              <Star
                size={16}
                strokeWidth={1.5}
                color={view.pinned ? theme.colors.accent : theme.colors.text.muted}
                fill={view.pinned ? theme.colors.accent : "none"}
              />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("views.saved.remove", { name: view.name })}
              disabled={remove.isPending}
              onPress={() => remove.mutate(view.id)}
              style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
            >
              <Trash2 size={16} strokeWidth={1.5} color={theme.colors.text.muted} />
            </Pressable>
          </View>
        ))}
      </View>
    );
  }

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <View style={{ gap: 2 }}>
        <AppText tone="title">{t("views.saved.title")}</AppText>
        <AppText tone="muted">{t("views.saved.hint")}</AppText>
      </View>

      {renderList()}

      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: theme.spacing.sm }}>
        <TextInput
          accessibilityLabel={t("views.saved.nameLabel")}
          placeholder={t("views.saved.namePlaceholder")}
          placeholderTextColor={theme.colors.text.muted}
          value={name}
          onChangeText={setName}
          onSubmitEditing={submit}
          style={{
            flex: 1,
            minWidth: 180,
            minHeight: 44,
            paddingHorizontal: theme.spacing.md,
            borderRadius: theme.radii.md,
            borderWidth: theme.border.width,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.bg.surfaceAlt,
            color: theme.colors.text.primary,
          }}
        />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("views.saved.save")}
          accessibilityState={{ disabled: create.isPending || name.trim().length === 0 }}
          disabled={create.isPending || name.trim().length === 0}
          onPress={submit}
          style={{
            minHeight: 44,
            justifyContent: "center",
            paddingHorizontal: theme.spacing.lg,
            borderRadius: theme.radii.pill,
            backgroundColor: theme.colors.accent,
            opacity: create.isPending || name.trim().length === 0 ? 0.6 : 1,
          }}
        >
          <AppText style={{ color: theme.colors.text.onAccent, fontWeight: "700" }}>
            {create.isPending ? t("views.saved.saving") : t("views.saved.save")}
          </AppText>
        </Pressable>
      </View>

      {error === null ? null : (
        <AppText accessibilityLiveRegion="polite" style={{ color: theme.colors.state.danger }}>
          {t(appErrorMessageKey(error))}
        </AppText>
      )}
    </View>
  );
}
