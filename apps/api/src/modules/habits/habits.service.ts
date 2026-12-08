import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import {
  HABIT_RATE_DAYS,
  computeHabitRate,
  computeHabitStreak,
  habitAddDays,
  habitCheckSchema,
  habitDraftSchema,
  habitTodayInTimeZone,
  habitUpdateSchema,
  isoDateSchema,
  uuidSchema,
  type Habit,
  type HabitListResponse,
  type HabitSummary,
  type WeekStart,
} from "@focus/contracts";
import { DomainError } from "../../common/domain-error";
import { describeIssues } from "../../common/zod-issues";
import type { AuthContext } from "../auth/auth-context";
import type { HabitRepository } from "./habit.repository";
import { HABIT_REPOSITORY } from "./habit.repository";

// La série est recalculée à la lecture (RF-43) : un an d'historique suffit à
// couvrir la fenêtre d'affichage et borne la requête.
const HABIT_HISTORY_DAYS = 366;

@Injectable()
export class HabitsService {
  constructor(
    @Inject(HABIT_REPOSITORY) private readonly habits: HabitRepository,
  ) {}

  async list(auth: AuthContext): Promise<HabitListResponse> {
    const { today, weekStartsOn } = await this.today(auth.userId);
    const from = habitAddDays(today, -(HABIT_HISTORY_DAYS - 1));
    const [items, entries] = await Promise.all([
      this.habits.list(auth.userId),
      this.habits.listEntries(auth.userId, from),
    ]);

    const byHabit = new Map<string, string[]>();
    for (const entry of entries) {
      const dates = byHabit.get(entry.habitId);
      if (dates === undefined) {
        byHabit.set(entry.habitId, [entry.date]);
      } else {
        dates.push(entry.date);
      }
    }

    return {
      items: items.map((habit) =>
        this.summarize(habit, byHabit.get(habit.id) ?? [], today, weekStartsOn),
      ),
      nextCursor: null,
    };
  }

  async create(auth: AuthContext, rawBody: unknown): Promise<HabitSummary> {
    const parsed = habitDraftSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }
    const draft = parsed.data;
    const habit = await this.habits.create({
      userId: auth.userId,
      name: draft.name,
      icon: draft.icon ?? null,
      frequency: draft.frequency,
      targetCount: draft.targetCount ?? null,
    });
    const { today, weekStartsOn } = await this.today(auth.userId);
    return this.summarize(habit, [], today, weekStartsOn);
  }

  async update(
    auth: AuthContext,
    rawId: string,
    rawBody: unknown,
  ): Promise<HabitSummary> {
    const id = this.parseId(rawId);
    const habit = await this.habits.findById(id, auth.userId);
    if (habit === null) {
      throw new DomainError("habit.not_found");
    }

    const parsed = habitUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }
    const patch = parsed.data;

    // La mise à jour partielle est revalidée en entier : changer la fréquence
    // sans objectif (ou l'inverse) doit échouer comme à la création. Sortir
    // d'un objectif hebdomadaire efface la cible plutôt que de la conserver.
    const frequency = patch.frequency ?? habit.frequency;
    const icon = patch.icon === undefined ? habit.icon : patch.icon;
    const requestedTarget =
      patch.targetCount === undefined ? habit.targetCount : patch.targetCount;
    const targetCount =
      frequency === "WEEKLY_TARGET" ? requestedTarget : null;

    const merged = habitDraftSchema.safeParse({
      name: patch.name ?? habit.name,
      ...(icon === null ? {} : { icon }),
      frequency,
      ...(targetCount === null ? {} : { targetCount }),
    });
    if (!merged.success) {
      throw new BadRequestException(describeIssues(merged.error.issues));
    }

    const next = merged.data;
    const result = await this.habits.update(id, auth.userId, {
      name: next.name,
      icon: next.icon ?? null,
      frequency: next.frequency,
      targetCount: next.targetCount ?? null,
    });
    if (result === "not_found") {
      throw new DomainError("habit.not_found");
    }
    return this.refreshSummary(auth.userId, result);
  }

  async remove(auth: AuthContext, rawId: string): Promise<void> {
    const removed = await this.habits.softDelete(
      this.parseId(rawId),
      auth.userId,
    );
    if (!removed) {
      throw new DomainError("habit.not_found");
    }
  }

  /** Coche une date (aujourd'hui par défaut) ; deux appels = même résultat. */
  async check(
    auth: AuthContext,
    rawId: string,
    rawBody?: unknown,
  ): Promise<HabitSummary> {
    const id = this.parseId(rawId);
    const parsed = habitCheckSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }
    const habit = await this.habits.findById(id, auth.userId);
    if (habit === null) {
      throw new DomainError("habit.not_found");
    }

    const { today } = await this.today(auth.userId);
    const date = parsed.data.date ?? today;
    if (date > today) {
      throw new DomainError("habit.future_date");
    }

    await this.habits.upsertEntry(id, date);
    return this.refreshSummary(auth.userId, habit);
  }

  async uncheck(
    auth: AuthContext,
    rawId: string,
    rawDate?: string,
  ): Promise<HabitSummary> {
    const id = this.parseId(rawId);
    const habit = await this.habits.findById(id, auth.userId);
    if (habit === null) {
      throw new DomainError("habit.not_found");
    }

    const { today } = await this.today(auth.userId);
    const date = this.parseDate(rawDate) ?? today;
    await this.habits.removeEntry(id, date);
    return this.refreshSummary(auth.userId, habit);
  }

  private async refreshSummary(
    userId: string,
    habit: Habit,
  ): Promise<HabitSummary> {
    const { today, weekStartsOn } = await this.today(userId);
    const from = habitAddDays(today, -(HABIT_HISTORY_DAYS - 1));
    const dates = await this.habits.listEntriesForHabit(habit.id, from);
    return this.summarize(habit, dates, today, weekStartsOn);
  }

  private summarize(
    habit: Habit,
    completedDates: readonly string[],
    today: string,
    weekStartsOn: WeekStart,
  ): HabitSummary {
    const rule = {
      frequency: habit.frequency,
      targetCount: habit.targetCount,
    };
    return {
      ...habit,
      completedDates: [...completedDates].sort(),
      streak: computeHabitStreak({
        habit: rule,
        completedDates,
        today,
        weekStartsOn,
      }),
      rate: computeHabitRate({
        habit: rule,
        completedDates,
        today,
        days: HABIT_RATE_DAYS,
      }),
      checkedToday: completedDates.includes(today),
    };
  }

  private async today(
    userId: string,
  ): Promise<{ readonly today: string; readonly weekStartsOn: WeekStart }> {
    const context = await this.habits.findUserContext(userId);
    if (context === null) {
      throw new DomainError("user.not_found");
    }
    return {
      today: habitTodayInTimeZone(context.timezone),
      weekStartsOn: context.weekStartsOn,
    };
  }

  private parseId(rawId: string): string {
    const parsed = uuidSchema.safeParse(rawId);
    if (!parsed.success) {
      throw new DomainError("request.invalid_field", { field: "id" });
    }
    return parsed.data;
  }

  private parseDate(rawDate: string | undefined): string | undefined {
    if (rawDate === undefined) {
      return undefined;
    }
    const parsed = isoDateSchema.safeParse(rawDate);
    if (!parsed.success) {
      throw new DomainError("request.invalid_field", { field: "date" });
    }
    return parsed.data;
  }
}
