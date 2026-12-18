import { emailSchema, loginInputSchema, registerInputSchema } from "@focus/contracts";

import { colors } from "@focus/design-tokens";
import { AppText, useFocusTheme } from "@focus/ui";

import { useEffect, useRef, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { Controller, useForm, type Control } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { Pressable, TextInput, View } from "react-native";

import { ArrowLeft, Check, Lock, Mail, User, type LucideIcon } from "lucide-react-native";

import {
  AppError,
  appErrorMessageKey,
  type AppErrorMessageKey,
} from "../../../data/http/app-error";

import { detectTimezone } from "../../../data/device/timezone";

import { AuthField, AuthLayout, AuthSubmitButton } from "./AuthLayout";

import {
  useCompleteGoogleSignIn,
  useLogin,
  useMfaChallenge,
  useRegister,
  useRequestPasswordReset,
  useSetMfaChallenge,
  useStartGoogleSignIn,
  useVerifyMfa,
} from "../api/use-auth";

type AuthMode = "login" | "register" | "forgot";

type AuthForm = {
  readonly email: string;
  readonly password: string;
  readonly displayName: string;
};

type MessageKey =
  | AppErrorMessageKey
  | "auth.errors.invalidCredentials"
  | "auth.errors.emailTaken"
  | "auth.errors.validation"
  | "auth.forgot.invalidEmail"
  | "auth.google.failed"
  | "auth.mfa.invalid";

type FieldName = keyof AuthForm;

type StrengthLevel = "weak" | "medium" | "good" | "strong";

// Indicateur de sécurité du mot de passe à l'inscription : longueur minimale,
// deux types de caractères (règle du contrat), chiffre et symbole.
function passwordStrength(value: string): {
  readonly score: number;
  readonly level: StrengthLevel;
} {
  const classes =
    Number(/[a-z]/.test(value)) +
    Number(/[A-Z]/.test(value)) +
    Number(/[0-9]/.test(value)) +
    Number(/[^A-Za-z0-9]/.test(value));
  const checks = [
    value.length >= 10,
    classes >= 2,
    /[0-9]/.test(value),
    /[^A-Za-z0-9]/.test(value),
  ];
  const score = checks.filter(Boolean).length;
  const level: StrengthLevel =
    score <= 1 ? "weak" : score === 2 ? "medium" : score === 3 ? "good" : "strong";
  return { score, level };
}

const STRENGTH_COLORS: Readonly<Record<StrengthLevel, string>> = {
  weak: colors.roseInk,
  medium: colors.amberInk,
  good: colors.greenInk,
  strong: colors.greenInk,
};

const MFA_DIGITS: readonly number[] = [0, 1, 2, 3, 4, 5];

export function AuthScreen() {
  const theme = useFocusTheme();
  const { t } = useTranslation();

  const [mode, setMode] = useState<AuthMode>("login");
  const [validationKey, setValidationKey] = useState<MessageKey | null>(null);

  const [showPassword, setShowPassword] = useState(false);
  const [passwordValue, setPasswordValue] = useState("");

  const login = useLogin();
  const register = useRegister();
  const reset = useRequestPasswordReset();

  // RF-05 : le retour Google arrive sur cette page avec `?oauthCode=` (succès)
  // ou `?oauthError=` (refus). Le code n'est échangé qu'une fois.
  const googleStart = useStartGoogleSignIn();
  const googleComplete = useCompleteGoogleSignIn();
  const oauthParams = useLocalSearchParams<{ oauthCode?: string; oauthError?: string }>();
  const oauthHandled = useRef(false);

  // RF-70 : après un mot de passe valide, le serveur peut demander un code ;
  // le formulaire bascule alors sur la seconde étape.
  const verifyMfa = useVerifyMfa();
  const mfaChallenge = useMfaChallenge();
  const setMfaChallenge = useSetMfaChallenge();
  const [mfaCode, setMfaCode] = useState("");
  const mfaInputs = useRef<(TextInput | null)[]>([]);

  const mutation =
    mfaChallenge !== null
      ? verifyMfa
      : mode === "login"
        ? login
        : mode === "register"
          ? register
          : reset;

  useEffect(() => {
    if (oauthHandled.current) return;
    const code = typeof oauthParams.oauthCode === "string" ? oauthParams.oauthCode : undefined;
    const failure =
      typeof oauthParams.oauthError === "string" ? oauthParams.oauthError : undefined;
    if (code === undefined && failure === undefined) return;
    oauthHandled.current = true;
    if (code === undefined) {
      setValidationKey("auth.google.failed");
      return;
    }
    void googleComplete.mutateAsync(code).catch(() => {
      setValidationKey("auth.google.failed");
    });
  }, [oauthParams.oauthCode, oauthParams.oauthError, googleComplete]);

  const {
    control,
    handleSubmit,
    reset: resetForm,
  } = useForm<AuthForm>({
    defaultValues: {
      email: "",
      password: "",
      displayName: "",
    },
  });

  const submit = handleSubmit(async (values) => {
    if (mfaChallenge !== null) {
      setValidationKey(null);

      try {
        await verifyMfa.mutateAsync(mfaCode.trim());
      } catch {
        // Erreur affichée sous le formulaire.
      }

      return;
    }

    if (mode === "forgot") {
      const parsed = emailSchema.safeParse(values.email);

      if (!parsed.success) {
        setValidationKey("auth.forgot.invalidEmail");
        return;
      }

      setValidationKey(null);

      try {
        await reset.mutateAsync(parsed.data);
      } catch {
        // Erreur affichée sous le formulaire.
      }

      return;
    }

    if (mode === "login") {
      const parsed = loginInputSchema.safeParse({
        email: values.email,
        password: values.password,
      });

      if (!parsed.success) {
        setValidationKey("auth.errors.validation");
        return;
      }

      setValidationKey(null);

      try {
        await login.mutateAsync(parsed.data);
      } catch {
        // Erreur affichée sous le formulaire.
      }

      return;
    }

    const displayName = values.displayName.trim();
    const timezone = detectTimezone();

    const parsed = registerInputSchema.safeParse({
      email: values.email,
      password: values.password,
      ...(displayName.length === 0 ? {} : { displayName }),
      ...(timezone === undefined ? {} : { timezone }),
    });

    if (!parsed.success) {
      setValidationKey("auth.errors.validation");
      return;
    }

    setValidationKey(null);

    try {
      await register.mutateAsync(parsed.data);
    } catch {
      // Le formulaire reste rempli.
    }
  });

  function switchMode(next: AuthMode) {
    setMode(next);
    setValidationKey(null);
    setShowPassword(false);
    setPasswordValue("");
    resetForm();
  }

  function leaveMfa() {
    setMfaChallenge(null);
    setMfaCode("");
  }

  function messageFor(error: unknown): MessageKey {
    if (error instanceof AppError) {
      if (mfaChallenge !== null && error.status === 400) {
        return "auth.mfa.invalid";
      }

      if (mode === "login" && error.status === 401) {
        return "auth.errors.invalidCredentials";
      }

      if (mode === "register" && error.status === 409) {
        return "auth.errors.emailTaken";
      }
    }

    return appErrorMessageKey(error);
  }

  const errorMessage = validationKey ?? (mutation.isError ? messageFor(mutation.error) : null);

  const title =
    mfaChallenge !== null
      ? "auth.mfa.title"
      : mode === "login"
        ? "auth.login.title"
        : mode === "register"
          ? "auth.register.title"
          : "auth.forgot.title";

  const subtitle =
    mfaChallenge !== null
      ? "auth.mfa.subtitle"
      : mode === "login"
        ? "auth.login.subtitle"
        : mode === "register"
          ? "auth.register.subtitle"
          : "auth.forgot.subtitle";

  const submitLabel =
    mfaChallenge !== null
      ? "auth.mfa.submit"
      : mode === "login"
        ? "auth.login.submit"
        : mode === "register"
          ? "auth.register.submit"
          : "auth.forgot.submit";

  // Un code à 6 chiffres est la seule saisie valide de la seconde étape.
  const mfaSubmitting =
    mutation.isPending || (mfaChallenge !== null && mfaCode.trim().length !== 6);

  function placeholderFor(name: FieldName): string {
    if (name === "email") return t("auth.placeholders.email");
    if (name === "displayName") return t("auth.placeholders.name");
    if (name === "password") {
      return mode === "register"
        ? t("auth.placeholders.passwordRegister")
        : t("auth.placeholders.passwordLogin");
    }
    return "";
  }

  function renderField(
    controlRef: Control<AuthForm>,
    name: FieldName,
    options: {
      readonly icon: LucideIcon;
      readonly secure?: boolean;
      readonly email?: boolean;
      readonly autoComplete: "email" | "current-password" | "new-password" | "name";
    },
  ) {
    return (
      <Controller
        control={controlRef}
        name={name}
        render={({ field: { onBlur, onChange, value } }) => (
          <AuthField
            label={t(`auth.fields.${name}`)}
            icon={options.icon}
            value={value}
            onBlur={onBlur}
            onChangeText={(next: string) => {
              onChange(next);
              if (name === "password") {
                setPasswordValue(next);
              }
            }}
            placeholder={placeholderFor(name)}
            secure={options.secure}
            revealed={showPassword}
            onToggleReveal={
              options.secure === true ? () => setShowPassword((previous) => !previous) : undefined
            }
            keyboardType={options.email === true ? "email-address" : "default"}
            autoComplete={options.autoComplete}
            editable={!mutation.isPending}
          />
        )}
      />
    );
  }

  function changeMfaDigit(index: number, text: string): void {
    const digits = text.replace(/[^0-9]/g, "");

    if (digits.length === 0) {
      setMfaCode(mfaCode.slice(0, index) + mfaCode.slice(index + 1));
      return;
    }

    if (digits.length > 1) {
      const next = (mfaCode.slice(0, index) + digits).slice(0, 6);
      setMfaCode(next);
      mfaInputs.current[Math.min(index + digits.length, 5)]?.focus();
      return;
    }

    const next = (mfaCode.slice(0, index) + digits + mfaCode.slice(index + 1)).slice(0, 6);
    setMfaCode(next);
    if (index < 5) {
      mfaInputs.current[index + 1]?.focus();
    }
  }

  const strength = passwordStrength(passwordValue);

  const forgotInfo =
    mode === "forgot" && mfaChallenge === null ? (
      reset.isSuccess ? (
        <View
          accessibilityLiveRegion="polite"
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            padding: 14,
            borderRadius: 10,
            backgroundColor: colors.greenSoft,
          }}
        >
          <Check size={16} color={colors.greenInk} />
          <AppText style={{ flex: 1, fontSize: 12.5, lineHeight: 18, color: colors.greenInk }}>
            {t("auth.forgot.sent")}
          </AppText>
        </View>
      ) : (
        <View style={{ padding: 14, borderRadius: 10, backgroundColor: colors.mist }}>
          <AppText style={{ fontSize: 12.5, lineHeight: 18, color: colors.slateText }}>
            {t("auth.forgot.info")}
          </AppText>
        </View>
      )
    ) : null;

  const formPanel = (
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
          {t(title)}
        </AppText>

        <AppText style={{ fontSize: 13.5, lineHeight: 20, color: colors.slateText }}>
          {t(subtitle)}
        </AppText>
      </View>

      <View style={{ gap: 16 }}>
        {mfaChallenge !== null ? (
          <View style={{ gap: 7 }}>
            <AppText style={{ fontSize: 12.5, fontWeight: "600", color: colors.navy }}>
              {t("auth.mfa.codeLabel")}
            </AppText>

            <View style={{ flexDirection: "row", gap: 8 }}>
              {MFA_DIGITS.map((index) => (
                <TextInput
                  key={index}
                  ref={(node) => {
                    mfaInputs.current[index] = node;
                  }}
                  accessibilityLabel={
                    index === 0 ? t("auth.mfa.codeLabel") : `${t("auth.mfa.codeLabel")} ${index + 1}`
                  }
                  value={mfaCode.charAt(index)}
                  onChangeText={(text) => {
                    changeMfaDigit(index, text);
                  }}
                  onKeyPress={({ nativeEvent }) => {
                    if (
                      nativeEvent.key === "Backspace" &&
                      mfaCode.charAt(index) === "" &&
                      index > 0
                    ) {
                      mfaInputs.current[index - 1]?.focus();
                    }
                  }}
                  autoComplete={index === 0 ? "one-time-code" : "off"}
                  autoCorrect={false}
                  keyboardType="number-pad"
                  maxLength={index === 0 ? 6 : 1}
                  editable={!verifyMfa.isPending}
                  placeholder="0"
                  placeholderTextColor={colors.mistDeep}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    height: 46,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: colors.fieldBorder,
                    backgroundColor: colors.white,
                    textAlign: "center",
                    color: colors.navy,
                    fontFamily: theme.fontFamilies.text,
                    fontSize: 17,
                    outline: "none",
                  }}
                />
              ))}
            </View>
          </View>
        ) : (
          <>
            {mode === "register"
              ? renderField(control, "displayName", {
                  icon: User,
                  autoComplete: "name",
                })
              : null}

            {renderField(control, "email", {
              icon: Mail,
              email: true,
              autoComplete: "email",
            })}

            {mode !== "forgot"
              ? renderField(control, "password", {
                  icon: Lock,
                  secure: true,
                  autoComplete: mode === "login" ? "current-password" : "new-password",
                })
              : null}

            {mode === "register" ? (
              <View style={{ gap: 6 }}>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  {MFA_DIGITS.slice(0, 4).map((index) => (
                    <View
                      key={index}
                      style={{
                        flex: 1,
                        height: 4,
                        borderRadius: 999,
                        backgroundColor:
                          index < strength.score
                            ? STRENGTH_COLORS[strength.level]
                            : colors.mistDeep,
                      }}
                    />
                  ))}
                </View>
                {strength.score > 0 ? (
                  <AppText style={{ fontSize: 11.5, lineHeight: 17, color: colors.slateText }}>
                    {t(`auth.register.strength.${strength.level}`)}
                  </AppText>
                ) : null}
              </View>
            ) : null}
          </>
        )}
      </View>

      {/* MOT DE PASSE OUBLIÉ */}

      {mode === "login" && mfaChallenge === null ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("auth.forgot.link")}
          onPress={() => switchMode("forgot")}
          hitSlop={6}
          style={{ alignSelf: "flex-end", marginTop: -6 }}
        >
          <AppText
            style={{
              fontSize: 12.5,
              fontWeight: "500",
              color: colors.violet,
              textDecorationLine: "underline",
            }}
          >
            {t("auth.forgot.link")}
          </AppText>
        </Pressable>
      ) : null}

      {forgotInfo}

      {/* ERROR */}

      {errorMessage !== null ? (
        <View
          accessibilityLiveRegion="polite"
          style={{
            padding: 12,
            borderRadius: 10,
            backgroundColor: colors.roseSoft,
          }}
        >
          <AppText style={{ color: colors.roseInk, fontSize: 12.5 }}>{t(errorMessage)}</AppText>
        </View>
      ) : null}

      {/* SUBMIT */}

      <AuthSubmitButton
        label={t(submitLabel)}
        onPress={() => void submit()}
        pending={mutation.isPending}
        disabled={mfaSubmitting}
      />

      {/* MFA : rappel du code temporaire */}

      {mfaChallenge !== null ? (
        <AppText style={{ textAlign: "center", fontSize: 12, color: colors.slateText }}>
          {t("auth.mfa.hint")}
        </AppText>
      ) : null}

      {/* GOOGLE (RF-05) */}

      {mode === "login" && mfaChallenge === null ? (
        <View style={{ gap: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={{ flex: 1, height: 1, backgroundColor: colors.fieldBorder }} />
            <AppText style={{ fontSize: 11.5, color: colors.slateMuted }}>{t("auth.or")}</AppText>
            <View style={{ flex: 1, height: 1, backgroundColor: colors.fieldBorder }} />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("auth.google.button")}
            accessibilityState={{ disabled: googleStart.isPending }}
            disabled={googleStart.isPending}
            onPress={() => googleStart.mutate()}
            style={({ hovered, pressed }) => ({
              height: 46,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 10,
              borderWidth: 1,
              borderColor: colors.fieldBorder,
              backgroundColor: hovered || pressed ? colors.mist : colors.white,
            })}
          >
            <AppText style={{ fontSize: 13.5, fontWeight: "500", color: colors.navy }}>
              {t("auth.google.button")}
            </AppText>
          </Pressable>
        </View>
      ) : null}

      {/* RETOUR À LA CONNEXION (mot de passe oublié, MFA) */}

      {mode === "forgot" || mfaChallenge !== null ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("auth.backToLogin")}
          onPress={() => {
            if (mfaChallenge !== null) {
              leaveMfa();
            }
            switchMode("login");
          }}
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
      ) : null}
    </View>
  );

  let topPrompt: string | undefined;
  let topAction: string | undefined;
  let onTopAction: (() => void) | undefined;

  if (mfaChallenge === null) {
    if (mode === "login") {
      topPrompt = t("auth.login.switchPrefix");
      topAction = t("auth.login.switch");
      onTopAction = () => switchMode("register");
    } else if (mode === "register") {
      topPrompt = t("auth.register.switchPrefix");
      topAction = t("auth.register.switch");
      onTopAction = () => switchMode("login");
    } else {
      topPrompt = t("auth.forgot.topPrompt");
      topAction = t("auth.forgot.topAction");
      onTopAction = () => switchMode("login");
    }
  }

  return (
    <AuthLayout topPrompt={topPrompt} topActionLabel={topAction} onTopAction={onTopAction}>
      {formPanel}
    </AuthLayout>
  );
}
