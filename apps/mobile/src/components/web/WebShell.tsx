
import { AppText, useFocusTheme } from "@focus/ui";
import { usePathname, useRouter, type Href } from "expo-router";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  Columns3,
  FolderKanban,
  ListTodo,
  LogOut,
  Settings2,
  Sparkles,
  Tags,
  Trash2,
} from "lucide-react-native";
import {
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
} from "react-native";

import { useLogout, useSession } from "../../features/auth";
import { ConnectionBanner } from "../../features/offline";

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
    titleKey: "web.nav.account",
    items: [
      { href: "/settings", labelKey: "settings.title", icon: Settings2 },
    ],
  },
];

const ICON_MUTED = "#9298A5";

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

// -----------------------------------------------------------------------------
// BRAND
// -----------------------------------------------------------------------------

function Brand() {
  const theme = useFocusTheme();
  const { t } = useTranslation();

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing.md,
      }}
    >
      <View
        style={{
          width: 42,
          height: 42,
          borderRadius: 14,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: theme.colors.accent,
        }}
      >
        <Sparkles
          size={22}
          color={theme.colors.text.onAccent}
          strokeWidth={2}
        />
      </View>

      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText
          tone="title"
          style={{ fontWeight: "800", letterSpacing: -0.5 }}
        >
          {t("app.name")}
        </AppText>

        <AppText tone="muted" style={{ fontSize: 11 }}>
          {t("web.shell.subtitle")}
        </AppText>
      </View>
    </View>
  );
}

// -----------------------------------------------------------------------------
// NAVIGATION LINK
// -----------------------------------------------------------------------------

function NavLink({
  item,
  pathname,
}: {
  readonly item: NavItem;
  readonly pathname: string;
}) {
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
        paddingHorizontal: theme.spacing.md,
        paddingLeft: 0,
        borderRadius: 12,
        backgroundColor: active
          ? theme.colors.bg.canvas
          : hovered || pressed
            ? theme.colors.bg.canvas
            : "transparent",
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <View
        style={{
          width: 46,
          height: 46,
          borderRadius: 10,
          borderTopRightRadius:0,
          borderBottomRightRadius: 0,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: active
            ? theme.colors.accent
            : "transparent",
        }}
      >
        <Icon
          size={19}
          strokeWidth={1.9}
          color={active ? theme.colors.bg.surface : ICON_MUTED}
        />
      </View>

      <AppText
        tone={active ? "body" : "muted"}
        style={{
          flex: 1,
          fontSize: 13,
          fontWeight: active ? "700" : "500",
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

function UserProfile({
  compact = false,
}: {
  readonly compact?: boolean;
}) {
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
        padding: compact ? theme.spacing.sm : theme.spacing.md,
        borderRadius: 14,
        borderWidth: theme.border.width,
        borderColor: theme.colors.border,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: theme.spacing.sm,
        }}
      >
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 13,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: theme.colors.accent,
          }}
        >
          <AppText
            style={{
              color: theme.colors.text.onAccent,
              fontWeight: "800",
              fontSize: 13,
            }}
          >
            {initialsOf(user?.displayName ?? "")}
          </AppText>
        </View>

        {!compact ? (
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText
              numberOfLines={1}
              style={{ fontWeight: "700", fontSize: 12 }}
            >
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
          minWidth:38,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: theme.spacing.sm,
          paddingHorizontal: theme.spacing.sm,
          borderRadius: 10,
          backgroundColor:
            hovered || pressed ? theme.colors.bg.canvas : "transparent",
          opacity: logout.isPending ? 0.5 : 1,
        })}
      >
        <LogOut size={17} color={ICON_MUTED} strokeWidth={1.9} />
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
    <View
      style={{
        width: 268,
        height: "100%",
        padding: theme.spacing.lg,
        gap: theme.spacing.xl,
        backgroundColor: theme.colors.bg.surface,
        borderRightWidth: theme.border.width,
        borderRightColor: theme.colors.border,
      }}
    >
      <Brand />

      <View
        style={{
          height: 1,
          backgroundColor: theme.colors.border,
        }}
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ gap: theme.spacing.xl }}
        showsVerticalScrollIndicator={false}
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
              <NavLink
                key={String(item.href)}
                item={item}
                pathname={pathname}
              />
            ))}
          </View>
        ))}
      </ScrollView>

      <UserProfile />
    </View>
  );
}

