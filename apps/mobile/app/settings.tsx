import { Redirect } from "expo-router";
import { Screen, useFocusTheme } from "@focus/ui";
import { ActivityIndicator, Platform, View } from "react-native";
import { useSession } from "../src/features/auth";
import { SettingsScreen } from "../src/features/settings";
import { ConnectionBanner } from "../src/features/offline";

export default function SettingsRoute() {
  const theme = useFocusTheme();
  const isWeb = Platform.OS === "web";
  const { status } = useSession();

  if (status === "loading") {
    return (
      <Screen>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator color={theme.colors.accent} />
        </View>
      </Screen>
    );
  }

  if (status === "signedOut") {
    return <Redirect href="/login" />;
  }

  return (
    <View style={{ flex: 1 }}>
      {isWeb ? null : <ConnectionBanner />}
      <SettingsScreen />
    </View>
  );
}
