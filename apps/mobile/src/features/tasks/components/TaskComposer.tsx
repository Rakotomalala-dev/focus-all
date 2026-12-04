import { MAX_TASK_TITLE_LENGTH, taskTitleSchema } from "@focus/contracts";
import { AppText, useFocusTheme } from "@focus/ui";
import { useState, type Ref } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Pressable, TextInput, View } from "react-native";

export type TaskComposerProps = {
  readonly onCreate: (input: string) => Promise<void>;
  readonly isSubmitting: boolean;
  readonly onTextChange?: (text: string) => void;
  readonly preview?: readonly string[];
  /** RF-36 : le raccourci `c` place le curseur dans ce champ. */
  readonly inputRef?: Ref<TextInput>;
};

type ComposerForm = {
  readonly text: string;
};

type ValidationKey = "tasks.composer.missingTitle" | "tasks.composer.titleTooLong";

export function TaskComposer({
  onCreate,
  isSubmitting,
  onTextChange,
  preview,
  inputRef,
}: TaskComposerProps) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const [validationKey, setValidationKey] = useState<ValidationKey | null>(null);
  const { control, handleSubmit, reset } = useForm<ComposerForm>({
    defaultValues: { text: "" },
  });

  // La validation réutilise le schéma du contrat (aucun schéma local) ; le titre
  // syntaxique est ensuite extrait par `parseQuickTask`.
  const submit = handleSubmit(async ({ text }) => {
    if (!taskTitleSchema.safeParse(text).success) {
      setValidationKey(
        text.trim().length === 0 ? "tasks.composer.missingTitle" : "tasks.composer.titleTooLong",
      );
      return;
    }

    setValidationKey(null);
    try {
      await onCreate(text);
      reset();
    } catch {
      // L'échec est rendu par l'écran via l'erreur de mutation ; le texte reste
      // en place pour que l'utilisateur puisse réessayer sans le ressaisir.
    }
  });

  return (
    <View style={{ gap: theme.spacing.xs }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
        <Controller
          control={control}
          name="text"
          render={({ field: { onBlur, onChange, value } }) => (
            <TextInput
              ref={inputRef}
              accessibilityLabel={t("tasks.composer.label")}
              placeholder={t("tasks.composer.placeholder")}
              placeholderTextColor={theme.colors.text.muted}
              value={value}
              onChangeText={(text) => {
                onChange(text);
                onTextChange?.(text);
              }}
              onBlur={onBlur}
              editable={!isSubmitting}
              maxLength={MAX_TASK_TITLE_LENGTH}
              style={{
                flex: 1,
                minHeight: 48,
                paddingHorizontal: theme.spacing.lg,
                borderRadius: theme.radii.pill,
                borderWidth: theme.border.width,
                borderColor: "transparent",
                backgroundColor: theme.colors.bg.surfaceAlt,
                color: theme.colors.text.primary,
                fontFamily: theme.fontFamilies.text,
                fontSize: theme.typography.md.size,
                outline :"none"
              }}
            />
          )}
        />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("tasks.composer.submit")}
          disabled={isSubmitting}
          onPress={() => {
            void submit();
          }}
          style={{
            minHeight: 48,
            minWidth: 44,
            paddingHorizontal: theme.spacing.xl,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: theme.radii.pill,
            backgroundColor: theme.colors.accent,
            opacity: isSubmitting ? 0.6 : 1,
          }}
        >
          <AppText style={{ color: theme.colors.text.onAccent, fontWeight: "700" }}>
            {t("tasks.composer.submit")}
          </AppText>
        </Pressable>
      </View>

      {preview === undefined || preview.length === 0 ? null : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.xs }}>
          {preview.map((line) => (
            <AppText key={line} tone="muted">
              {line}
            </AppText>
          ))}
        </View>
      )}

      {validationKey === null ? null : (
        <AppText
          accessibilityLiveRegion="polite"
          tone="muted"
          style={{ color: theme.colors.state.danger }}
        >
          {t(validationKey)}
        </AppText>
      )}
    </View>
  );
}
