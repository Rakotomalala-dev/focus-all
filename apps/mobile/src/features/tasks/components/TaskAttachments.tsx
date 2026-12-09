import {
  MAX_ATTACHMENT_BYTES,
  base64ByteLength,
  type Attachment,
  type AttachmentUpload,
} from "@focus/contracts";
import { AppText, useFocusTheme } from "@focus/ui";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, View } from "react-native";
import { appErrorMessageKey } from "../../../data/http/app-error";
import { useAttachmentMutations, useTaskAttachments } from "../api/use-attachments";

// RF-21 : pièces jointes du panneau de détail. Le fichier est lu en base64
// (aucun multipart), la taille est vérifiée avant l'envoi.
function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export function TaskAttachments({ taskId }: { readonly taskId: string }) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const query = useTaskAttachments(taskId);
  const { upload, remove } = useAttachmentMutations(taskId);
  const [localError, setLocalError] = useState<string | null>(null);

  const pick = async (): Promise<void> => {
    setLocalError(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (asset === undefined) return;

      const contentBase64 = await FileSystem.readAsStringAsync(asset.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      if (base64ByteLength(contentBase64) > MAX_ATTACHMENT_BYTES) {
        setLocalError("tasks.detail.attachments.tooLarge");
        return;
      }
      const input: AttachmentUpload = {
        fileName: asset.name,
        mimeType: asset.mimeType ?? "application/octet-stream",
        contentBase64,
      };
      upload.mutate(input);
    } catch {
      setLocalError("tasks.detail.attachments.pickFailed");
    }
  };

  const items: readonly Attachment[] = query.data ?? [];

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("tasks.detail.attachments.add")}
        accessibilityState={{ disabled: upload.isPending }}
        disabled={upload.isPending}
        onPress={() => void pick()}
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
        <AppText>{upload.isPending ? t("tasks.detail.attachments.adding") : t("tasks.detail.attachments.add")}</AppText>
      </Pressable>

      {localError !== null ? (
        <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
          {t(localError)}
        </AppText>
      ) : null}

      {query.status === "pending" ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
          <ActivityIndicator color={theme.colors.accent} />
          <AppText tone="muted">{t("tasks.detail.attachments.loading")}</AppText>
        </View>
      ) : null}

      {query.status === "error" ? (
        <View style={{ gap: theme.spacing.xs }}>
          <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
            {t("tasks.detail.attachments.error")}
          </AppText>
          <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
            {t(appErrorMessageKey(query.error))}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("tasks.detail.attachments.retry")}
            onPress={() => void query.refetch()}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <AppText>{t("tasks.detail.attachments.retry")}</AppText>
          </Pressable>
        </View>
      ) : null}

      {query.status === "success" && items.length === 0 ? (
        <AppText tone="muted">{t("tasks.detail.attachments.empty")}</AppText>
      ) : null}

      {items.map((attachment) => (
        <View
          key={attachment.id}
          style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}
        >
          <View style={{ flex: 1 }}>
            <AppText>{attachment.fileName}</AppText>
            <AppText tone="muted">{formatSize(attachment.sizeBytes)}</AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t("tasks.detail.attachments.remove")}: ${attachment.fileName}`}
            accessibilityState={{ disabled: remove.isPending }}
            disabled={remove.isPending}
            onPress={() => remove.mutate(attachment.id)}
            style={{ minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center" }}
          >
            <AppText style={{ color: theme.colors.state.danger }}>
              {t("tasks.detail.attachments.remove")}
            </AppText>
          </Pressable>
        </View>
      ))}

      {remove.isError ? (
        <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
          {t(appErrorMessageKey(remove.error))}
        </AppText>
      ) : null}
    </View>
  );
}
