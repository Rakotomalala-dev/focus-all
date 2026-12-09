import { AppText, useFocusTheme } from "@focus/ui";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, TextInput, View } from "react-native";
import { appErrorMessageKey } from "../../../data/http/app-error";
import { importRepository } from "../../../data/imports/import-repository-instance";

// RF-71 : l'export JSON ou CSV est collé tel quel. Un sélecteur de fichier
// natif imposerait une dépendance supplémentaire (O8) pour un usage ponctuel.
// Le CSV est reconnu à son en-tête (`type,id,…`), jamais deviné par essai.
function looksLikeCsv(text: string): boolean {
  const firstLine = text.replace(/^\uFEFF/, "").trimStart().split(/\r?\n/, 1)[0] ?? "";
  return firstLine.toLowerCase().startsWith("type,");
}
export function ImportSection() {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const [payload, setPayload] = useState("");
  const [parseError, setParseError] = useState(false);
  const run = useMutation({
    mutationFn: (body: unknown) => importRepository.run(body),
  });

  const submit = (): void => {
    if (looksLikeCsv(payload)) {
      setParseError(false);
      run.mutate({ format: "csv", content: payload });
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(payload);
    } catch {
      setParseError(true);
      return;
    }
    setParseError(false);
    run.mutate(parsed);
  };

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <AppText tone="muted">{t("settings.import.hint")}</AppText>

      <TextInput
        accessibilityLabel={t("settings.import.label")}
        multiline
        numberOfLines={6}
        value={payload}
        onChangeText={setPayload}
        placeholder={t("settings.import.placeholder")}
        placeholderTextColor={theme.colors.text.muted}
        style={{
          minHeight: 96,
          padding: theme.spacing.md,
          borderRadius: theme.radii.md,
          borderWidth: theme.border.width,
          borderColor: parseError ? theme.colors.state.danger : theme.colors.border,
          backgroundColor: theme.colors.bg.surfaceAlt,
          color: theme.colors.text.primary,
          textAlignVertical: "top",
        }}
      />

      {parseError ? (
        <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
          {t("settings.import.invalidFile")}
        </AppText>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("settings.import.submit")}
        accessibilityState={{ disabled: run.isPending || payload.trim() === "" }}
        disabled={run.isPending || payload.trim() === ""}
        onPress={submit}
        style={{
          minHeight: 44,
          alignSelf: "flex-start",
          flexDirection: "row",
          alignItems: "center",
          gap: theme.spacing.sm,
          paddingHorizontal: theme.spacing.lg,
          borderRadius: theme.radii.pill,
          backgroundColor: theme.colors.accent,
          opacity: run.isPending || payload.trim() === "" ? 0.6 : 1,
        }}
      >
        {run.isPending ? <ActivityIndicator color={theme.colors.text.onAccent} /> : null}
        <AppText style={{ color: theme.colors.text.onAccent, fontWeight: "700" }}>
          {run.isPending ? t("settings.import.running") : t("settings.import.submit")}
        </AppText>
      </Pressable>

      {run.isError ? (
        <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
          {t(appErrorMessageKey(run.error))}
        </AppText>
      ) : null}

      {run.isSuccess ? (
        <AppText tone="muted">
          {t("settings.import.done", {
            projects: run.data.projectsCreated,
            tags: run.data.tagsCreated,
            tasks: run.data.tasksCreated,
            skipped: run.data.tasksSkipped,
          })}
        </AppText>
      ) : null}
    </View>
  );
}
