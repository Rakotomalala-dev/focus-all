import { describe, expect, it } from "vitest";
import {
  HABIT_RATE_DAYS,
  computeHabitRate,
  computeHabitStreak,
  habitAddDays,
  habitCheckSchema,
  habitDraftSchema,
  habitUpdateSchema,
  weekStartOf,
  type HabitFrequencyRule,
} from "./habit";

// 2026-12-07 est un lundi : utile pour les objectifs hebdomadaires.
const TODAY = "2026-12-07";

const DAILY: HabitFrequencyRule = { frequency: "DAILY", targetCount: null };
const WEEKDAYS: HabitFrequencyRule = { frequency: "WEEKDAYS", targetCount: null };

function weekly(targetCount: number): HabitFrequencyRule {
  return { frequency: "WEEKLY_TARGET", targetCount };
}

/** Dates des `count` derniers jours, aujourd'hui inclus, du plus récent au plus ancien. */
function backDays(count: number, start = TODAY): string[] {
  return Array.from({ length: count }, (_, index) => habitAddDays(start, -index));
}

function isWeekday(date: string): boolean {
  const day = new Date(`${date}T00:00:00.000Z`).getUTCDay();
  return day !== 0 && day !== 6;
}

describe("computeHabitStreak", () => {
  it("conserve une série de 90 jours sur une habitude quotidienne tenue", () => {
    const completedDates = backDays(90);

    expect(computeHabitStreak({ habit: DAILY, completedDates, today: TODAY })).toBe(90);
    expect(
      computeHabitRate({ habit: DAILY, completedDates, today: TODAY }),
    ).toEqual({ completed: 30, expected: 30, rate: 1 });
  });

  it("interrompt la série quotidienne au premier jour manqué", () => {
    const missed = habitAddDays(TODAY, -10);
    const completedDates = backDays(90).filter((date) => date !== missed);

    expect(computeHabitStreak({ habit: DAILY, completedDates, today: TODAY })).toBe(10);
    expect(computeHabitRate({ habit: DAILY, completedDates, today: TODAY })).toEqual({
      completed: 29,
      expected: 30,
      rate: 29 / 30,
    });
  });

  it("ne casse pas la série quand seule la journée en cours reste à cocher", () => {
    // Aujourd'hui (index 0) reste à cocher : 20 jours consécutifs en amont.
    const completedDates = backDays(21).slice(1);

    expect(completedDates).toHaveLength(20);
    expect(computeHabitStreak({ habit: DAILY, completedDates, today: TODAY })).toBe(20);
  });

  it("retombe à zéro quand hier n'est pas coché", () => {
    const completedDates = backDays(21).slice(2);

    expect(computeHabitStreak({ habit: DAILY, completedDates, today: TODAY })).toBe(0);
  });

  it("ignore les week-ends sur une habitude en jours de semaine", () => {
    const completedDates = backDays(90).filter(isWeekday);
    const expectedWeekdays = completedDates.length;

    expect(
      computeHabitStreak({ habit: WEEKDAYS, completedDates, today: TODAY }),
    ).toBe(expectedWeekdays);
  });

  it("casse la série sur un jour de semaine manqué", () => {
    const weekdays = backDays(90).filter(isWeekday);
    const missed = weekdays[15];
    const completedDates = weekdays.filter((date) => date !== missed);

    expect(missed).toBeDefined();
    expect(
      computeHabitStreak({ habit: WEEKDAYS, completedDates, today: TODAY }),
    ).toBe(15);
  });

  it("compte les objectifs hebdomadaires en semaines consécutives", () => {
    const firstWeek = weekStartOf(TODAY);
    const completedDates = Array.from({ length: 12 }, (_, week) => {
      const start = habitAddDays(firstWeek, -week * 7);
      return [start, habitAddDays(start, 1), habitAddDays(start, 2)];
    }).flat();

    expect(
      computeHabitStreak({ habit: weekly(3), completedDates, today: TODAY }),
    ).toBe(12);
  });

  it("ne casse pas la série quand la semaine en cours est incomplète", () => {
    const firstWeek = weekStartOf(TODAY);
    const completedDates = Array.from({ length: 6 }, (_, week) => {
      const start = habitAddDays(firstWeek, -(week + 1) * 7);
      return [start, habitAddDays(start, 1), habitAddDays(start, 2)];
    }).flat();

    expect(
      computeHabitStreak({ habit: weekly(3), completedDates, today: TODAY }),
    ).toBe(6);
  });

  it("interrompt l'objectif hebdomadaire à la première semaine manquée", () => {
    const firstWeek = weekStartOf(TODAY);
    const completedDates = Array.from({ length: 12 }, (_, week) => week)
      .filter((week) => week !== 4)
      .flatMap((week) => {
        const start = habitAddDays(firstWeek, -week * 7);
        return [start, habitAddDays(start, 1), habitAddDays(start, 2)];
      });

    expect(
      computeHabitStreak({ habit: weekly(3), completedDates, today: TODAY }),
    ).toBe(4);
  });

  it("ne compte qu'une fois une date cochée deux fois", () => {
    const firstWeek = weekStartOf(TODAY);
    const duplicated = [TODAY, TODAY, TODAY];
    const completedDates = [
      ...duplicated,
      ...Array.from({ length: 2 }, (_, week) => {
        const start = habitAddDays(firstWeek, -(week + 1) * 7);
        return [start, habitAddDays(start, 1), habitAddDays(start, 2)];
      }).flat(),
    ];

    // La semaine en cours ne totalise qu'une entrée : elle ne valide pas
    // l'objectif de 3, mais ne casse pas les deux semaines précédentes.
    expect(
      computeHabitStreak({ habit: weekly(3), completedDates, today: TODAY }),
    ).toBe(2);
  });

  it("respecte le début de semaine configuré", () => {
    expect(weekStartOf("2026-12-10", "MONDAY")).toBe("2026-12-07");
    expect(weekStartOf("2026-12-10", "SUNDAY")).toBe("2026-12-06");
  });
});

