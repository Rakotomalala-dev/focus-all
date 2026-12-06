import { AppText, useFocusTheme } from "@focus/ui";
import { usePathname, useRouter, type Href } from "expo-router";
import { useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  ChartColumn,
  Clock,
  Columns3,
  FolderKanban,
  Keyboard,
  LayoutGrid,
  ListTodo,
  LogOut,
  Settings2,
  Sparkles,
  Tags,
  Timer,
  Trash2,
} from "lucide-react-native";
import { Image, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";

import { useLogout, useSession } from "../../features/auth";
import { ConnectionBanner } from "../../features/offline";
import { ShortcutSheet, useKeyboardShortcuts, VIEW_SHORTCUTS } from "../../features/shortcuts";
import Titlebar from "../layout/Titlebar";
import { isTauri } from "@tauri-apps/api/core";

const Logo = require("../../../assets/images/logo.png")


type NavItem = {
  readonly href: Href;
  readonly labelKey: string;
  readonly icon: LucideIcon;
};

type NavGroup = {
  readonly titleKey: string;
  readonly items: readonly NavItem[];
};

const NAV_GROUPS: readonly NavGroup[] = [
  {
    titleKey: "web.nav.plan",
    items: [
      { href: "/views/today", labelKey: "views.nav.today", icon: CalendarCheck },
      { href: "/views/upcoming", labelKey: "views.nav.upcoming", icon: CalendarClock },
      { href: "/views/calendar", labelKey: "views.nav.calendar", icon: CalendarDays },
      { href: "/views/kanban", labelKey: "views.nav.kanban", icon: Columns3 },
      { href: "/views/eisenhower", labelKey: "views.nav.eisenhower", icon: LayoutGrid },
    ],
  },
  {
    titleKey: "web.nav.organize",
    items: [
      { href: "/", labelKey: "tasks.title", icon: ListTodo },
      { href: "/projects", labelKey: "projects.title", icon: FolderKanban },
      { href: "/tags", labelKey: "tags.title", icon: Tags },
      { href: "/trash", labelKey: "trash.title", icon: Trash2 },
    ],
  },
  {
    titleKey: "web.nav.focus",
    items: [
      { href: "/focus", labelKey: "focus.pomodoro", icon: Timer },
      { href: "/time", labelKey: "time.title", icon: Clock },
      { href: "/stats", labelKey: "stats.title", icon: ChartColumn },
    ],
  },
  {
    titleKey: "web.nav.account",
    items: [{ href: "/settings", labelKey: "settings.title", icon: Settings2 }],
  },
];

function isActivePath(href: string, pathname: string): boolean {
  if (href === "/") {
    return pathname === "/" || pathname.startsWith("/tasks");
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

// -----------------------------------------------------------------------------
// BRAND
// -----------------------------------------------------------------------------

function Brand() {
  const theme = useFocusTheme();
  const { t } = useTranslation();
const isDesktopApp = Platform.OS === "web" && isTauri();
  return (
    <>
     {isDesktopApp ?
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing.md,
        minHeight: 40,
        backgroundColor: theme.colors.bg.surface,
        paddingLeft: 5
      }}
    >

      <Image
        source={Logo}
        style={styles.image}
        resizeMode="contain"
      />

      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText tone="title" style={{ fontSize: 15 }}>
          {t("app.name")}
        </AppText>

        <AppText tone="muted" style={{ fontSize: 9, marginTop: -10, color: theme.colors.text.purple }}>
          {t("web.shell.subtitle")}
        </AppText>
      </View>
    </View> : 
     <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing.md,
        minHeight: 66,
        backgroundColor: theme.colors.bg.surface,
        paddingLeft: theme.spacing.xl
      }}
    >

      <Image
        source={Logo}
        style={styles.image}
        resizeMode="contain"
      />

      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText tone="title" style={{ fontSize: 15 }}>
          {t("app.name")}
        </AppText>

        <AppText tone="muted" style={{ fontSize: 9, marginTop: -10, color: theme.colors.text.purple }}>
          {t("web.shell.subtitle")}
        </AppText>
      </View>
    </View>}
    </>
  );
}

// -----------------------------------------------------------------------------
// NAVIGATION LINK
// -----------------------------------------------------------------------------

