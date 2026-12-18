import { colors } from "@focus/design-tokens";
import { AppText, Screen, useFocusTheme } from "@focus/ui";
import { Check, Hash, Pencil, Plus, Trash2, X } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, TextInput, View } from "react-native";
import { useIsMobileLayout } from "../../../components/layout/use-mobile-layout";
import { ActionPill, PageHeader, Panel } from "../../../components/web/web-kit";
import { appErrorMessageKey } from "../../../data/http/app-error";
import { useTasks } from "../../tasks/api/use-tasks";
import { useCreateTag, useDeleteTag, useTags, useUpdateTag } from "../api/use-tags";

export function TagsScreen() {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const isMobileLayout = useIsMobileLayout();
  const tagsQuery = useTags();
  const tasksQuery = useTasks({ includeCompleted: true, limit: 100, sort: "MANUAL" });
  const createTag = useCreateTag();
  const updateTag = useUpdateTag();
  const deleteTag = useDeleteTag();
  const [newName, setNewName] = useState("");
  const [isCreating, setIsCreating] = useState(false);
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

  const tasks = tasksQuery.status === "success" ? tasksQuery.data.items : [];
  const linkedCount = (tagId: string): number =>
    tasks.filter((task) => task.tagIds.includes(tagId)).length;

  function createTagFromInput(): void {
    if (newName.trim().length === 0) return;
    createTag.mutate(
      { name: newName.trim() },
      {
        onSuccess: () => {
          setNewName("");
          setIsCreating(false);
        },
      },
    );
  }

  return (
    <Screen>
      <View style={{ flex: 1, width: "100%", maxWidth: 1100, alignSelf: "center", gap: 18 }}>
                <PageHeader
          title={t("tags.title")}
          subtitle={t(isMobileLayout ? "tags.mobileSubtitle" : "tags.hint")}
          right={
            <ActionPill
              label={t("tags.new")}
              icon={Plus}
              onPress={() => {
                setIsCreating(true);
                setEditingId(null);
                setConfirmDeleteId(null);
              }}
            />
          }
        />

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
            {isCreating ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View
                  style={{
                    flex: 1,
                    minWidth: 0,
                    height: 42,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                    paddingHorizontal: 12,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: colors.fieldBorder,
                    backgroundColor: colors.white,
                  }}
                >
                  <Hash size={15} color={theme.colors.text.muted} strokeWidth={2} />
                  <TextInput
                    accessibilityLabel={t("tags.new")}
                    placeholder={t("tags.new")}
                    value={newName}
                    onChangeText={setNewName}
                    placeholderTextColor={theme.colors.text.muted}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      height: 40,
                      color: theme.colors.text.primary,
                      fontFamily: theme.fontFamilies.text,
                      fontSize: 13,
                      outline: "none",
                    }}
                  />
                </View>
                <ActionPill label={t("tags.create")} tone="primary" onPress={createTagFromInput} />
                <ActionPill
                  label=""
                  icon={X}
                  iconOnly
                  accessibilityLabel={t("tags.cancel")}
                  onPress={() => {
                    setIsCreating(false);
                    setNewName("");
                  }}
                />
              </View>
            ) : null}

            {tagsQuery.data.length === 0 && !isCreating ? (
              <AppText tone="muted">{t("tags.empty")}</AppText>
            ) : null}

            {tagsQuery.data.map((tag) => (
              <View
                key={tag.id}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  minHeight: 60,
                  paddingVertical: 10,
                  borderBottomWidth: theme.border.width,
                  borderBottomColor: theme.colors.border,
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
                        minHeight: 40,
                        paddingHorizontal: 12,
                        borderRadius: 10,
                        backgroundColor: theme.colors.bg.surface,
                        color: theme.colors.text.primary,
                        fontFamily: theme.fontFamilies.text,
                      }}
                    />
                    <ActionPill
                      label=""
                      icon={Check}
                      iconOnly
                      accessibilityLabel={t("tags.save")}
                      tone="link"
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
                    />
                    <ActionPill
                      label=""
                      icon={confirmDeleteId === tag.id ? Check : Trash2}
                      iconOnly
                      accessibilityLabel={
                        confirmDeleteId === tag.id
                          ? t("tags.confirmDelete", { name: tag.name })
                          : t("tags.delete", { name: tag.name })
                      }
                      tone="link"
                      onPress={() => {
                        if (confirmDeleteId !== tag.id) {
                          setConfirmDeleteId(tag.id);
                          return;
                        }
                        deleteTag.mutate(tag.id, {
                          onSuccess: () => {
                            setConfirmDeleteId(null);
                            setEditingId(null);
                          },
                        });
                      }}
                    />
                    <ActionPill
                      label=""
                      icon={X}
                      iconOnly
                      accessibilityLabel={t("tags.cancel")}
                      tone="link"
                      onPress={() => {
                        setEditingId(null);
                        setEditingName("");
                        setConfirmDeleteId(null);
                      }}
                    />
                  </>
                ) : (
                  <>
                    <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                      <AppText numberOfLines={1} style={{ fontSize: 14.5, fontWeight: "700" }}>
                        {tag.name}
                      </AppText>
                      <AppText tone="muted" style={{ fontSize: 11.5 }}>
                        {t(isMobileLayout ? "tags.linkedShort" : "tags.linked", {
                          count: linkedCount(tag.id),
                        })}
                      </AppText>
                    </View>
                    <ActionPill
                      label=""
                      icon={Pencil}
                      iconOnly
                      accessibilityLabel={t("tags.edit", { name: tag.name })}
                      tone="link"
                      onPress={() => {
                        setEditingId(tag.id);
                        setEditingName(tag.name);
                        setConfirmDeleteId(null);
                      }}
                    />
                  </>
                )}
              </View>
            ))}

            {message === null ? null : (
              <AppText accessibilityLiveRegion="polite" style={{ color: theme.colors.state.danger }}>
                {t(message)}
              </AppText>
            )}
          </Panel>

          {isMobileLayout ? null : (
            <Panel style={{ flex: 1, minWidth: 250, gap: 10, padding: 20 }}>
              <AppText style={{ fontSize: 15, fontWeight: "700", color: theme.colors.text.primary }}>
                {t("tags.sideTitle")}
              </AppText>
              <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 19 }}>
                {t("tags.sideBody")}
              </AppText>
              <View style={{ alignSelf: "flex-start" }}>
                <ActionPill
                  label={t("tags.createCard")}
                  tone="soft"
                  onPress={() => {
                    setIsCreating(true);
                    setEditingId(null);
                    setConfirmDeleteId(null);
                  }}
                />
              </View>
            </Panel>
          )}
        </View>
      </View>
    </Screen>
  );
}
