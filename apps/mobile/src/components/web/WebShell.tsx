import { AppText, useFocusTheme } from "@focus/ui";
import { usePathname, useRouter, type Href } from "expo-router";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { useLogout, useSession } from "../../features/auth";
import { ConnectionBanner } from "../../features/offline";

type NavItem = {
  readonly href: Href;
  readonly labelKey: string;
};

type NavGroup = {
  readonly titleKey: string;
  readonly items: readonly NavItem[];
};

const NAV_GROUPS: readonly NavGroup[] = [
  {
    titleKey: "web.nav.plan",
    items: [
      { href: "/views/today", labelKey: "views.nav.today" },
      { href: "/views/upcoming", labelKey: "views.nav.upcoming" },
      { href: "/views/calendar", labelKey: "views.nav.calendar" },
      { href: "/views/kanban", labelKey: "views.nav.kanban" },
    ],
  },
  {
    titleKey: "web.nav.organize",
    items: [
      { href: "/", labelKey: "tasks.title" },
      { href: "/projects", labelKey: "projects.title" },
      { href: "/tags", labelKey: "tags.title" },
      { href: "/trash", labelKey: "trash.title" },
    ],
  },
  {
    titleKey: "web.nav.account",
    items: [{ href: "/settings", labelKey: "settings.title" }],
  },
];

function isActivePath(href: string, pathname: string): boolean {
  if (href === "/") {
    return pathname === "/" || pathname.startsWith("/tasks");
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function initialsOf(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter((part) => part.length > 0)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "F"
  );
}

function Brand() {
  const theme = useFocusTheme();
  const { t } = useTranslation();

  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.md }}>
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: theme.radii.md,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: theme.colors.accent,
        }}
      >
        <AppText style={{ color: theme.colors.text.onAccent, fontWeight: "700" }}>
          {t("app.name").slice(0, 1)}
        </AppText>
      </View>
      <View style={{ flex: 1 }}>
        <AppText tone="title">{t("app.name")}</AppText>
        <AppText tone="muted">{t("web.shell.subtitle")}</AppText>
      </View>
    </View>
  );
}

function NavLink({ item, pathname }: { readonly item: NavItem; readonly pathname: string }) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const active = isActivePath(String(item.href), pathname);

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityState={{ selected: active }}
      accessibilityLabel={t(item.labelKey)}
      onPress={() => router.push(item.href)}
      style={{
        minHeight: 42,
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing.sm,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.radii.md,
        backgroundColor: active ? theme.colors.bg.canvas : "transparent",
      }}
    >
      <View
        style={{
          width: 3,
          height: 18,
          borderRadius: 2,
          backgroundColor: active ? theme.colors.accent : "transparent",
        }}
      />
      <AppText
        tone={active ? "body" : "muted"}
        style={active ? { fontWeight: "600" } : undefined}
        numberOfLines={1}
      >
        {t(item.labelKey)}
      </AppText>
    </Pressable>
  );
}

function Sidebar({ pathname }: { readonly pathname: string }) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const { user } = useSession();
  const logout = useLogout();

  return (
    <View
      style={{
        width: 260,
        height: "100%",
        padding: theme.spacing.lg,
        gap: theme.spacing.xl,
        backgroundColor: theme.colors.bg.surface,
        borderRightWidth: theme.border.width,
        borderRightColor: theme.colors.border,
      }}
    >
      <Brand />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ gap: theme.spacing.xl }}
        showsVerticalScrollIndicator={false}
      >
        {NAV_GROUPS.map((group) => (
          <View key={group.titleKey} style={{ gap: theme.spacing.xs }}>
            <AppText
              tone="muted"
              style={{ fontSize: 11, letterSpacing: 0.8, textTransform: "uppercase" }}
            >
              {t(group.titleKey)}
            </AppText>
            {group.items.map((item) => (
              <NavLink key={String(item.href)} item={item} pathname={pathname} />
            ))}
          </View>
        ))}
      </ScrollView>

      <View
        style={{
          gap: theme.spacing.sm,
          paddingTop: theme.spacing.lg,
          borderTopWidth: theme.border.width,
          borderTopColor: theme.colors.border,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: theme.colors.accent,
            }}
          >
            <AppText style={{ color: theme.colors.text.onAccent, fontWeight: "600" }}>
              {initialsOf(user?.displayName ?? "")}
            </AppText>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText numberOfLines={1}>{user?.displayName ?? t("app.name")}</AppText>
            {user?.email === undefined ? null : (
              <AppText tone="muted" numberOfLines={1}>
                {user.email}
              </AppText>
            )}
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("auth.logout")}
          disabled={logout.isPending}
          onPress={() => {
            void logout.mutateAsync().finally(() => router.replace("/login"));
          }}
          style={{
            minHeight: 40,
            justifyContent: "center",
            paddingHorizontal: theme.spacing.xs,
            borderRadius: theme.radii.md,
            opacity: logout.isPending ? 0.6 : 1,
          }}
        >
          <AppText tone="muted">{t("auth.logout")}</AppText>
        </Pressable>
      </View>
    </View>
  );
}

