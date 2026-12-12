import type { AssignableWorkspaceRole, WorkspaceMember } from "@focus/contracts";
import { AppText, Screen, useFocusTheme } from "@focus/ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from "react-native";
import { appErrorMessageKey } from "../../../data/http/app-error";
import {
  useAcceptInvitation,
  useInvitations,
  useInviteMember,
  useMembers,
  useRevokeInvitation,
  useSwitchWorkspace,
  useWorkspaces,
} from "../api/use-collaboration";

const INVITABLE_ROLES: readonly AssignableWorkspaceRole[] = ["MEMBER", "VIEWER", "ADMIN"];
const MANAGERS: readonly WorkspaceMember["role"][] = ["OWNER", "ADMIN"];

function Centered({ children }: { readonly children: React.ReactNode }) {
  const theme = useFocusTheme();
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: theme.spacing.sm,
        padding: theme.spacing.xl,
      }}
    >
      {children}
    </View>
  );
}

function Action({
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
        minHeight: 44,
        paddingHorizontal: theme.spacing.md,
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

function Card({ title, children }: { readonly title: string; readonly children: React.ReactNode }) {
  const theme = useFocusTheme();
  return (
    <View
      style={{
        gap: theme.spacing.sm,
        padding: theme.spacing.lg,
        borderRadius: theme.radii.lg,
        borderWidth: theme.border.width,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.bg.surface,
      }}
    >
      <AppText tone="title">{title}</AppText>
      {children}
    </View>
  );
}

// RF-80 : écran Membres. Les quatre états sont explicites à chaque bloc :
// chargement, erreur, vide, contenu.
export function MembersScreen() {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const workspaces = useWorkspaces();
  const current = workspaces.data?.find((item) => item.isCurrent);
  const canManage = current !== undefined && MANAGERS.includes(current.role);

  const members = useMembers(current?.id);
  const invitations = useInvitations(current?.id, canManage);
  const invite = useInviteMember(current?.id);
  const revoke = useRevokeInvitation(current?.id);
  const accept = useAcceptInvitation();
  const switchSpace = useSwitchWorkspace();

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AssignableWorkspaceRole>("MEMBER");
  const [token, setToken] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  if (workspaces.status === "pending") {
    return (
      <Screen>
        <Centered>
          <ActivityIndicator color={theme.colors.accent} />
          <AppText tone="muted">{t("collaboration.members.loading")}</AppText>
        </Centered>
      </Screen>
    );
  }

  if (workspaces.status === "error") {
    return (
      <Screen>
        <Centered>
          <AppText tone="title">{t("collaboration.members.error")}</AppText>
          <AppText tone="muted">{t(appErrorMessageKey(workspaces.error))}</AppText>
          <Action
            label={t("collaboration.members.retry")}
            onPress={() => void workspaces.refetch()}
          />
        </Centered>
      </Screen>
    );
  }

  if (current === undefined) {
    return (
      <Screen>
        <Centered>
          <AppText tone="title">{t("collaboration.members.title")}</AppText>
          <AppText tone="muted">{t("collaboration.members.empty")}</AppText>
        </Centered>
      </Screen>
    );
  }

  function submitInvite(): void {
    const trimmed = email.trim();
    if (trimmed.length === 0) return;
    setNotice(null);
    invite.mutate(
      { email: trimmed, role },
      {
        onSuccess: () => {
          setEmail("");
          setNotice(t("collaboration.invite.sent"));
        },
      },
    );
  }

  function submitToken(): void {
    const trimmed = token.trim();
    if (trimmed.length === 0) return;
    setNotice(null);
    accept.mutate(trimmed, {
      onSuccess: () => {
        setToken("");
        setNotice(t("collaboration.accept.success"));
      },
    });
  }

  return (
    <Screen>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          gap: theme.spacing.md,
          padding: theme.spacing.md,
          maxWidth: 960,
          width: "100%",
          alignSelf: "center",
        }}
      >
        <View style={{ gap: theme.spacing.xs }}>
          <AppText tone="display">{t("collaboration.members.title")}</AppText>
          <AppText tone="muted">{current.name}</AppText>
        </View>

        {notice === null ? null : (
          <AppText accessibilityLiveRegion="polite">{notice}</AppText>
        )}

        <Card title={t("collaboration.workspaces.title")}>
          <AppText tone="muted">{t("collaboration.workspaces.hint")}</AppText>
          {workspaces.data.map((item) => (
            <View
              key={item.id}
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: theme.spacing.sm,
                paddingVertical: theme.spacing.xs,
              }}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <AppText>{item.name}</AppText>
                <AppText tone="muted">{t(`collaboration.roles.${item.role}`)}</AppText>
              </View>
              {item.isCurrent ? (
                <AppText tone="muted">{t("collaboration.workspaces.current")}</AppText>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${t("collaboration.workspaces.switch")}: ${item.name}`}
                  disabled={switchSpace.isPending}
                  onPress={() => switchSpace.mutate(item.id)}
                  style={{ minHeight: 44, justifyContent: "center" }}
                >
                  <AppText>{t("collaboration.workspaces.switch")}</AppText>
                </Pressable>
              )}
            </View>
          ))}
          {switchSpace.isError ? (
            <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
              {t(appErrorMessageKey(switchSpace.error))}
            </AppText>
          ) : null}
        </Card>

        <Card title={t("collaboration.members.listTitle")}>
          {members.status === "pending" ? (
            <View style={{ gap: theme.spacing.xs }}>
              <ActivityIndicator color={theme.colors.accent} />
              <AppText tone="muted">{t("collaboration.members.loading")}</AppText>
            </View>
          ) : null}

          {members.status === "error" ? (
            <View style={{ gap: theme.spacing.xs }}>
              <AppText tone="muted">{t(appErrorMessageKey(members.error))}</AppText>
              <Action
                label={t("collaboration.members.retry")}
                onPress={() => void members.refetch()}
              />
            </View>
          ) : null}

          {members.status === "success" && members.data.length === 0 ? (
            <AppText tone="muted">{t("collaboration.members.empty")}</AppText>
          ) : null}

          {members.status === "success"
            ? members.data.map((member) => (
                <View
                  key={member.userId}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: theme.spacing.sm,
                    paddingVertical: theme.spacing.xs,
                  }}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText>{member.displayName}</AppText>
                    <AppText tone="muted">{member.email}</AppText>
                  </View>
                  <AppText tone="muted">
                    {t(`collaboration.roles.${member.role}`)}
                  </AppText>
                </View>
              ))
            : null}
        </Card>

        {canManage ? (
          <Card title={t("collaboration.invite.title")}>
            <AppText tone="muted">{t("collaboration.invite.hint")}</AppText>
            <TextInput
              accessibilityLabel={t("collaboration.invite.email")}
              value={email}
              onChangeText={setEmail}
              placeholder={t("collaboration.invite.email")}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholderTextColor={theme.colors.text.muted}
              style={{
                minHeight: 44,
                paddingHorizontal: theme.spacing.md,
                borderRadius: theme.radii.md,
                borderWidth: theme.border.width,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.bg.surfaceAlt,
                color: theme.colors.text.primary,
              }}
            />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.xs }}>
              {INVITABLE_ROLES.map((value) => {
                const selected = role === value;
                return (
                  <Pressable
                    key={value}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`${t("collaboration.invite.role")}: ${t(`collaboration.roles.${value}`)}`}
                    onPress={() => setRole(value)}
                    style={{
                      minHeight: 44,
                      paddingHorizontal: theme.spacing.md,
                      justifyContent: "center",
                      borderRadius: theme.radii.md,
                      borderWidth: selected ? 2 : theme.border.width,
                      borderColor: selected ? theme.colors.accent : theme.colors.border,
                    }}
                  >
                    <AppText tone={selected ? "body" : "muted"}>
                      {t(`collaboration.roles.${value}`)}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
            <Action
              label={t("collaboration.invite.submit")}
              onPress={submitInvite}
              pending={invite.isPending}
            />
            {invite.isError ? (
              <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
                {t(appErrorMessageKey(invite.error))}
              </AppText>
            ) : null}
          </Card>
        ) : null}

        {canManage ? (
          <Card title={t("collaboration.invitations.title")}>
            {invitations.status === "pending" ? (
              <ActivityIndicator color={theme.colors.accent} />
            ) : null}
            {invitations.status === "error" ? (
              <AppText tone="muted">{t(appErrorMessageKey(invitations.error))}</AppText>
            ) : null}
            {invitations.status === "success" && invitations.data.length === 0 ? (
              <AppText tone="muted">{t("collaboration.invitations.empty")}</AppText>
            ) : null}
            {invitations.status === "success"
              ? invitations.data.map((item) => (
                  <View
                    key={item.id}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: theme.spacing.sm,
                    }}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <AppText>{item.email}</AppText>
                      <AppText tone="muted">
                        {t(`collaboration.roles.${item.role}`)} ·{" "}
                        {t(`collaboration.invitations.status.${item.status}`)}
                      </AppText>
                    </View>
                    {item.status === "PENDING" ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t("collaboration.invitations.revoke")}
                        onPress={() => revoke.mutate(item.id)}
                        style={{ minHeight: 44, justifyContent: "center" }}
                      >
                        <AppText style={{ color: theme.colors.state.danger }}>
                          {t("collaboration.invitations.revoke")}
                        </AppText>
                      </Pressable>
                    ) : null}
                  </View>
                ))
              : null}
            {revoke.isError ? (
              <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
                {t(appErrorMessageKey(revoke.error))}
              </AppText>
            ) : null}
          </Card>
        ) : null}

        <Card title={t("collaboration.accept.title")}>
          <AppText tone="muted">{t("collaboration.accept.hint")}</AppText>
          <TextInput
            accessibilityLabel={t("collaboration.accept.code")}
            value={token}
            onChangeText={setToken}
            placeholder={t("collaboration.accept.code")}
            autoCapitalize="none"
            autoCorrect={false}
            placeholderTextColor={theme.colors.text.muted}
            style={{
              minHeight: 44,
              paddingHorizontal: theme.spacing.md,
              borderRadius: theme.radii.md,
              borderWidth: theme.border.width,
              borderColor: theme.colors.border,
              backgroundColor: theme.colors.bg.surfaceAlt,
              color: theme.colors.text.primary,
            }}
          />
          <Action
            label={t("collaboration.accept.submit")}
            onPress={submitToken}
            pending={accept.isPending}
          />
          {accept.isError ? (
            <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
              {t(appErrorMessageKey(accept.error))}
            </AppText>
          ) : null}
        </Card>
      </ScrollView>
    </Screen>
  );
}
