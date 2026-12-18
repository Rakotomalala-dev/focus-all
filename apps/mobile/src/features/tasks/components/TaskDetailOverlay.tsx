import { colors } from "@focus/design-tokens";
import { useFocusTheme } from "@focus/ui";
import { useTranslation } from "react-i18next";
import { Modal, Pressable, View } from "react-native";
import { useIsMobileLayout } from "../../../components/layout/use-mobile-layout";
import { TaskDetailScreen } from "./TaskDetailScreen";

// Web : panneau flottant par-dessus l'écran courant (Kanban, Tâches,
// Calendrier). Mobile : feuille modale remontant du bas, poignée en tête,
// avec le même contenu que le panneau web. La route dédiée /tasks/[id] reste
// disponible pour les liens profonds.
export function TaskDetailOverlay({
  taskId,
  onClose,
}: {
  readonly taskId: string | null;
  readonly onClose: () => void;
}) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const isWeb = !useIsMobileLayout();

  return (
    <Modal
      visible={taskId !== null}
      transparent
      animationType={isWeb ? "none" : "slide"}
      onRequestClose={onClose}
    >
      {taskId === null ? null : (
        <View
          style={{
            flex: 1,
            width: "100%",
            height: "100%",
            backgroundColor: colors.scrim,
            flexDirection: "row",
            justifyContent: "flex-end",
            alignItems: isWeb ? undefined : "flex-end",
            padding: isWeb ? theme.spacing.md : 0,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("tasks.detail.cancel")}
            onPress={onClose}
            style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
          />
          {isWeb ? (
            <View style={{ width: 560, maxWidth: "100%", height: "100%" }}>
              <TaskDetailScreen taskId={taskId} overlay onClose={onClose} />
            </View>
          ) : (
            <View
              style={{
                width: "100%",
                maxHeight: "92%",
                minHeight: "72%",
                borderTopLeftRadius: 24,
                borderTopRightRadius: 24,
                backgroundColor: theme.colors.bg.surface,
                overflow: "hidden",
              }}
            >
              <View style={{ alignItems: "center", paddingTop: 8, paddingBottom: 4 }}>
                <View
                  style={{
                    width: 40,
                    height: 4,
                    borderRadius: 99,
                    backgroundColor: colors.checkboxBorder,
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <TaskDetailScreen taskId={taskId} overlay onClose={onClose} />
              </View>
            </View>
          )}
        </View>
      )}
    </Modal>
  );
}