// Navigation horizontale des fenêtres étroites : la sidebar disparaît, la barre
// reste utilisable au clavier et au doigt.
function CompactHeader({ pathname }: { readonly pathname: string }) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const { user } = useSession();
  const logout = useLogout();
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
          gap: theme.spacing.md,
          paddingHorizontal: theme.spacing.lg,
        }}
      >
        <Brand />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("auth.logout")}
          disabled={logout.isPending}
          onPress={() => {
            void logout.mutateAsync().finally(() => router.replace("/login"));
          }}
          style={{
            minHeight: 44,
            flexDirection: "row",
            alignItems: "center",
            gap: theme.spacing.xs,
            paddingHorizontal: theme.spacing.md,
            borderRadius: theme.radii.md,
            borderWidth: theme.border.width,
            borderColor: theme.colors.border,
          }}
        >
          <View
            style={{
              width: 26,
              height: 26,
              borderRadius: 13,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: theme.colors.accent,
            }}
          >
            <AppText style={{ color: theme.colors.text.onAccent, fontSize: 11, fontWeight: "600" }}>
              {initialsOf(user?.displayName ?? "")}
            </AppText>
          </View>
          <AppText tone="muted">{t("auth.logout")}</AppText>
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.sm,
          gap: theme.spacing.xs,
        }}
      >
        {items.map((item) => {
          const active = isActivePath(String(item.href), pathname);
          return (
            <Pressable
              key={String(item.href)}
              accessibilityRole="link"
              accessibilityState={{ selected: active }}
              accessibilityLabel={t(item.labelKey)}
              onPress={() => router.push(item.href)}
              style={{
                minHeight: 44,
                justifyContent: "center",
                paddingHorizontal: theme.spacing.md,
                borderBottomWidth: 2,
                borderBottomColor: active ? theme.colors.accent : "transparent",
              }}
            >
              <AppText
                tone={active ? "body" : "muted"}
                style={active ? { fontWeight: "600" } : undefined}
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

function Topbar({ pathname }: { readonly pathname: string }) {
  const theme = useFocusTheme();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const items = NAV_GROUPS.flatMap((group) => group.items);
  const current = items.find((item) => isActivePath(String(item.href), pathname));
  const pageTitle = current === undefined ? t("app.name") : t(current.labelKey);
  const isDetail = pathname.startsWith("/tasks/") || pathname.startsWith("/projects/");
  const today = new Intl.DateTimeFormat(i18n.language, {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());

  return (
    <View
      style={{
        minHeight: 64,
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
          style={{
            minHeight: 36,
            justifyContent: "center",
            paddingHorizontal: theme.spacing.md,
            borderRadius: theme.radii.md,
            borderWidth: theme.border.width,
            borderColor: theme.colors.border,
          }}
        >
          <AppText tone="muted">{`← ${t("web.shell.back")}`}</AppText>
        </Pressable>
      ) : null}

      <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: theme.spacing.xs }}>
        <AppText tone="muted">{t("app.name")}</AppText>
        <AppText tone="muted">{"/"}</AppText>
        <AppText numberOfLines={1} style={{ fontWeight: "600" }}>
          {pageTitle}
        </AppText>
      </View>

      <AppText tone="muted" style={{ textTransform: "capitalize" }} numberOfLines={1}>
        {today}
      </AppText>
    </View>
  );
}

export type WebShellProps = {
  readonly children: ReactNode;
};

// Coquille persistante du tableau de bord web : la navigation ne se démonte
// jamais entre deux routes, contrairement aux en-têtes de la pile mobile.
export function WebShell({ children }: WebShellProps) {
  const theme = useFocusTheme();
  const pathname = usePathname();
  const { width, height } = useWindowDimensions();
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
        <ConnectionBanner />
        {compact ? <CompactHeader pathname={pathname} /> : null}
        <Topbar pathname={pathname} />
        <View style={{ flex: 1, minWidth: 0, overflow: "hidden" }}>{children}</View>
      </View>
    </View>
  );
}
