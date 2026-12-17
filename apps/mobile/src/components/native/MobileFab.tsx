import { useFocusTheme } from "@focus/ui";
import { usePathname, useRouter } from "expo-router";
import { Plus } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { Pressable } from "react-native";
import { useMobileComposerStore } from "../../features/tasks/mobile-composer-store";

// Bouton flottant « + » du design mobile : ouvre la création de tâche, depuis
// n'importe quel onglet, en revenant sur la liste si nécessaire.
export function MobileFab() {
  const theme = useFocusTheme();
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useTranslation();
  const request = useMobileComposerStore((state) => state.request);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("tasks.inbox.add")}
      onPress={() => {
        request();
        if (pathname !== "/") {
          router.navigate("/");
        }
      }}
      style={({ pressed }) => ({
        position: "absolute",
        right: 20,
        bottom: 86,
        width: 56,
        height: 56,
        borderRadius: 28,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: theme.colors.accent,
        opacity: pressed ? 0.85 : 1,
        ...theme.elevation.md.shadow,
      })}
    >
      <Plus size={26} color={theme.colors.text.onAccent} strokeWidth={2.4} />
    </Pressable>
  );
}
