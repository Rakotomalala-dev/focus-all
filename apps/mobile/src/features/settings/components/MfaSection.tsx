import { AppText, useFocusTheme } from "@focus/ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Platform, Pressable, TextInput, View } from "react-native";
import { appErrorMessageKey } from "../../../data/http/app-error";
import {
  useDisableMfaMutation,
  useEnrollMfaMutation,
  useMfaStatus,
  useVerifyMfaMutation,
} from "../api/use-mfa";

// RF-70 : activer/désactiver le second facteur. Le secret n'est affiché qu'une
// fois, à l'inscription ; les codes de secours aussi.
export function MfaSection() {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const status = useMfaStatus();
  const enroll = useEnrollMfaMutation();
  const verify = useVerifyMfaMutation();
  const disable = useDisableMfaMutation();

  const [code, setCode] = useState("");
  const [disableCode, setDisableCode] = useState("");

  const error = enroll.isError
    ? enroll.error
    : verify.isError
      ? verify.error
      : disable.isError
        ? disable.error
        : status.isError
          ? status.error
          : null;

  if (status.status === "pending") {
    return (
      <View
        style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}
      >
        <ActivityIndicator color={theme.colors.accent} />
        <AppText tone="muted">{t("settings.mfa.loading")}</AppText>
      </View>
    );
  }

  if (status.status === "error") {
    return (
      <View style={{ gap: theme.spacing.xs }}>
        <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
          {t("settings.mfa.error")}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("settings.mfa.retry")}
          onPress={() => {
            void status.refetch();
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
          <AppText style={{ fontWeight: "600" }}>{t("settings.mfa.retry")}</AppText>
        </Pressable>
      </View>
    );
  }

  const { enabled, recoveryCodesRemaining } = status.data;

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <AppText tone="muted">{t("settings.mfa.hint")}</AppText>

      <AppText style={{ fontWeight: "600" }}>
        {enabled
          ? t("settings.mfa.status.enabled", { count: recoveryCodesRemaining })
          : t("settings.mfa.status.disabled")}
      </AppText>

      {enabled ? (
        <>
          <AppText tone="muted">{t("settings.mfa.disableHint")}</AppText>
          <TextInput
            accessibilityLabel={t("settings.mfa.codeLabel")}
            autoCapitalize="characters"
            autoCorrect={false}
            value={disableCode}
            onChangeText={setDisableCode}
            placeholder="123456"
            placeholderTextColor={theme.colors.text.muted}
            style={{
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
            accessibilityLabel={t("settings.mfa.disable")}
            accessibilityState={{ disabled: disable.isPending || disableCode.trim() === "" }}
            disabled={disable.isPending || disableCode.trim() === ""}
            onPress={() => {
              disable.mutate(disableCode.trim(), {
                onSuccess: () => setDisableCode(""),
              });
            }}
            style={{
              minHeight: 44,
              alignSelf: "flex-start",
              justifyContent: "center",
              paddingHorizontal: theme.spacing.lg,
              borderRadius: theme.radii.pill,
              backgroundColor: theme.colors.state.danger,
              opacity: disable.isPending || disableCode.trim() === "" ? 0.6 : 1,
            }}
          >
            <AppText style={{ color: theme.colors.text.onAccent, fontWeight: "700" }}>
              {disable.isPending ? t("settings.mfa.disabling") : t("settings.mfa.disable")}
            </AppText>
          </Pressable>
        </>
      ) : (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("settings.mfa.enroll")}
            accessibilityState={{ disabled: enroll.isPending }}
            disabled={enroll.isPending}
            onPress={() => enroll.mutate()}
            style={{
              minHeight: 44,
              alignSelf: "flex-start",
              justifyContent: "center",
              paddingHorizontal: theme.spacing.lg,
              borderRadius: theme.radii.pill,
              backgroundColor: theme.colors.accent,
              opacity: enroll.isPending ? 0.6 : 1,
            }}
          >
            <AppText style={{ color: theme.colors.text.onAccent, fontWeight: "700" }}>
              {enroll.isPending ? t("settings.mfa.enrolling") : t("settings.mfa.enroll")}
            </AppText>
          </Pressable>

          {enroll.data === undefined ? null : (
            <View style={{ gap: theme.spacing.xs }}>
              <AppText tone="muted">{t("settings.mfa.secretHint")}</AppText>
              <AppText
                selectable
                style={{
                  fontFamily: theme.fontFamilies.text,
                  letterSpacing: 1,
                  fontWeight: "600",
                }}
              >
                {enroll.data.secret}
              </AppText>
              {Platform.OS === "web" ? (
                <AppText tone="muted" selectable style={{ fontSize: 11 }}>
                  {enroll.data.otpauthUri}
                </AppText>
              ) : null}

              <TextInput
                accessibilityLabel={t("settings.mfa.codeLabel")}
                autoComplete="one-time-code"
                keyboardType="number-pad"
                maxLength={6}
                value={code}
                onChangeText={setCode}
                placeholder="000000"
                placeholderTextColor={theme.colors.text.muted}
                style={{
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
                accessibilityLabel={t("settings.mfa.verify")}
                accessibilityState={{ disabled: verify.isPending || code.trim().length !== 6 }}
                disabled={verify.isPending || code.trim().length !== 6}
                onPress={() => verify.mutate(code.trim())}
                style={{
                  minHeight: 44,
                  alignSelf: "flex-start",
                  justifyContent: "center",
                  paddingHorizontal: theme.spacing.lg,
                  borderRadius: theme.radii.pill,
                  borderWidth: theme.border.width,
                  borderColor: theme.colors.accent,
                  opacity: verify.isPending || code.trim().length !== 6 ? 0.6 : 1,
                }}
              >
                <AppText style={{ fontWeight: "700", color: theme.colors.accent }}>
                  {verify.isPending ? t("settings.mfa.verifying") : t("settings.mfa.verify")}
                </AppText>
              </Pressable>
            </View>
          )}

          {verify.data === undefined ? null : (
            <View style={{ gap: theme.spacing.xs }}>
              <AppText style={{ fontWeight: "600" }}>
                {t("settings.mfa.recoveryTitle")}
              </AppText>
              <AppText tone="muted">{t("settings.mfa.recoveryHint")}</AppText>
              {verify.data.recoveryCodes.map((recoveryCode) => (
                <AppText key={recoveryCode} selectable style={{ letterSpacing: 1 }}>
                  {recoveryCode}
                </AppText>
              ))}
            </View>
          )}
        </>
      )}

      {error === null ? null : (
        <AppText
          accessibilityLiveRegion="polite"
          style={{ color: theme.colors.state.danger }}
        >
          {t(appErrorMessageKey(error))}
        </AppText>
      )}
    </View>
  );
}
