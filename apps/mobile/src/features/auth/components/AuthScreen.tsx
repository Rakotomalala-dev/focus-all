
import {
  emailSchema,
  loginInputSchema,
  registerInputSchema,
} from "@focus/contracts";

import { AppText, useFocusTheme } from "@focus/ui";

import { useState } from "react";
import { Controller, useForm, type Control } from "react-hook-form";
import { useTranslation } from "react-i18next";

import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from "react-native";

import {
  Check,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  Sparkles,
  UserRound,
} from "lucide-react-native";

import {
  AppError,
  appErrorMessageKey,
  type AppErrorMessageKey,
} from "../../../data/http/app-error";

import { detectTimezone } from "../../../data/device/timezone";

import {
  useLogin,
  useRegister,
  useRequestPasswordReset,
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
  | "auth.forgot.invalidEmail";

type FieldName = keyof AuthForm;

const ICON_MUTED = "#9298A5";

export function AuthScreen() {
  const theme = useFocusTheme();
  const { t } = useTranslation();

  const [mode, setMode] = useState<AuthMode>("login");
  const [validationKey, setValidationKey] =
    useState<MessageKey | null>(null);

  const [showPassword, setShowPassword] = useState(false);

  const login = useLogin();
  const register = useRegister();
  const reset = useRequestPasswordReset();

  const mutation =
    mode === "login"
      ? login
      : mode === "register"
        ? register
        : reset;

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
      if (mode === "login" && error.status === 401) {
        return "auth.errors.invalidCredentials";
      }

      if (mode === "register" && error.status === 409) {
        return "auth.errors.emailTaken";
      }
    }

    return appErrorMessageKey(error);
  }

  const errorMessage =
    validationKey ??
    (mutation.isError ? messageFor(mutation.error) : null);

  const title =
    mode === "login"
      ? "auth.login.title"
      : mode === "register"
        ? "auth.register.title"
        : "auth.forgot.title";

  const subtitle =
    mode === "login"
      ? "auth.login.subtitle"
      : mode === "register"
        ? "auth.register.subtitle"
        : "auth.forgot.subtitle";

  const submitLabel =
    mode === "login"
      ? "auth.login.submit"
      : mode === "register"
        ? "auth.register.submit"
        : "auth.forgot.submit";

  const onAccent = theme.colors.text.onAccent;

  function renderField(
    controlRef: Control<AuthForm>,
    name: FieldName,
    options: {
      readonly secure?: boolean;
      readonly email?: boolean;
      readonly autoComplete:
        | "email"
        | "current-password"
        | "new-password"
        | "name";
    },
  ) {
    const Icon =
      name === "email"
        ? Mail
        : name === "password"
          ? LockKeyhole
          : UserRound;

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
                borderRadius: 13,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.bg.surface,
              }}
            >
              <Icon
                size={19}
                color={ICON_MUTED}
                strokeWidth={1.8}
              />

              <TextInput
                accessibilityLabel={t(`auth.fields.${name}`)}
                autoCapitalize="none"
                autoComplete={options.autoComplete}
                autoCorrect={false}
                keyboardType={
                  options.email ? "email-address" : "default"
                }
                secureTextEntry={
                  options.secure && !showPassword
                }
                placeholder={
                  name === "email"
                    ? "example@email.com"
                    : undefined
                }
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
                  outline: "none"
                }}
              />

              {options.secure ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    showPassword ? "Hide password" : "Show password"
                  }
                  onPress={() => setShowPassword((previous) => !previous)}
                  hitSlop={10}
                >
                  {showPassword ? (
                    <EyeOff size={19} color={ICON_MUTED} />
                  ) : (
                    <Eye size={19} color={ICON_MUTED} />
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
          flexGrow: 1,
          justifyContent: "center",
          padding: Platform.OS === "web" ? 24 : theme.spacing["xl"],
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View
          style={{
            width: "100%",
            maxWidth: Platform.OS === "web" ? 1050 : 480,
            alignSelf: "center",
            flexDirection: Platform.OS === "web" ? "row" : "column",
            borderRadius: 24,
            overflow: "hidden",
            borderWidth: 1,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.bg.surface,
            ...(Platform.OS === "web"
              ? {
                  minHeight: 620,
                  boxShadow: "0 24px 80px rgba(0,0,0,0.08)",
                }
              : {}),
          }}
        >
          {/* FORM PANEL */}

          <View
            style={{
              flex: 1,
              justifyContent: "center",
              padding: Platform.OS === "web" ? 52 : 24,
              gap: 28,
            }}
          >
            {/* BRAND */}

            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 11,
              }}
            >
              <View
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 13,
                  backgroundColor: theme.colors.accent,
                  justifyContent: "center",
                  alignItems: "center",
                }}
              >
                <Sparkles size={22} color={onAccent} />
              </View>

              <View>
                <AppText
                  tone="title"
                  style={{
                    fontWeight: "800",
                    letterSpacing: -0.5,
                  }}
                >
                  {t("app.name")}
                </AppText>

                <AppText tone="muted" style={{ fontSize: 11 }}>
                  {t("web.shell.subtitle")}
                </AppText>
              </View>
            </View>

            {/* HEADING */}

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
                      mode === "login"
                        ? "current-password"
                        : "new-password",
                  })
                : null}

              {mode === "register" ? (
                <AppText
                  tone="muted"
                  style={{ fontSize: 11, lineHeight: 18 }}
                >
                  {t("auth.passwordHint")}
                </AppText>
              ) : null}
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
                  <AppText style={{ fontSize: 12 }}>
                    {t("auth.forgot.sent")}
                  </AppText>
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
              accessibilityState={{ disabled: mutation.isPending }}
              disabled={mutation.isPending}
              onPress={() => void submit()}
              style={({ hovered, pressed }) => ({
                minHeight: 54,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
                borderRadius: 13,
                backgroundColor: theme.colors.accent,
                opacity: mutation.isPending ? 0.65 : 1,
                transform: [{ scale: pressed ? 0.99 : 1 }],
                ...(Platform.OS === "web" && hovered
                  ? { filter: "brightness(0.94)" as never }
                  : {}),
              })}
            >
              {mutation.isPending ? (
                <ActivityIndicator color={onAccent} />
              ) : (
                <>
                  <AppText
                    style={{
                      color: onAccent,
                      fontSize: 13,
                      fontWeight: "700",
                    }}
                  >
                    {t(submitLabel)}
                  </AppText>

                </>
              )}
            </Pressable>

            {/* FORGOT PASSWORD */}

            {mode === "login" ? (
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
                    fontSize: 12,
                    fontWeight: "600",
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
              <AppText tone="muted" style={{ fontSize: 12 }}>
                {mode === "login"
                  ? t("auth.login.switch").split("?")[0]
                  : ""}
              </AppText>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t(
                  mode === "login"
                    ? "auth.login.switch"
                    : mode === "register"
                      ? "auth.register.switch"
                      : "auth.forgot.back",
                )}
                onPress={() =>
                  switchMode(mode === "login" ? "register" : "login")
                }
              >
                <AppText
                  style={{
                    color: theme.colors.accent,
                    fontWeight: "700",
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

          {Platform.OS === "web" ? (
            <View
              style={{
                width: "42%",
                minHeight: 620,
                padding: 36,
                justifyContent: "space-between",
                backgroundColor: theme.colors.bg.canvas,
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

              <View style={{ gap: 24 }}>
                <View
                  style={{
                    width: 76,
                    height: 76,
                    borderRadius: 23,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: theme.colors.accent,
                  }}
                >
                  <Sparkles size={36} color={onAccent} />
                </View>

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

                <AppText
                  tone="muted"
                  style={{
                    fontSize: 14,
                    lineHeight: 24,
                    maxWidth: 290,
                  }}
                >
                  Organize your tasks, manage your projects and make every
                  moment count.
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
                    <AppText style={{ fontWeight: "700", fontSize: 13 }}>
                      Daily progress
                    </AppText>

                    <Sparkles
                      size={17}
                      color={theme.colors.accent}
                    />
                  </View>

                  <View style={{ gap: 8 }}>
                    <View
                      style={{
                        height: 7,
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

                  {["Plan your day", "Manage projects", "Reach your goals"].map(
                    (item) => (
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
                            backgroundColor: theme.colors.bg.canvas,
                          }}
                        >
                          <Check
                            size={13}
                            color={theme.colors.accent}
                          />
                        </View>

                        <AppText
                          tone="muted"
                          style={{ fontSize: 12 }}
                        >
                          {item}
                        </AppText>
                      </View>
                    ),
                  )}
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