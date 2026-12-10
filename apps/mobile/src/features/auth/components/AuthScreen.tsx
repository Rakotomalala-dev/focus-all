import { emailSchema, loginInputSchema, registerInputSchema } from "@focus/contracts";

import { AppText, useFocusTheme } from "@focus/ui";

import { useEffect, useRef, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { Controller, useForm, type Control } from "react-hook-form";
import { useTranslation } from "react-i18next";

import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";

import { Check, Eye, EyeOff, LockKeyhole, Mail, Sparkles, UserRound } from "lucide-react-native";

import {
  AppError,
  appErrorMessageKey,
  type AppErrorMessageKey,
} from "../../../data/http/app-error";

import { detectTimezone } from "../../../data/device/timezone";

import Logo from "../../../../assets/images/logo.png";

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

export function AuthScreen() {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  // Le panneau décoratif n'apparaît qu'à partir d'un format desktop : en
  // dessous, le formulaire occupe toute la largeur.
  const isWide = Platform.OS === "web" && width >= 900;

  const [mode, setMode] = useState<AuthMode>("login");
  const [validationKey, setValidationKey] = useState<MessageKey | null>(null);

  const [showPassword, setShowPassword] = useState(false);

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
    resetForm();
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

  const onAccent = theme.colors.text.onAccent;
  // Un code à 6 chiffres est la seule saisie valide de la seconde étape.
  const mfaSubmitting =
    mutation.isPending ||
    (mfaChallenge !== null && mfaCode.trim().length !== 6);

  function renderField(
    controlRef: Control<AuthForm>,
    name: FieldName,
    options: {
      readonly secure?: boolean;
      readonly email?: boolean;
      readonly autoComplete: "email" | "current-password" | "new-password" | "name";
    },
  ) {
    const Icon = name === "email" ? Mail : name === "password" ? LockKeyhole : UserRound;

    return (
      <Controller
        control={controlRef}
        name={name}
        render={({ field: { onBlur, onChange, value } }) => (
          <View style={{ gap: 9 }}>
            <AppText
              style={{
                fontSize: 12,
                fontWeight: "700",
              }}
            >
              {t(`auth.fields.${name}`)}
            </AppText>

            <View
              style={{
                minHeight: 54,
                flexDirection: "row",
                alignItems: "center",
                paddingHorizontal: 15,
                gap: 12,
                borderWidth: 1,
                borderRadius: theme.radii.md,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.bg.surfaceAlt,
              }}
            >
              <Icon size={19} color={theme.colors.text.muted} strokeWidth={1.8} />

              <TextInput
                accessibilityLabel={t(`auth.fields.${name}`)}
                autoCapitalize="none"
                autoComplete={options.autoComplete}
                autoCorrect={false}
                keyboardType={options.email ? "email-address" : "default"}
                secureTextEntry={options.secure && !showPassword}
                placeholder={name === "email" ? "example@email.com" : undefined}
                placeholderTextColor={theme.colors.text.muted}
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                editable={!mutation.isPending}
                style={{
                  flex: 1,
                  minWidth: 0,
                  minHeight: 50,
                  color: theme.colors.text.primary,
                  fontFamily: theme.fontFamilies.text,
                  fontSize: 14,
                  outline: "none",
                }}
              />

              {options.secure ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t(
                    showPassword ? "auth.fields.hidePassword" : "auth.fields.showPassword",
                  )}
                  onPress={() => setShowPassword((previous) => !previous)}
                  hitSlop={10}
                >
                  {showPassword ? (
                    <EyeOff size={19} color={theme.colors.text.muted} />
                  ) : (
                    <Eye size={19} color={theme.colors.text.muted} />
                  )}
                </Pressable>
              ) : null}
            </View>
          </View>
        )}
      />
    );
  }

  return (
    <ScrollView
      contentContainerStyle={{
        backgroundColor: theme.colors.bg.canvas,
        flexGrow: 1,
        justifyContent: "center",
        padding: isWide ? 24 : theme.spacing["xl"],
      }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View
        style={{
          width: "100%",
          maxWidth: isWide ? 1050 : 480,
          alignSelf: "center",
          flexDirection: isWide ? "row" : "column",
          borderRadius: theme.radii.xl,
          overflow: "hidden",
          borderWidth: 1,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.bg.surface,
          ...(isWide
            ? {
              minHeight: 620,
              boxShadow: theme.elevation.lg.boxShadow,
            }
            : {}),
        }}
      >
        {/* FORM PANEL */}

        <View
          style={{
            flex: 1,
            justifyContent: "center",
            padding: isWide ? 52 : 24,
            gap: 28,
          }}
        >

          <View style={{ gap: 10 }}>
            <AppText
              tone="display"
              style={{
                fontSize: 30,
                fontWeight: "800",
                letterSpacing: -1.2,
              }}
            >
              {t(title)}
            </AppText>

            <AppText
              tone="muted"
              style={{
                fontSize: 14,
                lineHeight: 22,
              }}
            >
              {t(subtitle)}
            </AppText>
          </View>

          {/* FIELDS */}

          <View style={{ gap: 19 }}>
            {mfaChallenge !== null ? (
              <View style={{ gap: 9 }}>
                <AppText style={{ fontSize: 12, fontWeight: "700" }}>
                  {t("auth.mfa.codeLabel")}
                </AppText>

                <View
                  style={{
                    minHeight: 54,
                    flexDirection: "row",
                    alignItems: "center",
                    paddingHorizontal: 15,
                    borderRadius: theme.radii.md,
                    borderWidth: 1,
                    borderColor: theme.colors.border,
                    backgroundColor: theme.colors.bg.surfaceAlt,
                  }}
                >
                  <TextInput
                    accessibilityLabel={t("auth.mfa.codeLabel")}
                    autoComplete="one-time-code"
                    autoCorrect={false}
                    keyboardType="number-pad"
                    maxLength={6}
                    value={mfaCode}
                    onChangeText={setMfaCode}
                    placeholder="000000"
                    placeholderTextColor={theme.colors.text.muted}
                    editable={!verifyMfa.isPending}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      minHeight: 50,
                      letterSpacing: 6,
                      color: theme.colors.text.primary,
                      fontFamily: theme.fontFamilies.text,
                      fontSize: 18,
                      outline: "none",
                    }}
                  />
                </View>

                <AppText tone="muted" style={{ fontSize: 11, lineHeight: 18 }}>
                  {t("auth.mfa.hint")}
                </AppText>
              </View>
            ) : (
              <>
                {mode === "register"
                  ? renderField(control, "displayName", {
                    autoComplete: "name",
                  })
                  : null}

                {renderField(control, "email", {
                  email: true,
                  autoComplete: "email",
                })}

                {mode !== "forgot"
                  ? renderField(control, "password", {
                    secure: true,
                    autoComplete:
                      mode === "login" ? "current-password" : "new-password",
                  })
                  : null}

                {mode === "register" ? (
                  <AppText tone="muted" style={{ fontSize: 11, lineHeight: 18 }}>
                    {t("auth.passwordHint")}
                  </AppText>
                ) : null}
              </>
            )}
          </View>

          {/* SUCCESS */}

          {mode === "forgot" && reset.isSuccess ? (
            <View
              accessibilityLiveRegion="polite"
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                padding: 13,
                borderRadius: 12,
                backgroundColor: theme.colors.bg.canvas,
              }}
            >
              <Check size={19} color={theme.colors.state.success} />

              <View style={{ flex: 1 }}>
                <AppText style={{ fontSize: 12 }}>{t("auth.forgot.sent")}</AppText>
              </View>
            </View>
          ) : null}

          {/* ERROR */}

          {errorMessage !== null ? (
            <View
              accessibilityLiveRegion="polite"
              style={{
                padding: 13,
                borderRadius: 12,
                backgroundColor: theme.colors.bg.canvas,
                borderWidth: 1,
                borderColor: theme.colors.state.danger,
              }}
            >
              <AppText
                style={{
                  color: theme.colors.state.danger,
                  fontSize: 12,
                }}
              >
                {t(errorMessage)}
              </AppText>
            </View>
          ) : null}

          {/* SUBMIT */}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(submitLabel)}
            accessibilityState={{ disabled: mfaSubmitting }}
            disabled={mfaSubmitting}
            onPress={() => void submit()}
            style={({ hovered, pressed }) => ({
              minHeight: 54,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
              borderRadius: theme.radii.pill,
              backgroundColor: theme.colors.accent,
              opacity: mutation.isPending ? 0.65 : 1,
              transform: [{ scale: pressed ? 0.99 : 1 }],
              ...(Platform.OS === "web" && hovered ? { filter: "brightness(0.94)" as never } : {}),
            })}
          >
            {mutation.isPending ? (
              <ActivityIndicator color={onAccent} />
            ) : (
              <>
                <AppText
                  style={{
                    color: theme.colors.text.onAccent,
                    fontSize: 20,
                  }}
                >
                  {t(submitLabel)}
                </AppText>
              </>
            )}
          </Pressable>

          {/* GOOGLE (RF-05) */}

          {mode === "login" && mfaChallenge === null ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("auth.google.button")}
              accessibilityState={{ disabled: googleStart.isPending }}
              disabled={googleStart.isPending}
              onPress={() => googleStart.mutate()}
              style={({ pressed }) => ({
                minHeight: 54,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: theme.radii.pill,
                borderWidth: 1,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.bg.surface,
                transform: [{ scale: pressed ? 0.99 : 1 }],
              })}
            >
              <AppText style={{ fontSize: 15 }}>{t("auth.google.button")}</AppText>
            </Pressable>
          ) : null}

          {/* MFA : retour à l'étape identifiants */}

          {mfaChallenge !== null ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("auth.mfa.back")}
              onPress={() => {
                setMfaChallenge(null);
                setMfaCode("");
                setValidationKey(null);
              }}
              style={{
                minHeight: 32,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <AppText tone="muted" style={{ fontSize: 13 }}>
                {t("auth.mfa.back")}
              </AppText>
            </Pressable>
          ) : null}

          {/* FORGOT PASSWORD */}

          {mode === "login" && mfaChallenge === null ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("auth.forgot.link")}
              onPress={() => switchMode("forgot")}
              style={{
                minHeight: 32,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <AppText
                tone="muted"
                style={{
                  fontSize: 13,
                }}
              >
                {t("auth.forgot.link")}
              </AppText>
            </Pressable>
          ) : null}

          {/* SWITCH MODE */}

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              flexWrap: "wrap",
              gap: 5,
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t(
                mode === "login"
                  ? "auth.login.switch"
                  : mode === "register"
                    ? "auth.register.switch"
                    : "auth.forgot.back",
              )}
              onPress={() => switchMode(mode === "login" ? "register" : "login")}
            >
              <AppText
                style={{
                  color: theme.colors.accent,
                  fontSize: 12,
                }}
              >
                {t(
                  mode === "login"
                    ? "auth.login.switch"
                    : mode === "register"
                      ? "auth.register.switch"
                      : "auth.forgot.back",
                )}
              </AppText>
            </Pressable>
          </View>
        </View>

        {/* DECORATIVE PANEL - WEB ONLY */}

        {isWide ? (
          <View
            style={{
              width: "42%",
              minHeight: 620,
              padding: 36,
              justifyContent: "space-between",
              backgroundColor: theme.colors.bg.surfaceAlt,
              borderLeftWidth: 1,
              borderLeftColor: theme.colors.border,
            }}
          >
            <View
              style={{
                alignSelf: "flex-end",
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: 30,
                borderWidth: 1,
                borderColor: theme.colors.border,
              }}
            >
              <AppText tone="muted" style={{ fontSize: 10 }}>
                FOCUS / PRODUCTIVITY
              </AppText>
            </View>

            <View style={{ gap: 24, }}>
              <View style={{ gap: 24, flexDirection: "row" }} >
                <Image
                  source={Logo}
                  style={styles.image}
                  resizeMode="contain"
                />
                <AppText
                  tone="display"
                  style={{
                    fontSize: 36,
                    fontWeight: "800",
                    letterSpacing: -1.5,
                    lineHeight: 43,
                  }}
                >
                  {t("app.name")}
                  {"\n"}
                  <AppText
                    style={{
                      color: theme.colors.accent,
                      fontSize: 36,
                      fontWeight: "800",
                    }}
                  >
                    your focus.
                  </AppText>
                </AppText>
              </View>

              <AppText
                tone="muted"
                style={{
                  fontSize: 14,
                  lineHeight: 24,
                  maxWidth: 290,
                }}
              >
                Organize your tasks, manage your projects and make every moment count.
              </AppText>

              {/* PRODUCT PREVIEW */}

              <View
                style={{
                  padding: 20,
                  borderRadius: 18,
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                  backgroundColor: theme.colors.bg.surface,
                  gap: 17,
                }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <AppText style={{ fontWeight: "700", fontSize: 13 }}>Daily progress</AppText>

                  <Sparkles size={17} color={theme.colors.accent} />
                </View>

                <View style={{ gap: 8 }}>
                  <View
                    style={{
                      height: 8,
                      borderRadius: 10,
                      backgroundColor: theme.colors.bg.canvas,
                      overflow: "hidden",
                    }}
                  >
                    <View
                      style={{
                        width: "72%",
                        height: "100%",
                        borderRadius: 10,
                        backgroundColor: theme.colors.accent,
                      }}
                    />
                  </View>

                  <AppText tone="muted" style={{ fontSize: 11 }}>
                    Stay organized. Keep moving forward.
                  </AppText>
                </View>

                {["Plan your day", "Manage projects", "Reach your goals"].map((item) => (
                  <View
                    key={item}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                    }}
                  >
                    <View
                      style={{
                        width: 23,
                        height: 23,
                        borderRadius: 8,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: theme.colors.bg.purple,
                      }}
                    >
                      <Check size={13} color={theme.colors.text.purple} />
                    </View>

                    <AppText tone="muted" style={{ fontSize: 12 }}>
                      {item}
                    </AppText>
                  </View>
                ))}
              </View>
            </View>

            <AppText tone="muted" style={{ fontSize: 10 }}>
              FOCUS - ORGANIZE YOUR WORKFLOW
            </AppText>
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  image: {
    width: 90,
    height: 90,
  },
});