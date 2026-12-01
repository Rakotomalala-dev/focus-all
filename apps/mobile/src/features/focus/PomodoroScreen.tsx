import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { useTranslation } from "react-i18next";
import { useFocusSessionStore } from "./focus-session.store";

export function PomodoroScreen() {
  const { t } = useTranslation();
  const store = useFocusSessionStore();

  const elapsedSeconds = store.elapsedSeconds();
  const remaining = store.plannedSeconds
    ? Math.max(0, store.plannedSeconds - elapsedSeconds)
    : 0;
  const isActive = store.startedAt !== null;
  const canStart = !isActive && !store.completed;

  const handleStart = () => {
    store.start({ plannedSeconds: 1500 }); // 25 min par défaut
  };

  const handleComplete = () => {
    store.complete();
  };

  const handleNextPhase = () => {
    store.nextPhase();
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>{t("focus.pomodoro")}</Text>
      </View>

      {/* Status */}
      <View style={styles.status}>
        {isActive ? (
          <Text style={styles.phaseText}>{store.phase === "FOCUS" ? t("focus.focus") : t("focus.break")}</Text>
        ) : (
          <Text style={styles.phaseText}>{t("focus.ready")}</Text>
        )}
      </View>

      {/* Timer */}
      <View style={styles.timer}>
        <Text style={styles.timerText}>{remaining > 0 ? `${Math.ceil(remaining / 60)}:${(remaining % 60).toString().padStart(2, "0")}` : t("focus.done")}</Text>
      </View>

      {/* Controls */}
      <View style={styles.controls}>
        {canStart && (
          <TouchableOpacity style={styles.startBtn} onPress={handleStart}>
            <Text style={styles.startBtnText}>{t("focus.start")}</Text>
          </TouchableOpacity>
        )}
        {isActive && (
          <View style={styles.controlRow}>
            <TouchableOpacity style={styles.controlBtn} onPress={handleComplete}>
              <Text style={styles.controlBtnText}>{t("focus.complete")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.controlBtn} onPress={handleNextPhase}>
              <Text style={styles.controlBtnText}>{t("focus.next")}</Text>
            </TouchableOpacity>
          </View>
        )}
        {store.completed && (
          <TouchableOpacity style={styles.resetBtn} onPress={store.reset}>
            <Text style={styles.resetBtnText}>{t("focus.restart")}</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    fontSize: 24,
    fontWeight: "600",
    marginBottom: 20,
    textAlign: "center",
  },
  phaseText: {
    fontSize: 18,
    color: "#1c1d1f",
  },
  container: {
    flex: 1,
    backgroundColor: "#fff",
    padding: 20,
  },
  header: {
    fontSize: 24,
    fontWeight: "600",
    marginBottom: 20,
    textAlign: "center",
  },
  status: {
    fontSize: 18,
    marginBottom: 30,
    textAlign: "center",
  },
  timer: {
    fontSize: 48,
    fontWeight: "bold",
    textAlign: "center",
    margin: 20,
  },
  timerText: {
    color: "#E8A33D",
  },
  controls: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  startBtn: {
    backgroundColor: "#E8A33D",
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
  },
  startBtnText: {
    color: "#1c1d1f",
    fontWeight: "600",
  },
  controlRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 20,
  },
  controlBtn: {
    backgroundColor: "#E8A33D",
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 6,
  },
  controlBtnText: {
    color: "#1c1d1f",
    fontWeight: "600",
  },
  resetBtn: {
    marginTop: 20,
    paddingVertical: 10,
    paddingHorizontal: 24,
    borderWidth: 1,
    borderColor: "#E8A33D",
    borderRadius: 8,
  },
  resetBtnText: {
    color: "#E8A33D",
    fontWeight: "600",
  },
});
