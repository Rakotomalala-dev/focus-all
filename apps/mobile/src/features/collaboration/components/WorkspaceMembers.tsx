import type { AssignableWorkspaceRole, WorkspaceMember } from "@focus/contracts";
import { AppText, useFocusTheme } from "@focus/ui";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, TextInput, View } from "react-native";
import { appErrorMessageKey } from "../../../data/http/app-error";
import {
  useCreateInviteCode,
  useInvitations,
  useInviteMember,
  useMembers,
  useRevokeInvitation,
  useWorkspaces,
} from "../api/use-collaboration";

const INVITABLE_ROLES: readonly AssignableWorkspaceRole[] = ["MEMBER", "VIEWER", "ADMIN"];
const MANAGERS: readonly WorkspaceMember["role"][] = ["OWNER", "ADMIN"];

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

function RoleChoices({
  value,
  onChange,
}: {
  readonly value: AssignableWorkspaceRole;
  readonly onChange: (role: AssignableWorkspaceRole) => void;
}) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.xs }}>
      {INVITABLE_ROLES.map((role) => {
        const selected = value === role;
        return (
          <Pressable
            key={role}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={`${t("collaboration.invite.role")}: ${t(`collaboration.roles.${role}`)}`}
            onPress={() => onChange(role)}
            style={{
              minHeight: 44,
              paddingHorizontal: theme.spacing.md,
              justifyContent: "center",
              borderRadius: theme.radii.md,
              borderWidth: selected ? 2 : theme.border.width,
              borderColor: selected ? theme.colors.accent : theme.colors.border,
            }}
          >
            <AppText tone={selected ? "body" : "muted"}>{t(`collaboration.roles.${role}`)}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

function Block({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  const theme = useFocusTheme();
  return (
    <View
      style={{
        gap: theme.spacing.sm,
        padding: theme.spacing.md,
        borderRadius: theme.radii.md,
        borderWidth: theme.border.width,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.bg.surfaceAlt,
      }}
    >
      <AppText tone="title">{title}</AppText>
      {children}
    </View>
  );
}

function fieldStyle(theme: ReturnType<typeof useFocusTheme>) {
  return {
    minHeight: 44,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radii.md,
    borderWidth: theme.border.width,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.bg.surface,
    color: theme.colors.text.primary,
  } as const;
}

// RF-80 : gestion des membres de l'espace courant, portée par l'écran projet.
// Aucune bascule de compte : inviter puis accepter crée seulement une adhésion.
export function WorkspaceMembers() {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const workspaces = useWorkspaces();
  const current = workspaces.data?.find((item) => item.isCurrent);
  const canManage = current !== undefined && MANAGERS.includes(current.role);

  const members = useMembers(current?.id);
  const invitations = useInvitations(current?.id, canManage);
  const invite = useInviteMember(current?.id);
  const revoke = useRevokeInvitation(current?.id);
  const createCode = useCreateInviteCode(current?.id);

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AssignableWorkspaceRole>("MEMBER");
  const [codeRole, setCodeRole] = useState<AssignableWorkspaceRole>("MEMBER");
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (workspaces.status === "pending") {
    return (
      <View style={{ gap: theme.spacing.xs }}>
        <ActivityIndicator color={theme.colors.accent} />
        <AppText tone="muted">{t("collaboration.members.loading")}</AppText>
      </View>
    );
  }

  if (workspaces.status === "error") {
    return (
      <View style={{ gap: theme.spacing.xs }}>
        <AppText tone="muted">{t(appErrorMessageKey(workspaces.error))}</AppText>
        <Action
          label={t("collaboration.members.retry")}
          onPress={() => void workspaces.refetch()}
        />
      </View>
    );
  }

  if (current === undefined) {
    return <AppText tone="muted">{t("collaboration.members.empty")}</AppText>;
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

  function submitCode(): void {
    setNotice(null);
    setInviteCode(null);
    createCode.mutate({ role: codeRole }, { onSuccess: (result) => setInviteCode(result.code) });
  }

  return (
    <View style={{ gap: theme.spacing.md }}>
      {notice === null ? null : <AppText accessibilityLiveRegion="polite">{notice}</AppText>}

      <Block title={t("collaboration.members.listTitle")}>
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
                <AppText tone="muted">{t(`collaboration.roles.${member.role}`)}</AppText>
              </View>
            ))
          : null}
      </Block>

      {canManage ? (
        <Block title={t("collaboration.invite.title")}>
          <AppText tone="muted">{t("collaboration.invite.hint")}</AppText>
          <TextInput
            accessibilityLabel={t("collaboration.invite.email")}
            value={email}
            onChangeText={setEmail}
            placeholder={t("collaboration.invite.email")}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholderTextColor={theme.colors.text.muted}
            style={fieldStyle(theme)}
          />
          <RoleChoices value={role} onChange={setRole} />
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
        </Block>
      ) : null}

      {canManage ? (
        <Block title={t("collaboration.inviteCode.title")}>
          <AppText tone="muted">{t("collaboration.inviteCode.hint")}</AppText>
          <RoleChoices value={codeRole} onChange={setCodeRole} />
          <Action
            label={t("collaboration.inviteCode.submit")}
            onPress={submitCode}
            pending={createCode.isPending}
          />
          {inviteCode === null ? null : (
            <View style={{ gap: theme.spacing.xs }}>
              <TextInput
                accessibilityLabel={t("collaboration.inviteCode.code")}
                value={inviteCode}
                editable={false}
                selectTextOnFocus
                style={{
                  ...fieldStyle(theme),
                  borderColor: theme.colors.accent,
                }}
              />
              <AppText tone="muted">{t("collaboration.inviteCode.once")}</AppText>
            </View>
          )}
          {createCode.isError ? (
            <AppText tone="muted" style={{ color: theme.colors.state.danger }}>
              {t(appErrorMessageKey(createCode.error))}
            </AppText>
          ) : null}
        </Block>
      ) : null}

      {canManage ? (
        <Block title={t("collaboration.invitations.title")}>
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
                    <AppText>{item.email ?? t("collaboration.inviteCode.code")}</AppText>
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
        </Block>
      ) : null}

    </View>
  );
}
