import { passwordSchema } from "@focus/contracts";
import { AppText, Card, Screen, useFocusTheme } from "@focus/ui";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, TextInput, View } from "react-native";
import { appErrorMessageKey } from "../../../data/http/app-error";
import { useConfirmPasswordReset } from "../api/use-auth";

export type ResetPasswordScreenProps = {
  readonly token: string | undefined;
};

export function ResetPasswordScreen({ token }: ResetPasswordScreenProps) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const confirm = useConfirmPasswordReset();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const centered = {
    width: "100%" as const,
    maxWidth: 480,
    alignSelf: "center" as const,
  };

  const field = {
    minHeight: 48,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radii.md,
    backgroundColor: theme.colors.bg.surfaceAlt,
    color: theme.colors.text.primary,
    fontFamily: theme.fontFamilies.text,
    fontSize: theme.typography.md.size,
  };

  if (token === undefined || token.length === 0) {
    return (
      <Screen>
        <View style={{ flex: 1, justifyContent: "center", gap: theme.spacing.md, ...centered }}>
          <Card style={{ gap: theme.spacing.md }}>
            <AppText tone="title">{t("auth.reset.invalidTitle")}</AppText>
            <AppText tone="muted">{t("auth.reset.invalidBody")}</AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("auth.reset.backToLogin")}
              onPress={() => {
                router.replace("/login");
              }}
              style={{
                minHeight: 48,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: theme.radii.pill,
                backgroundColor: theme.colors.accent,
              }}
            >
              <AppText style={{ color: theme.colors.text.onAccent, fontWeight: "700" }}>
                {t("auth.reset.backToLogin")}
              </AppText>
            </Pressable>
          </Card>
        </View>
      </Screen>
    );
  }

  function submit(): void {
    if (!passwordSchema.safeParse(password).success) {
      setLocalError(t("auth.reset.invalidPassword"));
      return;
    }
    if (password !== confirmation) {
      setLocalError(t("auth.reset.mismatch"));
      return;
    }
    setLocalError(null);
    confirm.mutate(
      { token: token ?? "", password },
      {
        onSuccess: () => {
          router.replace("/login");
        },
      },
    );
  }

  return (
    <Screen>
      <View style={{ flex: 1, justifyContent: "center", gap: theme.spacing.md, ...centered }}>
        <Card style={{ gap: theme.spacing.md }}>
          <AppText tone="display" style={{ fontSize: 30, lineHeight: 38 }}>
            {t("auth.reset.title")}
          </AppText>
          <AppText tone="muted">{t("auth.reset.subtitle")}</AppText>

          <AppText tone="muted">{t("settings.fields.newPassword")}</AppText>
          <TextInput
            accessibilityLabel={t("settings.fields.newPassword")}
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            style={field}
          />

          <AppText tone="muted">{t("auth.reset.confirmPassword")}</AppText>
          <TextInput
            accessibilityLabel={t("auth.reset.confirmPassword")}
            secureTextEntry
            value={confirmation}
            onChangeText={setConfirmation}
            style={field}
          />

          {localError === null ? null : (
            <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
              {localError}
            </AppText>
          )}
          {confirm.isError ? (
            <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
              {t(appErrorMessageKey(confirm.error))}
            </AppText>
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("auth.reset.submit")}
            accessibilityState={{ disabled: confirm.isPending }}
            disabled={confirm.isPending}
            onPress={submit}
            style={{
              minHeight: 48,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: theme.radii.pill,
              backgroundColor: theme.colors.accent,
              opacity: confirm.isPending ? 0.6 : 1,
            }}
          >
            {confirm.isPending ? (
              <ActivityIndicator color={theme.colors.text.onAccent} />
            ) : (
              <AppText style={{ color: theme.colors.text.onAccent, fontWeight: "700" }}>
                {t("auth.reset.submit")}
              </AppText>
            )}
          </Pressable>
        </Card>
      </View>
    </Screen>
  );
}