// -----------------------------------------------------------------------------
// RESPONSIVE NAVIGATION
// -----------------------------------------------------------------------------

function CompactHeader({
  pathname,
}: {
  readonly pathname: string;
}) {
  const theme = useFocusTheme();
  const { t } = useTranslation();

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
              onPress={() => {
                // Navigation handled by the parent router below.
              }}
              style={({ hovered, pressed }) => ({
                minHeight: 42,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: theme.spacing.xs,
                paddingHorizontal: theme.spacing.md,
                borderRadius: 10,
                backgroundColor: active
                  ? theme.colors.bg.canvas
                  : hovered || pressed
                    ? theme.colors.bg.canvas
                    : "transparent",
                borderBottomWidth: active ? 2 : 0,
                borderBottomColor: active
                  ? theme.colors.accent
                  : "transparent",
              })}
              onPressIn={undefined}
            >
              <Icon
                size={16}
                color={active ? theme.colors.accent : ICON_MUTED}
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

function Topbar({ pathname }: { readonly pathname: string }) {
  const theme = useFocusTheme();
  const { t, i18n } = useTranslation();
  const router = useRouter();

  const items = NAV_GROUPS.flatMap((group) => group.items);

  const current = items.find((item) =>
    isActivePath(String(item.href), pathname),
  );

  const pageTitle = current === undefined
    ? t("app.name")
    : t(current.labelKey);

  const isDetail =
    pathname.startsWith("/tasks/") ||
    pathname.startsWith("/projects/");

  const today = new Intl.DateTimeFormat(i18n.language, {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());

  return (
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
            borderRadius: 11,
            borderWidth: theme.border.width,
            borderColor: theme.colors.border,
            backgroundColor:
              hovered || pressed ? theme.colors.bg.canvas : "transparent",
          })}
        >
          <ArrowLeft size={18} color={ICON_MUTED} />
        </Pressable>
      ) : null}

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
          style={{
            fontWeight: "700",
            fontSize: 13,
          }}
        >
          {pageTitle}
        </AppText>
      </View>

<ConnectionBanner />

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
        <CalendarDays
          size={16}
          color={theme.colors.accent}
          strokeWidth={1.9}
        />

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

        {compact ? (
          <CompactHeader pathname={pathname} />
        ) : null}

        <Topbar pathname={pathname} />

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
    </View>
  );
}



// import { AppText, useFocusTheme } from "@focus/ui";
// import { usePathname, useRouter, type Href } from "expo-router";
// import type { ReactNode } from "react";
// import { useTranslation } from "react-i18next";
// import { Pressable, ScrollView, useWindowDimensions, View } from "react-native";
// import { useLogout, useSession } from "../../features/auth";
// import { ConnectionBanner } from "../../features/offline";

// type NavItem = {
//   readonly href: Href;
//   readonly labelKey: string;
// };

// type NavGroup = {
//   readonly titleKey: string;
//   readonly items: readonly NavItem[];
// };

// const NAV_GROUPS: readonly NavGroup[] = [
//   {
//     titleKey: "web.nav.plan",
//     items: [
//       { href: "/views/today", labelKey: "views.nav.today" },
//       { href: "/views/upcoming", labelKey: "views.nav.upcoming" },
//       { href: "/views/calendar", labelKey: "views.nav.calendar" },
//       { href: "/views/kanban", labelKey: "views.nav.kanban" },
//     ],
//   },
//   {
//     titleKey: "web.nav.organize",
//     items: [
//       { href: "/", labelKey: "tasks.title" },
//       { href: "/projects", labelKey: "projects.title" },
//       { href: "/tags", labelKey: "tags.title" },
//       { href: "/trash", labelKey: "trash.title" },
//     ],
//   },
//   {
//     titleKey: "web.nav.account",
//     items: [{ href: "/settings", labelKey: "settings.title" }],
//   },
// ];