function NavLink({ item, pathname }: { readonly item: NavItem; readonly pathname: string }) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const router = useRouter();

  const active = isActivePath(String(item.href), pathname);
  const Icon = item.icon;

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityState={{ selected: active }}
      accessibilityLabel={t(item.labelKey)}
      onPress={() => router.push(item.href)}
      style={({ hovered, pressed }) => ({
        minHeight: 46,
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing.md,

        borderRadius: theme.radii.md,
        backgroundColor: active || hovered || pressed ? theme.colors.bg.surfaceAlt : "transparent",
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <View style={[{ backgroundColor: active ? theme.colors.accent : "transparent" }, { minHeight: 46, paddingHorizontal: theme.spacing.md, borderBottomLeftRadius: theme.radii.md, borderTopLeftRadius: theme.radii.md, flexDirection: "row", alignItems: "center", }]}>
        <Icon
          size={19}
          strokeWidth={active ? 2.3 : 1.9}
          color={active ? theme.colors.text.white : theme.colors.text.muted}
        />
      </View>

      <AppText
        style={{
          flex: 1,
          fontSize: 13,
          fontWeight: active ? "700" : "500",
          color: active ? theme.colors.text.primary : theme.colors.text.muted,
        }}
        numberOfLines={1}
      >
        {t(item.labelKey)}
      </AppText>
    </Pressable>
  );
}

// -----------------------------------------------------------------------------
// USER PROFILE
// -----------------------------------------------------------------------------

function UserProfile({ compact = false }: { readonly compact?: boolean }) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const { user } = useSession();
  const logout = useLogout();

  const name = user?.displayName ?? t("app.name");

  const handleLogout = () => {
    void logout.mutateAsync().finally(() => router.replace("/login"));
  };

  return (
    <View
      style={{
        gap: theme.spacing.md,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: theme.spacing.sm,
        }}
      >
        {!compact ? (
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText numberOfLines={1} style={{ fontWeight: "700", fontSize: 12, }}>
              {name}
            </AppText>

            {user?.email ? (
              <AppText tone="muted" numberOfLines={1} style={{ fontSize: 11 }}>
                {user.email}
              </AppText>
            ) : null}
          </View>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("auth.logout")}
          disabled={logout.isPending}
          onPress={handleLogout}
          style={({ hovered, pressed }) => ({
            minHeight: 38,
            minWidth: 38,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: theme.spacing.sm,
            paddingHorizontal: theme.spacing.sm,
            borderRadius: 10,
            backgroundColor: hovered || pressed ? theme.colors.bg.purple : "transparent",
            opacity: logout.isPending ? 0.5 : 1,
          })}
        >
          <LogOut size={17} color={theme.colors.text.purple} strokeWidth={1.9} />
        </Pressable>
      </View>
    </View>
  );
}

// -----------------------------------------------------------------------------
// DESKTOP SIDEBAR
// -----------------------------------------------------------------------------

function Sidebar({ pathname }: { readonly pathname: string }) {
  const theme = useFocusTheme();
  const { t } = useTranslation();

  return (
    <View style={{
      width: 268,
      height: "100%",
      gap: theme.spacing.xl,
      backgroundColor: theme.colors.bg.surface,
      borderRightWidth: theme.border.width,
      paddingBottom: theme.spacing.lg,
      borderRightColor: theme.colors.border,
      ...(Platform.OS === "web"
        ? { boxShadow: theme.elevation.sm.boxShadow }
        : theme.elevation.sm.shadow),
    }}>
      <View style={{
        borderBottomWidth: theme.border.width,
        borderBottomColor: theme.colors.border,
      }}>
        <Brand />
      </View>

      <ScrollView
        contentContainerStyle={{ gap: theme.spacing.xl }}
        showsVerticalScrollIndicator={false}
        style={{ paddingHorizontal: theme.spacing.lg, }}
      >
        {NAV_GROUPS.map((group) => (
          <View key={group.titleKey} style={{ gap: theme.spacing.sm }}>
            <AppText
              tone="muted"
              style={{
                fontSize: 10,
                fontWeight: "800",
                letterSpacing: 1.3,
                textTransform: "uppercase",
                paddingHorizontal: theme.spacing.md,
                marginBottom: 3,
              }}
            >
              {t(group.titleKey)}
            </AppText>

            {group.items.map((item) => (
              <NavLink key={String(item.href)} item={item} pathname={pathname} />
            ))}
          </View>
        ))}
      </ScrollView>
      <View style={{
        borderRadius: 14,
        borderWidth: theme.border.width,
        borderColor: theme.colors.border,
        padding: theme.spacing.lg, marginHorizontal: theme.spacing.lg
      }}>
        <UserProfile />
      </View>
    </View>

  );
}

// -----------------------------------------------------------------------------
// RESPONSIVE NAVIGATION
// -----------------------------------------------------------------------------

function CompactHeader({ pathname }: { readonly pathname: string }) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const router = useRouter();

  const items = NAV_GROUPS.flatMap((group) => group.items);

  return (
    <View
      style={{
        backgroundColor: theme.colors.bg.surface,
        borderBottomWidth: theme.border.width,
        borderBottomColor: theme.colors.border,
      }}
    >
      <View
        style={{
          minHeight: 66,
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: theme.spacing.lg,
          gap: theme.spacing.md,
        }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Brand />
        </View>

        <UserProfile compact />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.md,
          paddingBottom: theme.spacing.sm,
          gap: theme.spacing.sm,
        }}
      >
        {items.map((item) => {
          const active = isActivePath(String(item.href), pathname);
          const Icon = item.icon;

          return (
            <Pressable
              key={String(item.href)}
              accessibilityRole="link"
              accessibilityState={{ selected: active }}
              accessibilityLabel={t(item.labelKey)}
              onPress={() => router.push(item.href)}
              style={({ hovered, pressed }) => ({
                minHeight: 42,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: theme.spacing.xs,
                paddingHorizontal: theme.spacing.md,
                borderRadius: theme.radii.pill,
                backgroundColor:
                  active || hovered || pressed ? theme.colors.bg.surfaceAlt : "transparent",
              })}
              onPressIn={undefined}
            >
              <Icon
                size={16}
                color={active ? theme.colors.accent : theme.colors.text.muted}
                strokeWidth={1.9}
              />

              <AppText
                tone={active ? "body" : "muted"}
                style={{
                  fontSize: 12,
                  fontWeight: active ? "700" : "500",
                }}
              >
                {t(item.labelKey)}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

// -----------------------------------------------------------------------------
// TOPBAR
// -----------------------------------------------------------------------------

function Topbar({
  pathname,
  onOpenShortcuts,
}: {
  readonly pathname: string;
  readonly onOpenShortcuts: () => void;
}) {
  const theme = useFocusTheme();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  // Sous 720 px le fil d'Ariane, le bandeau de synchronisation et la pastille de
  // date ne tiennent plus sur une ligne : la pastille disparaît plutôt que d'être
  // coupée par l'`overflow: hidden` du shell.
  const { width } = useWindowDimensions();

  const items = NAV_GROUPS.flatMap((group) => group.items);

  const current = items.find((item) => isActivePath(String(item.href), pathname));

  const pageTitle = current === undefined ? t("app.name") : t(current.labelKey);

  const isDetail = pathname.startsWith("/tasks/") || pathname.startsWith("/projects/");

  const today = new Intl.DateTimeFormat(i18n.language, {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());

  const isDesktopApp = Platform.OS === "web" && isTauri();

  return (

    <>

      {isDesktopApp ?

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: theme.spacing.md,
              paddingHorizontal: theme.spacing["2xl"],
              backgroundColor: theme.colors.bg.surface,
              borderBottomWidth: theme.border.width,
              borderBottomColor: theme.colors.border,
            }}
          >
            {width < 640 ? null : (
              <View
                style={{
                  flex: 1,
                  minWidth: 0,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: theme.spacing.sm,
                }}
              >
                <AppText tone="muted" style={{ fontSize: 12 }}>
                  {t("app.name")}
                </AppText>

                <AppText tone="muted">/</AppText>

                <AppText
                  numberOfLines={1}
                  style={{ fontWeight: "500", fontSize: 14 }}
                >
                  {pageTitle}
                </AppText>
              </View>
            )}

            {width < 640 ? <View style={{ flex: 1 }} /> : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("shortcuts.open")}
              onPress={onOpenShortcuts}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: theme.spacing.sm,
                paddingHorizontal: theme.spacing.md,
                paddingVertical: theme.spacing.sm,
              }}
            >
              <Keyboard size={16} color={theme.colors.accent} strokeWidth={1.9} />
              <AppText tone="muted">{t("shortcuts.title")}</AppText>
            </Pressable>

            <ConnectionBanner />

            {width >= 720 && (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: theme.spacing.sm,
                  paddingHorizontal: theme.spacing.md,
                  paddingVertical: theme.spacing.sm,
                }}
              >
                <CalendarDays size={16} color={theme.colors.accent} strokeWidth={1.9} />
                <AppText
                  tone="muted"
                  style={{
                    fontSize: 12,
                    textTransform: "capitalize",
                  }}
                  numberOfLines={1}
                >
                  {today}
                </AppText>
              </View>
            )}
             {/* Boutons de fenêtre indépendants, positionnés absolument */}
          <View style={{marginRight: -32,}}>
<Titlebar />
          </View>
        
          </View>
        :
        <View
          style={{
            minHeight: 66,
            flexDirection: "row",
            alignItems: "center",
            gap: theme.spacing.md,
            paddingHorizontal: theme.spacing["2xl"],
            backgroundColor: theme.colors.bg.surface,
            borderBottomWidth: theme.border.width,
            borderBottomColor: theme.colors.border,
          }}
        >
          {isDetail ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("web.shell.back")}
              onPress={() => {
                if (router.canGoBack()) {
                  router.back();
                } else {
                  router.push("/");
                }
              }}
              style={({ hovered, pressed }) => ({
                width: 38,
                height: 38,
                alignItems: "center",
                justifyContent: "center",
                color: hovered || pressed ? theme.colors.text.purple : theme.colors.text.muted,
              })}
            >
              <ArrowLeft size={18} />
            </Pressable>
          ) : null}

          {/* Sous 640 px, le fil d'Ariane n'a plus la place : le titre de la page
          est déjà porté par le H1 de l'écran et par l'onglet actif. */}
          {width < 640 ? null : (
            <View
              style={{
                flex: 1,
                minWidth: 0,
                flexDirection: "row",
                alignItems: "center",
                gap: theme.spacing.sm,
              }}
            >
              <AppText tone="muted" style={{ fontSize: 12 }}>
                {t("app.name")}
              </AppText>

              <AppText tone="muted">/</AppText>

              <AppText numberOfLines={1} style={{ fontWeight: "500", fontSize: 14 }}>
                {pageTitle}
              </AppText>
            </View>
          )}

          {width < 640 ? <View style={{ flex: 1 }} /> : null}

          {/* RF-36 : la feuille reste découvrable à la souris, en plus de `?`. */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("shortcuts.open")}
            onPress={onOpenShortcuts}
            style={({ hovered, pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: theme.spacing.sm,
              paddingHorizontal: theme.spacing.md,
              paddingVertical: theme.spacing.sm,
              borderRadius: 10,
              backgroundColor: hovered || pressed ? theme.colors.bg.surfaceAlt : theme.colors.bg.canvas,
            })}
          >
            <Keyboard size={16} color={theme.colors.accent} strokeWidth={1.9} />
            <AppText tone="muted">{t("shortcuts.title")}</AppText>
          </Pressable>

          <ConnectionBanner />

          {width < 720 ? null : (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: theme.spacing.sm,
                paddingHorizontal: theme.spacing.md,
                paddingVertical: theme.spacing.sm,
                borderRadius: 10,
                backgroundColor: theme.colors.bg.canvas,
              }}
            >
              <CalendarDays size={16} color={theme.colors.accent} strokeWidth={1.9} />

              <AppText
                tone="muted"
                style={{
                  fontSize: 12,
                  textTransform: "capitalize",
                }}
                numberOfLines={1}
              >
                {today}
              </AppText>
            </View>
          )}
          
          <Titlebar />

        </View>}
    </>
  );
}

