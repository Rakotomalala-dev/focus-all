import { Inject, Injectable } from "@nestjs/common";
import {
  habitAddDays,
  habitTodayInTimeZone,
  weekStartOf,
  weeklyReviewQuerySchema,
  weeklyReviewSchema,
  type WeeklyReview,
} from "@focus/contracts";
import { DomainError } from "../../common/domain-error";
import type { AuthContext } from "../auth/auth-context";
import { MAILER, type Mailer } from "../auth/mailer";
import type { DayCount, DaySeconds, StatsRepository } from "./stats.repository";
import { STATS_REPOSITORY } from "./stats.repository";

const DAYS_IN_WEEK = 7;

function toMap<T>(rows: readonly T[], keyOf: (row: T) => string, valueOf: (row: T) => number): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of rows) {
    map.set(keyOf(row), valueOf(row));
  }
  return map;
}

@Injectable()
export class StatsService {
  constructor(
    @Inject(STATS_REPOSITORY) private readonly stats: StatsRepository,
    @Inject(MAILER) private readonly mailer: Mailer,
  ) {}

  /** Bilan de la semaine contenant `rawWeekStart`, ou de la semaine courante. */
  async weekly(auth: AuthContext, rawWeekStart?: string): Promise<WeeklyReview> {
    const context = await this.stats.findUserContext(auth.userId);
    if (context === null) {
      throw new DomainError("user.not_found");
    }

    const parsed = weeklyReviewQuerySchema.safeParse(
      rawWeekStart === undefined ? {} : { weekStart: rawWeekStart },
    );
    if (!parsed.success) {
      throw new DomainError("request.invalid_field", { field: "weekStart" });
    }

    const today = habitTodayInTimeZone(context.timezone);
    const weekStart =
      parsed.data.weekStart ?? weekStartOf(today, context.weekStartsOn);
    const weekEnd = habitAddDays(weekStart, DAYS_IN_WEEK - 1);

    const [completed, postponed, tracked] = await Promise.all([
      this.stats.completedTasksByDay(
        auth.workspaceId,
        weekStart,
        weekEnd,
        context.timezone,
      ),
      this.stats.postponedReminders(auth.workspaceId, auth.userId, weekStart, weekEnd),
      this.stats.trackedSecondsByDay(
        auth.userId,
        weekStart,
        weekEnd,
        context.timezone,
      ),
    ]);

    return this.build(weekStart, weekEnd, completed, postponed, tracked);
  }

  /**
   * Envoie le bilan de la semaine courante au compte connecté (RF-45).
   * L'envoi est une action explicite, donc rejouable et testable ; la
   * planification d'un envoi automatique reste du ressort du produit.
   */
  async emailWeekly(auth: AuthContext): Promise<void> {
    const context = await this.stats.findUserContext(auth.userId);
    if (context === null) {
      throw new DomainError("user.not_found");
    }

    const review = await this.weekly(auth);
    await this.mailer.sendWeeklyReview({
      to: context.email,
      weekStart: review.weekStart,
      weekEnd: review.weekEnd,
      completedTasks: review.completedTasks,
      postponedReminders: review.postponedReminders,
      trackedSeconds: review.trackedSeconds,
    });
  }

  // Les sept jours sont toujours présents : un jour vide est une information,
  // et le client n'a aucune arithmétique de dates à refaire.
  private build(
    weekStart: string,
    weekEnd: string,
    completed: readonly DayCount[],
    postponedReminders: number,
    tracked: readonly DaySeconds[],
  ): WeeklyReview {
    const completedByDay = toMap(
      completed,
      (row) => row.date,
      (row) => row.count,
    );
    const trackedByDay = toMap(
      tracked,
      (row) => row.date,
      (row) => row.seconds,
    );

    const days = Array.from({ length: DAYS_IN_WEEK }, (_, index) => {
      const date = habitAddDays(weekStart, index);
      return {
        date,
        completedTasks: completedByDay.get(date) ?? 0,
        trackedSeconds: trackedByDay.get(date) ?? 0,
      };
    });

    return weeklyReviewSchema.parse({
      weekStart,
      weekEnd,
      completedTasks: days.reduce((total, day) => total + day.completedTasks, 0),
      postponedReminders,
      trackedSeconds: days.reduce((total, day) => total + day.trackedSeconds, 0),
      days,
    });
  }
}