// function isActivePath(href: string, pathname: string): boolean {
//   if (href === "/") {
//     return pathname === "/" || pathname.startsWith("/tasks");
//   }
//   return pathname === href || pathname.startsWith(`${href}/`);
// }

// function initialsOf(name: string): string {
//   return (
//     name
//       .split(/\s+/)
//       .filter((part) => part.length > 0)
//       .slice(0, 2)
//       .map((part) => part[0]?.toUpperCase() ?? "")
//       .join("") || "F"
//   );
// }

// function Brand() {
//   const theme = useFocusTheme();
//   const { t } = useTranslation();

//   return (
//     <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.md }}>
//       <View
//         style={{
//           width: 36,
//           height: 36,
//           borderRadius: theme.radii.md,
//           alignItems: "center",
//           justifyContent: "center",
//           backgroundColor: theme.colors.accent,
//         }}
//       >
//         <AppText style={{ color: theme.colors.text.onAccent, fontWeight: "700" }}>
//           {t("app.name").slice(0, 1)}
//         </AppText>
//       </View>
//       <View style={{ flex: 1 }}>
//         <AppText tone="title">{t("app.name")}</AppText>
//         <AppText tone="muted">{t("web.shell.subtitle")}</AppText>
//       </View>
//     </View>
//   );
// }

// function NavLink({ item, pathname }: { readonly item: NavItem; readonly pathname: string }) {
//   const theme = useFocusTheme();
//   const { t } = useTranslation();
//   const router = useRouter();
//   const active = isActivePath(String(item.href), pathname);

//   return (
//     <Pressable
//       accessibilityRole="link"
//       accessibilityState={{ selected: active }}
//       accessibilityLabel={t(item.labelKey)}
//       onPress={() => router.push(item.href)}
//       style={{
//         minHeight: 42,
//         flexDirection: "row",
//         alignItems: "center",
//         gap: theme.spacing.sm,
//         paddingHorizontal: theme.spacing.md,
//         borderRadius: theme.radii.md,
//         backgroundColor: active ? theme.colors.bg.canvas : "transparent",
//       }}
//     >
//       <View
//         style={{
//           width: 3,
//           height: 18,
//           borderRadius: 2,
//           backgroundColor: active ? theme.colors.accent : "transparent",
//         }}
//       />
//       <AppText
//         tone={active ? "body" : "muted"}
//         style={active ? { fontWeight: "600" } : undefined}
//         numberOfLines={1}
//       >
//         {t(item.labelKey)}
//       </AppText>
//     </Pressable>
//   );
// }

// function Sidebar({ pathname }: { readonly pathname: string }) {
//   const theme = useFocusTheme();
//   const { t } = useTranslation();
//   const router = useRouter();
//   const { user } = useSession();
//   const logout = useLogout();

//   return (
//     <View
//       style={{
//         width: 260,
//         height: "100%",
//         padding: theme.spacing.lg,
//         gap: theme.spacing.xl,
//         backgroundColor: theme.colors.bg.surface,
//         borderRightWidth: theme.border.width,
//         borderRightColor: theme.colors.border,
//       }}
//     >
//       <Brand />

//       <ScrollView
//         style={{ flex: 1 }}
//         contentContainerStyle={{ gap: theme.spacing.xl }}
//         showsVerticalScrollIndicator={false}
//       >
//         {NAV_GROUPS.map((group) => (
//           <View key={group.titleKey} style={{ gap: theme.spacing.xs }}>
//             <AppText
//               tone="muted"
//               style={{ fontSize: 11, letterSpacing: 0.8, textTransform: "uppercase" }}
//             >
//               {t(group.titleKey)}
//             </AppText>
//             {group.items.map((item) => (
//               <NavLink key={String(item.href)} item={item} pathname={pathname} />
//             ))}
//           </View>
//         ))}
//       </ScrollView>

