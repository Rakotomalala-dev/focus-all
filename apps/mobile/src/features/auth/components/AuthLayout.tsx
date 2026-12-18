import { colors } from "@focus/design-tokens";
import { AppText, useFocusTheme } from "@focus/ui";
import { Check, Eye, EyeOff, type LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  useWindowDimensions,
  View,
  type TextInputProps,
} from "react-native";

import Logo from "../../../../assets/images/logo.png";

// Cadre commun des écrans d'authentification : à partir de 900 px sur le web,
// un panneau violet (marque, phrase, aperçu de tâches) occupe la gauche et le
// formulaire blanc la droite. En dessous, seul le formulaire est montré.

type DemoRow = {
  readonly key: string;
  readonly priorityKey: string;
  readonly bg: string;
  readonly ink: string;
};

const DEMO_ROWS: readonly DemoRow[] = [
  {
    key: "auth.panel.demo.task1",
    priorityKey: "tasks.priority.short.HIGH",
    bg: colors.roseSoft,
    ink: colors.roseInk,
  },
  {
    key: "auth.panel.demo.task2",
    priorityKey: "tasks.priority.short.MEDIUM",
    bg: colors.amberSoft,
    ink: colors.amberInk,
  },
  {
    key: "auth.panel.demo.task3",
    priorityKey: "tasks.priority.short.HIGH",
    bg: colors.roseSoft,
    ink: colors.roseInk,
  },
];

const PILLARS: readonly string[] = [
  "auth.panel.pillar1",
  "auth.panel.pillar2",
  "auth.panel.pillar3",
];

