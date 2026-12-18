import { colors } from "@focus/design-tokens";
import { AppText, useFocusTheme } from "@focus/ui";
import { Bell, type LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import { useIsMobileLayout } from "../layout/use-mobile-layout";

// Briques visuelles du design web : cartes blanches, titres de page, boutons
// pastille, onglets soulignés, badges de priorité et barres de progression.
// Les écrans ne posent que ces composants, jamais de style ad hoc.

export const WEB_CARD_SHADOW = "0 2px 12px rgba(20, 26, 46, 0.05)";

export function Panel({
  children,
  style,
  padded = true,
}: {
  readonly children?: ReactNode;
  readonly style?: StyleProp<ViewStyle>;
  readonly padded?: boolean;
}) {
  const theme = useFocusTheme();
  const isMobileLayout = useIsMobileLayout();
  const isWebWide = Platform.OS === "web" && !isMobileLayout;
  return (
    <View
      style={[
        {
          backgroundColor: theme.colors.bg.surface,
          borderRadius: 18,
          borderWidth: isWebWide ? theme.border.width : 0,
          borderColor: theme.colors.border,
          ...(padded ? { padding: isWebWide ? 22 : 16 } : {}),
          ...(isWebWide ? { boxShadow: WEB_CARD_SHADOW } : theme.elevation.sm.shadow),
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

// En-tête du design mobile : grand titre, sous-titre et cloche de notifications.
function MobileHeaderTitle({
  title,
  subtitle,
}: {
  readonly title: string;
  readonly subtitle?: string | undefined;
}) {
  const theme = useFocusTheme();
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <AppText
        style={{
          fontFamily: theme.fontFamilies.display,
          fontSize: 30,
          lineHeight: 36,
          fontWeight: "700",
          letterSpacing: -0.8,
          color: theme.colors.text.primary,
        }}
      >
        {title}
      </AppText>
      {subtitle === undefined ? null : (
        <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 18 }}>
          {subtitle}
        </AppText>
      )}
    </View>
  );
}

export function PageHeader({
  title,
  subtitle,
  right,
}: {
  readonly title: string;
  readonly subtitle?: string;
  readonly right?: ReactNode;
}) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const isMobileLayout = useIsMobileLayout();

  if (isMobileLayout) {
    return (
      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
          <MobileHeaderTitle title={title} subtitle={subtitle} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("notifications.title")}
            onPress={() => {
              // Import paresseux : le routeur n'est chargé qu'au clic, les specs de
              // composants qui n'utilisent que Panel/TaskCard n'ont pas à le mocker.
              void import("expo-router").then((module) => module.router.push("/notifications"));
            }}
            style={{
              width: 40,
              height: 40,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Bell size={20} color={theme.colors.text.primary} strokeWidth={1.8} />
          </Pressable>
        </View>
        {right === undefined ? null : (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>{right}</View>
        )}
      </View>
    );
  }

  return (
    <View
      style={[
        {
          flexDirection: "row",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: theme.spacing.md,
          flexWrap: "wrap",
        },
      ]}
    >
      <View style={{ flex: 1, minWidth: 220, gap: 4 }}>
        <AppText
          style={[
            {
              fontFamily: theme.fontFamilies.display,
              fontSize: 34,
              lineHeight: 42,
              fontWeight: "700",
              letterSpacing: -1.1,
              color: theme.colors.text.primary,
            },
          ]}
        >
          {title}
        </AppText>
        {subtitle === undefined ? null : (
          <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 20 }}>
            {subtitle}
          </AppText>
        )}
      </View>
      {right === undefined ? null : (
        <View style={{ paddingTop: 6 }}>{right}</View>
      )}
    </View>
  );
}

type ActionTone = "outline" | "primary" | "soft" | "link";

export function ActionPill({
  label,
  onPress,
  icon: Icon,
  iconOnly = false,
  iconPosition = "start",
  tone = "outline",
  accessibilityLabel,
  selected,
  disabled,
  testID,
}: {
  readonly label: string;
  readonly onPress: () => void;
  readonly icon?: LucideIcon;
  readonly iconOnly?: boolean;
  readonly iconPosition?: "start" | "end";
  readonly tone?: ActionTone;
  readonly accessibilityLabel?: string;
  readonly selected?: boolean;
  readonly disabled?: boolean;
  readonly testID?: string;
}) {
  const theme = useFocusTheme();
  const isPrimary = tone === "primary";
  const isSoft = tone === "soft";
  const isLink = tone === "link";
  const ink = isPrimary
    ? theme.colors.text.onAccent
    : isLink
      ? theme.colors.text.link
      : isSoft
        ? theme.colors.text.link
        : theme.colors.text.primary;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected, disabled: disabled === true }}
      disabled={disabled === true}
      onPress={onPress}
      style={({ hovered, pressed }) => ({
        minHeight: isLink ? 32 : 38,
        minWidth: iconOnly ? (isLink ? 32 : 38) : undefined,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        paddingHorizontal: iconOnly ? 0 : isLink ? 2 : 14,
        borderRadius: 999,
        borderWidth: isLink ? 0 : theme.border.width,
        borderColor: selected === true ? theme.colors.accent : theme.colors.border,
        backgroundColor: isPrimary
          ? theme.colors.accent
          : isSoft
            ? theme.colors.bg.purple
            : isLink
              ? "transparent"
              : hovered || pressed
                ? theme.colors.bg.surfaceAlt
                : theme.colors.bg.surface,
        opacity: disabled === true ? 0.55 : 1,
      })}
    >
      {iconOnly ? (
        Icon === undefined ? null : <Icon size={15} color={ink} strokeWidth={2} />
      ) : (
        <>
          {Icon === undefined || iconPosition === "end" ? null : (
            <Icon size={15} color={ink} strokeWidth={2} />
          )}
          <AppText style={{ fontSize: 12.5, fontWeight: "600", color: ink }}>{label}</AppText>
          {Icon === undefined || iconPosition !== "end" ? null : (
            <Icon size={15} color={ink} strokeWidth={2} />
          )}
        </>
      )}
    </Pressable>
  );
}

