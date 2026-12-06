import { View, StyleSheet, Platform } from "react-native";
import { AppText, useFocusTheme, Screen as ScreenComp, Card as CardComp, AppText as AppTextComp } from "@focus/ui";
import type { Theme } from "@focus/design-tokens";
import { useTranslation } from "react-i18next";
import WebShell from "../../src/components/web/WebShell";
import { BottomBar } from "../../src/components/native/BottomBar";
import useSessionStore, { type SessionState } from "../../src/data/auth/session-store";
import { Canvas, CanvasGroup, CanvasItem } from "../../src/components/web/Canvas";



// Ce canvas montre les composants existants du design system Focus.
// Il ne modifie aucun composant source et n'ajoute pas de dépendances.
export default function CanvasPage() {
  const _sessionStatus = useSessionStore((s: SessionState) => s.status);
  const isWeb = Platform.OS === "web";
  const isAuthRoute = false;
  const withWebShell = isWeb && _sessionStatus === "signedIn" && !isAuthRoute;
    const withBottomBar = !isWeb && _sessionStatus === "signedIn" && !isAuthRoute;
  




  

  return (
    <View style={styles.container}>
      {withWebShell ? (
        <WebShell>
          <CanvasPageContent />
        </WebShell>
      ) : (
        <>
          <CanvasPageContent />
          {withBottomBar ? <BottomBar /> : null}
        </>
      )}
    </View>
  );
}

