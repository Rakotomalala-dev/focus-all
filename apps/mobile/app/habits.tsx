import { Redirect } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { AppText, useFocusTheme } from "@focus/ui";
import { useTranslation } from "react-i18next";
import { useSession } from "../src/features/auth";
import { HabitsScreen } from "../src/features/habits";

// Route mince : la garde de session reste hors de l'écran, comme pour /time.
export default function HabitsRoute() {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const { status } = useSession();

  if (status === "loading") {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          gap: theme.spacing.sm,
        }}
      >
        <ActivityIndicator color={theme.colors.accent} />
        <AppText tone="muted">{t("auth.restoring")}</AppText>
      </View>
    );
  }

  if (status === "signedOut") {
    return <Redirect href="/login" />;
  }

  return <HabitsScreen />;
}
