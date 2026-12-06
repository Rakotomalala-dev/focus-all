import type { Task } from "@focus/contracts";
import { AppText, useFocusTheme } from "@focus/ui";
import { CalendarDays, Check } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { formatDueDate } from "../utils/format-due-date";

export type TaskCardProps = {
  readonly task: Task;
  readonly onToggle: (task: Task) => void;
  readonly onOpen?: (task: Task) => void;
  readonly onLongPress?: (task: Task) => void;
  readonly isPending: boolean;
  // RF-30 : en mode sélection, la case de gauche sélectionne la tâche au lieu
  // de la cocher, et le corps de la ligne sélectionne au lieu d'ouvrir.
  readonly isSelected?: boolean | undefined;
  readonly onSelect?: ((task: Task) => void) | undefined;
};

// Ligne de tâche partagée par Mes tâches et Prochain. Elle ne porte plus sa
// propre carte : le parent pose la feuille, les filets et les marges, sinon
// chaque ligne redevenait une carte dans une carte. La priorité et le statut
// restent écrits en clair, jamais portés par la seule couleur (doc 04 §11.3).
export function TaskCard({
  task,
  onToggle,
  onOpen,
  onLongPress,
  isPending,
  isSelected,
  onSelect,
}: TaskCardProps) {
  const theme = useFocusTheme();
  const { t, i18n } = useTranslation();
  const isDone = task.status === "DONE";
  const selectable = onSelect !== undefined;
  const overdue =
    task.dueDate !== undefined && !isDone && task.dueDate < new Date().toISOString().slice(0, 10);

  const meta =
    task.priority === "NONE"
      ? t("tasks.card.meta", { status: t(`tasks.status.${task.status}`) })
      : t("tasks.card.metaWithPriority", {
          status: t(`tasks.status.${task.status}`),
          priority: t(`tasks.priority.${task.priority}`),
        });

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing.sm,
        minHeight: 56,
        opacity: isPending ? 0.6 : 1,
      }}
    >
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={
          selectable
            ? { checked: isSelected === true }
            : { checked: isDone, disabled: isPending }
        }
        accessibilityLabel={
          selectable
            ? t("tasks.selection.toggle", { title: task.title })
            : isDone
              ? t("tasks.card.reopen", { title: task.title })
              : t("tasks.card.markDone", { title: task.title })
        }
        disabled={!selectable && isPending}
        onPress={() => (selectable ? onSelect(task) : onToggle(task))}
        style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
      >
        <View
          style={{
            width: 20,
            height: 20,
            borderRadius: theme.radii.pill,
            borderWidth: 1.5,
            alignItems: "center",
            justifyContent: "center",
            borderColor: isSelected === true
              ? theme.colors.accent
              : isDone
                ? theme.colors.state.success
                : theme.colors.border,
            backgroundColor:
              isSelected === true
                ? theme.colors.accent
                : isDone
                  ? theme.colors.state.success
                  : "transparent",
          }}
        >
          {isSelected === true || isDone ? (
            <Check size={12} color={theme.colors.text.onAccent} strokeWidth={2.4} />
          ) : null}
        </View>
      </Pressable>

      <Pressable
        accessibilityRole={onOpen === undefined && !selectable ? undefined : "button"}
        accessibilityLabel={
          selectable
            ? t("tasks.selection.toggle", { title: task.title })
            : onOpen === undefined
              ? undefined
              : t("tasks.card.open", { title: task.title })
        }
        onPress={
          selectable
            ? () => onSelect(task)
            : onOpen === undefined
              ? undefined
              : () => onOpen(task)
        }
        onLongPress={onLongPress === undefined ? undefined : () => onLongPress(task)}
        style={({ pressed }) => ({
          flex: 1,
          minWidth: 0,
          gap: 2,
          minHeight: 44,
          justifyContent: "center",
          paddingVertical: theme.spacing.xs,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <AppText
          style={
            isDone
              ? { textDecorationLine: "line-through", color: theme.colors.text.muted }
              : { fontWeight: "500" }
          }
        >
          {task.title}
        </AppText>

        <AppText tone="muted" style={{ fontSize: theme.typography.xs.size }}>
          {meta}
        </AppText>

        {task.dueDate === undefined ? null : (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: theme.spacing.xs,
              marginTop: 2,
            }}
          >
            <CalendarDays
              size={16}
              strokeWidth={1.5}
              color={overdue ? theme.colors.state.danger : theme.colors.text.muted}
            />
            <AppText
              style={{
                fontSize: theme.typography.xs.size,
                lineHeight: theme.typography.xs.lineHeight,
                fontVariant: ["tabular-nums"] as const,
                color: overdue ? theme.colors.state.danger : theme.colors.text.muted,
              }}
            >
              {t("tasks.dueDate", {
                date:
                  task.dueTime === undefined
                    ? formatDueDate(task.dueDate, i18n.language)
                    : `${formatDueDate(task.dueDate, i18n.language)} · ${task.dueTime}`,
              })}
            </AppText>
          </View>
        )}
      </Pressable>
    </View>
  );
}
