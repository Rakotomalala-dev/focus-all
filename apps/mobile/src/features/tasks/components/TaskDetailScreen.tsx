import {
  MAX_SUBTASKS,
  MAX_TASK_REMINDERS,
  REMINDER_OFFSET_PRESETS,
  TASK_PRIORITIES,
  TASK_STATUSES,
  hhmmSchema,
  isoDateSchema,
  taskTitleSchema,
  type RecurrenceMode,
  type Task,
  type TaskPriority,
  type TaskStatus,
} from "@focus/contracts";
import { AppText, Screen, useFocusTheme } from "@focus/ui";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { appErrorMessageKey } from "../../../data/http/app-error";
import type { TaskPatchInput } from "../../../data/tasks/task-repository";
import { TaskComments } from "../../collaboration";
import { useSessionStore } from "../../../data/auth/session-store";
import { colors } from "@focus/design-tokens";
import { ActionPill, Bar, PriorityTag, SoftTag, Tabs } from "../../../components/web/web-kit";
import { useIsMobileLayout } from "../../../components/layout/use-mobile-layout";
import { Check, CheckCircle2, ChevronDown, Flag, FolderKanban, EllipsisVertical, CalendarDays, CalendarClock, Clock, Timer, Target, ListTodo, Activity, UserRound, Tags, Tag, Bell, Repeat, X } from "lucide-react-native";
import { quadrantOf } from "../../views/eisenhower";
import { attachmentRepository } from "../../../data/attachments/attachment-repository-instance";
import { useTaskAttachments } from "../api/use-attachments";
import {
  useProjectMembers,
  useProjectSections,
  useProjects,
} from "../../projects/api/use-projects";
import { useEnsureTags, useTags } from "../../tags/api/use-tags";
import {
  useCreateTask,
  useDeleteTask,
  useSetTaskStatus,
  useTask,
  useTasks,
  useUpdateTask,
} from "../api/use-tasks";
import { TaskAttachments } from "./TaskAttachments";
import {
  applyMarkdownAction,
  type MarkdownAction,
  type TextSelection,
} from "../utils/markdown-format";

type RecurrencePreset = "NONE" | "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";

const RECURRENCE_PRESETS: readonly RecurrencePreset[] = [
  "NONE",
  "DAILY",
  "WEEKLY",
  "MONTHLY",
  "YEARLY",
];

function presetOf(rule: string | undefined): RecurrencePreset {
  if (rule === undefined) return "NONE";
  if (rule.includes("FREQ=DAILY")) return "DAILY";
  if (rule.includes("FREQ=WEEKLY")) return "WEEKLY";
  if (rule.includes("FREQ=MONTHLY")) return "MONTHLY";
  if (rule.includes("FREQ=YEARLY")) return "YEARLY";
  return "NONE";
}

function buildRule(
  preset: RecurrencePreset,
  interval: number,
  dueDate: string,
): string | undefined {
  if (preset === "NONE") return undefined;

  const base = dueDate.length > 0 ? new Date(`${dueDate}T00:00:00`) : new Date();
  const weekday = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"][base.getDay()] ?? "MO";
  const every = `;INTERVAL=${Math.max(1, interval)}`;

  if (preset === "DAILY") return `RRULE:FREQ=DAILY${every}`;
  if (preset === "WEEKLY") return `RRULE:FREQ=WEEKLY;BYDAY=${weekday}${every}`;
  if (preset === "MONTHLY") return `RRULE:FREQ=MONTHLY;BYMONTHDAY=${base.getDate()}${every}`;
  return `RRULE:FREQ=YEARLY${every}`;
}

export function TaskDetailScreen({ taskId, overlay = false, onClose }: {
  readonly taskId: string;
  readonly overlay?: boolean;
  readonly onClose?: (() => void) | undefined;
}) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const taskQuery = useTask(taskId);

  if (taskQuery.status === "pending") {
    return (
      <Screen>
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: theme.spacing.sm }}
        >
          <ActivityIndicator color={theme.colors.accent} />
          <AppText tone="muted">{t("tasks.loading")}</AppText>
        </View>
      </Screen>
    );
  }

  if (taskQuery.status === "error") {
    return (
      <Screen>
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            gap: theme.spacing.sm,
            padding: theme.spacing.xl,
          }}
        >
          <AppText tone="title">{t("tasks.error.title")}</AppText>
          <AppText tone="muted">{t(appErrorMessageKey(taskQuery.error))}</AppText>
          <Button label={t("tasks.error.retry")} onPress={() => void taskQuery.refetch()} />
        </View>
      </Screen>
    );
  }

  return (
    <TaskEditForm
      key={`${taskQuery.data.id}:${taskQuery.data.version}`}
      task={taskQuery.data}
      overlay={overlay}
      onClose={onClose}
    />
  );
}