//       <View
//         style={{
//           gap: theme.spacing.sm,
//           paddingTop: theme.spacing.lg,
//           borderTopWidth: theme.border.width,
//           borderTopColor: theme.colors.border,
//         }}
//       >
//         <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
//           <View
//             style={{
//               width: 36,
//               height: 36,
//               borderRadius: 18,
//               alignItems: "center",
//               justifyContent: "center",
//               backgroundColor: theme.colors.accent,
//             }}
//           >
//             <AppText style={{ color: theme.colors.text.onAccent, fontWeight: "600" }}>
//               {initialsOf(user?.displayName ?? "")}
//             </AppText>
//           </View>
//           <View style={{ flex: 1, minWidth: 0 }}>
//             <AppText numberOfLines={1}>{user?.displayName ?? t("app.name")}</AppText>
//             {user?.email === undefined ? null : (
//               <AppText tone="muted" numberOfLines={1}>
//                 {user.email}
//               </AppText>
//             )}
//           </View>
//         </View>
//         <Pressable
//           accessibilityRole="button"
//           accessibilityLabel={t("auth.logout")}
//           disabled={logout.isPending}
//           onPress={() => {
//             void logout.mutateAsync().finally(() => router.replace("/login"));
//           }}
//           style={{
//             minHeight: 40,
//             justifyContent: "center",
//             paddingHorizontal: theme.spacing.xs,
//             borderRadius: theme.radii.md,
//             opacity: logout.isPending ? 0.6 : 1,
//           }}
//         >
//           <AppText tone="muted">{t("auth.logout")}</AppText>
//         </Pressable>
//       </View>
//     </View>
//   );
// }

// // Navigation horizontale des fenêtres étroites : la sidebar disparaît, la barre
// // reste utilisable au clavier et au doigt.
// function CompactHeader({ pathname }: { readonly pathname: string }) {
//   const theme = useFocusTheme();
//   const { t } = useTranslation();
//   const router = useRouter();
//   const { user } = useSession();
//   const logout = useLogout();
//   const items = NAV_GROUPS.flatMap((group) => group.items);

//   return (
//     <View
//       style={{
//         backgroundColor: theme.colors.bg.surface,
//         borderBottomWidth: theme.border.width,
//         borderBottomColor: theme.colors.border,
//       }}
//     >
//       <View
//         style={{
//           minHeight: 64,
//           flexDirection: "row",
//           alignItems: "center",
//           gap: theme.spacing.md,
//           paddingHorizontal: theme.spacing.lg,
//         }}
//       >
//         <Brand />
//         <Pressable
//           accessibilityRole="button"
//           accessibilityLabel={t("auth.logout")}
//           disabled={logout.isPending}
//           onPress={() => {
//             void logout.mutateAsync().finally(() => router.replace("/login"));
//           }}
//           style={{
//             minHeight: 44,
//             flexDirection: "row",
//             alignItems: "center",
//             gap: theme.spacing.xs,
//             paddingHorizontal: theme.spacing.md,
//             borderRadius: theme.radii.md,
//             borderWidth: theme.border.width,
//             borderColor: theme.colors.border,
//           }}
//         >
//           <View
//             style={{
//               width: 26,
//               height: 26,
//               borderRadius: 13,
//               alignItems: "center",
//               justifyContent: "center",
//               backgroundColor: theme.colors.accent,
//             }}
//           >
//             <AppText style={{ color: theme.colors.text.onAccent, fontSize: 11, fontWeight: "600" }}>
//               {initialsOf(user?.displayName ?? "")}
//             </AppText>
//           </View>
//           <AppText tone="muted">{t("auth.logout")}</AppText>
//         </Pressable>
//       </View>

