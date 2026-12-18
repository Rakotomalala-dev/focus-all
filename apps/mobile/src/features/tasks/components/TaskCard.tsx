import type { Task } from "@focus/contracts";
import { colors } from "@focus/design-tokens";
import { AppText, useFocusTheme } from "@focus/ui";
import { CalendarDays, Check } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { useIsMobileLayout } from "../../../components/layout/use-mobile-layout";
import { PriorityTag } from "../../../components/web/web-kit";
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
  // Nom du projet affiché sous le titre sur mobile (« Projet · échéance »).
  readonly projectName?: string | undefined;
  readonly dateLabel?: string | undefined;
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
  projectName,
  dateLabel,
}: TaskCardProps) {
  const theme = useFocusTheme();
  const { t, i18n } = useTranslation();
  const isDone = task.status === "DONE";
  const selectable = onSelect !== undefined;
  const overdue =
    task.dueDate !== undefined && !isDone && task.dueDate < new Date().toISOString().slice(0, 10);
  const isMobile = useIsMobileLayout();
  const dueLabel =
    task.dueDate === undefined
      ? undefined
      : task.dueTime === undefined
        ? formatDueDate(task.dueDate, i18n.language)
        : `${formatDueDate(task.dueDate, i18n.language)} · ${task.dueTime}`;

  const meta =
    task.priority === "NONE"
      ? t("tasks.card.meta", { status: t(`tasks.status.${task.status}`) })
      : t("tasks.card.metaWithPriority", {
          status: t(`tasks.status.${task.status}`),
          priority: t(`tasks.priority.${task.priority}`),
        });
  // Sur mobile, la ligne secondaire reprend « Projet · échéance » quand le
  // parent fournit le contexte ; sinon elle garde statut · priorité.
  const mobileMeta =
    projectName === undefined && dateLabel === undefined
      ? meta
      : [projectName, dateLabel ?? dueLabel ?? t(`tasks.status.${task.status}`)]
          .filter((part): part is string => part !== undefined && part.length > 0)
          .join("  ·  ");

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
            borderRadius: isMobile ? 5 : theme.radii.pill,
            borderWidth: 1.5,
            alignItems: "center",
            justifyContent: "center",
            borderColor: isSelected === true
              ? theme.colors.accent
              : isDone
                ? theme.colors.accent
                : isMobile
                  ? colors.checkboxBorder
                  : theme.colors.border,
            backgroundColor:
              isSelected === true
                ? theme.colors.accent
                : isDone
                  ? theme.colors.accent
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
              ? { fontSize: 14, fontWeight: "600", textDecorationLine: "line-through", color: theme.colors.text.muted }
              : { fontSize: 14, fontWeight: "600", color: theme.colors.text.primary }
          }
        >
          {task.title}
        </AppText>

        <AppText tone="muted" style={{ fontSize: isMobile ? 11.5 : theme.typography.xs.size }}>
          {isMobile ? mobileMeta : meta}
        </AppText>


        {task.dueDate === undefined || isMobile ? null : (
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

      {task.priority === "NONE" ? null : (
        <PriorityTag
          priority={task.priority}
          label={t(`tasks.priority.short.${task.priority}`)}
        />
      )}
    </View>
  );
}