function fmtDate(value: string | null | undefined, locale: string): string {
  if (!value) return "";
  const d = new Date(`${value}T00:00:00`);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString(locale, { day: "numeric", month: "long" });
}
function fmtDateTime(value: string, locale: string): string {
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? value
    : d.toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" });
}
function WebInlineInput({ label, value, onChangeText, placeholder, width = 120, grow = false, keyboardType = "default" }: {
  readonly label: string;
  readonly value: string;
  readonly onChangeText: (value: string) => void;
  readonly placeholder?: string;
  readonly width?: number;
  readonly grow?: boolean;
  readonly keyboardType?: React.ComponentProps<typeof TextInput>["keyboardType"];
}) {
  const theme = useFocusTheme();
  return (
    <TextInput
      accessibilityLabel={label}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={theme.colors.text.muted}
      keyboardType={keyboardType}
      style={{
        width: grow ? undefined : width,
        flex: grow ? 1 : undefined,
        minHeight: 30,
        fontSize: 12,
        color: theme.colors.text.primary,
        paddingHorizontal: 8,
        borderWidth: theme.border.width,
        borderColor: theme.colors.border,
        borderRadius: 8,
        backgroundColor: colors.white,
        outline: "none",
      }}
    />
  );
}
function WebFieldRow({
  label,
  icon,
  children,
}: {
  readonly label: string;
  readonly icon?: React.ReactNode;
  readonly children: React.ReactNode;
}) {
  const theme = useFocusTheme();
  const isMobileLayout = useIsMobileLayout();

  return (
    <View
      style={{
        minHeight: 34,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingVertical: 3,
      }}
    >
      {isMobileLayout ? null : (
        <View
          style={{
            width: 16,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {icon ?? null}
        </View>
      )}

      <View style={{ width: 118 }}>
        <AppText
          tone="muted"
          style={{
            fontSize: 12.5,
            fontWeight: "400",
            color: theme.colors.text.muted,
          }}
        >
          {label}
        </AppText>
      </View>

      <View
        style={{
          flex: 1,
          minWidth: 0,
          flexDirection: "row",
          alignItems: "center",
          flexWrap: "wrap",
          gap: theme.spacing.xs,
        }}
      >
        {children}
      </View>
    </View>
  );
}
function WebBadgePicker<T extends string>({ selected, values, render, localeKey, fieldLabel, onPick }: {
  readonly selected: T;
  readonly values: readonly T[];
  readonly render: (v: T) => React.ReactNode;
  readonly localeKey: string;
  readonly fieldLabel: string;
  readonly onPick: (v: T) => void;
}) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const current = values.find((v) => v === selected);
  const [isOpen, setIsOpen] = useState(false);
  return (
    <View style={{ gap: theme.spacing.xs }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.xs }}>
        <Pressable accessibilityRole="button" accessibilityLabel={fieldLabel} onPress={() => setIsOpen((open) => !open)}>
          {current === undefined ? null : render(current)}
        </Pressable>
        <ChevronDown size={14} color={theme.colors.text.muted} strokeWidth={2} />
      </View>
      {isOpen ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.xs }}>
        {values.map((value) => (
          <Pressable key={value} accessibilityRole="radio" accessibilityState={{ selected: value === selected }} accessibilityLabel={t(`${localeKey}.${value}`)} onPress={() => { onPick(value); setIsOpen(false); }} style={{ opacity: value === selected ? 1 : 0.45 }}>
            {render(value)}
          </Pressable>
        ))}
      </View> : null}
    </View>
  );
}
function TaskEditForm({ task, overlay, onClose }: {
  readonly task: Task;
  readonly overlay: boolean;
  readonly onClose?: (() => void) | undefined;
}) {
  const theme = useFocusTheme();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const isWebWide = !useIsMobileLayout();
  const user = useSessionStore((state) => state.user);
  function close(): void {
    if (onClose !== undefined) {
      onClose();
      return;
    }
    router.back();
  }

  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const projectsQuery = useProjects();
  const tagsQuery = useTags();
  const ensureTags = useEnsureTags();
  const subtasksQuery = useTasks({
    parentId: task.id,
    includeCompleted: true,
    limit: 100,
    sort: "MANUAL",
  });
  const createTask = useCreateTask();
  const setTaskStatus = useSetTaskStatus();

  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description ?? "");
  const [status, setStatus] = useState<TaskStatus>(task.status);
  const [priority, setPriority] = useState<TaskPriority>(task.priority);
  const [projectId, setProjectId] = useState<string | null>(task.projectId ?? null);
  // RF-80 : l'assigné est un membre du projet ; `null` signifie personne.
  const [assigneeId, setAssigneeId] = useState<string | null>(task.assigneeId ?? null);
  // RF-13 : section du projet courant, détachée dès que le projet change.
  const [sectionId, setSectionId] = useState<string | null>(task.sectionId);
  const [dueDate, setDueDate] = useState(task.dueDate ?? "");
  const [dueTime, setDueTime] = useState(task.dueTime ?? "");
  const [startDate, setStartDate] = useState(task.startDate ?? "");
  const [estimate, setEstimate] = useState(task.estimateMinutes?.toString() ?? "");
  const [tagIds, setTagIds] = useState<string[]>(task.tagIds);
  const [newTag, setNewTag] = useState("");
  const [reminders, setReminders] = useState<string[]>(task.reminders);
  const [reminderOffsets, setReminderOffsets] = useState<number[]>(task.reminderOffsets);
  const [reminderDate, setReminderDate] = useState("");
  const [reminderTime, setReminderTime] = useState("");
  const [recurrencePreset, setRecurrencePreset] = useState<RecurrencePreset>(
    presetOf(task.recurrenceRule),
  );
  const [recurrenceInterval, setRecurrenceInterval] = useState(1);
  const [recurrenceRule, setRecurrenceRule] = useState(task.recurrenceRule ?? "");
  const [recurrenceMode, setRecurrenceMode] = useState<RecurrenceMode>(task.recurrenceMode);
  const [subtaskTitle, setSubtaskTitle] = useState("");
  const [detailTab, setDetailTab] = useState<"subtasks" | "comments" | "activity">("subtasks");
  const [isEditingDue, setIsEditingDue] = useState(false);
  const attachmentsQuery = useTaskAttachments(task.id);
  const [localError, setLocalError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [descriptionSelection, setDescriptionSelection] = useState<TextSelection>({
    start: 0,
    end: 0,
  });

  const descriptionInput = useRef<TextInput>(null);

  const tags = tagsQuery.status === "success" ? tagsQuery.data : [];
  const projects = projectsQuery.status === "success" ? projectsQuery.data : [];
  const sectionsQuery = useProjectSections(projectId ?? undefined);
  const sections = sectionsQuery.status === "success" ? sectionsQuery.data : [];
  const membersQuery = useProjectMembers(projectId ?? undefined);
  const projectMembers = membersQuery.status === "success" ? membersQuery.data.items : [];
  const subtasks = subtasksQuery.status === "success" ? subtasksQuery.data.items : [];
  const allSubtasksDone =
    subtasks.length > 0 && subtasks.every((subtask) => subtask.status === "DONE");
  const doneSubtasks = subtasks.filter((s) => s.status === "DONE").length;
  const progressRatio = subtasks.length > 0 ? doneSubtasks / subtasks.length : status === "DONE" ? 1 : 0;
  const locale = i18n.language === "en" ? "en-US" : "fr-FR";
  // RF-42 : seules les tâches ouvertes entrent dans la matrice ; le quadrant
  // est recalculé en direct depuis la priorité et l'échéance éditées.
  const isEisenhowerOpen = status === "TODO" || status === "IN_PROGRESS";
  const quadrant = quadrantOf(
    { ...task, status, priority, dueDate: dueDate.length === 0 ? undefined : dueDate },
    new Date().toISOString().slice(0, 10),
  );

  const message =
    localError ??
    (updateTask.isError
      ? appErrorMessageKey(updateTask.error)
      : deleteTask.isError
        ? appErrorMessageKey(deleteTask.error)
        : createTask.isError
          ? appErrorMessageKey(createTask.error)
          : ensureTags.isError
            ? appErrorMessageKey(ensureTags.error)
            : null);

  function selectProject(next: string | null): void {
    setProjectId(next);
    // Une section n'existe que dans son projet : changer de projet la détache.
    setSectionId(null);
    // Un assigné doit participer au projet : changer de projet le retire.
    setAssigneeId(null);
  }

  async function downloadAll(): Promise<void> {
    const items = attachmentsQuery.status === "success" ? attachmentsQuery.data : [];
    for (const item of items) {
      try {
        const c = await attachmentRepository.download(item.id);
        if (Platform.OS === "web" && typeof window !== "undefined") {
          const bytes = Uint8Array.from(atob(c.contentBase64), (ch) => ch.charCodeAt(0));
          const blob = new Blob([bytes], { type: c.mimeType });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = item.fileName;
          a.click();
          URL.revokeObjectURL(url);
        }
      } catch { /* error shown by attachment query */ }
    }
  }
  function formatDescription(action: MarkdownAction): void {
    const edit = applyMarkdownAction(description, descriptionSelection, action);
    setDescription(edit.text);
    setDescriptionSelection(edit.selection);
    descriptionInput.current?.focus();
  }

  function submit(): void {
    if (!taskTitleSchema.safeParse(title).success) {
      setLocalError(t("tasks.detail.errors.title"));
      return;
    }
    if (dueDate.length > 0 && !isoDateSchema.safeParse(dueDate).success) {
      setLocalError(t("tasks.detail.errors.dueDate"));
      return;
    }
    if (dueTime.length > 0 && !hhmmSchema.safeParse(dueTime).success) {
      setLocalError(t("tasks.detail.errors.time"));
      return;
    }
    if (startDate.length > 0 && !isoDateSchema.safeParse(startDate).success) {
      setLocalError(t("tasks.detail.errors.startDate"));
      return;
    }

    const minutes = Number(estimate);
    const patch: TaskPatchInput = {
      title: title.trim(),
      description: description.trim().length === 0 ? null : description,
      status,
      priority,
      projectId,
      sectionId,
      dueDate: dueDate.length === 0 ? null : dueDate,
      dueTime: dueTime.length === 0 ? null : dueTime,
      startDate: startDate.length === 0 ? null : startDate,
      estimateMinutes:
        estimate.trim().length === 0 || !Number.isFinite(minutes) || minutes <= 0
          ? null
          : Math.round(minutes),
      tagIds,
      reminders,
      reminderOffsets,
      recurrenceRule: recurrenceRule.length === 0 ? null : recurrenceRule,
      recurrenceMode,
      // Le serveur n'accepte l'assignation que d'un gestionnaire : le champ ne
      // part que s'il a changé.
      ...(assigneeId === (task.assigneeId ?? null) ? {} : { assigneeId }),
    };

    setLocalError(null);
    updateTask.mutate(
      { task, patch },
      {
        onSuccess: () => close(),
      },
    );
  }

  async function addTag(): Promise<void> {
    if (newTag.trim().length === 0) return;
    try {
      const created = await ensureTags.mutateAsync([newTag.trim()]);
      setTagIds((current) => [...new Set([...current, ...created.map((tag) => tag.id)])]);
      setNewTag("");
      setLocalError(null);
    } catch {
      // L'erreur est affichée via l'état de la mutation ensureTags.
    }
  }

  function addReminder(): void {
    if (reminderDate.length === 0 || reminderTime.length === 0) return;

    const date = new Date(`${reminderDate}T${reminderTime}:00`);
    if (Number.isNaN(date.getTime())) return;

    if (reminders.length + reminderOffsets.length >= MAX_TASK_REMINDERS) {
      setLocalError(t("tasks.detail.reminderLimit"));
      return;
    }

    setReminders((current) => [...new Set([...current, date.toISOString()])]);
    setReminderDate("");
    setReminderTime("");
    setLocalError(null);
  }

  function toggleReminderOffset(offset: number): void {
    setReminderOffsets((current) => {
      if (current.includes(offset)) {
        return current.filter((value) => value !== offset);
      }
      if (reminders.length + current.length >= MAX_TASK_REMINDERS) {
        setLocalError(t("tasks.detail.reminderLimit"));
        return current;
      }
      setLocalError(null);
      return [...current, offset];
    });
  }

  async function addSubtask(): Promise<void> {
    const trimmed = subtaskTitle.trim();
    if (trimmed.length === 0) return;

    try {
      await createTask.mutateAsync({ title: trimmed, parentId: task.id });
      setSubtaskTitle("");
      setLocalError(null);
    } catch {
      // L'erreur est affichée via l'état de la mutation createTask.
    }
  }


  {
    // Sans collaborateur dans le projet, l'assigne par defaut est l'utilisateur connecte.
    const defaultSelf = projectMembers.length === 0 && user !== null;
    const effectiveAssigneeId = assigneeId ?? (defaultSelf && user !== null ? user.id : null);
    const assigneeName = defaultSelf && user !== null && effectiveAssigneeId === user.id
      ? user.displayName
      : (projectMembers.find((m) => m.userId === effectiveAssigneeId)?.displayName ?? t("tasks.detail.unassigned"));
    const initials = assigneeName.split(" ").filter(Boolean).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join("") || "?";
    const attachmentCount = attachmentsQuery.status === "success" ? attachmentsQuery.data.length : 0;
    const panel = (
          <View style={{
            width: isWebWide ? 560 : "100%",
            maxWidth: "100%",
            height: "100%",
            backgroundColor: theme.colors.bg.surface,
            borderRadius: isWebWide ? 24 : 0,
            borderWidth: isWebWide ? theme.border.width : 0,
            borderColor: theme.colors.border,
            ...(isWebWide ? { boxShadow: "0 18px 48px rgba(20,26,46,0.18)" } : theme.elevation.lg.shadow),
            overflow: "hidden",
          }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: theme.spacing.sm, paddingHorizontal: theme.spacing["2xl"], paddingVertical: isWebWide ? theme.spacing.lg : theme.spacing.md, borderBottomWidth: isWebWide ? theme.border.width : 0, borderColor: theme.colors.border }}>
                {isWebWide ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={t("tasks.detail.cancel")} onPress={() => close()} style={{ width: 36, height: 36, borderRadius: 999, alignItems: "center", justifyContent: "center" }}>
                    <X size={20} color={theme.colors.text.primary} strokeWidth={2} />
                  </Pressable>
                ) : (
                  <TextInput accessibilityLabel={t("tasks.detail.fields.title")} value={title} onChangeText={setTitle} placeholder={t("tasks.detail.fields.title")} placeholderTextColor={theme.colors.text.muted} style={{ flex: 1, minWidth: 0, fontFamily: theme.fontFamilies.display, fontSize: 24, lineHeight: 30, fontWeight: "700", letterSpacing: -0.5, color: theme.colors.text.primary, padding: 0 }} />
                )}
                {isWebWide ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.xs }}>
                    <Pressable accessibilityRole="button" accessibilityLabel={t("tasks.detail.moreOptions")} onPress={() => { if (confirmDelete) { deleteTask.mutate(task, { onSuccess: () => close() }); } else { setConfirmDelete(true); } }} style={{ width: 36, height: 36, borderRadius: 999, alignItems: "center", justifyContent: "center" }}>
                      <EllipsisVertical size={18} color={theme.colors.text.muted} strokeWidth={2} />
                    </Pressable>
                  </View>
                ) : (
                  <Pressable accessibilityRole="button" accessibilityLabel={t("tasks.detail.cancel")} onPress={() => close()} style={{ width: 36, height: 36, borderRadius: 999, alignItems: "center", justifyContent: "center" }}>
                    <X size={22} color={theme.colors.text.link} strokeWidth={2} />
                  </Pressable>
                )}
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={true} contentContainerStyle={{ padding: theme.spacing["2xl"], gap: theme.spacing.lg, paddingBottom: theme.spacing["2xl"] }}>
              {isWebWide ? <TextInput accessibilityLabel={t("tasks.detail.fields.title")} value={title} onChangeText={setTitle} placeholder={t("tasks.detail.fields.title")} placeholderTextColor={theme.colors.text.muted} style={{ fontFamily: theme.fontFamilies.display, fontSize: 28, lineHeight: 34, fontWeight: "700", letterSpacing: -0.6, color: theme.colors.text.primary, padding: 0 }} /> : null}
              <WebFieldRow label={t("tasks.detail.fields.priority")} icon={<Flag size={16} color={theme.colors.text.muted} strokeWidth={1.8} />}>
                <WebBadgePicker selected={priority} values={TASK_PRIORITIES} localeKey="tasks.priority" fieldLabel={t("tasks.detail.fields.priority")} render={(v) => <PriorityTag priority={v} label={v === "NONE" ? t("tasks.priority.NONE") : t(`tasks.priority.short.${v}`)} />} onPick={(v) => setPriority(v)} />
              </WebFieldRow>
              <WebFieldRow label={t("tasks.detail.fields.status")} icon={<CheckCircle2 size={16} color={theme.colors.text.muted} strokeWidth={1.8} />}>
                <WebBadgePicker selected={status} values={TASK_STATUSES} localeKey="tasks.status" fieldLabel={t("tasks.detail.fields.status")} render={(v) => <SoftTag label={t(`tasks.status.${v}`)} tone={v === "DONE" ? "neutral" : "violet"} />} onPick={(v) => setStatus(v)} />
              </WebFieldRow>
              <WebFieldRow label={t("tasks.detail.fields.eisenhower")} icon={<Target size={16} color={theme.colors.text.muted} strokeWidth={1.8} />}>
                {isEisenhowerOpen ? (
                  <>
                    <SoftTag tone="violet" label={t(`views.eisenhower.quadrant.${quadrant}`)} />
                    <AppText tone="muted" style={{ fontSize: 11.5 }}>{t("tasks.detail.eisenhower.hint")}</AppText>
                  </>
                ) : (
                  <>
                    <SoftTag tone="neutral" label={t("tasks.detail.eisenhower.hidden")} />
                    <AppText tone="muted" style={{ fontSize: 11.5 }}>{t("tasks.detail.eisenhower.hiddenHint")}</AppText>
                  </>
                )}
              </WebFieldRow>
              <WebFieldRow label={t("tasks.detail.fields.dueDate")} icon={<CalendarDays size={16} color={theme.colors.text.muted} strokeWidth={1.8} />}>
                {isEditingDue ? (
                  <TextInput autoFocus accessibilityLabel={t("tasks.detail.fields.dueDate")} value={dueDate} onChangeText={setDueDate} onBlur={() => setIsEditingDue(false)} onSubmitEditing={() => setIsEditingDue(false)} placeholder="AAAA-MM-JJ" placeholderTextColor={theme.colors.text.muted} style={{ width: 108, height: 30, fontSize: 12, color: theme.colors.text.muted, paddingHorizontal: 8, borderWidth: theme.border.width, borderColor: theme.colors.border, borderRadius: 8 }} />
                ) : (
                  <Pressable accessibilityRole="button" accessibilityLabel={t("tasks.detail.fields.dueDate")} onPress={() => setIsEditingDue(true)}>
                    <AppText>{dueDate ? fmtDate(dueDate, "fr-FR") : t("tasks.detail.noDueDate")}</AppText>
                  </Pressable>
                )}
              </WebFieldRow>
              <WebFieldRow label={t("tasks.detail.fields.dueTime")} icon={<Clock size={16} color={theme.colors.text.muted} strokeWidth={1.8} />}>
                <WebInlineInput label={t("tasks.detail.fields.dueTime")} value={dueTime} onChangeText={setDueTime} placeholder="HH:MM" width={72} />
              </WebFieldRow>
              <WebFieldRow label={t("tasks.detail.fields.startDate")} icon={<CalendarClock size={16} color={theme.colors.text.muted} strokeWidth={1.8} />}>
                <WebInlineInput label={t("tasks.detail.fields.startDate")} value={startDate} onChangeText={setStartDate} placeholder="AAAA-MM-JJ" width={108} />
              </WebFieldRow>
              <WebFieldRow label={t("tasks.detail.fields.estimate")} icon={<Timer size={16} color={theme.colors.text.muted} strokeWidth={1.8} />}>
                <WebInlineInput label={t("tasks.detail.fields.estimate")} value={estimate} onChangeText={setEstimate} placeholder="45" width={72} keyboardType="number-pad" />
                <AppText tone="muted" style={{ fontSize: 12 }}>min</AppText>
              </WebFieldRow>
              <WebFieldRow label={t("tasks.detail.fields.project")} icon={<FolderKanban size={16} color={theme.colors.text.muted} strokeWidth={1.8} />}>
                <WebBadgePicker selected={projectId ?? ""} values={["", ...projects.map((project) => project.id)]} localeKey="tasks.detail.fields.project" fieldLabel={t("tasks.detail.fields.project")} render={(value) => <SoftTag label={value === "" ? t("tasks.detail.inbox") : (projects.find((project) => project.id === value)?.name ?? t("tasks.detail.inbox"))} tone="neutral" />} onPick={(value) => selectProject(value === "" ? null : value)} />
              </WebFieldRow>
              <WebFieldRow label={t("tasks.detail.fields.section")} icon={<ListTodo size={16} color={theme.colors.text.muted} strokeWidth={1.8} />}>
                {projectId === null ? (
                  <AppText tone="muted">{t("tasks.detail.sectionNone")}</AppText>
                ) : (
                  <WebBadgePicker selected={sectionId ?? ""} values={["", ...sections.map((section) => section.id)]} localeKey="tasks.detail.fields.section" fieldLabel={t("tasks.detail.fields.section")} render={(value) => <SoftTag label={value === "" ? t("tasks.detail.sectionNone") : (sections.find((section) => section.id === value)?.name ?? t("tasks.detail.sectionNone"))} tone="neutral" />} onPick={(value) => setSectionId(value === "" ? null : value)} />
                )}
              </WebFieldRow>
              <WebFieldRow label={t("tasks.detail.progression")} icon={<Activity size={16} color={theme.colors.text.muted} strokeWidth={1.8} />}>
                <View style={{ flex: 1, maxWidth: 220 }}><Bar ratio={progressRatio} height={7} fill={colors.violet} track={colors.mistDeep} /></View>
                <AppText tone="muted" style={{ fontSize: 11.5, fontWeight: "600" }}>{t("tasks.detail.progressValue", { percent: Math.round(progressRatio * 100) })}</AppText>
              </WebFieldRow>
              <WebFieldRow label={t("tasks.detail.fields.assignee")} icon={<UserRound size={16} color={theme.colors.text.muted} strokeWidth={1.8} />}>
                {projectMembers.length > 0 ? (
                  <WebBadgePicker selected={assigneeId ?? ""} values={["", ...projectMembers.map((member) => member.userId)]} localeKey="tasks.detail.fields.assignee" fieldLabel={t("tasks.detail.fields.assignee")} render={(value) => {
                    const name = value === "" ? t("tasks.detail.unassigned") : (projectMembers.find((member) => member.userId === value)?.displayName ?? t("tasks.detail.unassigned"));
                    const memberInitials = name.split(" ").filter(Boolean).slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join("") || "?";
                    return (
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <View style={{ width: 28, height: 28, borderRadius: 999, backgroundColor: colors.violetSoft, alignItems: "center", justifyContent: "center" }}>
                          <AppText style={{ fontSize: 11, fontWeight: "700", color: colors.violet }}>{memberInitials}</AppText>
                        </View>
                        <AppText>{name}</AppText>
                      </View>
                    );
                  }} onPick={(value) => setAssigneeId(value === "" ? null : value)} />
                ) : (
                  <>
                    <View style={{ width: 28, height: 28, borderRadius: 999, backgroundColor: colors.violetSoft, alignItems: "center", justifyContent: "center" }}>
                      <AppText style={{ fontSize: 11, fontWeight: "700", color: colors.violet }}>{initials}</AppText>
                    </View>
                    <AppText style={{ fontSize: 13 }}>{assigneeName}</AppText>
                  </>
                )}
              </WebFieldRow>
              <View style={{ gap: theme.spacing.sm, backgroundColor: theme.colors.bg.canvas, borderRadius: 14, borderWidth: theme.border.width, borderColor: theme.colors.border, padding: theme.spacing.md }}>
                <MarkdownToolbar onAction={formatDescription} />
                <TextInput ref={descriptionInput} accessibilityLabel={t("tasks.detail.fields.description")} value={description} onChangeText={setDescription} multiline selection={descriptionSelection} onSelectionChange={(e) => setDescriptionSelection(e.nativeEvent.selection)} placeholderTextColor={theme.colors.text.muted} placeholder={t("tasks.detail.fields.description")} style={{ minHeight: 90, color: theme.colors.text.primary, textAlignVertical: "top" }} />
                {description.trim().length > 0 ? <DescriptionPreview text={description} /> : null}
              </View>
              <WebFieldRow label={t("tasks.detail.fields.tags")} icon={<Tags size={16} color={theme.colors.text.muted} strokeWidth={1.8} />}>
                <View style={{ flex: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                  {tags.map((tag) => {
                    const selected = tagIds.includes(tag.id);
                    return (
                      <Pressable key={tag.id} accessibilityRole="checkbox" accessibilityState={{ checked: selected }} accessibilityLabel={`#${tag.name}`} onPress={() => setTagIds((current) => current.includes(tag.id) ? current.filter((id) => id !== tag.id) : [...current, tag.id])} style={{ opacity: selected ? 1 : 0.45 }}>
                        <SoftTag tone={selected ? "violet" : "neutral"} label={`#${tag.name}`} />
                      </Pressable>
                    );
                  })}
                  {tags.length === 0 ? <AppText tone="muted">{t("tasks.detail.fields.tags")}</AppText> : null}
                </View>
              </WebFieldRow>
              <WebFieldRow label={t("tasks.detail.newTag")} icon={<Tag size={16} color={theme.colors.text.muted} strokeWidth={1.8} />}>
                <WebInlineInput label={t("tasks.detail.newTag")} value={newTag} onChangeText={setNewTag} placeholder={t("tasks.detail.newTag")} width={160} />
                <ActionPill label={t("tasks.detail.addTag")} tone="link" onPress={() => void addTag()} disabled={ensureTags.isPending} />
              </WebFieldRow>
              <WebFieldRow label={t("tasks.detail.fields.reminders")} icon={<Bell size={16} color={theme.colors.text.muted} strokeWidth={1.8} />}>
                <View style={{ flex: 1, gap: 8 }}>
                  <AppText tone="muted" style={{ fontSize: 11.5 }}>{t("tasks.detail.fields.reminderOffsets")}</AppText>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                    {REMINDER_OFFSET_PRESETS.map((offset) => {
                      const selected = reminderOffsets.includes(offset);
                      return (
                        <Pressable key={offset} accessibilityRole="checkbox" accessibilityState={{ checked: selected }} accessibilityLabel={t(`tasks.detail.offsets.o${offset}`)} onPress={() => toggleReminderOffset(offset)} style={{ opacity: selected ? 1 : 0.45 }}>
                          <SoftTag tone={selected ? "violet" : "neutral"} label={t(`tasks.detail.offsets.o${offset}`)} />
                        </Pressable>
                      );
                    })}
                  </View>
                  {reminders.map((reminder) => (
                    <View key={reminder} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <AppText style={{ fontSize: 12 }}>{new Date(reminder).toLocaleString(locale)}</AppText>
                      <ActionPill label={t("tasks.detail.removeReminder")} tone="link" onPress={() => setReminders((current) => current.filter((item) => item !== reminder))} />
                    </View>
                  ))}
                  <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                    <WebInlineInput label={t("tasks.detail.reminderDate")} value={reminderDate} onChangeText={setReminderDate} placeholder="AAAA-MM-JJ" width={108} />
                    <WebInlineInput label={t("tasks.detail.reminderTime")} value={reminderTime} onChangeText={setReminderTime} placeholder="HH:MM" width={72} />
                    <ActionPill label={t("tasks.detail.addReminder")} tone="link" onPress={addReminder} />
                  </View>
                  <AppText tone="muted" style={{ fontSize: 11.5 }}>{reminders.length + reminderOffsets.length}/{MAX_TASK_REMINDERS}</AppText>
                </View>
              </WebFieldRow>
              <WebFieldRow label={t("tasks.detail.fields.recurrence")} icon={<Repeat size={16} color={theme.colors.text.muted} strokeWidth={1.8} />}>
                <View style={{ flex: 1, gap: 8 }}>
                  <WebBadgePicker selected={recurrencePreset} values={RECURRENCE_PRESETS} localeKey="tasks.recurrence.presets" fieldLabel={t("tasks.detail.fields.recurrence")} render={(value) => <SoftTag tone="neutral" label={t(`tasks.recurrence.presets.${value}`)} />} onPick={(value) => { setRecurrencePreset(value); setRecurrenceRule(buildRule(value, recurrenceInterval, dueDate) ?? ""); }} />
                  <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                    <AppText tone="muted" style={{ fontSize: 12 }}>{t("tasks.detail.recurrenceInterval")}</AppText>
                    <WebInlineInput label={t("tasks.detail.recurrenceInterval")} value={recurrenceInterval.toString()} onChangeText={(value) => { const interval = Number(value); const next = Number.isFinite(interval) ? Math.max(1, interval) : 1; setRecurrenceInterval(next); if (recurrencePreset !== "NONE") { setRecurrenceRule(buildRule(recurrencePreset, next, dueDate) ?? ""); } }} keyboardType="number-pad" width={56} />
                    <WebBadgePicker selected={recurrenceMode} values={["FIXED", "AFTER_COMPLETION"] as const} localeKey="tasks.recurrence.modes" fieldLabel={t("tasks.detail.fields.recurrence")} render={(value) => <SoftTag tone="neutral" label={t(`tasks.recurrence.modes.${value}`)} />} onPick={(value) => setRecurrenceMode(value)} />
                  </View>
                  <WebInlineInput label={t("tasks.detail.recurrenceRule")} value={recurrenceRule} onChangeText={setRecurrenceRule} placeholder="RRULE:FREQ=WEEKLY;BYDAY=MO" grow />
                </View>
              </WebFieldRow>
              <View style={{ gap: theme.spacing.sm }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <AppText tone="title">{t("tasks.detail.attachments.title")}</AppText>
                  {attachmentCount > 0 ? <ActionPill label={t("tasks.detail.downloadAll")} tone="link" onPress={() => void downloadAll()} accessibilityLabel={t("tasks.detail.downloadAll")} /> : null}
                </View>
                <TaskAttachments taskId={task.id} />
              </View>
              <Tabs items={[
                { key: "subtasks", label: subtasks.length > 0 ? `${t("tasks.detail.subtasks.title")} ${subtasks.length}` : t("tasks.detail.subtasks.title"), active: detailTab === "subtasks", onPress: () => setDetailTab("subtasks") },
                { key: "comments", label: t("collaboration.comments.title"), active: detailTab === "comments", onPress: () => setDetailTab("comments") },
                { key: "activity", label: t("tasks.detail.activityTab"), active: detailTab === "activity", onPress: () => setDetailTab("activity") },
              ]} />
              {detailTab === "subtasks" ? (
                <View style={{ gap: theme.spacing.sm }}>
                  {subtasksQuery.status === "pending" ? <ActivityIndicator color={theme.colors.accent} /> : null}
                  {subtasks.map((subtask) => {
                    const done = subtask.status === "DONE";
                    return (
                      <View key={subtask.id} style={{ flexDirection: "row", alignItems: "flex-start", gap: theme.spacing.sm, paddingVertical: theme.spacing.xs }}>
                        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={subtask.title} onPress={() => setTaskStatus.mutate({ task: subtask, status: done ? "TODO" : "DONE" })} style={{ width: 24, height: 24, borderRadius: 999, borderWidth: 2, borderColor: done ? colors.violet : theme.colors.border, backgroundColor: done ? colors.violet : "transparent", alignItems: "center", justifyContent: "center", marginTop: 2 }}>
                          {done ? <Check size={14} color={theme.colors.text.onAccent} strokeWidth={3} /> : null}
                        </Pressable>
                        <View style={{ flex: 1, gap: theme.spacing.xs }}>
                          <AppText style={{ fontWeight: "600", textDecorationLine: done ? "line-through" : "none", color: done ? theme.colors.text.muted : theme.colors.text.primary }}>{subtask.title}</AppText>
                          {subtask.description ? <AppText tone="muted">{subtask.description}</AppText> : null}
                          <AppText tone="muted" style={{ fontSize: 12 }}>{fmtDate(subtask.dueDate, "fr-FR")}</AppText>
                        </View>
                      </View>
                    );
                  })}
                  {subtasks.length < MAX_SUBTASKS ? (
                    <View style={fieldGridStyle}>
                      <Field label={t("tasks.detail.subtasks.add")} value={subtaskTitle} onChangeText={setSubtaskTitle} placeholder={t("tasks.detail.subtasks.add")} />
                      <Button label={t("tasks.detail.subtasks.submit")} onPress={() => void addSubtask()} pending={createTask.isPending} />
                    </View>
                  ) : null}
                  {allSubtasksDone && task.status !== "DONE" ? <Button label={t("tasks.detail.subtasks.suggestDone")} onPress={() => setTaskStatus.mutate({ task, status: "DONE" })} pending={setTaskStatus.isPending} /> : null}
                </View>
              ) : null}
              {detailTab === "comments" ? <TaskComments taskId={task.id} /> : null}
              {detailTab === "activity" ? (
                <View style={{ gap: theme.spacing.xs }}>
                  <AppText tone="muted">{t("tasks.detail.activity.created", { date: fmtDateTime(task.createdAt, locale) })}</AppText>
                  {task.updatedAt !== task.createdAt ? <AppText tone="muted">{t("tasks.detail.activity.updated", { date: fmtDateTime(task.updatedAt, locale) })}</AppText> : null}
                  {task.completedAt ? <AppText tone="muted">{t("tasks.detail.activity.completed", { date: fmtDateTime(task.completedAt, locale) })}</AppText> : null}
                </View>
              ) : null}
              {message !== null ? (
                <View accessibilityLiveRegion="polite" style={{ padding: theme.spacing.md, borderRadius: theme.radii.md, borderWidth: theme.border.width, borderColor: theme.colors.state.danger }}>
                  <AppText style={{ color: theme.colors.state.danger }}>{t(message)}</AppText>
                </View>
              ) : null}
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.sm, alignItems: "center" }}>
                <ActionPill label={t("tasks.detail.save")} tone="primary" onPress={submit} disabled={updateTask.isPending} accessibilityLabel={t("tasks.detail.save")} />
                <ActionPill label={confirmDelete ? t("tasks.detail.confirmDelete") : t("tasks.detail.delete")} tone="outline" onPress={() => { if (confirmDelete) { deleteTask.mutate(task, { onSuccess: () => close() }); } else { setConfirmDelete(true); } }} accessibilityLabel={t("tasks.detail.delete")} />
              </View>
            </ScrollView>
          </View>
    );
    if (overlay) {
      return <View style={{ width: "100%", height: "100%", alignItems: isWebWide ? "flex-end" : "stretch" }}>{panel}</View>;
    }
    return (
      <Screen style={{ padding: 0 }}>
        <View style={{ flex: 1, alignItems: isWebWide ? "flex-end" : "stretch", justifyContent: "flex-start", padding: isWebWide ? theme.spacing.lg : 0 }}>
          {panel}
        </View>
      </Screen>
    );
  }
}

