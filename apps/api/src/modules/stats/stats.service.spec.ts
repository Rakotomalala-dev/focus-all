import { habitAddDays, habitTodayInTimeZone, weekStartOf } from "@focus/contracts";
import { describe, expect, it } from "vitest";
import type { AuthContext } from "../auth/auth-context";
import type { Mailer } from "../auth/mailer";
import type {
  DayCount,
  DaySeconds,
  StatsRepository,
  StatsUserContext,
} from "./stats.repository";
import { StatsService } from "./stats.service";

const USER_ID = "018f3b3c-1a2b-7c3d-8e4f-000000000001";
const WORKSPACE_ID = "018f3b3c-1a2b-7c3d-8e4f-000000000002";
const AUTH: AuthContext = { userId: USER_ID, workspaceId: WORKSPACE_ID };

const TODAY = habitTodayInTimeZone("UTC");
const CURRENT_WEEK = weekStartOf(TODAY, "MONDAY");

class FakeStatsRepository implements StatsRepository {
  completed: readonly DayCount[] = [];
  tracked: readonly DaySeconds[] = [];
  postponed = 0;
  context: StatsUserContext = {
    timezone: "UTC",
    weekStartsOn: "MONDAY",
    email: "stats@focus.local",
  };

  async findUserContext(userId: string): Promise<StatsUserContext | null> {
    return userId === USER_ID ? this.context : null;
  }

  async completedTasksByDay(): Promise<readonly DayCount[]> {
    return this.completed;
  }

  async postponedReminders(): Promise<number> {
    return this.postponed;
  }

  async trackedSecondsByDay(): Promise<readonly DaySeconds[]> {
    return this.tracked;
  }
}

const MAILER: Mailer = {
  sendPasswordReset: async () => undefined,
  sendAccountDeleted: async () => undefined,
  sendWeeklyReview: async () => undefined,
};

function createService(): { service: StatsService; repo: FakeStatsRepository } {
  const repo = new FakeStatsRepository();
  return { service: new StatsService(repo, MAILER), repo };
}

describe("StatsService — bilan hebdomadaire (RF-45)", () => {
  it("renvoie la semaine courante avec sept jours, même vides", async () => {
    const { service } = createService();

    const review = await service.weekly(AUTH);

    expect(review.weekStart).toBe(CURRENT_WEEK);
    expect(review.weekEnd).toBe(habitAddDays(CURRENT_WEEK, 6));
    expect(review.days).toHaveLength(7);
    expect(review.completedTasks).toBe(0);
    expect(review.trackedSeconds).toBe(0);
    expect(review.postponedReminders).toBe(0);
  });

  it("agrège tâches accomplies et temps par jour", async () => {
    const { service, repo } = createService();
    repo.completed = [
      { date: CURRENT_WEEK, count: 2 },
      { date: habitAddDays(CURRENT_WEEK, 3), count: 1 },
    ];
    repo.tracked = [{ date: CURRENT_WEEK, seconds: 1_800 }];

    const review = await service.weekly(AUTH);

    expect(review.completedTasks).toBe(3);
    expect(review.trackedSeconds).toBe(1_800);
    expect(review.days[0]).toEqual({
      date: CURRENT_WEEK,
      completedTasks: 2,
      trackedSeconds: 1_800,
    });
    expect(review.days[3]?.completedTasks).toBe(1);
  });

  it("accepte une semaine explicite et compte les rappels reportés", async () => {
    const { service, repo } = createService();
    repo.postponed = 4;

    const review = await service.weekly(AUTH, "2026-12-07");

    expect(review.weekStart).toBe("2026-12-07");
    expect(review.weekEnd).toBe("2026-12-13");
    expect(review.postponedReminders).toBe(4);
  });

  it("refuse une date de semaine invalide", async () => {
    const { service } = createService();

    await expect(service.weekly(AUTH, "07/12/2026")).rejects.toMatchObject({
      messageKey: "request.invalid_field",
      status: 400,
    });
  });

  it("respecte un début de semaine le dimanche", async () => {
    const { service, repo } = createService();
    repo.context = { timezone: "UTC", weekStartsOn: "SUNDAY", email: "stats@focus.local" };

    const review = await service.weekly(AUTH);

    expect(review.weekStart).toBe(weekStartOf(TODAY, "SUNDAY"));
  });
});
