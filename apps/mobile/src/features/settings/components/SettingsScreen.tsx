import type { ThemePreference, TimeFormat, WeekStart } from "@focus/contracts";
import { AppText, Card, Screen, useFocusTheme } from "@focus/ui";
import { Pencil } from "lucide-react-native";
import { ActionPill, PageHeader, Panel } from "../../../components/web/web-kit";
import { useIsMobileLayout } from "../../../components/layout/use-mobile-layout";
import { useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import { NotificationsSection } from "../../notifications";
import { DesktopSettings } from "./DesktopSettings";
import { ImportSection } from "./ImportSection";
import { MfaSection } from "./MfaSection";
import { ConflictSection, OfflineDataSection } from "../../offline";
import { useDeleteAccount, useSession } from "../../auth/api/use-auth";
import { appErrorMessageKey } from "../../../data/http/app-error";
import { resolveApiUrl } from "../../../data/auth/auth-instance";
import {
  useChangePassword,
  useConnections,
  useExportJob,
  useRequestExport,
  useRevokeAllSessions,
  useRevokeSession,
  useSessions,
  useUpdateProfile,
} from "../api/use-settings";

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter((part) => part.length > 0)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function fieldStyle(theme: ReturnType<typeof useFocusTheme>) {
  return {
    minHeight: 48,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radii.md,
    borderWidth: theme.border.width,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.bg.surfaceAlt,
    color: theme.colors.text.primary,
    fontFamily: theme.fontFamilies.text,
    fontSize: theme.typography.md.size,
  } as const;
}

type ChoiceProps<T extends string> = {
  readonly label: string;
  readonly value: T;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  readonly onChange: (value: T) => void;
};

function Choice<T extends string>({ label, value, options, onChange }: ChoiceProps<T>) {
  const theme = useFocusTheme();
  return (
    <View style={{ gap: theme.spacing.xs }}>
      <AppText tone="muted">{label}</AppText>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.xs }}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={`${label}: ${option.label}`}
              onPress={() => {
                onChange(option.value);
              }}
              style={{
                minHeight: 44,
                paddingHorizontal: theme.spacing.lg,
                justifyContent: "center",
                borderRadius: theme.radii.pill,
                borderWidth: theme.border.width,
                borderColor: selected ? theme.colors.accent : "transparent",
                backgroundColor: selected ? theme.colors.accent : theme.colors.bg.surfaceAlt,
              }}
            >
              <AppText
                style={
                  selected ? { color: theme.colors.text.onAccent, fontWeight: "700" } : undefined
                }
              >
                {option.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function SettingsScreen() {
  const theme = useFocusTheme();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const isWeb = !useIsMobileLayout();
  const { user } = useSession();
  const update = useUpdateProfile();
  const changePassword = useChangePassword();
  const sessions = useSessions();
  const connections = useConnections();
  const revokeSession = useRevokeSession();
  const revokeAll = useRevokeAllSessions();
  const requestExport = useRequestExport();
  const deleteAccount = useDeleteAccount();

  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl ?? "");
  const [timezone, setTimezone] = useState(user?.timezone ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [deletionPassword, setDeletionPassword] = useState("");
  const [deletionConfirmation, setDeletionConfirmation] = useState("");
  const [exportJobId, setExportJobId] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [editingRow, setEditingRow] = useState<string | null>(null);
  const exportJob = useExportJob(exportJobId);

  if (user === null) {
    return (
      <Screen>
        <AppText tone="muted">{t("settings.signedOut")}</AppText>
      </Screen>
    );
  }

  // RF-05 : un compte Google n'a pas de mot de passe, le champ disparaît et la
  // phrase DELETE reste la seule confirmation.
  const requiresPassword = user.hasPassword;
  const canDeleteAccount =
    deletionConfirmation === "DELETE" && (!requiresPassword || deletionPassword.length > 0);

  function formatDate(iso: string): string {
    return new Intl.DateTimeFormat(i18n.language, {
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(iso));
  }

  function saveProfile(): void {
    update.mutate({
      displayName: displayName.trim(),
      timezone,
      avatarUrl: avatarUrl.trim().length === 0 ? null : avatarUrl.trim(),
    });
  }

  function savePreference(
    input:
      | { theme: ThemePreference }
      | { locale: "fr" | "en" }
      | { weekStartsOn: WeekStart }
      | { timeFormat: TimeFormat }
      | { quickAddParsingEnabled: boolean }
      | { telemetryEnabled: boolean },
  ): void {
    update.mutate(input);
  }

  async function exportData(): Promise<void> {
    setExportError(null);
    try {
      const job = await requestExport.mutateAsync();
      setExportJobId(job.id);
    } catch {
      setExportError(t("settings.danger.exportError"));
    }
  }

  async function downloadExport(path: string, format: "json" | "csv"): Promise<void> {
    // Même lien signé pour les deux formats : le serveur projette le payload
    // déjà préparé, aucun second export n'est lancé.
    const target = new URL(resolveApiUrl(path));
    if (format === "csv") {
      target.searchParams.set("format", "csv");
    }
    if (Platform.OS === "web") {
      window.location.assign(target.toString());
      return;
    }
    await Linking.openURL(target.toString());
  }

  return (
    <Screen style={{ padding: 0 }}>
      {/* <ConnectionBanner /> */}
      <ScrollView
        contentContainerStyle={
          isWeb
            ? {
                padding: 28,
                gap: 18,
                width: "100%",
                maxWidth: 1100,
                alignSelf: "center",
              }
            : { padding: theme.spacing.xl, gap: theme.spacing.lg }
        }
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.md }}>
          <View
            accessibilityLabel={t("settings.avatarLabel", { name: user.displayName })}
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: theme.colors.accent,
            }}
          >
            <AppText style={{ color: theme.colors.text.onAccent, fontWeight: "600" }}>
              {initialsOf(user.displayName)}
            </AppText>
          </View>
          <View style={{ flex: 1 }}>
            <PageHeader title={isWeb ? t("settings.title") : t("views.nav.settings")} subtitle={isWeb ? t("settings.subtitle") : t("settings.mobileSubtitle")} />
            <AppText tone="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
              {user.email}
            </AppText>
          </View>
        </View>

        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-start",
            gap: 18,
            flexWrap: "wrap",
          }}
        >
          {isWeb ? (
            <Panel style={{ width: 250, gap: 4, padding: 16 }}>
              {[
                "settings.profile.title",
                "settings.preferences.title",
                "settings.notifications",
                "settings.navSecurity",
                "settings.workspaceSection",
                "settings.dataSection",
              ].map((key, index) => (
                <View
                  key={key}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: 10,
                    backgroundColor: index === 0 ? theme.colors.bg.surfaceAlt : "transparent",
                  }}
                >
                  <AppText
                    style={{
                      fontSize: 13,
                      fontWeight: index === 0 ? "600" : "500",
                      color: index === 0 ? theme.colors.text.link : theme.colors.text.primary,
                    }}
                  >
                    {t(key)}
                  </AppText>
                </View>
              ))}
            </Panel>
          ) : null}

          <View style={{ flex: 1, minWidth: 300, gap: theme.spacing.lg }}>

        <Section title={t("settings.profile.title")}>
          {isWeb ? (
            <>
              <AppText tone="muted" style={{ fontSize: 12.5 }}>
                {t("settings.profile.description")}
              </AppText>
              <SettingRow
                label={t("settings.fields.displayName")}
                value={displayName}
                actionLabel={t("settings.edit")}
                onAction={() => setEditingRow(editingRow === "profile" ? null : "profile")}
              >
                {editingRow === "profile" ? (
                  <>
                    <TextInput
                      accessibilityLabel={t("settings.fields.displayName")}
                      value={displayName}
                      onChangeText={setDisplayName}
                      style={fieldStyle(theme)}
                    />
                    <TextInput
                      accessibilityLabel={t("settings.fields.avatarUrl")}
                      autoCapitalize="none"
                      autoCorrect={false}
                      value={avatarUrl}
                      onChangeText={setAvatarUrl}
                      placeholder={t("settings.fields.avatarPlaceholder")}
                      placeholderTextColor={theme.colors.text.muted}
                      style={fieldStyle(theme)}
                    />
                    <View style={{ alignSelf: "flex-start" }}>
                      <Action
                        label={t("settings.profile.save")}
                        pending={update.isPending}
                        onPress={saveProfile}
                      />
                    </View>
                  </>
                ) : null}
              </SettingRow>
              <SettingRow label={t("settings.fields.email")} value={user.email} />
              <SettingRow
                label={t("settings.fields.timezone")}
                value={timezone.length > 0 ? timezone : "Europe/Paris"}
                actionLabel={t("settings.edit")}
                onAction={() => setEditingRow(editingRow === "timezone" ? null : "timezone")}
              >
                {editingRow === "timezone" ? (
                  <>
                    <TextInput
                      accessibilityLabel={t("settings.fields.timezone")}
                      autoCapitalize="none"
                      autoCorrect={false}
                      value={timezone}
                      onChangeText={setTimezone}
                      placeholder="Europe/Paris"
                      placeholderTextColor={theme.colors.text.muted}
                      style={fieldStyle(theme)}
                    />
                    <View style={{ alignSelf: "flex-start" }}>
                      <Action
                        label={t("settings.profile.save")}
                        pending={update.isPending}
                        onPress={saveProfile}
                      />
                    </View>
                  </>
                ) : null}
              </SettingRow>
              {update.isError ? (
                <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
                  {t(appErrorMessageKey(update.error))}
                </AppText>
              ) : null}
              {update.isSuccess ? (
                <AppText tone="muted">{t("settings.profile.saved")}</AppText>
              ) : null}
            </>
          ) : (
            <>
          <AppText tone="muted">{t("settings.fields.displayName")}</AppText>
          <TextInput
            accessibilityLabel={t("settings.fields.displayName")}
            value={displayName}
            onChangeText={setDisplayName}
            style={fieldStyle(theme)}
          />
          <AppText tone="muted">{t("settings.fields.avatarUrl")}</AppText>
          <TextInput
            accessibilityLabel={t("settings.fields.avatarUrl")}
            autoCapitalize="none"
            autoCorrect={false}
            value={avatarUrl}
            onChangeText={setAvatarUrl}
            placeholder={t("settings.fields.avatarPlaceholder")}
            placeholderTextColor={theme.colors.text.muted}
            style={fieldStyle(theme)}
          />
          <AppText tone="muted">{t("settings.fields.timezone")}</AppText>
          <TextInput
            accessibilityLabel={t("settings.fields.timezone")}
            autoCapitalize="none"
            autoCorrect={false}
            value={timezone}
            onChangeText={setTimezone}
            placeholder="Europe/Paris"
            placeholderTextColor={theme.colors.text.muted}
            style={fieldStyle(theme)}
          />
          <Action
            label={t("settings.profile.save")}
            pending={update.isPending}
            onPress={saveProfile}
          />
          {update.isError ? (
            <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
              {t(appErrorMessageKey(update.error))}
            </AppText>
          ) : null}
          {update.isSuccess ? <AppText tone="muted">{t("settings.profile.saved")}</AppText> : null}
        
            </>
          )}
        </Section>

        <Section title={t("settings.preferences.title")}>
          {isWeb ? (
            <>
              <SettingRow
                label={t("settings.fields.language")}
                value={t(`settings.languages.${user.locale}`)}
                actionLabel={t("settings.edit")}
                onAction={() => setEditingRow(editingRow === "language" ? null : "language")}
              >
                {editingRow === "language" ? (
                  <Choice
                    label={t("settings.fields.language")}
                    value={user.locale}
                    options={[
                      { value: "fr" as const, label: t("settings.languages.fr") },
                      { value: "en" as const, label: t("settings.languages.en") },
                    ]}
                    onChange={(locale) => {
                      savePreference({ locale });
                      setEditingRow(null);
                    }}
                  />
                ) : null}
              </SettingRow>
              <SettingRow
                label={t("settings.fields.appearance")}
                value={t(`settings.themes.${user.theme}`)}
                actionLabel={t("settings.edit")}
                onAction={() => setEditingRow(editingRow === "theme" ? null : "theme")}
              >
                {editingRow === "theme" ? (
                  <Choice
                    label={t("settings.fields.appearance")}
                    value={user.theme}
                    options={[
                      { value: "SYSTEM" as const, label: t("settings.themes.SYSTEM") },
                      { value: "LIGHT" as const, label: t("settings.themes.LIGHT") },
                      { value: "DARK" as const, label: t("settings.themes.DARK") },
                    ]}
                    onChange={(nextTheme) => {
                      savePreference({ theme: nextTheme });
                      setEditingRow(null);
                    }}
                  />
                ) : null}
              </SettingRow>
              <SettingRow
                label={t("settings.fields.weekStart")}
                value={t(`settings.weekStarts.${user.weekStartsOn}`)}
                actionLabel={t("settings.edit")}
                onAction={() => setEditingRow(editingRow === "weekStart" ? null : "weekStart")}
              >
                {editingRow === "weekStart" ? (
                  <Choice
                    label={t("settings.fields.weekStart")}
                    value={user.weekStartsOn}
                    options={[
                      { value: "MONDAY" as const, label: t("settings.weekStarts.MONDAY") },
                      { value: "SUNDAY" as const, label: t("settings.weekStarts.SUNDAY") },
                    ]}
                    onChange={(weekStartsOn) => {
                      savePreference({ weekStartsOn });
                      setEditingRow(null);
                    }}
                  />
                ) : null}
              </SettingRow>
              <Choice
                label={t("settings.fields.quickAddParsing")}
                value={user.quickAddParsingEnabled ? "ON" : "OFF"}
                options={[
                  { value: "ON" as const, label: t("settings.toggle.on") },
                  { value: "OFF" as const, label: t("settings.toggle.off") },
                ]}
                onChange={(value) => {
                  savePreference({ quickAddParsingEnabled: value === "ON" });
                }}
              />
              <Choice
                label={t("settings.fields.timeFormat")}
                value={user.timeFormat}
                options={[
                  { value: "H24" as const, label: t("settings.timeFormats.H24") },
                  { value: "H12" as const, label: t("settings.timeFormats.H12") },
                ]}
                onChange={(timeFormat) => {
                  savePreference({ timeFormat });
                }}
              />
              <Choice
                label={t("settings.fields.telemetry")}
                value={user.telemetryEnabled ? "ON" : "OFF"}
                options={[
                  { value: "ON" as const, label: t("settings.toggle.on") },
                  { value: "OFF" as const, label: t("settings.toggle.off") },
                ]}
                onChange={(value) => {
                  savePreference({ telemetryEnabled: value === "ON" });
                }}
              />
              <AppText tone="muted">{t("settings.telemetryHint")}</AppText>
            </>
          ) : (
            <>
          <Choice
            label={t("settings.fields.quickAddParsing")}
            value={user.quickAddParsingEnabled ? "ON" : "OFF"}
            options={[
              { value: "ON" as const, label: t("settings.toggle.on") },
              { value: "OFF" as const, label: t("settings.toggle.off") },
            ]}
            onChange={(value) => {
              savePreference({ quickAddParsingEnabled: value === "ON" });
            }}
          />
          <Choice
            label={t("settings.fields.language")}
            value={user.locale}
            options={[
              { value: "fr" as const, label: t("settings.languages.fr") },
              { value: "en" as const, label: t("settings.languages.en") },
            ]}
            onChange={(locale) => {
              savePreference({ locale });
            }}
          />
          <Choice
            label={t("settings.fields.weekStart")}
            value={user.weekStartsOn}
            options={[
              { value: "MONDAY" as const, label: t("settings.weekStarts.MONDAY") },
              { value: "SUNDAY" as const, label: t("settings.weekStarts.SUNDAY") },
            ]}
            onChange={(weekStartsOn) => {
              savePreference({ weekStartsOn });
            }}
          />
          <Choice
            label={t("settings.fields.timeFormat")}
            value={user.timeFormat}
            options={[
              { value: "H24" as const, label: t("settings.timeFormats.H24") },
              { value: "H12" as const, label: t("settings.timeFormats.H12") },
            ]}
            onChange={(timeFormat) => {
              savePreference({ timeFormat });
            }}
          />
          <Choice
            label={t("settings.fields.telemetry")}
            value={user.telemetryEnabled ? "ON" : "OFF"}
            options={[
              { value: "ON" as const, label: t("settings.toggle.on") },
              { value: "OFF" as const, label: t("settings.toggle.off") },
            ]}
            onChange={(value) => {
              savePreference({ telemetryEnabled: value === "ON" });
            }}
          />
          <AppText tone="muted">{t("settings.telemetryHint")}</AppText>
          <Choice
            label={t("settings.fields.theme")}
            value={user.theme}
            options={[
              { value: "SYSTEM" as const, label: t("settings.themes.SYSTEM") },
              { value: "LIGHT" as const, label: t("settings.themes.LIGHT") },
              { value: "DARK" as const, label: t("settings.themes.DARK") },
            ]}
            onChange={(nextTheme) => {
              savePreference({ theme: nextTheme });
            }}
          />
        
            </>
          )}
        </Section>

        <Section title={t("settings.security.title")}>
          <AppText tone="muted">
            {t(
              requiresPassword
                ? "settings.security.passwordHint"
                : "settings.security.setPasswordHint",
            )}
          </AppText>
          {requiresPassword ? (
            <TextInput
              accessibilityLabel={t("settings.fields.currentPassword")}
              secureTextEntry
              value={currentPassword}
              onChangeText={setCurrentPassword}
              style={fieldStyle(theme)}
            />
          ) : null}
          <TextInput
            accessibilityLabel={t("settings.fields.newPassword")}
            secureTextEntry
            value={newPassword}
            onChangeText={setNewPassword}
            style={fieldStyle(theme)}
          />
          <Action
            label={t("settings.security.changePassword")}
            pending={changePassword.isPending}
            onPress={() => {
              changePassword.mutate(
                {
                  ...(requiresPassword ? { currentPassword } : {}),
                  newPassword,
                },
                {
                  onSuccess: () => {
                    setCurrentPassword("");
                    setNewPassword("");
                  },
                },
              );
            }}
          />
          {changePassword.isError ? (
            <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
              {t(appErrorMessageKey(changePassword.error))}
            </AppText>
          ) : null}
          {changePassword.isSuccess ? (
            <AppText tone="muted">{t("settings.security.passwordChanged")}</AppText>
          ) : null}
        </Section>

        <Section title={t("collaboration.workspaces.title")}>
          <Action
            label={t("collaboration.accept.title")}
            pending={false}
            onPress={() => {
              router.push("/join");
            }}
          />
        </Section>

        <Section title={t("settings.import.title")}>
          <ImportSection />
        </Section>

        <Section title={t("settings.mfa.title")}>
          <MfaSection />
        </Section>

        <Section title={t("settings.sessions.title")}>
          {sessions.status === "pending" ? <ActivityIndicator color={theme.colors.accent} /> : null}
          {sessions.status === "error" ? (
            <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
              {t(appErrorMessageKey(sessions.error))}
            </AppText>
          ) : null}
          {sessions.status === "success" && sessions.data.items.length === 0 ? (
            <AppText tone="muted">{t("settings.sessions.empty")}</AppText>
          ) : null}
          {sessions.status === "success"
            ? sessions.data.items.map((session) => (
                <View
                  key={session.id}
                  style={{
                    gap: theme.spacing.xs,
                    paddingVertical: theme.spacing.sm,
                    borderBottomWidth: theme.border.width,
                    borderBottomColor: theme.colors.border,
                  }}
                >
                  <AppText>
                    {session.deviceName ?? session.platform ?? t("settings.sessions.unknownDevice")}
                    {session.current ? ` · ${t("settings.sessions.current")}` : ""}
                  </AppText>
                  <AppText tone="muted">
                    {t("settings.sessions.lastUsed", { date: formatDate(session.lastUsedAt) })}
                  </AppText>
                  <Action
                    label={t("settings.sessions.revoke")}
                    pending={revokeSession.isPending}
                    onPress={() => {
                      revokeSession.mutate(session.id);
                    }}
                  />
                </View>
              ))
            : null}
          <Action
            label={t("settings.sessions.revokeAll")}
            pending={revokeAll.isPending}
            onPress={() => {
              revokeAll.mutate(undefined, {
                onSettled: () => {
                  router.replace("/login");
                },
              });
            }}
          />

          <AppText tone="title">{t("settings.connections.title")}</AppText>
          {connections.status === "success"
            ? connections.data.items.slice(0, 5).map((connection) => (
                <AppText key={connection.id} tone="muted">
                  {connection.platform ?? t("settings.sessions.unknownDevice")} ·{" "}
                  {formatDate(connection.lastUsedAt)} ·{" "}
                  {connection.active
                    ? t("settings.connections.active")
                    : t("settings.connections.revoked")}
                </AppText>
              ))
            : null}
        </Section>

        <DesktopSettings />

        <Card>
          <NotificationsSection />
        </Card>

        <Card>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("notifications.center.open")}
            onPress={() => router.push("/notifications")}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <AppText>{t("notifications.center.open")}</AppText>
          </Pressable>
        </Card>

        <Card>
          <ConflictSection />
        </Card>

        <Card>
          <OfflineDataSection />
        </Card>

        {/* La barre d'onglets n'a que cinq entrées : le Pomodoro, le suivi du
            temps et les statistiques restent joignables depuis les réglages. */}
        <Section title={t("settings.focus.title")}>
          <Action
            label={t("settings.focus.pomodoro")}
            pending={false}
            onPress={() => {
              router.push("/focus");
            }}
          />
          <Action
            label={t("settings.focus.time")}
            pending={false}
            onPress={() => {
              router.push("/time");
            }}
          />
          <Action
            label={t("settings.focus.stats")}
            pending={false}
            onPress={() => {
              router.push("/stats");
            }}
          />
          <Action
            label={t("settings.focus.habits")}
            pending={false}
            onPress={() => {
              router.push("/habits");
            }}
          />
          <Action
            label={t("settings.focus.weekly")}
            pending={false}
            onPress={() => {
              router.push("/weekly");
            }}
          />
        </Section>

        {/* La barre d'onglets n'a que cinq entrées : les vues À venir,
            Calendrier, Kanban et Eisenhower restent joignables depuis ici. */}
        <Section title={t("settings.views.title")}>
          <Action
            label={t("views.nav.upcoming")}
            pending={false}
            onPress={() => {
              router.push("/views/upcoming");
            }}
          />
          <Action
            label={t("views.nav.calendar")}
            pending={false}
            onPress={() => {
              router.push("/views/calendar");
            }}
          />
          <Action
            label={t("views.nav.kanban")}
            pending={false}
            onPress={() => {
              router.push("/views/kanban");
            }}
          />
          <Action
            label={t("views.nav.eisenhower")}
            pending={false}
            onPress={() => {
              router.push("/views/eisenhower");
            }}
          />
        </Section>

        {/* La barre d'onglets n'a que cinq entrées : la Corbeille reste donc
            joignable depuis les réglages, sur mobile comme sur le web. */}
        <Section title={t("trash.title")}>
          <Action
            label={t("settings.trash.open")}
            pending={false}
            onPress={() => {
              router.push("/trash");
            }}
          />
        </Section>

        <Section title={t("settings.danger.title")}>
          <Action
            label={t("settings.danger.export")}
            pending={requestExport.isPending}
            onPress={() => {
              void exportData();
            }}
          />
          {exportJob.data?.status === "PENDING" || exportJob.data?.status === "PROCESSING" ? (
            <AppText tone="muted">{t("settings.danger.exportPreparing")}</AppText>
          ) : null}
          {exportJob.data?.status === "READY" && exportJob.data.downloadUrl !== null ? (
            <>
              <Action
                label={t("settings.danger.downloadExport")}
                pending={false}
                onPress={() => {
                  void downloadExport(exportJob.data?.downloadUrl ?? "", "json");
                }}
              />
              <Action
                label={t("settings.danger.downloadExportCsv")}
                pending={false}
                onPress={() => {
                  void downloadExport(exportJob.data?.downloadUrl ?? "", "csv");
                }}
              />
            </>
          ) : null}
          {exportJob.data?.status === "EXPIRED" ? (
            <AppText tone="muted">{t("settings.danger.exportExpired")}</AppText>
          ) : null}
          {exportJob.data?.status === "FAILED" ? (
            <AppText tone="muted">{t("settings.danger.exportFailed")}</AppText>
          ) : null}
          {exportError === null ? null : <AppText tone="muted">{exportError}</AppText>}

          <AppText tone="muted">{t("settings.danger.deleteHint")}</AppText>
          {requiresPassword ? (
            <TextInput
              accessibilityLabel={t("settings.fields.deletionPassword")}
              secureTextEntry
              value={deletionPassword}
              onChangeText={setDeletionPassword}
              style={fieldStyle(theme)}
            />
          ) : null}
          <TextInput
            accessibilityLabel={t("settings.fields.deletionConfirmation")}
            autoCapitalize="characters"
            value={deletionConfirmation}
            onChangeText={setDeletionConfirmation}
            placeholder="DELETE"
            placeholderTextColor={theme.colors.text.muted}
            style={fieldStyle(theme)}
          />
          <Action
            label={t("settings.danger.delete")}
            danger
            pending={deleteAccount.isPending}
            disabled={!canDeleteAccount}
            onPress={() => {
              // Double garde : l'état désactivé ne doit pas dépendre du seul
              // rendu de la plateforme (web, lecteur d'écran).
              if (!canDeleteAccount) {
                return;
              }
              deleteAccount.mutate(requiresPassword ? deletionPassword : undefined, {
                onSuccess: () => {
                  router.replace("/login");
                },
              });
            }}
          />
          {deleteAccount.isError ? (
            <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
              {t(appErrorMessageKey(deleteAccount.error))}
            </AppText>
          ) : null}
        </Section>
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}

