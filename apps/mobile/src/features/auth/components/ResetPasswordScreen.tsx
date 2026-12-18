import { passwordSchema } from "@focus/contracts";
import { colors } from "@focus/design-tokens";
import { AppText, useFocusTheme } from "@focus/ui";
import { useRouter } from "expo-router";
import { ArrowLeft, Check, Lock } from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { appErrorMessageKey } from "../../../data/http/app-error";
import { useConfirmPasswordReset } from "../api/use-auth";
import { AuthField, AuthLayout, AuthSubmitButton } from "./AuthLayout";

export type ResetPasswordScreenProps = {
  readonly token: string | undefined;
};

// Règle du contrat `passwordSchema` : 10 caractères et deux types de caractères.
const MIN_PASSWORD_LENGTH = 10;

function countCharacterClasses(value: string): number {
  return (
    Number(/[a-z]/.test(value)) +
    Number(/[A-Z]/.test(value)) +
    Number(/[0-9]/.test(value)) +
    Number(/[^A-Za-z0-9]/.test(value))
  );
}

function RuleRow({ label, ok }: { readonly label: string; readonly ok: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Check size={13} color={ok ? colors.greenInk : colors.slateMuted} strokeWidth={2.4} />
      <AppText style={{ fontSize: 12, color: ok ? colors.greenInk : colors.slateText }}>
        {label}
      </AppText>
    </View>
  );
}

export function ResetPasswordScreen({ token }: ResetPasswordScreenProps) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const confirm = useConfirmPasswordReset();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  function backToLogin(): void {
    router.replace("/login");
  }

  const topSwitch = {
    topPrompt: t("auth.forgot.topPrompt"),
    topActionLabel: t("auth.register.switch"),
    onTopAction: backToLogin,
  };

  if (token === undefined || token.length === 0) {
    return (
      <AuthLayout {...topSwitch}>
        <View style={{ width: "100%", gap: 22 }}>
          <View style={{ gap: 8 }}>
            <AppText
              style={{
                fontFamily: theme.fontFamilies.display,
                fontSize: 30,
                lineHeight: 36,
                fontWeight: "700",
                letterSpacing: -0.9,
                color: colors.navy,
              }}
            >
              {t("auth.reset.invalidTitle")}
            </AppText>
            <AppText style={{ fontSize: 13.5, lineHeight: 20, color: colors.slateText }}>
              {t("auth.reset.invalidBody")}
            </AppText>
          </View>
          <AuthSubmitButton label={t("auth.reset.backToLogin")} onPress={backToLogin} pending={false} />
        </View>
      </AuthLayout>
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

  const lengthOk = password.length >= MIN_PASSWORD_LENGTH;
  const classesOk = countCharacterClasses(password) >= 2;

  return (
    <AuthLayout {...topSwitch}>
      <View style={{ width: "100%", gap: 22 }}>
        <View style={{ gap: 8 }}>
          <AppText
            style={{
              fontFamily: theme.fontFamilies.display,
              fontSize: 30,
              lineHeight: 36,
              fontWeight: "700",
              letterSpacing: -0.9,
              color: colors.navy,
            }}
          >
            {t("auth.reset.title")}
          </AppText>
          <AppText style={{ fontSize: 13.5, lineHeight: 20, color: colors.slateText }}>
            {t("auth.reset.subtitle")}
          </AppText>
        </View>

        <View style={{ gap: 16 }}>
          <AuthField
            label={t("settings.fields.newPassword")}
            icon={Lock}
            secure
            revealed={showPassword}
            onToggleReveal={() => setShowPassword((previous) => !previous)}
            value={password}
            onChangeText={setPassword}
            placeholder={t("auth.placeholders.passwordRegister")}
            autoComplete="new-password"
            editable={!confirm.isPending}
          />

          <AuthField
            label={t("auth.reset.confirmPassword")}
            icon={Lock}
            secure
            revealed={showPassword}
            onToggleReveal={() => setShowPassword((previous) => !previous)}
            value={confirmation}
            onChangeText={setConfirmation}
            placeholder={t("auth.reset.confirmPlaceholder")}
            autoComplete="new-password"
            editable={!confirm.isPending}
          />
        </View>

        <View style={{ gap: 8 }}>
          <RuleRow label={t("auth.reset.ruleLength")} ok={lengthOk} />
          <RuleRow label={t("auth.reset.ruleClasses")} ok={classesOk} />
        </View>

        {localError === null ? null : (
          <View style={{ padding: 12, borderRadius: 10, backgroundColor: colors.roseSoft }}>
            <AppText style={{ color: colors.roseInk, fontSize: 12.5 }}>{localError}</AppText>
          </View>
        )}
        {confirm.isError ? (
          <View style={{ padding: 12, borderRadius: 10, backgroundColor: colors.roseSoft }}>
            <AppText style={{ color: colors.roseInk, fontSize: 12.5 }}>
              {t(appErrorMessageKey(confirm.error))}
            </AppText>
          </View>
        ) : null}

        <AuthSubmitButton
          label={t("auth.reset.submit")}
          onPress={submit}
          pending={confirm.isPending}
        />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("auth.backToLogin")}
          onPress={backToLogin}
          style={{ alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 6 }}
        >
          <ArrowLeft size={13} color={colors.violet} strokeWidth={2} />
          <AppText
            style={{
              fontSize: 12.5,
              fontWeight: "500",
              color: colors.violet,
              textDecorationLine: "underline",
            }}
          >
            {t("auth.backToLogin")}
          </AppText>
        </Pressable>
      </View>
    </AuthLayout>
  );
}
