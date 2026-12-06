import { AppText, useFocusTheme } from "@focus/ui";
import { usePathname, useRouter } from "expo-router";
import {
  CalendarCheck,
  FolderKanban,
  ListTodo,
  Settings2,
  Tags,
  type LucideIcon,
} from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type Tab = {
  // Littéraux (et non `Href`) : la comparaison d'onglet actif a besoin d'une
  // chaîne, `Href` acceptant aussi des objets.
  readonly href: "/views/today" | "/" | "/projects" | "/tags" | "/settings";
  readonly labelKey: string;
  readonly icon: LucideIcon;
};

// Barre principale, au plus cinq destinations : les autres vues (Prochain,
// Calendrier, Kanban, Corbeille) restent accessibles depuis la liste des tâches.
const TABS: readonly Tab[] = [
  { href: "/views/today", labelKey: "views.nav.today", icon: CalendarCheck },
  { href: "/projects", labelKey: "projects.title", icon: FolderKanban },
  { href: "/", labelKey: "tasks.title", icon: ListTodo },
  { href: "/tags", labelKey: "tags.title", icon: Tags },
  { href: "/settings", labelKey: "settings.title", icon: Settings2 },
];

// Une fiche détaillée (`/projects/:id`, `/tasks/:id`) doit garder son onglet
// parent actif ; `/` ne se compare pas par préfixe, sinon il serait actif
// partout. Une tâche ouverte appartient à « Mes tâches ».
export default function isActiveTab(pathname: string, href: Tab["href"]): boolean {
  if (href === "/") {
    return pathname === "/" || pathname.startsWith("/tasks/");
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function BottomBar() {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const pathname = usePathname();

  return (
    <SafeAreaView
      edges={["bottom"]}
      accessibilityRole="tablist"
      style={{
        backgroundColor: theme.colors.bg.surface,
        borderTopWidth: theme.border.width,
        borderTopColor: theme.colors.border,
        ...(Platform.OS === "web"
          ? { boxShadow: theme.elevation.md.boxShadow }
          : theme.elevation.md.shadow),
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "stretch",
          gap: theme.spacing.xs,
          paddingHorizontal: theme.spacing.sm,
          paddingTop: theme.spacing.sm,
        }}
      >
        {TABS.map((tab) => {
          const isActive = isActiveTab(pathname, tab.href);
          // La couleur ne porte jamais seule l'information : `accessibilityState`
          // expose « sélectionné » aux lecteurs d'écran.
          const color = isActive ? theme.colors.accent : theme.colors.text.muted;

          return (
            <Pressable
              key={tab.href}
              accessibilityRole="tab"
              accessibilityLabel={t(tab.labelKey)}
              accessibilityState={{ selected: isActive }}
              onPress={() => router.navigate(tab.href)}
              style={({ pressed }) => ({
                flex: 1,
                minHeight: 52,
                alignItems: "center",
                justifyContent: "center",
                gap: theme.spacing.xs,
                paddingVertical: theme.spacing.xs,
                borderRadius: theme.radii.md,
                // Retour tactile : sans lui, un appui sur un onglet ne se voit pas.
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <tab.icon size={22} color={color} strokeWidth={isActive ? 2.4 : 1.9} />
              <AppText
                numberOfLines={1}
                style={{
                  fontSize: theme.typography.xs.size,
                  lineHeight: theme.typography.xs.lineHeight,
                  fontWeight: isActive ? "700" : "500",
                  color,
                }}
              >
                {t(tab.labelKey)}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}
