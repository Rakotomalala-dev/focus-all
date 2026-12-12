import type { ProjectRole } from "@focus/contracts";
import { AppText, useFocusTheme } from "@focus/ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, TextInput, View } from "react-native";
import { appErrorMessageKey } from "../../../data/http/app-error";
import {
  useAddProjectMember,
  useProjectMembers,
  useRemoveProjectMember,
  useUpdateProjectMemberRole,
} from "../../projects/api/use-projects";

const PROJECT_ROLES: readonly ProjectRole[] = ["MANAGER", "CONTRIBUTOR"];

// RF-80 : partage d'un projet. Les quatre états sont explicites : chargement,
// erreur avec réessai, vide, contenu. Le formulaire n'apparaît que si le
// serveur répond `canManage`.
export function ProjectSharing({ projectId }: { readonly projectId: string }) {
  const theme = useFocusTheme();
  const { t } = useTranslation();
  const members = useProjectMembers(projectId);
  const addMember = useAddProjectMember(projectId);
  const updateRole = useUpdateProjectMemberRole(projectId);
  const removeMember = useRemoveProjectMember(projectId);

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<ProjectRole>("CONTRIBUTOR");

  if (members.status === "pending") {
    return (
      <View style={{ gap: theme.spacing.xs }}>
        <ActivityIndicator color={theme.colors.accent} />
        <AppText tone="muted">{t("projects.sharing.loading")}</AppText>
      </View>
    );
  }

  if (members.status === "error") {
    return (
      <View style={{ gap: theme.spacing.sm }}>
        <AppText tone="muted">{t(appErrorMessageKey(members.error))}</AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("projects.sharing.retry")}
          onPress={() => void members.refetch()}
          style={{
            minHeight: 44,
            paddingHorizontal: theme.spacing.md,
            justifyContent: "center",
            borderRadius: theme.radii.md,
            borderWidth: theme.border.width,
            borderColor: theme.colors.border,
          }}
        >
          <AppText>{t("projects.sharing.retry")}</AppText>
        </Pressable>
      </View>
    );
  }

  const { items, canManage } = members.data;

  function submit(): void {
    const trimmed = email.trim();
    if (trimmed.length === 0) return;
    addMember.mutate(
      { email: trimmed, role },
      { onSuccess: () => setEmail("") },
    );
  }

  return (
    <View style={{ gap: theme.spacing.md }}>
      <AppText tone="muted">{t("projects.sharing.hint")}</AppText>

      {items.length === 0 ? (
        <AppText tone="muted">{t("projects.sharing.empty")}</AppText>
      ) : null}

      {items.map((member) => (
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
          {canManage ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.xs }}>
              {PROJECT_ROLES.map((value) => {
                const selected = member.role === value;
                return (
                  <Pressable
                    key={value}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`${t("projects.sharing.role")}: ${t(`projects.sharing.roles.${value}`)}`}
                    disabled={updateRole.isPending}
                    onPress={() => updateRole.mutate({ userId: member.userId, role: value })}
                    style={{
                      minHeight: 44,
                      paddingHorizontal: theme.spacing.sm,
                      justifyContent: "center",
                      borderRadius: theme.radii.md,
                      borderWidth: selected ? 2 : theme.border.width,
                      borderColor: selected ? theme.colors.accent : theme.colors.border,
                    }}
                  >
                    <AppText tone={selected ? "body" : "muted"}>
                      {t(`projects.sharing.roles.${value}`)}
                    </AppText>
                  </Pressable>
                );
              })}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("projects.sharing.remove")}
                disabled={removeMember.isPending}
                onPress={() => removeMember.mutate(member.userId)}
                style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: theme.spacing.xs }}
              >
                <AppText style={{ color: theme.colors.state.danger }}>
                  {t("projects.sharing.remove")}
                </AppText>
              </Pressable>
            </View>
          ) : (
            <AppText tone="muted">{t(`projects.sharing.roles.${member.role}`)}</AppText>
          )}
        </View>
      ))}

      {canManage ? (
        <View style={{ gap: theme.spacing.sm }}>
          <AppText tone="muted">{t("projects.sharing.addHint")}</AppText>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.xs }}>
            {PROJECT_ROLES.map((value) => {
              const selected = role === value;
              return (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${t("projects.sharing.role")}: ${t(`projects.sharing.roles.${value}`)}`}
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
                    {t(`projects.sharing.roles.${value}`)}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            accessibilityLabel={t("projects.sharing.email")}
            value={email}
            onChangeText={setEmail}
            placeholder={t("projects.sharing.email")}
            autoCapitalize="none"
            autoCorrect={false}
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("projects.sharing.add")}
            accessibilityState={{ disabled: addMember.isPending, busy: addMember.isPending }}
            disabled={addMember.isPending}
            onPress={submit}
            style={{
              minHeight: 44,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: theme.radii.md,
              backgroundColor: theme.colors.accent,
              opacity: addMember.isPending ? 0.6 : 1,
            }}
          >
            {addMember.isPending ? (
              <ActivityIndicator color={theme.colors.text.onAccent} />
            ) : (
              <AppText style={{ color: theme.colors.text.onAccent }}>
                {t("projects.sharing.add")}
              </AppText>
            )}
          </Pressable>
        </View>
      ) : null}

      {addMember.isError || updateRole.isError || removeMember.isError ? (
        <AppText
          accessibilityLiveRegion="polite"
          tone="muted"
          style={{ color: theme.colors.state.danger }}
        >
          {t(
            appErrorMessageKey(addMember.error ?? updateRole.error ?? removeMember.error),
          )}
        </AppText>
      ) : null}
    </View>
  );
}