const fieldGridStyle = {
  flexDirection: "row" as const,
  flexWrap: "wrap" as const,
  alignItems: "flex-end" as const,
  gap: 12,
};

function MarkdownToolbar({ onAction }: { readonly onAction: (action: MarkdownAction) => void }) {
  const theme = useFocusTheme();
  const { t } = useTranslation();

  const actions: readonly { readonly action: MarkdownAction; readonly glyph: string }[] = [
    { action: "bold", glyph: "B" },
    { action: "italic", glyph: "I" },
    { action: "bullet", glyph: "•" },
    { action: "checkbox", glyph: "☐" },
    { action: "link", glyph: "↗" },
  ];

  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.xs }}>
      {actions.map(({ action, glyph }) => (
        <Pressable
          key={action}
          accessibilityRole="button"
          accessibilityLabel={t(`tasks.detail.markdown.${action}`)}
          onPress={() => onAction(action)}
          style={{
            minHeight: 44,
            minWidth: 44,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: theme.radii.md,
            borderWidth: theme.border.width,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.bg.surface,
          }}
        >
          <AppText>{glyph}</AppText>
        </Pressable>
      ))}
    </View>
  );
}

function Field({
  label,
  value,
  onChangeText,
  multiline,
  hint,
  placeholder,
  keyboardType,
}: {
  readonly label: string;
  readonly value: string;
  readonly onChangeText: (value: string) => void;
  readonly multiline?: boolean;
  readonly hint?: string;
  readonly placeholder?: string;
  readonly keyboardType?: "default" | "number-pad";
}) {
  const theme = useFocusTheme();

  return (
    <View style={{ flex: 1, minWidth: 150, gap: theme.spacing.xs }}>
      <AppText tone="muted">{label}</AppText>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        multiline={multiline === true}
        placeholder={placeholder}
        keyboardType={keyboardType ?? "default"}
        placeholderTextColor={theme.colors.text.muted}
        style={{
          minHeight: multiline === true ? 100 : 48,
          paddingHorizontal: theme.spacing.md,
          paddingVertical: multiline === true ? theme.spacing.sm : 0,
          borderRadius: theme.radii.md,
          borderWidth: theme.border.width,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.bg.surfaceAlt,
          color: theme.colors.text.primary,
          textAlignVertical: multiline === true ? "top" : "center",
        }}
      />
      {hint === undefined ? null : <AppText tone="muted">{hint}</AppText>}
    </View>
  );
}

