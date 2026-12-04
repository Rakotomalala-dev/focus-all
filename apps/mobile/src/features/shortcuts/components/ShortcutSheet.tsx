import { AppText, useFocusTheme } from "@focus/ui";
import { X } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { Modal, Platform, Pressable, ScrollView, View } from "react-native";
import { SHORTCUT_HELP } from "../shortcut-help";

export type ShortcutSheetProps = {
  readonly visible: boolean;
  readonly onClose: () => void;
};

// Seules les touches dont le nom change d'une langue à l'autre sont traduites ;
// une lettre ou un chiffre s'affiche tel quel.
const KEY_LABEL_KEYS: Readonly<Record<string, string>> = {
  enter: "shortcuts.keys.enter",
  escape: "shortcuts.keys.escape",
};

function KeyCap({ label }: { readonly label: string }) {
  const theme = useFocusTheme();

  return (
    <View
      style={{
        minWidth: 30,
        minHeight: 28,
        paddingHorizontal: theme.spacing.sm,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: theme.radii.sm,
        borderWidth: theme.border.width,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.bg.surfaceAlt,
      }}
    >
      <AppText style={{ fontSize: theme.typography.xs.size, fontWeight: "700" }}>{label}</AppText>
    </View>
  );
}

// RF-36 — feuille des raccourcis, ouverte par `?` et refermée par `Échap`, par
// le bouton ou par un clic sur le fond.
export function ShortcutSheet({ visible, onClose }: ShortcutSheetProps) {
  const theme = useFocusTheme();
  const { t } = useTranslation();

  const keyLabel = (key: string): string => {
    const labelKey = KEY_LABEL_KEYS[key];
    return labelKey === undefined ? key.toUpperCase() : t(labelKey);
  };

  return (
    <Modal animationType="fade" onRequestClose={onClose} transparent visible={visible}>
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          padding: theme.spacing.lg,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("shortcuts.close")}
          onPress={onClose}
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: theme.colors.bg.canvas,
            opacity: 0.72,
          }}
        />

        <View
          accessibilityViewIsModal
          style={{
            width: "100%",
            maxWidth: 520,
            maxHeight: "100%",
            gap: theme.spacing.lg,
            padding: theme.spacing["2xl"],
            borderRadius: theme.radii.lg,
            borderWidth: theme.border.width,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.bg.surface,
            ...(Platform.OS === "web"
              ? { boxShadow: theme.elevation.lg.boxShadow }
              : theme.elevation.lg.shadow),
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "flex-start",
              gap: theme.spacing.md,
            }}
          >
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <AppText tone="title">{t("shortcuts.title")}</AppText>

              <AppText tone="muted">{t("shortcuts.subtitle")}</AppText>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("shortcuts.close")}
              onPress={onClose}
              style={{
                minWidth: 44,
                minHeight: 44,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <X size={18} color={theme.colors.text.muted} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={{ gap: theme.spacing.lg }}
            showsVerticalScrollIndicator={false}
          >
            {SHORTCUT_HELP.map((group) => (
              <View key={group.titleKey} style={{ gap: theme.spacing.sm }}>
                <AppText
                  tone="muted"
                  style={{
                    fontSize: 10,
                    fontWeight: "800",
                    letterSpacing: 1.3,
                    textTransform: "uppercase",
                  }}
                >
                  {t(group.titleKey)}
                </AppText>

                {group.items.map((item) => (
                  <View
                    key={item.labelKey}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: theme.spacing.md,
                      minHeight: 32,
                    }}
                  >
                    <View style={{ flexDirection: "row", gap: theme.spacing.xs, minWidth: 76 }}>
                      {item.keys.map((key) => (
                        <KeyCap key={key} label={keyLabel(key)} />
                      ))}
                    </View>

                    <AppText style={{ flex: 1, minWidth: 0 }}>{t(item.labelKey)}</AppText>
                  </View>
                ))}
              </View>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
