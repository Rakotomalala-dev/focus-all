import { AppText, useFocusTheme } from "@focus/ui";
import { usePathname, useRouter, type Href } from "expo-router";
import { useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  Bell,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  ChartColumn,
  Clock,
  Columns3,
  FolderKanban,
  LayoutGrid,
  ListTodo,
  Plus,
  Repeat,
  Search,
  Settings2,
  Tags,
  Timer,
  Trash2,
} from "lucide-react-native";
import { Platform, Pressable, ScrollView, useWindowDimensions, View } from "react-native";

import { ShortcutSheet, useKeyboardShortcuts, VIEW_SHORTCUTS } from "../../features/shortcuts";
import Titlebar from "../layout/Titlebar";
import { ProfileMenu } from "./ProfileMenu";
import { isTauri } from "@tauri-apps/api/core";
import { BrandMark } from "./BrandMark";

type NavItem = {
  readonly href: Href;
  readonly labelKey: string;
  readonly icon: LucideIcon;
};

type NavGroup = {
  readonly titleKey: string;
  readonly items: readonly NavItem[];
};

// Quatre blocs seulement : le quotidien, la planification, la concentration,
// puis les réglages isolés en bas.
const NAV_GROUPS: readonly NavGroup[] = [
  {
    titleKey: "web.nav.daily",
    items: [
      { href: "/views/today", labelKey: "views.nav.today", icon: CalendarCheck },
      { href: "/", labelKey: "web.nav.tasks", icon: ListTodo },
      { href: "/projects", labelKey: "projects.title", icon: FolderKanban },
      { href: "/views/calendar", labelKey: "views.nav.calendar", icon: CalendarDays },
    ],
  },
  {
    titleKey: "web.nav.plan",
    items: [
      { href: "/views/upcoming", labelKey: "views.nav.upcoming", icon: CalendarClock },
      { href: "/views/kanban", labelKey: "views.nav.kanban", icon: Columns3 },
      { href: "/views/eisenhower", labelKey: "views.nav.eisenhower", icon: LayoutGrid },
    ],
  },
  {
    titleKey: "web.nav.focus",
    items: [
      { href: "/focus", labelKey: "focus.pomodoro", icon: Timer },
      { href: "/habits", labelKey: "habits.title", icon: Repeat },
      { href: "/time", labelKey: "web.nav.time", icon: Clock },
      { href: "/stats", labelKey: "stats.title", icon: ChartColumn },
      { href: "/tags", labelKey: "tags.title", icon: Tags },
      { href: "/trash", labelKey: "trash.title", icon: Trash2 },
    ],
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
  const { t } = useTranslation();

  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <BrandMark size={40} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText style={{ fontSize: 27, lineHeight: 30, fontWeight: "800", letterSpacing: -1 }}>
          {t("app.name").toLowerCase()}
        </AppText>
        <AppText tone="muted" numberOfLines={1} style={{ fontSize: 9.5, letterSpacing: 0.1 }}>
          {t("web.shell.tagline")}
        </AppText>
      </View>
    </View>
  );
}

// -----------------------------------------------------------------------------
// NEW TASK
// -----------------------------------------------------------------------------

