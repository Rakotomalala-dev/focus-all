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
import type {
  DayCount,
  DaySeconds,
  StatsRepository,
  StatsUserContext,
} from "./stats.repository";
import { STATS_REPOSITORY } from "./stats.repository";

const DAYS_IN_WEEK = 7;
// RF-52 : le résumé part à 8 h locales de l'utilisateur, et le bilan
// hebdomadaire le lundi à la même heure (RF-45).
const DIGEST_LOCAL_HOUR = 8;
const MONDAY = 1;
const MAX_REMEMBERED_DIGESTS = 5_000;

export type DigestRun = {
  readonly dailySummaries: number;
  readonly weeklyReviews: number;
};

function toMap<T>(rows: readonly T[], keyOf: (row: T) => string, valueOf: (row: T) => number): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of rows) {
    map.set(keyOf(row), valueOf(row));
  }
  return map;
}

/** Heure civile 0-23 dans le fuseau de l'utilisateur (jamais celle du serveur). */
export function localHour(timeZone: string, now: Date): number {
  const formatted = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    hourCycle: "h23",
  }).format(now);
  return Number.parseInt(formatted.slice(0, 2), 10);
}

@Injectable()
export class StatsService {
  // Mémoire du processus : un même résumé n'est pas renvoyé deux fois le même
  // jour. Un redémarrage pendant l'heure d'envoi peut donc produire un doublon ;
  // c'est préféré à un envoi multiple à chaque tour (voir docs/03 §9.4).
  private readonly sent = new Set<string>();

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
    return this.buildReview(context, auth.workspaceId, auth.userId, rawWeekStart);
  }

  /**
   * Envoie le bilan de la semaine courante au compte connecté (RF-45).
   * L'envoi explicite reste disponible ; le worker `DigestWorker` l'automatise.
   */
  async emailWeekly(auth: AuthContext): Promise<void> {
    const context = await this.stats.findUserContext(auth.userId);
    if (context === null) {
      throw new DomainError("user.not_found");
    }

    const review = await this.buildReview(context, auth.workspaceId, auth.userId);
    await this.mailer.sendWeeklyReview({
      to: context.email,
      weekStart: review.weekStart,
      weekEnd: review.weekEnd,
      completedTasks: review.completedTasks,
      postponedReminders: review.postponedReminders,
      trackedSeconds: review.trackedSeconds,
    });
  }

  /**
   * Envoie les résumés quotidiens (RF-52) et le bilan hebdomadaire du lundi
   * (RF-45) aux utilisateurs qui ont activé le résumé. Retourne les compteurs
   * réellement envoyés, pour que le worker et les tests observent l'effet.
   */
  async sendDueDigests(now: Date = new Date()): Promise<DigestRun> {
    const recipients = await this.stats.listDigestRecipients();
    let dailySummaries = 0;
    let weeklyReviews = 0;

    for (const recipient of recipients) {
      if (localHour(recipient.timezone, now) !== DIGEST_LOCAL_HOUR) {
        continue;
      }

      const today = habitTodayInTimeZone(recipient.timezone, now);

      const dailyKey = `${recipient.userId}:daily:${today}`;
      if (!this.sent.has(dailyKey)) {
        const load = await this.stats.dueTasksForDay(recipient.workspaceId, today);
        await this.mailer.sendDailySummary({
          to: recipient.email,
          date: today,
          tasksDue: load.tasksDue,
          estimateMinutes: load.estimateMinutes,
        });
        this.remember(dailyKey);
        dailySummaries += 1;
      }

      const isMonday = new Date(`${today}T00:00:00.000Z`).getUTCDay() === MONDAY;
      if (isMonday) {
        const weekStart = weekStartOf(today, recipient.weekStartsOn);
        const weeklyKey = `${recipient.userId}:weekly:${weekStart}`;
        if (!this.sent.has(weeklyKey)) {
          const context = await this.stats.findUserContext(recipient.userId);
          if (context !== null) {
            // RF-45 : la semaine se calcule sur l'instant du run, pas sur
            // l'horloge du serveur, sinon un envoi forcé ou rejoué produit un
            // bilan de la mauvaise semaine.
            const review = await this.buildReview(
              context,
              recipient.workspaceId,
              recipient.userId,
              undefined,
              today,
            );
            await this.mailer.sendWeeklyReview({
              to: context.email,
              weekStart: review.weekStart,
              weekEnd: review.weekEnd,
              completedTasks: review.completedTasks,
              postponedReminders: review.postponedReminders,
              trackedSeconds: review.trackedSeconds,
            });
            this.remember(weeklyKey);
            weeklyReviews += 1;
          }
        }
      }
    }

    return { dailySummaries, weeklyReviews };
  }

  // La mémoire reste bornée : un processus de longue durée ne doit pas garder
  // une clé par utilisateur et par jour indéfiniment.
  private remember(key: string): void {
    if (this.sent.size >= MAX_REMEMBERED_DIGESTS) {
      this.sent.clear();
    }
    this.sent.add(key);
  }

  private async buildReview(
    context: StatsUserContext,
    workspaceId: string,
    userId: string,
    rawWeekStart?: string,
    // Jour civil du run : le worker et les tests fixent l'instant, la route
    // explicite utilise le jour courant.
    today = habitTodayInTimeZone(context.timezone),
  ): Promise<WeeklyReview> {
    const parsed = weeklyReviewQuerySchema.safeParse(
      rawWeekStart === undefined ? {} : { weekStart: rawWeekStart },
    );
    if (!parsed.success) {
      throw new DomainError("request.invalid_field", { field: "weekStart" });
    }

    const weekStart = parsed.data.weekStart ?? weekStartOf(today, context.weekStartsOn);
    const weekEnd = habitAddDays(weekStart, DAYS_IN_WEEK - 1);

    const [completed, postponed, tracked] = await Promise.all([
      this.stats.completedTasksByDay(workspaceId, weekStart, weekEnd, context.timezone),
      this.stats.postponedReminders(workspaceId, userId, weekStart, weekEnd),
      this.stats.trackedSecondsByDay(userId, weekStart, weekEnd, context.timezone),
    ]);

    return this.build(weekStart, weekEnd, completed, postponed, tracked);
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
