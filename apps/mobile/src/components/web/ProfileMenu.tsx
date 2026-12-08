import { AppText, useFocusTheme } from "@focus/ui";
import { useRouter } from "expo-router";
import type { LucideIcon } from "lucide-react-native";
import {
  ChartColumn,
  ChevronRight,
  Keyboard,
  LogOut,
  Repeat,
  Settings2,
} from "lucide-react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, View } from "react-native";

import { useLogout, useSession } from "../../features/auth";

type MenuEntry = {
  readonly key: string;
  readonly labelKey: string;
  readonly icon: LucideIcon;
  readonly onPress: () => void;
};

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter((part) => part.length > 0)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

// Menu du compte ancré au-dessus du profil, en bas de la barre latérale : mêmes
// entrées que l'application (pas de compte payant ni de « Profil » séparé, qui
// n'existent pas ici), la déconnexion restant isolée en bas.
export function ProfileMenu({
  onOpenShortcuts,
}: {
  readonly onOpenShortcuts: () => void;
}) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const { user } = useSession();
  const logout = useLogout();
  const [open, setOpen] = useState(false);

  const name = user?.displayName ?? t("app.name");
  const initials = initialsOf(name);

  const close = (): void => setOpen(false);

  const go = (href: "/settings" | "/habits" | "/weekly") => (): void => {
    close();
    router.push(href);
  };

  const handleLogout = (): void => {
    close();
    void logout.mutateAsync().finally(() => router.replace("/login"));
  };

  const entries: readonly MenuEntry[] = [
    { key: "settings", labelKey: "settings.title", icon: Settings2, onPress: go("/settings") },
    { key: "habits", labelKey: "habits.title", icon: Repeat, onPress: go("/habits") },
    { key: "weekly", labelKey: "weekly.title", icon: ChartColumn, onPress: go("/weekly") },
    {
      key: "shortcuts",
      labelKey: "shortcuts.title",
      icon: Keyboard,
      onPress: () => {
        close();
        onOpenShortcuts();
      },
    },
  ];

  const avatar = (
    <View
      style={{
        width: 34,
        height: 34,
        borderRadius: theme.radii.pill,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: theme.colors.accent,
      }}
    >
      <AppText style={{ color: theme.colors.text.onAccent, fontWeight: "700", fontSize: 12 }}>
        {initials}
      </AppText>
    </View>
  );

  return (
    <View style={{ position: "relative" }}>
      {open ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("web.profile.close")}
          onPress={close}
          style={{ position: "absolute", top: -2000, bottom: -80, left: -400, right: -400 }}
        />
      ) : null}

      {open ? (
        <View
          style={[
            {
              position: "absolute",
              bottom: 56,
              left: 0,
              right: 0,
              paddingVertical: theme.spacing.sm,
              borderRadius: 14,
              borderWidth: theme.border.width,
              borderColor: theme.colors.border,
              backgroundColor: theme.colors.bg.surface,
              ...(Platform.OS === "web"
                ? { boxShadow: theme.elevation.md.boxShadow }
                : theme.elevation.md.shadow),
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("settings.title")}
            onPress={go("/settings")}
            style={({ hovered, pressed }) => ({
              minHeight: 52,
              flexDirection: "row",
              alignItems: "center",
              gap: theme.spacing.sm,
              paddingHorizontal: theme.spacing.md,
              marginHorizontal: theme.spacing.xs,
              borderRadius: theme.radii.md,
              backgroundColor: hovered || pressed ? theme.colors.bg.surfaceAlt : "transparent",
            })}
          >
            {avatar}
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText numberOfLines={1} style={{ fontWeight: "700", fontSize: 13 }}>
                {name}
              </AppText>
              {user?.email ? (
                <AppText tone="muted" numberOfLines={1} style={{ fontSize: 11 }}>
                  {user.email}
                </AppText>
              ) : null}
            </View>
            <ChevronRight size={17} color={theme.colors.text.muted} strokeWidth={1.9} />
          </Pressable>

          <View
            style={{
              height: theme.border.width,
              marginHorizontal: theme.spacing.md,
              marginVertical: theme.spacing.sm,
              backgroundColor: theme.colors.border,
            }}
          />

          {entries.map((entry) => {
            const Icon = entry.icon;
            return (
              <Pressable
                key={entry.key}
                accessibilityRole="button"
                accessibilityLabel={t(entry.labelKey)}
                onPress={entry.onPress}
                style={({ hovered, pressed }) => ({
                  minHeight: 40,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: theme.spacing.md,
                  paddingHorizontal: theme.spacing.md,
                  marginHorizontal: theme.spacing.xs,
                  borderRadius: theme.radii.md,
                  backgroundColor: hovered || pressed ? theme.colors.bg.surfaceAlt : "transparent",
                })}
              >
                <Icon size={17} color={theme.colors.text.primary} strokeWidth={1.9} />
                <AppText style={{ flex: 1, fontSize: 13 }} numberOfLines={1}>
                  {t(entry.labelKey)}
                </AppText>
              </Pressable>
            );
          })}

          <View
            style={{
              height: theme.border.width,
              marginHorizontal: theme.spacing.md,
              marginVertical: theme.spacing.sm,
              backgroundColor: theme.colors.border,
            }}
          />

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("auth.logout")}
            accessibilityState={{ disabled: logout.isPending }}
            disabled={logout.isPending}
            onPress={handleLogout}
            style={({ hovered, pressed }) => ({
              minHeight: 40,
              flexDirection: "row",
              alignItems: "center",
              gap: theme.spacing.md,
              paddingHorizontal: theme.spacing.md,
              marginHorizontal: theme.spacing.xs,
              borderRadius: theme.radii.md,
              backgroundColor: hovered || pressed ? theme.colors.bg.surfaceAlt : "transparent",
              opacity: logout.isPending ? 0.5 : 1,
            })}
          >
            <LogOut size={17} color={theme.colors.text.primary} strokeWidth={1.9} />
            <AppText style={{ flex: 1, fontSize: 13 }} numberOfLines={1}>
              {t("auth.logout")}
            </AppText>
          </Pressable>
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={open ? t("web.profile.close") : t("web.profile.open")}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((value) => !value)}
        style={({ hovered, pressed }) => ({
          minHeight: 44,
          flexDirection: "row",
          alignItems: "center",
          gap: theme.spacing.sm,
          paddingHorizontal: theme.spacing.xs,
          borderRadius: theme.radii.md,
          backgroundColor: hovered || pressed || open ? theme.colors.bg.surfaceAlt : "transparent",
        })}
      >
        {avatar}
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText numberOfLines={1} style={{ fontWeight: "700", fontSize: 12 }}>
            {name}
          </AppText>
          {user?.email ? (
            <AppText tone="muted" numberOfLines={1} style={{ fontSize: 11 }}>
              {user.email}
            </AppText>
          ) : null}
        </View>
        <ChevronRight
          size={16}
          color={theme.colors.text.muted}
          strokeWidth={1.9}
          style={{ transform: [{ rotate: open ? "90deg" : "0deg" }] }}
        />
      </Pressable>
    </View>
  );
}
