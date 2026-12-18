import {
  MAX_ATTACHMENT_BYTES,
  base64ByteLength,
  type Attachment,
  type AttachmentUpload,
} from "@focus/contracts";
import { colors } from "@focus/design-tokens";
import { AppText, useFocusTheme } from "@focus/ui";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system";
import { FileText, Plus, X } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, View } from "react-native";
import { useIsMobileLayout } from "../../../components/layout/use-mobile-layout";
import { appErrorMessageKey } from "../../../data/http/app-error";
import { useAttachmentMutations, useTaskAttachments } from "../api/use-attachments";

// RF-21 : pièces jointes du panneau de détail. Le fichier est lu en base64
// (aucun multipart), la taille est vérifiée avant l'envoi.
function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

function mimeLabel(mimeType: string, fileName: string): string {
  const extension = fileName.includes(".") ? fileName.split(".").pop() : undefined;
  if (extension !== undefined && extension.length <= 5) {
    return extension.toUpperCase();
  }
  return mimeType.split("/").pop()?.toUpperCase() ?? mimeType.toUpperCase();
}

function isPdf(mimeType: string, fileName: string): boolean {
  return mimeType === "application/pdf" || fileName.toLowerCase().endsWith(".pdf");
}

export function TaskAttachments({ taskId }: { readonly taskId: string }) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const query = useTaskAttachments(taskId);
  const { upload, remove } = useAttachmentMutations(taskId);
  const [localError, setLocalError] = useState<string | null>(null);
  const isWeb = !useIsMobileLayout();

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

  const addButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("tasks.detail.attachments.add")}
      accessibilityState={{ disabled: upload.isPending }}
      disabled={upload.isPending}
      onPress={() => void pick()}
      style={{
        minHeight: isWeb ? 64 : 44,
        width: isWeb ? 168 : undefined,
        alignSelf: "flex-start",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        paddingHorizontal: theme.spacing.md,
        borderRadius: 14,
        borderWidth: theme.border.width,
        borderStyle: isWeb ? "dashed" : "solid",
        borderColor: colors.checkboxBorder,
        backgroundColor: isWeb ? theme.colors.bg.canvas : "transparent",
      }}
    >
      <Plus size={16} color={theme.colors.text.link} strokeWidth={2.2} />
      <AppText style={{ fontSize: 12.5, fontWeight: "600", color: theme.colors.text.link }}>
        {upload.isPending ? t("tasks.detail.attachments.adding") : t("tasks.detail.attachments.add")}
      </AppText>
    </Pressable>
  );

  return (
    <View style={{ gap: theme.spacing.sm }}>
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

      {!isWeb && query.status === "success" && items.length === 0 ? (
        <AppText tone="muted">{t("tasks.detail.attachments.empty")}</AppText>
      ) : null}

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {items.map((attachment) => {
          const pdf = isPdf(attachment.mimeType, attachment.fileName);
          return (
            <View
              key={attachment.id}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                width: isWeb ? 210 : "100%",
                padding: isWeb ? 12 : 0,
                borderRadius: 14,
                borderWidth: isWeb ? theme.border.width : 0,
                borderColor: colors.fieldBorder,
                backgroundColor: isWeb ? theme.colors.bg.surface : "transparent",
              }}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: pdf ? colors.roseSoft : colors.violetSoft,
                }}
              >
                <FileText size={17} color={pdf ? colors.red : colors.violet} strokeWidth={2} />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                <AppText numberOfLines={1} style={{ fontSize: 12.5, fontWeight: "600" }}>
                  {attachment.fileName}
                </AppText>
                <AppText tone="muted" style={{ fontSize: 11 }}>
                  {mimeLabel(attachment.mimeType, attachment.fileName)} ·{" "}
                  {formatSize(attachment.sizeBytes)}
                </AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${t("tasks.detail.attachments.remove")}: ${attachment.fileName}`}
                accessibilityState={{ disabled: remove.isPending }}
                disabled={remove.isPending}
                onPress={() => remove.mutate(attachment.id)}
                style={{
                  minHeight: 32,
                  minWidth: 32,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {isWeb ? (
                  <X size={15} color={theme.colors.text.muted} strokeWidth={2} />
                ) : (
                  <AppText style={{ color: theme.colors.state.danger }}>
                    {t("tasks.detail.attachments.remove")}
                  </AppText>
                )}
              </Pressable>
            </View>
          );
        })}
        {query.status === "success" ? addButton : null}
      </View>

      {localError !== null ? (
        <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
          {t(localError)}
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
