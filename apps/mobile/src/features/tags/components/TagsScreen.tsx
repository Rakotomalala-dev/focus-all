import { AppText, Card, Screen, useFocusTheme } from "@focus/ui";
import { Hash, Pencil, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { appErrorMessageKey } from "../../../data/http/app-error";
import { useCreateTag, useDeleteTag, useTags, useUpdateTag } from "../api/use-tags";

export function TagsScreen() {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const tagsQuery = useTags();
  const createTag = useCreateTag();
  const updateTag = useUpdateTag();
  const deleteTag = useDeleteTag();
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  if (tagsQuery.status === "pending") {
    return (
      <Screen>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator color={theme.colors.accent} />
        </View>
      </Screen>
    );
  }

  if (tagsQuery.status === "error") {
    return (
      <Screen>
        <AppText tone="title">{t("tags.error")}</AppText>
        <AppText tone="muted">{t(appErrorMessageKey(tagsQuery.error))}</AppText>
      </Screen>
    );
  }

  const message = createTag.isError
    ? appErrorMessageKey(createTag.error)
    : updateTag.isError
      ? appErrorMessageKey(updateTag.error)
      : deleteTag.isError
        ? appErrorMessageKey(deleteTag.error)
        : null;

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
          <AppText tone="display">{t("tags.title")}</AppText>
          <AppText tone="muted">{t("tags.hint")}</AppText>
        </View>

        <Card style={{ gap: theme.spacing.sm }}>
          <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
            <View
              style={{
                flex: 1,
                minWidth: 0,
                minHeight: 48,
                flexDirection: "row",
                alignItems: "center",
                gap: theme.spacing.sm,
                paddingHorizontal: theme.spacing.md,
                borderRadius: theme.radii.md,
                backgroundColor: theme.colors.bg.surfaceAlt,
              }}
            >
              <Hash size={17} color={theme.colors.text.muted} strokeWidth={2} />
              <TextInput
                accessibilityLabel={t("tags.new")}
                placeholder={t("tags.new")}
                value={newName}
                onChangeText={setNewName}
                placeholderTextColor={theme.colors.text.muted}
                style={{
                  flex: 1,
                  minWidth: 0,
                  minHeight: 44,
                  color: theme.colors.text.primary,
                  fontFamily: theme.fontFamilies.text,
                  fontSize: theme.typography.md.size,
                  outline :"none"
                }}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("tags.create")}
              onPress={() => {
                if (newName.trim().length === 0) return;
                createTag.mutate({ name: newName.trim() }, { onSuccess: () => setNewName("") });
              }}
              style={{
                minHeight: 48,
                paddingHorizontal: theme.spacing.xl,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: theme.radii.pill,
                backgroundColor: theme.colors.accent,
              }}
            >
              <AppText style={{ color: theme.colors.text.onAccent, fontWeight: "700" }}>
                {t("tags.create")}
              </AppText>
            </Pressable>
          </View>
        </Card>

        {tagsQuery.data.length === 0 ? (
          <Card>
            <AppText tone="muted">{t("tags.empty")}</AppText>
          </Card>
        ) : null}

        <View style={{ gap: theme.spacing.sm }}>
          {tagsQuery.data.map((tag) => (
            <Card
              key={tag.id}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: theme.spacing.sm,
                paddingVertical: theme.spacing.sm,
                paddingHorizontal: theme.spacing.md,
              }}
            >
              {editingId === tag.id ? (
                <>
                  <TextInput
                    accessibilityLabel={t("tags.rename", { name: tag.name })}
                    value={editingName}
                    onChangeText={setEditingName}
                    autoFocus
                    style={{
                      flex: 1,
                      minHeight: 44,
                      paddingHorizontal: theme.spacing.md,
                      borderRadius: theme.radii.md,
                      backgroundColor: theme.colors.bg.surfaceAlt,
                      color: theme.colors.text.primary,
                    }}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("tags.save")}
                    onPress={() => {
                      updateTag.mutate(
                        { id: tag.id, patch: { name: editingName.trim() } },
                        {
                          onSuccess: () => {
                            setEditingId(null);
                            setEditingName("");
                          },
                        },
                      );
                    }}
                    style={{
                      minHeight: 44,
                      paddingHorizontal: theme.spacing.md,
                      justifyContent: "center",
                    }}
                  >
                    <AppText style={{ color: theme.colors.accent, fontWeight: "700" }}>
                      {t("tags.save")}
                    </AppText>
                  </Pressable>
                </>
              ) : (
                <>
                  <View
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: theme.radii.pill,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: theme.colors.bg.purple,
                    }}
                  >
                    <Hash size={16} color={theme.colors.text.purple} strokeWidth={2.2} />
                  </View>
                  <AppText style={{ flex: 1, fontWeight: "600" }}>#{tag.name}</AppText>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("tags.edit", { name: tag.name })}
                    onPress={() => {
                      setEditingId(tag.id);
                      setEditingName(tag.name);
                      setConfirmDeleteId(null);
                    }}
                    style={{
                      minHeight: 44,
                      minWidth: 44,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Pencil size={16} color={theme.colors.text.muted} strokeWidth={1.9} />
                  </Pressable>
                </>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  confirmDeleteId === tag.id
                    ? t("tags.confirmDelete", { name: tag.name })
                    : t("tags.delete", { name: tag.name })
                }
                onPress={() => {
                  if (confirmDeleteId !== tag.id) {
                    setConfirmDeleteId(tag.id);
                    return;
                  }
                  deleteTag.mutate(tag.id, { onSuccess: () => setConfirmDeleteId(null) });
                }}
                style={{
                  minHeight: 44,
                  minWidth: 44,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: theme.radii.pill,
                }}
              >
                {confirmDeleteId === tag.id ? (
                  <AppText style={{ color: theme.colors.state.danger, fontWeight: "700" }}>
                    {t("tags.confirmAction")}
                  </AppText>
                ) : (
                  <Trash2 size={16} color={theme.colors.text.muted} strokeWidth={1.9} />
                )}
              </Pressable>
            </Card>
          ))}
        </View>

        {message === null ? null : (
          <AppText
            accessibilityLiveRegion="polite"
            tone="muted"
            style={{ color: theme.colors.state.danger }}
          >
            {t(message)}
          </AppText>
        )}
      </ScrollView>
    </Screen>
  );
}