function Button({
  label,
  onPress,
  pending,
}: {
  readonly label: string;
  readonly onPress: () => void;
  readonly pending?: boolean;
}) {
  const theme = useFocusTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: pending === true, busy: pending === true }}
      disabled={pending === true}
      onPress={onPress}
      style={{
        minHeight: 46,
        paddingHorizontal: theme.spacing.lg,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: theme.radii.md,
        backgroundColor: theme.colors.accent,
        opacity: pending === true ? 0.6 : 1,
      }}
    >
      {pending === true ? (
        <ActivityIndicator color={theme.colors.text.onAccent} />
      ) : (
        <AppText style={{ color: theme.colors.text.onAccent }}>{label}</AppText>
      )}
    </Pressable>
  );
}

function DescriptionPreview({ text }: { readonly text: string }) {
  const theme = useFocusTheme();

  return (
    <View
      style={{
        gap: theme.spacing.xs,
        padding: theme.spacing.md,
        borderRadius: theme.radii.md,
        backgroundColor: theme.colors.bg.surface,
        borderWidth: theme.border.width,
        borderColor: theme.colors.border,
      }}
    >
      <AppText tone="muted">Aperçu</AppText>
      {text.split("\n").map((line, index) => {
        const checkbox = /^- \[( |x)\] (.*)$/i.exec(line);
        const bullet = /^- (.*)$/.exec(line);
        const content = checkbox?.[2] ?? bullet?.[1] ?? line;

        return (
          <AppText key={`${index}-${line}`} tone={line.length === 0 ? "muted" : "body"}>
            {checkbox === null
              ? bullet === null
                ? null
                : "• "
              : `${checkbox[1] === "x" ? "☑" : "☐"} `}
            <InlineMarkdown text={content} />
          </AppText>
        );
      })}
    </View>
  );
}

function InlineMarkdown({ text }: { readonly text: string }) {
  const theme = useFocusTheme();
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g);

  return (
    <>
      {parts.map((part, index) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          return (
            <Text key={`${index}-${part}`} style={{ fontWeight: "700" }}>
              {part.slice(2, -2)}
            </Text>
          );
        }

        if (part.startsWith("*") && part.endsWith("*")) {
          return (
            <Text key={`${index}-${part}`} style={{ fontStyle: "italic" }}>
              {part.slice(1, -1)}
            </Text>
          );
        }

        const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
        if (link !== null) {
          return (
            <Text
              key={`${index}-${part}`}
              style={{ color: theme.colors.text.link, textDecorationLine: "underline" }}
            >
              {link[1]}
            </Text>
          );
        }

        return <Text key={`${index}-${part}`}>{part}</Text>;
      })}
    </>
  );
}