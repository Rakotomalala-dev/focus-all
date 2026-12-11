import { habitAddDays, habitTodayInTimeZone, weekStartOf } from "@focus/contracts";
import { describe, expect, it } from "vitest";
import type { AuthContext } from "../auth/auth-context";
import type { Mailer } from "../auth/mailer";
import type {
  DayCount,
  DayLoad,
  DaySeconds,
  DigestRecipient,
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
  recipients: readonly DigestRecipient[] = [];
  dayLoad: DayLoad = { tasksDue: 0, estimateMinutes: 0 };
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

  async listDigestRecipients(): Promise<readonly DigestRecipient[]> {
    return this.recipients;
  }

  async dueTasksForDay(): Promise<DayLoad> {
    return this.dayLoad;
  }
}

type CapturedMailer = {
  readonly mailer: Mailer;
  readonly dailySummaries: { to: string; date: string; tasksDue: number; estimateMinutes: number }[];
  readonly weeklyReviews: {
    to: string;
    weekStart: string;
    weekEnd: string;
    completedTasks: number;
    postponedReminders: number;
    trackedSeconds: number;
  }[];
};

function captureMailer(): CapturedMailer {
  const dailySummaries: { to: string; date: string; tasksDue: number; estimateMinutes: number }[] = [];
  const weeklyReviews: {
    to: string;
    weekStart: string;
    weekEnd: string;
    completedTasks: number;
    postponedReminders: number;
    trackedSeconds: number;
  }[] = [];
  return {
    dailySummaries,
    weeklyReviews,
    mailer: {
      sendPasswordReset: async () => undefined,
      sendAccountDeleted: async () => undefined,
      sendDailySummary: async (input) => {
        dailySummaries.push(input);
      },
      sendWeeklyReview: async (input) => {
        weeklyReviews.push(input);
      },
      sendWorkspaceInvitation: async () => undefined,
    },
  };
}

const MAILER: Mailer = captureMailer().mailer;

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

describe("StatsService — résumés automatiques (RF-45/RF-52)", () => {
  const RECIPIENT: DigestRecipient = {
    userId: USER_ID,
    workspaceId: WORKSPACE_ID,
    email: "stats@focus.local",
    timezone: "UTC",
    weekStartsOn: "MONDAY",
    dailySummaryEnabled: true,
  };
  // 7 décembre 2026 est un lundi.
  const MONDAY_8 = new Date("2026-12-07T08:00:00.000Z");

  function serviceWithRecipient(): ReturnType<typeof captureMailer> & {
    service: StatsService;
    repo: FakeStatsRepository;
  } {
    const captured = captureMailer();
    const repo = new FakeStatsRepository();
    repo.recipients = [RECIPIENT];
    repo.dayLoad = { tasksDue: 3, estimateMinutes: 90 };
    return { ...captured, service: new StatsService(repo, captured.mailer), repo };
  }

  it("envoie le résumé quotidien et le bilan le lundi à 8 h locales", async () => {
    const { service, dailySummaries, weeklyReviews } = serviceWithRecipient();

    expect(await service.sendDueDigests(MONDAY_8)).toEqual({
      dailySummaries: 1,
      weeklyReviews: 1,
    });
    expect(dailySummaries[0]).toMatchObject({
      to: "stats@focus.local",
      date: "2026-12-07",
      tasksDue: 3,
      estimateMinutes: 90,
    });
    expect(weeklyReviews).toHaveLength(1);
  });

  it("n'envoie qu'une fois les mêmes résumés", async () => {
    const { service, dailySummaries, weeklyReviews } = serviceWithRecipient();

    await service.sendDueDigests(MONDAY_8);
    expect(await service.sendDueDigests(MONDAY_8)).toEqual({
      dailySummaries: 0,
      weeklyReviews: 0,
    });
    expect(dailySummaries).toHaveLength(1);
    expect(weeklyReviews).toHaveLength(1);
  });

  it("n'envoie rien hors de 8 h locales", async () => {
    const { service, dailySummaries, weeklyReviews } = serviceWithRecipient();

    expect(await service.sendDueDigests(new Date("2026-12-07T09:00:00.000Z"))).toEqual({
      dailySummaries: 0,
      weeklyReviews: 0,
    });
    expect(dailySummaries).toHaveLength(0);
    expect(weeklyReviews).toHaveLength(0);
  });

  it("n'envoie le bilan qu'un lundi", async () => {
    const { service, weeklyReviews } = serviceWithRecipient();

    expect(await service.sendDueDigests(new Date("2026-12-08T08:00:00.000Z"))).toEqual({
      dailySummaries: 1,
      weeklyReviews: 0,
    });
    expect(weeklyReviews).toHaveLength(0);
  });
});