function NewTaskButton({ compact = false }: { readonly compact?: boolean }) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const router = useRouter();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("web.shell.newTask")}
      onPress={() => router.push("/")}
      style={({ hovered, pressed }) => ({
        height: 44,
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing.sm,
        justifyContent: compact ? "center" : "flex-start",
        paddingHorizontal: compact ? theme.spacing.md : theme.spacing.lg,
        borderRadius: theme.radii.md,
        borderWidth: theme.border.width,
        borderColor: theme.colors.border,
        backgroundColor: hovered || pressed ? theme.colors.bg.surfaceAlt : theme.colors.bg.surface,
        ...(Platform.OS === "web" ? { boxShadow: theme.elevation.sm.boxShadow } : theme.elevation.sm.shadow),
      })}
    >
      <Plus size={17} color={theme.colors.text.primary} strokeWidth={2.2} />
      {compact ? null : (
        <AppText numberOfLines={1} style={{ fontSize: 13, fontWeight: "500" }}>
          {t("web.shell.newTask")}
        </AppText>
      )}
    </Pressable>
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
        minHeight: 33,
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing.md,
        paddingHorizontal: theme.spacing.md,
        borderRadius: 10,
        backgroundColor: active || hovered || pressed ? theme.colors.bg.surfaceAlt : "transparent",
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Icon
        size={17}
        strokeWidth={active ? 2.2 : 1.9}
        color={active ? theme.colors.text.primary : theme.colors.text.muted}
      />
      <AppText
        numberOfLines={1}
        style={{
          flex: 1,
          fontSize: 13,
          fontWeight:"500",
          color: active ? theme.colors.text.primary : theme.colors.text.muted,
        }}
      >
        {t(item.labelKey)}
      </AppText>
    </Pressable>
  );
}

// -----------------------------------------------------------------------------
// SEARCH + NOTIFICATIONS
// -----------------------------------------------------------------------------

function SearchPill() {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const router = useRouter();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("web.shell.search")}
      onPress={() => router.push("/")}
      style={({ hovered, pressed }) => ({
        height: 38,
        minWidth: 190,
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing.sm,
        paddingHorizontal: theme.spacing.md,
        borderRadius: 10,
        borderWidth: theme.border.width,
        borderColor: theme.colors.border,
        backgroundColor: hovered || pressed ? theme.colors.bg.surfaceAlt : theme.colors.bg.surface,
      })}
    >
      <Search size={16} color={theme.colors.text.muted} strokeWidth={1.9} />
      <AppText tone="muted" numberOfLines={1} style={{ flex: 1, fontSize: 12 }}>
        {t("web.shell.search")}
      </AppText>
      <AppText tone="muted" style={{ fontSize: 11 }}>
        ⌘K
      </AppText>
    </Pressable>
  );
}

function NotificationsButton() {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const router = useRouter();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("web.shell.notifications")}
      onPress={() => router.push("/notifications")}
      style={({ hovered, pressed }) => ({
        width: 38,
        height: 38,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 10,
        backgroundColor: hovered || pressed ? theme.colors.bg.surfaceAlt : "transparent",
      })}
    >
      <Bell size={18} color={theme.colors.text.primary} strokeWidth={1.9} />
    </Pressable>
  );
}

// -----------------------------------------------------------------------------
// SIDEBAR
// -----------------------------------------------------------------------------