describe("computeHabitRate", () => {
  it("compare un objectif hebdomadaire au prorata des jours", () => {
    const completedDates = backDays(13);

    expect(computeHabitRate({ habit: weekly(3), completedDates, today: TODAY })).toEqual({
      completed: 13,
      expected: Math.round((HABIT_RATE_DAYS * 3) / 7),
      rate: 1,
    });
  });

  it("n'attend que les jours ouvrés sur une habitude en jours de semaine", () => {
    const completedDates = backDays(HABIT_RATE_DAYS).filter(isWeekday);
    const result = computeHabitRate({ habit: WEEKDAYS, completedDates, today: TODAY });

    expect(result.expected).toBe(completedDates.length);
    expect(result.completed).toBe(completedDates.length);
    expect(result.rate).toBe(1);
  });

  it("ignore les dates hors de la fenêtre", () => {
    const completedDates = [...backDays(30), habitAddDays(TODAY, -60)];

    expect(computeHabitRate({ habit: DAILY, completedDates, today: TODAY })).toEqual({
      completed: 30,
      expected: 30,
      rate: 1,
    });
  });
});

describe("schémas d'habitude", () => {
  it("applique la fréquence quotidienne par défaut", () => {
    const parsed = habitDraftSchema.parse({ name: "  Méditer  " });

    expect(parsed.frequency).toBe("DAILY");
    expect(parsed.name).toBe("Méditer");
    expect(parsed.targetCount).toBeUndefined();
  });

  it("exige un objectif pour une fréquence hebdomadaire", () => {
    const parsed = habitDraftSchema.safeParse({ name: "Courir", frequency: "WEEKLY_TARGET" });

    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues.map((issue) => issue.path.join("."))).toContain(
      "targetCount",
    );
  });

  it("refuse un objectif sur une fréquence quotidienne", () => {
    const parsed = habitDraftSchema.safeParse({
      name: "Lire",
      frequency: "DAILY",
      targetCount: 3,
    });

    expect(parsed.success).toBe(false);
  });

  it("accepte un objectif entre 1 et 7 fois par semaine", () => {
    expect(
      habitDraftSchema.safeParse({ name: "Courir", frequency: "WEEKLY_TARGET", targetCount: 3 })
        .success,
    ).toBe(true);
    expect(
      habitDraftSchema.safeParse({ name: "Courir", frequency: "WEEKLY_TARGET", targetCount: 8 })
        .success,
    ).toBe(false);
  });

  it("rejette un champ inconnu à la mise à jour", () => {
    expect(habitUpdateSchema.safeParse({ frequency: "DAILY" }).success).toBe(true);
    expect(habitUpdateSchema.safeParse({ streak: 12 }).success).toBe(false);
  });

  it("accepte une coche sans date (jour courant côté serveur)", () => {
    expect(habitCheckSchema.parse({})).toEqual({});
    expect(habitCheckSchema.parse({ date: "2026-12-07" }).date).toBe("2026-12-07");
    expect(habitCheckSchema.safeParse({ date: "07/12/2026" }).success).toBe(false);
  });
});

// RF-43 : une série doit tenir sur 90 jours simulés, pas seulement sur trois
// jours. Les dates sont des jours civils, sans dépendance à l'horloge du poste.
describe("série sur 90 jours simulés", () => {
  const TODAY = "2026-12-09";
  const DAILY: HabitFrequencyRule = { frequency: "DAILY", targetCount: null };

  it("compte 90 jours consécutifs et s'arrête au premier trou", () => {
    const dates = Array.from({ length: 90 }, (_, index) =>
      habitAddDays(TODAY, -(89 - index)),
    );
    expect(computeHabitStreak({ habit: DAILY, completedDates: dates, today: TODAY })).toBe(90);

    const withoutMiddle = dates.filter((date) => date !== habitAddDays(TODAY, -50));
    expect(
      computeHabitStreak({ habit: DAILY, completedDates: withoutMiddle, today: TODAY }),
    ).toBe(50);
  });

  it("ignore les week-ends en fréquence WEEKDAYS sur 90 jours", () => {
    const rule: HabitFrequencyRule = { frequency: "WEEKDAYS", targetCount: null };
    const dates = Array.from({ length: 90 }, (_, index) =>
      habitAddDays(TODAY, -(89 - index)),
    );
    const weekdays = dates.filter((date) => {
      const day = new Date(`${date}T00:00:00.000Z`).getUTCDay();
      return day !== 0 && day !== 6;
    });

    expect(computeHabitStreak({ habit: rule, completedDates: weekdays, today: TODAY })).toBe(
      weekdays.length,
    );
    expect(weekdays.length).toBeGreaterThan(60);
  });
});