function DemoPanel() {
  const { t } = useTranslation();
  const theme = useFocusTheme();

  return (
    <View
      style={{
        width: "44%",
        minHeight: 680,
        paddingHorizontal: 60,
        paddingVertical: 52,
        justifyContent: "space-between",
        backgroundColor: colors.violetPanel,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Image
          source={Logo}
          style={{ width: 38, height: 38, borderRadius: 10 }}
          resizeMode="contain"
        />
        <AppText
          style={{
            fontSize: 27,
            lineHeight: 32,
            fontWeight: "800",
            letterSpacing: -0.9,
            color: colors.white,
          }}
        >
          {t("app.name").toLowerCase()}
        </AppText>
      </View>

      <View style={{ gap: 26, maxWidth: 430 }}>
        <View style={{ gap: 14 }}>
          <AppText
            style={{
              fontFamily: theme.fontFamilies.display,
              fontSize: 44,
              lineHeight: 50,
              fontWeight: "700",
              letterSpacing: -1.4,
              color: colors.white,
            }}
          >
            {t("auth.panel.tagline")}
          </AppText>
          <AppText style={{ fontSize: 14, lineHeight: 22, color: colors.whiteSoft, maxWidth: 360 }}>
            {t("auth.panel.subtitle")}
          </AppText>
        </View>

        <View
          style={{
            borderRadius: 16,
            backgroundColor: colors.white,
            padding: 18,
            gap: 12,
            ...(Platform.OS === "web"
              ? { boxShadow: theme.elevation.lg.boxShadow }
              : theme.elevation.md.shadow),
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <AppText style={{ fontSize: 13.5, fontWeight: "700", color: colors.navy }}>
              {t("auth.panel.demo.today")}
            </AppText>
            <AppText style={{ fontSize: 11.5, color: colors.slateText }}>
              {t("auth.panel.demo.progress")}
            </AppText>
          </View>

          <View
            style={{
              height: 5,
              borderRadius: 999,
              backgroundColor: colors.mistDeep,
              overflow: "hidden",
            }}
          >
            <View
              style={{
                width: "40%",
                height: "100%",
                borderRadius: 999,
                backgroundColor: colors.violet,
              }}
            />
          </View>

          {DEMO_ROWS.map((row) => (
            <View
              key={row.key}
              style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 3 }}
            >
              <View
                style={{
                  width: 16,
                  height: 16,
                  borderRadius: 999,
                  borderWidth: 1.5,
                  borderColor: colors.slateMuted,
                }}
              />
              <AppText style={{ flex: 1, fontSize: 12.5, color: colors.navy }}>
                {t(row.key)}
              </AppText>
              <View style={{ paddingHorizontal: 9, paddingVertical: 3, borderRadius: 6, backgroundColor: row.bg }}>
                <AppText style={{ fontSize: 11, fontWeight: "600", color: row.ink }}>
                  {t(row.priorityKey)}
                </AppText>
              </View>
            </View>
          ))}
        </View>

        <View style={{ gap: 10 }}>
          {PILLARS.map((key) => (
            <View key={key} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Check size={14} color={colors.whiteMuted} strokeWidth={2.4} />
              <AppText style={{ fontSize: 12.5, color: colors.whiteMuted }}>{t(key)}</AppText>
            </View>
          ))}
        </View>
      </View>

      <AppText
        style={{
          fontSize: 10.5,
          letterSpacing: 0.6,
          fontWeight: "500",
          color: colors.whiteOnViolet,
        }}
      >
        {t("auth.panel.footer")}
      </AppText>
    </View>
  );
}

export type AuthLayoutProps = {
  readonly topPrompt?: string | undefined;
  readonly topActionLabel?: string | undefined;
  readonly onTopAction?: (() => void) | undefined;
  readonly children: ReactNode;
};

export function AuthLayout({ topPrompt, topActionLabel, onTopAction, children }: AuthLayoutProps) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const isWide = Platform.OS === "web" && width >= 900;

  const topSwitch =
    topPrompt !== undefined && topActionLabel !== undefined && onTopAction !== undefined ? (
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "flex-end",
          flexWrap: "wrap",
          gap: 5,
        }}
      >
        <AppText style={{ fontSize: 12.5, color: colors.slateText }}>{topPrompt}</AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={topActionLabel}
          onPress={onTopAction}
          hitSlop={6}
        >
          <AppText
            style={{
              fontSize: 12.5,
              fontWeight: "600",
              color: colors.violet,
              textDecorationLine: "underline",
            }}
          >
            {topActionLabel}
          </AppText>
        </Pressable>
      </View>
    ) : null;

  if (!isWide) {
    return (
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          backgroundColor: theme.colors.bg.canvas,
          padding: theme.spacing.xl,
          gap: theme.spacing.xl,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={{ alignItems: "center", gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Image
              source={Logo}
              style={{ width: 34, height: 34, borderRadius: 9 }}
              resizeMode="contain"
            />
            <AppText
              style={{ fontSize: 23, lineHeight: 28, fontWeight: "800", letterSpacing: -0.7, color: colors.navy }}
            >
              {t("app.name").toLowerCase()}
            </AppText>
          </View>
          {topSwitch}
        </View>
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            width: "100%",
            maxWidth: 420,
            alignSelf: "center",
          }}
        >
          {children}
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={{ flexGrow: 1, flexDirection: "row", backgroundColor: colors.white }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <DemoPanel />

      <View
        style={{
          flex: 1,
          backgroundColor: colors.white,
          paddingHorizontal: 48,
          paddingTop: 28,
          paddingBottom: 24,
          gap: 8,
        }}
      >
        <View style={{ minHeight: 24, alignItems: "flex-end" }}>{topSwitch}</View>
        <View style={{ flex: 1, justifyContent: "center" }}>
          <View style={{ width: "100%", maxWidth: 400, alignSelf: "center" }}>{children}</View>
        </View>
        <AppText style={{ textAlign: "center", fontSize: 11.5, color: colors.slateText }}>
          {t("auth.panel.copyright")}
        </AppText>
      </View>
    </ScrollView>
  );
}

export type AuthFieldProps = {
  readonly label: string;
  readonly icon: LucideIcon;
  readonly secure?: boolean | undefined;
  readonly revealed?: boolean | undefined;
  readonly onToggleReveal?: (() => void) | undefined;
} & Omit<TextInputProps, "style" | "secureTextEntry">;

export function AuthField({
  label,
  icon: Icon,
  secure,
  revealed,
  onToggleReveal,
  ...input
}: AuthFieldProps) {
  const theme = useFocusTheme();
  const { t } = useTranslation();

  return (
    <View style={{ gap: 7 }}>
      <AppText style={{ fontSize: 12.5, fontWeight: "600", color: colors.navy }}>{label}</AppText>
      <View
        style={{
          height: 46,
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 13,
          gap: 9,
          borderWidth: 1,
          borderRadius: 10,
          borderColor: colors.fieldBorder,
          backgroundColor: colors.white,
        }}
      >
        <Icon size={16} color={colors.slateMuted} strokeWidth={1.8} />
        <TextInput
          autoCapitalize="none"
          autoCorrect={false}
          placeholderTextColor={colors.slateMuted}
          secureTextEntry={secure === true && revealed !== true}
          {...input}
          accessibilityLabel={input.accessibilityLabel ?? label}
          style={{
            flex: 1,
            minWidth: 0,
            height: 44,
            color: colors.navy,
            fontFamily: theme.fontFamilies.text,
            fontSize: 13.5,
            outline: "none",
          }}
        />
        {secure === true && onToggleReveal !== undefined ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(
              revealed === true ? "auth.fields.hidePassword" : "auth.fields.showPassword",
            )}
            onPress={onToggleReveal}
            hitSlop={8}
          >
            {revealed === true ? (
              <EyeOff size={17} color={colors.violet} strokeWidth={2} />
            ) : (
              <Eye size={17} color={colors.violet} strokeWidth={2} />
            )}
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function AuthSubmitButton({
  label,
  onPress,
  pending,
  disabled,
}: {
  readonly label: string;
  readonly onPress: () => void;
  readonly pending: boolean;
  readonly disabled?: boolean | undefined;
}) {
  const theme = useFocusTheme();
  const onAccent = theme.colors.text.onAccent;
  const blocked = pending || disabled === true;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: blocked }}
      disabled={blocked}
      onPress={onPress}
      style={({ hovered, pressed }) => ({
        height: 48,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        borderRadius: 10,
        backgroundColor: hovered || pressed ? colors.violetDeep : theme.colors.accent,
        opacity: pending ? 0.75 : 1,
      })}
    >
      {pending ? (
        <ActivityIndicator color={onAccent} />
      ) : (
        <AppText style={{ color: onAccent, fontSize: 14, fontWeight: "600" }}>{label}</AppText>
      )}
    </Pressable>
  );
}