function CanvasPageContent() {
  const { t } = useTranslation();
  const theme = useFocusTheme() as Theme;
  void t("canvas.title");
  void t("canvas.hint");
  void useSessionStore((_s: SessionState) => _s.status);
  void theme;
  void t;

  return (
    <ScreenComp>
      <View style={styles.header}>
        <AppText tone="display">{t("canvas.title")}</AppText>
        <AppText tone="muted">{t("canvas.hint")}</AppText>
      </View>

      <Canvas>
        {/* Groupe : Textes */}
        <CanvasGroup titleKey={t("canvas.groups.text")}>
          <CanvasItem label={t("canvas.components.appText")}>
            <View style={styles.textExample}>
              <AppTextComp tone="display">
                {t("canvas.examples.display")}
              </AppTextComp>
              <AppTextComp tone="title" style={styles.exampleRow}>
                {t("canvas.examples.title")}
              </AppTextComp>
              <AppTextComp tone="body" style={styles.exampleRow}>
                {t("canvas.examples.body")}
              </AppTextComp>
              <AppTextComp tone="muted" style={styles.exampleRow}>
                {t("canvas.examples.muted")}
              </AppTextComp>
            </View>
          </CanvasItem>

          <CanvasItem label={t("canvas.components.appText") + " (variante)"}>
            <View style={styles.textExampleSmall}>
              <AppTextComp tone="body">
                {t("canvas.examples.bodyShort")}
              </AppTextComp>
            </View>
          </CanvasItem>
        </CanvasGroup>

        {/* Groupe : Cartes */}
        <CanvasGroup titleKey={t("canvas.groups.cards")}>
          <CanvasItem label={t("canvas.components.card")}>
            <CardComp style={styles.cardExample}>
              <AppTextComp tone="title">{t("canvas.examples.cardTitle")}</AppTextComp>
              <AppTextComp tone="body" style={{ marginTop: 8 }}>
                {t("canvas.examples.cardBody")}
              </AppTextComp>
            </CardComp>
          </CanvasItem>

          <CanvasItem label={t("canvas.components.card") + " (sans padding)"}>
            <CardComp padded={false} style={styles.cardExampleFlat}>
              <View style={styles.flatRow}>
                <View style={styles.flatCell} />
                <View style={styles.flatCell} />
              </View>
            </CardComp>
          </CanvasItem>
        </CanvasGroup>

        {/* Groupe : Écrans */}
        <CanvasGroup titleKey={t("canvas.groups.screens")}>
          <CanvasItem label={t("canvas.components.screen")}>
            <ScreenComp style={styles.screenExample}>
              <View style={styles.screenContent}>
                <AppTextComp tone="title">{t("canvas.examples.screenTitle")}</AppTextComp>
                <AppTextComp tone="body" style={{ marginTop: 8 }}>
                  {t("canvas.examples.screenBody")}
                </AppTextComp>
              </View>
            </ScreenComp>
          </CanvasItem>
        </CanvasGroup>

        {/* Groupe : Composants Web */}
        <CanvasGroup titleKey={t("canvas.groups.web")}>
          <CanvasItem label={t("canvas.components.dashboardCard")}>
            <CardComp style={styles.dashboardCardExample}>
              <View style={styles.dashboardRow}>
                <View style={styles.dashboardCell}>
                  <AppTextComp tone="muted">Projets</AppTextComp>
                  <AppTextComp
                    style={{
                      fontFamily: theme.fontFamilies.display,
                      fontSize: theme.typography.xl.size,
                      fontWeight: "700",
                      color: theme.colors.text.primary,
                    }}
                  >
                    3
                  </AppTextComp>
                </View>
                <View style={styles.dashboardCell}>
                  <AppTextComp tone="muted">Tâches</AppTextComp>
                  <AppTextComp
                    style={{
                      fontFamily: theme.fontFamilies.display,
                      fontSize: theme.typography.xl.size,
                      fontWeight: "700",
                      color: theme.colors.text.primary,
                    }}
                  >
                    12
                  </AppTextComp>
                </View>
              </View>
            </CardComp>
          </CanvasItem>

          <CanvasItem label={t("canvas.components.topbar")}>
            <View style={styles.topbarExample}>
              <View style={styles.topbarLeft}>
                <View style={styles.brandPlaceholder} />
                <AppTextComp tone="muted" style={styles.topbarBreadcrumb}>
                  / 
                </AppTextComp>
                <AppTextComp tone="body">Tâches</AppTextComp>
              </View>
              <View style={styles.topbarRight}>
                <View style={styles.iconButton} />
              </View>
            </View>
          </CanvasItem>
        </CanvasGroup>

        {/* Groupe : Navigation */}
        <CanvasGroup titleKey={t("canvas.groups.navigation")}>
          <CanvasItem label={t("canvas.components.bottomBar")}>
            {/* BottomBar est généré dynamiquement : on montre sa structure */}
            <View style={styles.bottomBarExample}>
              {["Aujourd'hui", "Projets", "Tâches", "Tags", "Paramètres"].map((label) => (
                <View key={label} style={styles.bottomBarTab}>
                  <View style={styles.bottomBarIcon} />
                  <AppTextComp tone="muted" style={styles.bottomBarLabel}>
                    {label}
                  </AppTextComp>
                </View>
              ))}
            </View>
          </CanvasItem>

          <CanvasItem label={t("canvas.components.sidebar")}>
            <View style={styles.sidebarExample}>
              <View style={styles.sidebarBrand} />
              <View style={styles.sidebarGroup}>
                <AppTextComp tone="muted" style={styles.sidebarGroupLabel}>
                  Planification
                </AppTextComp>
                {["Aujourd'hui", "Prochain", "Calendrier", "Kanban", "Eisenhower"].map((item) => (
                  <View key={item} style={styles.sidebarItem}>
                    <View style={styles.sidebarItemIcon} />
                    <AppTextComp tone="body">{item}</AppTextComp>
                  </View>
                ))}
              </View>
            </View>
          </CanvasItem>
        </CanvasGroup>

        {/* Groupe : Notifications */}
        <CanvasGroup titleKey={t("canvas.groups.notifications")}>
          <CanvasItem label={t("canvas.components.notificationsSection")}>
            <View style={styles.sectionExample}>
              <AppTextComp tone="title">{t("notifications.title")}</AppTextComp>
              <AppTextComp tone="muted" style={{ marginTop: 4 }}>
                {t("notifications.hint")}
              </AppTextComp>

              <View style={styles.toggleRow}>
                <AppTextComp>{t("notifications.categories.reminders")}</AppTextComp>
                <View style={styles.toggle} />
              </View>
              <View style={styles.toggleRow}>
                <AppTextComp>{t("notifications.categories.dailySummary")}</AppTextComp>
                <View style={styles.toggle} />
              </View>
            </View>
          </CanvasItem>
        </CanvasGroup>

        {/* Groupe : Focus / Pomodoro */}
        <CanvasGroup titleKey={t("canvas.groups.focus")}>
          <CanvasItem label={t("canvas.components.pomodoroScreen")}>
            <View style={styles.pomodoroExample}>
              <AppTextComp tone="display">{t("focus.pomodoro")}</AppTextComp>
              <View style={styles.pomodoroTimer}>
                <AppTextComp
                  style={{
                    fontSize: theme.typography.display.size,
                    fontWeight: "700",
                    color: theme.colors.text.primary,
                  }}
                >
                  25:00
                </AppTextComp>
                <AppTextComp tone="muted" style={{ marginTop: 4 }}>
                  {t("focus.hint")}
                </AppTextComp>
              </View>
              <View style={styles.pomodoroButtons}>
                <View style={styles.pomodoroButtonPrimary} />
                <View style={styles.pomodoroButtonOutline} />
              </View>
            </View>
          </CanvasItem>
        </CanvasGroup>
      </Canvas>
    </ScreenComp>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "transparent",
  },
  header: {
    paddingHorizontal: 24,
    paddingVertical: 16,
    gap: 4,
  },
  // Groupes
  // Items
  // Exemples textes
  textExample: {
    gap: 8,
  },
  textExampleSmall: {
    gap: 4,
  },
  exampleRow: {
    marginTop: 4,
  },
  // Cartes
  cardExample: {
    gap: 8,
  },
  cardExampleFlat: {
    flexDirection: "row",
  },
  flatRow: {
    flexDirection: "row",
    gap: 8,
    flex: 1,
  },
  flatCell: {
    flex: 1,
    height: 40,
    backgroundColor: "#f7f8fa",
    borderRadius: 8,
  },
  // Écrans
  screenExample: {
    backgroundColor: "#f7f8fa",
    borderRadius: 12,
    padding: 16,
  },
  screenContent: {
    gap: 8,
  },
  // Dashboard
  dashboardCardExample: {
    gap: 12,
  },
  dashboardRow: {
    flexDirection: "row",
    gap: 16,
  },
  dashboardCell: {
    flex: 1,
    gap: 4,
  },
  // Topbar
  topbarExample: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 24,
    paddingVertical: 12,
    backgroundColor: "#ffffff",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(43, 47, 66, 0.12)",
  },
  topbarLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  brandPlaceholder: {
    width: 32,
    height: 32,
    borderRadius: 14,
    backgroundColor: "#ED2448",
    justifyContent: "center",
    alignItems: "center",
  },
  topbarBreadcrumb: {
    fontSize: 12,
    color: "#8D9AAF",
  },
  topbarRight: {
    flexDirection: "row",
    gap: 8,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: "#f7f8fa",
  },
  // BottomBar
  bottomBarExample: {
    flexDirection: "row",
    backgroundColor: "#ffffff",
    borderTopWidth: 1,
    borderTopColor: "rgba(43, 47, 66, 0.12)",
    paddingVertical: 8,
  },
  bottomBarTab: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 4,
  },
  bottomBarIcon: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#8D9AAF",
    marginBottom: 4,
  },
  bottomBarLabel: {
    fontSize: 10,
    color: "#8D9AAF",
  },
  // Sidebar
  sidebarExample: {
    width: 268,
    backgroundColor: "#ffffff",
    borderRightWidth: 1,
    borderRightColor: "rgba(43, 47, 66, 0.12)",
  },
  sidebarBrand: {
    height: 66,
    backgroundColor: "#ED2448",
    marginBottom: 16,
  },
  sidebarGroup: {
    marginBottom: 8,
  },
  sidebarGroupLabel: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.3,
    textTransform: "uppercase",
    color: "#8D9AAF",
    paddingHorizontal: 16,
    marginBottom: 4,
  },
  sidebarItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
  },
  sidebarItemIcon: {
    width: 19,
    height: 19,
    borderRadius: 4,
    backgroundColor: "#ED2448",
    opacity: 0.3,
  },
  // Notifications
  sectionExample: {
    gap: 12,
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
  },
  toggle: {
    width: 44,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#8D9AAF",
  },
  // Pomodoro
  pomodoroExample: {
    gap: 16,
    padding: 24,
    backgroundColor: "#f7f8fa",
    borderRadius: 12,
    alignItems: "center",
  },
  pomodoroTimer: {
    gap: 4,
  },
  pomodoroButtons: {
    flexDirection: "row",
    gap: 8,
    marginTop: 8,
  },
  pomodoroButtonPrimary: {
    width: 120,
    height: 44,
    borderRadius: 999,
    backgroundColor: "#ED2448",
    justifyContent: "center",
    alignItems: "center",
  },
  pomodoroButtonOutline: {
    width: 120,
    height: 44,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(43, 47, 66, 0.12)",
    justifyContent: "center",
    alignItems: "center",
  },
});