//       <ScrollView
//         horizontal
//         showsHorizontalScrollIndicator={false}
//         contentContainerStyle={{
//           paddingHorizontal: theme.spacing.sm,
//           gap: theme.spacing.xs,
//         }}
//       >
//         {items.map((item) => {
//           const active = isActivePath(String(item.href), pathname);
//           return (
//             <Pressable
//               key={String(item.href)}
//               accessibilityRole="link"
//               accessibilityState={{ selected: active }}
//               accessibilityLabel={t(item.labelKey)}
//               onPress={() => router.push(item.href)}
//               style={{
//                 minHeight: 44,
//                 justifyContent: "center",
//                 paddingHorizontal: theme.spacing.md,
//                 borderBottomWidth: 2,
//                 borderBottomColor: active ? theme.colors.accent : "transparent",
//               }}
//             >
//               <AppText
//                 tone={active ? "body" : "muted"}
//                 style={active ? { fontWeight: "600" } : undefined}
//               >
//                 {t(item.labelKey)}
//               </AppText>
//             </Pressable>
//           );
//         })}
//       </ScrollView>
//     </View>
//   );
// }

// function Topbar({ pathname }: { readonly pathname: string }) {
//   const theme = useFocusTheme();
//   const { t, i18n } = useTranslation();
//   const router = useRouter();
//   const items = NAV_GROUPS.flatMap((group) => group.items);
//   const current = items.find((item) => isActivePath(String(item.href), pathname));
//   const pageTitle = current === undefined ? t("app.name") : t(current.labelKey);
//   const isDetail = pathname.startsWith("/tasks/") || pathname.startsWith("/projects/");
//   const today = new Intl.DateTimeFormat(i18n.language, {
//     weekday: "long",
//     day: "numeric",
//     month: "long",
//   }).format(new Date());

//   return (
//     <View
//       style={{
//         minHeight: 64,
//         flexDirection: "row",
//         alignItems: "center",
//         gap: theme.spacing.md,
//         paddingHorizontal: theme.spacing["2xl"],
//         backgroundColor: theme.colors.bg.surface,
//         borderBottomWidth: theme.border.width,
//         borderBottomColor: theme.colors.border,
//       }}
//     >
//       {isDetail ? (
//         <Pressable
//           accessibilityRole="button"
//           accessibilityLabel={t("web.shell.back")}
//           onPress={() => {
//             if (router.canGoBack()) {
//               router.back();
//             } else {
//               router.push("/");
//             }
//           }}
//           style={{
//             minHeight: 36,
//             justifyContent: "center",
//             paddingHorizontal: theme.spacing.md,
//             borderRadius: theme.radii.md,
//             borderWidth: theme.border.width,
//             borderColor: theme.colors.border,
//           }}
//         >
//           <AppText tone="muted">{`← ${t("web.shell.back")}`}</AppText>
//         </Pressable>
//       ) : null}

//       <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: theme.spacing.xs }}>
//         <AppText tone="muted">{t("app.name")}</AppText>
//         <AppText tone="muted">{"/"}</AppText>
//         <AppText numberOfLines={1} style={{ fontWeight: "600" }}>
//           {pageTitle}
//         </AppText>
//       </View>

//       <AppText tone="muted" style={{ textTransform: "capitalize" }} numberOfLines={1}>
//         {today}
//       </AppText>
//     </View>
//   );
// }

// export type WebShellProps = {
//   readonly children: ReactNode;
// };

// // Coquille persistante du tableau de bord web : la navigation ne se démonte
// // jamais entre deux routes, contrairement aux en-têtes de la pile mobile.
// export function WebShell({ children }: WebShellProps) {
//   const theme = useFocusTheme();
//   const pathname = usePathname();
//   const { width, height } = useWindowDimensions();
//   const compact = width < 1024;

//   return (
//     <View
//       style={{
//         flex: 1,
//         height,
//         flexDirection: "row",
//         backgroundColor: theme.colors.bg.canvas,
//         overflow: "hidden",
//       }}
//     >
//       {compact ? null : <Sidebar pathname={pathname} />}

//       <View style={{ flex: 1, minWidth: 0 }}>
//         <ConnectionBanner />
//         {compact ? <CompactHeader pathname={pathname} /> : null}
//         <Topbar pathname={pathname} />
//         <View style={{ flex: 1, minWidth: 0, overflow: "hidden" }}>{children}</View>
//       </View>
//     </View>
//   );
// }