// -----------------------------------------------------------------------------
// WEB SHELL
// -----------------------------------------------------------------------------

export type WebShellProps = {
  readonly children: ReactNode;
};

export function WebShell({ children }: WebShellProps) {
  const theme = useFocusTheme();
  const pathname = usePathname();
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  // RF-36 : les vues numérotées et la feuille d'aide vivent dans le shell,
  // donc restent disponibles quel que soit l'écran ; `j`/`k`/`x` appartiennent
  // à la liste des tâches, seule à savoir ce qui est sélectionné.
  const [helpOpen, setHelpOpen] = useState(false);

  useKeyboardShortcuts((command) => {
    switch (command.kind) {
      case "help":
        setHelpOpen(true);
        return;
      case "close":
        setHelpOpen(false);
        return;
      case "view": {
        const target = VIEW_SHORTCUTS[command.index];
        if (target === undefined) {
          return;
        }
        router.push(target.href);
        return;
      }
      default:
        return;
    }
  });

  const compact = width < 1024;

  return (
    <View
      style={{
        flex: 1,
        height,
        flexDirection: "row",
        backgroundColor: theme.colors.bg.canvas,
        overflow: "hidden",
      }}
    >
      {compact ? null : <Sidebar pathname={pathname} />}

      <View style={{ flex: 1, minWidth: 0 }}>
        {compact ? <CompactHeader pathname={pathname} /> : null}

        <Topbar onOpenShortcuts={() => setHelpOpen(true)} pathname={pathname} />

        <View
          style={{
            flex: 1,
            minWidth: 0,
            overflow: "hidden",
          }}
        >
          {children}
        </View>
      </View>

      <ShortcutSheet onClose={() => setHelpOpen(false)} visible={helpOpen} />
    </View>
  );
}


const styles = StyleSheet.create({
  image: {
    width: 32,
    height: 32,
  },
});