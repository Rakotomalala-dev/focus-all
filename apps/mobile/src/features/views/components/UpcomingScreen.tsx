import type { Task } from "@focus/contracts";
import { colors } from "@focus/design-tokens";
import { AppText, Screen, useFocusTheme } from "@focus/ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { useIsMobileLayout } from "../../../components/layout/use-mobile-layout";
import { PageHeader, Panel, RowBox, SoftTag } from "../../../components/web/web-kit";
import { TaskDetailOverlay } from "../../tasks";
import { TaskCard } from "../../tasks/components/TaskCard";
import { useSetViewTaskStatus, useUpcoming } from "../api/use-views";
import { formatDuration } from "../utils/format-duration";
import { formatDay } from "../utils/format-day";
import { ViewEmpty, ViewError, ViewLoading } from "./ViewStates";

// RF-32 : sept jours glissants, charge par jour et signal de surcharge.
export function UpcomingScreen() {
  const theme = useFocusTheme();
  const { t, i18n } = useTranslation();
  const upcomingQuery = useUpcoming();
  const setStatus = useSetViewTaskStatus();
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const isWeb = !useIsMobileLayout();

  function openTask(task: Task): void {
    setOpenTaskId(task.id);
  }

  function renderBody() {
    if (upcomingQuery.status === "pending") {
      return <ViewLoading messageKey="views.upcoming.loading" />;
    }
    if (upcomingQuery.status === "error") {
      return (
        <ViewError
          titleKey="views.upcoming.error.title"
          error={upcomingQuery.error}
          onRetry={() => {
            void upcomingQuery.refetch();
          }}
        />
      );
    }
    if (upcomingQuery.data.days.every((day) => day.count === 0)) {
      return (
        <ViewEmpty titleKey="views.upcoming.empty.title" bodyKey="views.upcoming.empty.body" />
      );
    }

    if (!isWeb) {
      return (
        <View style={{ gap: 16 }}>
          {upcomingQuery.data.days
            .filter((day) => day.count > 0)
            .map((day) => (
              <View key={day.date} style={{ gap: 8 }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                  }}
                >
                  <View style={{ gap: 2 }}>
                    <AppText style={{ fontSize: 13.5, fontWeight: "700", color: theme.colors.text.primary }}>
                      {formatDay(day.date, i18n.language)}
                    </AppText>
                    <AppText tone="muted" style={{ fontSize: 11.5 }}>
                      {t("views.upcoming.dayMeta", {
                        count: day.count,
                        duration: formatDuration(day.estimateMinutes),
                      })}
                    </AppText>
                  </View>
                  {day.overloaded ? <SoftTag label={t("views.upcoming.overload")} tone="cyan" /> : null}
                </View>

                <Panel style={{ gap: 0, paddingVertical: 4 }}>
                  {day.hasMore ? (
                    <AppText tone="muted" style={{ fontSize: 11.5, paddingVertical: 4 }}>
                      {t("views.truncated", { shown: day.tasks.length, total: day.count })}
                    </AppText>
                  ) : null}
                  {day.tasks.map((card, index) => (
                    <View
                      key={`${card.task.id}:${card.occurrenceDate ?? "none"}`}
                      style={
                        index === 0
                          ? undefined
                          : { borderTopWidth: 1, borderTopColor: theme.colors.border }
                      }
                    >
                      <TaskCard
                        task={card.task}
                        onToggle={(task) => {
                          setStatus.mutate({
                            task,
                            status: task.status === "DONE" ? "TODO" : "DONE",
                          });
                        }}
                        onOpen={openTask}
                        isPending={setStatus.isPending}
                        projectName={card.projectName ?? undefined}
                        dateLabel={card.projectName === null ? undefined : ""}
                      />
                    </View>
                  ))}
                </Panel>
              </View>
            ))}
        </View>
      );
    }

    return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: 16 }}>
        {upcomingQuery.data.days.map((day) => (
          <Panel key={day.date} style={{ flexBasis: "47%", flexGrow: 1, minWidth: 300, gap: 10 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
              }}
            >
              <View style={{ gap: 2 }}>
                <AppText style={{ fontSize: 15, fontWeight: "700", color: theme.colors.text.primary }}>
                  {formatDay(day.date, i18n.language)}
                </AppText>
                <AppText tone="muted" style={{ fontSize: 12 }}>
                  {t("views.upcoming.dayMeta", {
                    count: day.count,
                    duration: formatDuration(day.estimateMinutes),
                  })}
                </AppText>
              </View>
              {day.overloaded ? <SoftTag label={t("views.upcoming.overload")} tone="cyan" /> : null}
            </View>

            {day.hasMore ? (
              <AppText tone="muted" style={{ fontSize: 11.5 }}>
                {t("views.truncated", { shown: day.tasks.length, total: day.count })}
              </AppText>
            ) : null}

            {day.tasks.length === 0 ? (
              <AppText tone="muted" style={{ fontSize: 12.5, paddingVertical: 6 }}>
                {t("views.upcoming.noTasks")}
              </AppText>
            ) : (
              day.tasks.map((card) => (
                <RowBox key={`${card.task.id}:${card.occurrenceDate ?? "none"}`}>
                  <TaskCard
                    task={card.task}
                    onToggle={(task) => {
                      setStatus.mutate({
                        task,
                        status: task.status === "DONE" ? "TODO" : "DONE",
                      });
                    }}
                    onOpen={openTask}
                    isPending={setStatus.isPending}
                  />
                </RowBox>
              ))
            )}
          </Panel>
        ))}
      </View>
    );
  }

  return (
    <Screen>
      <View style={{ flex: 1, width: "100%", maxWidth: 1100, alignSelf: "center", gap: 18 }}>
        <PageHeader
          title={t("views.upcoming.title")}
          subtitle={isWeb ? t("views.upcoming.hint") : t("views.upcoming.mobileSubtitle")}
          right={
            isWeb ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <View
                  style={{ width: 6, height: 6, borderRadius: 99, backgroundColor: colors.violet }}
                />
                <AppText style={{ fontSize: 12, color: theme.colors.text.muted }}>
                  {t("views.nav.upcoming")}
                </AppText>
              </View>
            ) : undefined
          }
        />
        {renderBody()}
      </View>
      <TaskDetailOverlay taskId={openTaskId} onClose={() => setOpenTaskId(null)} />
    </Screen>
  );
}