function Sidebar({
  pathname,
  onOpenShortcuts,
}: {
  readonly pathname: string;
  readonly onOpenShortcuts: () => void;
}) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const isDesktopApp = Platform.OS === "web" && isTauri();

  return (
    <View
      style={{
        width: 236,
        height: "100%",
        backgroundColor: theme.colors.bg.surface,
        paddingTop: theme.spacing.lg,
        paddingBottom: theme.spacing.sm,
        paddingHorizontal: theme.spacing.lg,
        gap: theme.spacing.sm,
        borderRightWidth: theme.border.width,
        borderRightColor: theme.colors.border,
        ...(isDesktopApp ? {} : {}),
      }}
    >
      <Brand />

      <NewTaskButton />

      <ScrollView
        contentContainerStyle={{ gap: 8, paddingBottom: 4 }}
        showsVerticalScrollIndicator={false}
        style={{ flex: 1 }}
      >
        {NAV_GROUPS.map((group) => (
          <View key={group.titleKey} style={{ gap: 1 }}>
            <AppText
              tone="muted"
              style={{
                fontSize: 10,
                fontWeight: "700",
                letterSpacing: 1.1,
                textTransform: "uppercase",
                paddingHorizontal: theme.spacing.md,
                marginBottom: theme.spacing.xs,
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

      <View style={{ gap: theme.spacing.sm }}>
        <NavLink
          item={{ href: "/settings", labelKey: "web.nav.settings", icon: Settings2 }}
          pathname={pathname}
        />
        <ProfileMenu onOpenShortcuts={onOpenShortcuts} />
      </View>
    </View>
  );
}

// -----------------------------------------------------------------------------
// COMPACT HEADER (web étroit)
// -----------------------------------------------------------------------------

function CompactHeader({
  pathname,
  onOpenShortcuts,
}: {
  readonly pathname: string;
  readonly onOpenShortcuts: () => void;
}) {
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
          minHeight: 64,
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: theme.spacing.lg,
          gap: theme.spacing.md,
        }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Brand />
        </View>
        <NotificationsButton />
        <ProfileMenu onOpenShortcuts={onOpenShortcuts} />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.md,
          paddingBottom: theme.spacing.sm,
          gap: theme.spacing.xs,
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
                minHeight: 38,
                flexDirection: "row",
                alignItems: "center",
                gap: theme.spacing.xs,
                paddingHorizontal: theme.spacing.md,
                borderRadius: theme.radii.pill,
                backgroundColor:
                  active || hovered || pressed ? theme.colors.bg.surfaceAlt : "transparent",
              })}
            >
              <Icon
                size={15}
                color={active ? theme.colors.text.primary : theme.colors.text.muted}
                strokeWidth={1.9}
              />
              <AppText
                style={{
                  fontSize: 12,
                  fontWeight: active ? "700" : "500",
                  color: active ? theme.colors.text.primary : theme.colors.text.muted,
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

function Topbar({ pathname }: { readonly pathname: string }) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isDesktopApp = Platform.OS === "web" && isTauri();

  const items = NAV_GROUPS.flatMap((group) => group.items);
  const current = items.find((item) => isActivePath(String(item.href), pathname));
  const pageTitle =
    current !== undefined
      ? t(current.labelKey)
      : pathname === "/settings"
        ? t("web.nav.settings")
        : t("app.name");
  const isDetail = pathname.startsWith("/tasks/") || pathname.startsWith("/projects/");
  const narrow = width < 900;

  return (
    <View
      style={{
        height: 64,
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing.md,
        paddingHorizontal: theme.spacing["2xl"],
        backgroundColor: theme.colors.bg.canvas,
      }}
    >
      {isDetail ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("web.shell.back")}
          onPress={() => {
            if (router.canGoBack()) {
              router.back();
              return;
            }
            router.push("/");
          }}
          style={{
            width: 32,
            height: 32,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <ArrowLeft size={18} color={theme.colors.text.primary} />
        </Pressable>
      ) : null}

      {narrow ? (
        <View style={{ flex: 1 }} />
      ) : (
        <View
          style={{
            flex: 1,
            minWidth: 0,
            flexDirection: "row",
            alignItems: "center",
            gap: theme.spacing.sm,
          }}
        >
          <AppText tone="muted" numberOfLines={1} style={{ fontSize: 13 }}>
            {t("web.shell.personal")}
          </AppText>
          <AppText tone="muted" style={{ fontSize: 13 }}>
            /
          </AppText>
          <AppText numberOfLines={1} style={{ fontSize: 13, fontWeight: "700" }}>
            {pageTitle}
          </AppText>
        </View>
      )}

      {narrow ? null : <SearchPill />}
      <NotificationsButton />
      {isDesktopApp ? <Titlebar /> : null}
    </View>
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
      {compact ? null : (
        <Sidebar pathname={pathname} onOpenShortcuts={() => setHelpOpen(true)} />
      )}

      <View style={{ flex: 1, minWidth: 0 }}>
        {compact ? (
          <CompactHeader pathname={pathname} onOpenShortcuts={() => setHelpOpen(true)} />
        ) : null}

        <Topbar pathname={pathname} />

        <View style={{ flex: 1, minWidth: 0, overflow: "hidden" }}>{children}</View>
      </View>

      <ShortcutSheet onClose={() => setHelpOpen(false)} visible={helpOpen} />
    </View>
  );
}
