import { AppText, useFocusTheme } from "@focus/ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, TextInput, View } from "react-native";
import { useSessionStore } from "../../../data/auth/session-store";
import { appErrorMessageKey } from "../../../data/http/app-error";
import { useAddComment, useRemoveComment, useTaskComments } from "../api/use-collaboration";

// RF-80 : commentaires d'une tâche, avec les quatre états. Un commentaire
// s'affiche avec son auteur et sa date ; seul son auteur voit le bouton de
// suppression, le serveur reste l'arbitre final.
export function TaskComments({ taskId }: { readonly taskId: string }) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const ownUserId = useSessionStore((state) => state.user?.id);
  const comments = useTaskComments(taskId);
  const add = useAddComment(taskId);
  const remove = useRemoveComment(taskId);
  const [body, setBody] = useState("");

  if (comments.status === "pending") {
    return (
      <View style={{ gap: theme.spacing.xs }}>
        <ActivityIndicator color={theme.colors.accent} />
        <AppText tone="muted">{t("collaboration.comments.loading")}</AppText>
      </View>
    );
  }

  if (comments.status === "error") {
    return (
      <View style={{ gap: theme.spacing.xs }}>
        <AppText tone="muted">{appErrorMessageKey(comments.error)}</AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("collaboration.comments.retry")}
          onPress={() => void comments.refetch()}
          style={{ minHeight: 44, justifyContent: "center" }}
        >
          <AppText>{t("collaboration.comments.retry")}</AppText>
        </Pressable>
      </View>
    );
  }

  function submit(): void {
    const trimmed = body.trim();
    if (trimmed.length === 0) return;
    add.mutate(trimmed, {
      onSuccess: () => setBody(""),
    });
  }

  return (
    <View style={{ gap: theme.spacing.sm }}>
      {comments.data.length === 0 ? (
        <AppText tone="muted">{t("collaboration.comments.empty")}</AppText>
      ) : null}

      {comments.data.map((comment) => (
        <View
          key={comment.id}
          style={{
            gap: 2,
            padding: theme.spacing.md,
            borderRadius: theme.radii.md,
            borderWidth: theme.border.width,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.bg.surfaceAlt,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: theme.spacing.sm,
            }}
          >
            <AppText>{comment.authorDisplayName}</AppText>
            <AppText tone="muted">
              {new Date(comment.createdAt).toLocaleString()}
            </AppText>
          </View>
          <AppText>{comment.body}</AppText>
          {comment.authorId === ownUserId ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("collaboration.comments.delete")}
              onPress={() => remove.mutate(comment.id)}
              style={{ minHeight: 44, justifyContent: "center" }}
            >
              <AppText style={{ color: theme.colors.state.danger }}>
                {t("collaboration.comments.delete")}
              </AppText>
            </Pressable>
          ) : null}
        </View>
      ))}

      <TextInput
        accessibilityLabel={t("collaboration.comments.placeholder")}
        value={body}
        onChangeText={setBody}
        multiline
        placeholder={t("collaboration.comments.placeholder")}
        placeholderTextColor={theme.colors.text.muted}
        style={{
          minHeight: 72,
          padding: theme.spacing.md,
          borderRadius: theme.radii.md,
          borderWidth: theme.border.width,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.bg.surfaceAlt,
          color: theme.colors.text.primary,
          textAlignVertical: "top",
        }}
      />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("collaboration.comments.submit")}
        accessibilityState={{ disabled: add.isPending }}
        disabled={add.isPending}
        onPress={submit}
        style={{
          minHeight: 44,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: theme.radii.md,
          backgroundColor: theme.colors.accent,
          opacity: add.isPending ? 0.6 : 1,
        }}
      >
        {add.isPending ? (
          <ActivityIndicator color={theme.colors.text.onAccent} />
        ) : (
          <AppText style={{ color: theme.colors.text.onAccent }}>
            {t("collaboration.comments.submit")}
          </AppText>
        )}
      </Pressable>

      {add.isError ? (
        <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
          {t(appErrorMessageKey(add.error))}
        </AppText>
      ) : null}
      {remove.isError ? (
        <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
          {t(appErrorMessageKey(remove.error))}
        </AppText>
      ) : null}
    </View>
  );
}
