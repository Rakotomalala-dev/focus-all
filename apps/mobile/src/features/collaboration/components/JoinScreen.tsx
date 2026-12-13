import { AppText, Screen, useFocusTheme } from "@focus/ui";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from "react-native";
import { appErrorMessageKey } from "../../../data/http/app-error";
import { useSession } from "../../auth";
import { useAcceptInvitation } from "../api/use-collaboration";

function Action({
  label,
  onPress,
  pending,
}: {
  readonly label: string;
  readonly onPress: () => void;
  readonly pending?: boolean;
}) {
  const theme = useFocusTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: pending === true, busy: pending === true }}
      disabled={pending === true}
      onPress={onPress}
      style={{
        minHeight: 48,
        paddingHorizontal: theme.spacing.lg,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: theme.radii.pill,
        backgroundColor: theme.colors.accent,
        opacity: pending === true ? 0.6 : 1,
      }}
    >
      {pending === true ? (
        <ActivityIndicator color={theme.colors.text.onAccent} />
      ) : (
        <AppText style={{ color: theme.colors.text.onAccent }}>{label}</AppText>
      )}
    </Pressable>
  );
}

// RF-80 : rejoindre un espace avec son propre compte. Le code saisi crée une
// adhésion ; aucun compte n'est pris à quelqu'un d'autre et aucun changement de
// compte n'est proposé.
export function JoinScreen({ initialCode }: { readonly initialCode?: string | undefined }) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const { status } = useSession();
  const accept = useAcceptInvitation();
  const [token, setToken] = useState(initialCode ?? "");
  const [joined, setJoined] = useState(false);

  // Session fermée : le code du lien ne doit pas se perdre pendant la
  // connexion. Il part dans `next` et la page de connexion y ramène ensuite.
  function openLogin(): void {
    const code = initialCode === undefined ? "" : initialCode.trim();
    if (code.length === 0) {
      router.replace("/login");
      return;
    }
    router.replace({ pathname: "/login", params: { next: code } });
  }

  function submit(): void {
    const trimmed = token.trim();
    if (trimmed.length === 0) return;
    accept.mutate(trimmed, {
      onSuccess: () => {
        setToken("");
        setJoined(true);
      },
    });
  }

  if (status === "loading") {
    return (
      <Screen>
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: theme.spacing.sm }}
        >
          <ActivityIndicator color={theme.colors.accent} />
          <AppText tone="muted">{t("auth.restoring")}</AppText>
        </View>
      </Screen>
    );
  }

  if (status === "signedOut") {
    return (
      <Screen>
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            gap: theme.spacing.sm,
            padding: theme.spacing.xl,
          }}
        >
          <AppText tone="title">{t("collaboration.accept.title")}</AppText>
          <AppText tone="muted" style={{ textAlign: "center" }}>
            {t("collaboration.accept.signedOut")}
          </AppText>
          <Action label={t("collaboration.accept.signIn")} onPress={openLogin} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: theme.spacing.md,
          gap: theme.spacing.md,
          width: "100%",
          maxWidth: 640,
          alignSelf: "center",
        }}
      >
        <View style={{ gap: theme.spacing.xs }}>
          <AppText tone="display">{t("collaboration.accept.title")}</AppText>
          <AppText tone="muted">{t("collaboration.accept.hint")}</AppText>
        </View>

        <View
          style={{
            gap: theme.spacing.sm,
            padding: theme.spacing.lg,
            borderRadius: theme.radii.lg,
            borderWidth: theme.border.width,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.bg.surface,
          }}
        >
          <AppText tone="muted">{t("collaboration.accept.code")}</AppText>
          <TextInput
            accessibilityLabel={t("collaboration.accept.code")}
            value={token}
            onChangeText={setToken}
            placeholder={t("collaboration.accept.code")}
            autoCapitalize="none"
            autoCorrect={false}
            placeholderTextColor={theme.colors.text.muted}
            style={{
              minHeight: 48,
              paddingHorizontal: theme.spacing.md,
              borderRadius: theme.radii.md,
              borderWidth: theme.border.width,
              borderColor: theme.colors.border,
              backgroundColor: theme.colors.bg.surfaceAlt,
              color: theme.colors.text.primary,
              fontFamily: theme.fontFamilies.text,
              fontSize: theme.typography.md.size,
            }}
          />
          <Action label={t("collaboration.accept.submit")} onPress={submit} pending={accept.isPending} />
          {accept.isError ? (
            <AppText
              accessibilityLiveRegion="polite"
              tone="muted"
              style={{ color: theme.colors.state.danger }}
            >
              {t(appErrorMessageKey(accept.error))}
            </AppText>
          ) : null}
          {joined ? (
            <AppText accessibilityLiveRegion="polite" tone="muted">
              {t("collaboration.accept.joined")}
            </AppText>
          ) : null}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("collaboration.accept.openTasks")}
          onPress={() => router.replace("/")}
          style={{ minHeight: 48, alignItems: "center", justifyContent: "center" }}
        >
          <AppText tone="muted">{t("collaboration.accept.openTasks")}</AppText>
        </Pressable>
      </ScrollView>
    </Screen>
  );
}