type SettingRowProps = {
  readonly label: string;
  readonly value: string;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly children?: ReactNode;
};

function SettingRow({ label, value, actionLabel, onAction, children }: SettingRowProps) {
  const theme = useFocusTheme();
  return (
    <View
      style={{
        gap: 10,
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderRadius: 14,
        backgroundColor: theme.colors.bg.canvas,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <AppText style={{ fontSize: 13.5, fontWeight: "600" }}>{label}</AppText>
          <AppText tone="muted" style={{ fontSize: 12 }} numberOfLines={1}>
            {value}
          </AppText>
        </View>
        {actionLabel === undefined || onAction === undefined ? null : (
          <ActionPill
            tone="link"
            label=""
            icon={Pencil}
            iconOnly
            accessibilityLabel={actionLabel}
            onPress={onAction}
          />
        )}
      </View>
      {children}
    </View>
  );
}

type SectionProps = {
  readonly title: string;
  readonly children: ReactNode;
};

function Section({ title, children }: SectionProps) {
  const theme = useFocusTheme();
  if (!useIsMobileLayout()) {
    return (
      <Panel style={{ gap: 14 }}>
        <AppText style={{ fontSize: 16, fontWeight: "700" }}>{title}</AppText>
        <View style={{ gap: theme.spacing.sm }}>{children}</View>
      </Panel>
    );
  }
  return (
    <Panel style={{ gap: theme.spacing.md }}>
      <AppText style={{ fontSize: 15.5, fontWeight: "700" }}>{title}</AppText>
      <View style={{ gap: theme.spacing.sm }}>{children}</View>
    </Panel>
  );
}

type ActionProps = {
  readonly label: string;
  readonly onPress: () => void;
  readonly pending: boolean;
  readonly disabled?: boolean;
  readonly danger?: boolean;
};

function Action({ label, onPress, pending, disabled, danger }: ActionProps) {
  const theme = useFocusTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: pending || disabled === true }}
      disabled={pending || disabled === true}
      onPress={onPress}
      style={{
        minHeight: 48,
        paddingHorizontal: theme.spacing.lg,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: theme.radii.pill,
        borderWidth: theme.border.width,
        borderColor: danger === true ? theme.colors.state.danger : "transparent",
        backgroundColor: danger === true ? theme.colors.bg.surface : theme.colors.bg.surfaceAlt,
        opacity: pending || disabled === true ? 0.6 : 1,
      }}
    >
      {pending ? (
        <ActivityIndicator
          color={danger === true ? theme.colors.state.danger : theme.colors.accent}
        />
      ) : (
        <AppText style={danger === true ? { color: theme.colors.state.danger } : undefined}>
          {label}
        </AppText>
      )}
    </Pressable>
  );
}