export type TabItem = {
  readonly key: string;
  readonly label: string;
  readonly active: boolean;
  readonly onPress: () => void;
};

export function Tabs({ items }: { readonly items: readonly TabItem[] }) {
  const theme = useFocusTheme();
  const isMobileLayout = useIsMobileLayout();
  if (isMobileLayout) {
    // Contrôle segmenté du design mobile : piste grise, segment actif blanc.
    return (
      <View
        style={{
          flexDirection: "row",
          alignItems: "stretch",
          gap: 4,
          padding: 4,
          borderRadius: 12,
          backgroundColor: theme.colors.bg.surfaceAlt,
        }}
      >
        {items.map((item) => (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: item.active }}
            accessibilityLabel={item.label}
            onPress={item.onPress}
            style={{
              flex: 1,
              minHeight: 38,
              alignItems: "center",
              justifyContent: "center",
              paddingHorizontal: 6,
              borderRadius: 9,
              backgroundColor: item.active ? theme.colors.bg.surface : "transparent",
              ...(item.active ? theme.elevation.sm.shadow : {}),
            }}
          >
            <AppText
              numberOfLines={1}
              style={{
                fontSize: 12.5,
                fontWeight: item.active ? "700" : "500",
                color: item.active ? theme.colors.text.primary : theme.colors.text.muted,
              }}
            >
              {item.label}
            </AppText>
          </Pressable>
        ))}
      </View>
    );
  }
  return (
    <View
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          gap: 22,
          borderBottomWidth: theme.border.width,
          borderBottomColor: theme.colors.border,
        },
      ]}
    >
      {items.map((item) => (
        <Pressable
          key={item.key}
          accessibilityRole="tab"
          accessibilityState={{ selected: item.active }}
          accessibilityLabel={item.label}
          onPress={item.onPress}
          style={[
            {
              paddingVertical: 10,
              borderBottomWidth: 2,
              borderBottomColor: item.active ? theme.colors.accent : "transparent",
              marginBottom: -1,
            },
          ]}
        >
          <AppText
            style={[
              {
                fontSize: 13.5,
                fontWeight: item.active ? "600" : "500",
                color: item.active ? theme.colors.accent : theme.colors.text.muted,
              },
            ]}
          >
            {item.label}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}

type BarProps = {
  readonly ratio: number;
  readonly height?: number;
  readonly fill?: string | null;
  readonly track?: string | null;
};

export function Bar({
  ratio,
  height = 8,
  fill = colors.violet,
  track = colors.mistDeep,
}: BarProps) {
  const clamped = Math.max(
    0,
    Math.min(1, Number.isFinite(ratio) ? ratio : 0),
  );

  const fillColor = fill ?? colors.violet;
  const trackColor = track ?? colors.mistDeep;

  return (
    <View
      style={{
        height,
        borderRadius: 999,
        backgroundColor: trackColor,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          width: `${Math.round(clamped * 100)}%`,
          height: "100%",
          borderRadius: 999,
          backgroundColor: fillColor,
        }}
      />
    </View>
  );
}

const PRIORITY_TONES: Record<string, { readonly label: string; readonly bg: string; readonly ink: string }> = {
  NONE: { label: "tasks.priority.NONE", bg: colors.mistDeep, ink: colors.slateText },
  URGENT: { label: "tasks.priority.URGENT", bg: colors.roseSoft, ink: colors.roseInk },
  HIGH: { label: "tasks.priority.HIGH", bg: colors.roseSoft, ink: colors.roseInk },
  MEDIUM: { label: "tasks.priority.MEDIUM", bg: colors.amberSoft, ink: colors.amberInk },
  LOW: { label: "tasks.priority.LOW", bg: colors.greenSoft, ink: colors.greenInk },
};

export function PriorityTag({
  priority,
  label,
}: {
  readonly priority: string;
  readonly label: string;
}) {
  const tone = PRIORITY_TONES[priority];
  if (tone === undefined) {
    return null;
  }
  return (
    <View
      style={[
        {
          paddingHorizontal: 10,
          paddingVertical: 4,
          borderRadius: 8,
          backgroundColor: tone.bg,
        },
      ]}
    >
      <AppText style={{ fontSize: 11.5, fontWeight: "600", color: tone.ink }}>
        {label}
      </AppText>
    </View>
  );
}

type SoftTagProps = {
  readonly label: string;
  readonly tone?: "violet" | "cyan" | "neutral";
  readonly color?: string | null;
};

export function SoftTag({
  label,
  tone = "violet",
  color,
}: SoftTagProps) {
  const bg =
    tone === "cyan"
      ? colors.cyanSoft
      : tone === "neutral"
        ? colors.mistDeep
        : colors.violetSoft;

  const ink =
    tone === "cyan"
      ? colors.cyanInk
      : tone === "neutral"
        ? colors.slateText
        : colors.violet;

  // Couleur personnalisée venant de PostgreSQL
  const customColor = color ?? null;

  const backgroundColor = customColor
    ? `${customColor}18`
    : bg;

  const textColor = customColor ?? ink;

  const borderColor = customColor
    ? `${customColor}35`
    : "transparent";

  return (
    <View
      style={{
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 9,
        backgroundColor,
        borderWidth: customColor ? 1 : 0,
        borderColor,
      }}
    >
      <AppText
        style={{
          fontSize: 11.5,
          fontWeight: "600",
          color: textColor,
        }}
      >
        {label}
      </AppText>
    </View>
  );
}

export function TagLabel({ children }: { readonly children: ReactNode }) {
  const theme = useFocusTheme();
  return (
    <AppText
      style={[
        {
          fontSize: 10.5,
          fontWeight: "700",
          letterSpacing: 0.8,
          textTransform: "uppercase",
          color: theme.colors.text.link,
        },
      ]}
    >
      {children}
    </AppText>
  );
}

export function RowBox({
  children,
  style,
}: {
  readonly children?: ReactNode;
  readonly style?: StyleProp<ViewStyle>;
}) {
  const theme = useFocusTheme();
  return (
    <View
      style={[
        {
          borderRadius: 14,
          backgroundColor: theme.colors.bg.canvas,
          paddingHorizontal: 16,
          paddingVertical: 12,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}