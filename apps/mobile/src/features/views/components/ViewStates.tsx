import { AppText, useFocusTheme } from "@focus/ui";
import { CircleAlert, Inbox } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, View } from "react-native";
import { appErrorMessageKey } from "../../../data/http/app-error";

// Règle des quatre états (doc 04 §5.2) : chargement, erreur, vide, contenu.
// Les quatre écrans de vue partagent ces trois blocs pour rester cohérents.
export function ViewLoading({ messageKey }: { readonly messageKey: string }) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  return (
    <View
      style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: theme.spacing.sm }}
    >
      <ActivityIndicator color={theme.colors.accent} />
      <AppText tone="muted">{t(messageKey)}</AppText>
    </View>
  );
}

function StateIcon({ kind }: { readonly kind: "error" | "empty" }) {
  const theme = useFocusTheme();
  const Icon = kind === "error" ? CircleAlert : Inbox;
  return (
    <View
      style={{
        width: 64,
        height: 64,
        borderRadius: theme.radii.pill,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: kind === "error" ? theme.colors.bg.surfaceAlt : theme.colors.bg.purple,
      }}
    >
      <Icon
        size={28}
        strokeWidth={1.8}
        color={kind === "error" ? theme.colors.state.danger : theme.colors.text.purple}
      />
    </View>
  );
}

export function ViewError({
  titleKey,
  error,
  onRetry,
}: {
  readonly titleKey: string;
  readonly error: unknown;
  readonly onRetry: () => void;
}) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: theme.spacing.sm,
        padding: theme.spacing.xl,
      }}
    >
      <StateIcon kind="error" />
      <AppText tone="title">{t(titleKey)}</AppText>
      <AppText tone="muted" style={{ textAlign: "center" }}>
        {t(appErrorMessageKey(error))}
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("views.error.retry")}
        onPress={onRetry}
        style={{
          minHeight: 44,
          paddingHorizontal: theme.spacing.xl,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: theme.radii.pill,
          backgroundColor: theme.colors.accent,
          marginTop: theme.spacing.xs,
        }}
      >
        <AppText style={{ color: theme.colors.text.onAccent, fontWeight: "600" }}>
          {t("views.error.retry")}
        </AppText>
      </Pressable>
    </View>
  );
}

export function ViewEmpty({
  titleKey,
  bodyKey,
}: {
  readonly titleKey: string;
  readonly bodyKey: string;
}) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: theme.spacing.sm,
        padding: theme.spacing.xl,
      }}
    >
      <StateIcon kind="empty" />
      <AppText tone="title">{t(titleKey)}</AppText>
      <AppText tone="muted" style={{ textAlign: "center" }}>
        {t(bodyKey)}
      </AppText>
    </View>
  );
}
