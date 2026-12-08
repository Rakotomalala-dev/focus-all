import { BadRequestException } from "@nestjs/common";
import {
  habitAddDays,
  habitTodayInTimeZone,
  type Habit,
  type HabitFrequency,
  type WeekStart,
} from "@focus/contracts";
import { describe, expect, it } from "vitest";
import type { AuthContext } from "../auth/auth-context";
import type {
  HabitDraft,
  HabitEntryDate,
  HabitPatch,
  HabitRepository,
  HabitUserContext,
} from "./habit.repository";
import { HabitsService } from "./habits.service";

const USER_ID = "018f3b3c-1a2b-7c3d-8e4f-000000000001";
const WORKSPACE_ID = "018f3b3c-1a2b-7c3d-8e4f-000000000002";
const AUTH: AuthContext = { userId: USER_ID, workspaceId: WORKSPACE_ID };

const TODAY = habitTodayInTimeZone("UTC");

class FakeHabitRepository implements HabitRepository {
  private readonly habits = new Map<string, Habit>();
  private readonly deleted = new Set<string>();
  private readonly entries = new Set<string>();
  private readonly context: HabitUserContext = {
    timezone: "UTC",
    weekStartsOn: "MONDAY" satisfies WeekStart,
  };
  private sequence = 0;

  async list(userId: string): Promise<readonly Habit[]> {
    return [...this.habits.values()].filter(
      (habit) => habit.userId === userId && !this.deleted.has(habit.id),
    );
  }

  async findById(id: string, userId: string): Promise<Habit | null> {
    const habit = this.habits.get(id);
    return habit === undefined || habit.userId !== userId || this.deleted.has(id)
      ? null
      : habit;
  }

  async create(draft: HabitDraft): Promise<Habit> {
    this.sequence += 1;
    const now = new Date().toISOString();
    const habit: Habit = {
      id: `018f3b3c-1a2b-7c3d-8e4f-00000000010${this.sequence}`,
      userId: draft.userId,
      name: draft.name,
      icon: draft.icon,
      frequency: draft.frequency,
      targetCount: draft.targetCount,
      createdAt: now,
      updatedAt: now,
    };
    this.habits.set(habit.id, habit);
    return habit;
  }

  async update(
    id: string,
    userId: string,
    patch: HabitPatch,
  ): Promise<Habit | "not_found"> {
    const habit = await this.findById(id, userId);
    if (habit === null) return "not_found";
    const next: Habit = {
      ...habit,
      ...(patch.name === undefined ? {} : { name: patch.name }),
      ...(patch.icon === undefined ? {} : { icon: patch.icon }),
      ...(patch.frequency === undefined ? {} : { frequency: patch.frequency }),
      ...(patch.targetCount === undefined
        ? {}
        : { targetCount: patch.targetCount }),
      updatedAt: new Date().toISOString(),
    };
    this.habits.set(id, next);
    return next;
  }

  async softDelete(id: string, userId: string): Promise<boolean> {
    const habit = await this.findById(id, userId);
    if (habit === null) return false;
    this.deleted.add(id);
    return true;
  }

  async listEntries(
    userId: string,
    from: string,
  ): Promise<readonly HabitEntryDate[]> {
    const owned = new Set(
      [...this.habits.values()]
        .filter(
          (habit) => habit.userId === userId && !this.deleted.has(habit.id),
        )
        .map((habit) => habit.id),
    );
    return [...this.entries]
      .map((key) => key.split(":"))
      .filter(([habitId]) => habitId !== undefined && owned.has(habitId))
      .map(([habitId, date]) => ({ habitId: habitId as string, date: date as string }))
      .filter((entry) => entry.date >= from);
  }

  async listEntriesForHabit(
    habitId: string,
    from: string,
  ): Promise<readonly string[]> {
    return [...this.entries]
      .filter((key) => key.startsWith(`${habitId}:`))
      .map((key) => key.slice(habitId.length + 1))
      .filter((date) => date >= from)
      .sort();
  }

  async upsertEntry(habitId: string, date: string): Promise<void> {
    this.entries.add(`${habitId}:${date}`);
  }

  async removeEntry(habitId: string, date: string): Promise<void> {
    this.entries.delete(`${habitId}:${date}`);
  }

  async findUserContext(userId: string): Promise<HabitUserContext | null> {
    return userId === USER_ID ? this.context : null;
  }
}

function createService(): HabitsService {
  return new HabitsService(new FakeHabitRepository());
}

async function createHabit(
  service: HabitsService,
  frequency: HabitFrequency = "DAILY",
  targetCount?: number,
) {
  return service.create(AUTH, {
    name: "Méditer",
    frequency,
    ...(targetCount === undefined ? {} : { targetCount }),
  });
}

describe("HabitsService", () => {
  it("crée une habitude et renvoie une progression vide", async () => {
    const habit = await createHabit(createService());

    expect(habit.name).toBe("Méditer");
    expect(habit.frequency).toBe("DAILY");
    expect(habit.targetCount).toBeNull();
    expect(habit.streak).toBe(0);
    expect(habit.checkedToday).toBe(false);
    expect(habit.rate).toEqual({ completed: 0, expected: 30, rate: 0 });
  });

  it("coche de façon idempotente : deux appels ne créent qu'une entrée", async () => {
    const service = createService();
    const habit = await createHabit(service);

    await service.check(AUTH, habit.id);
    const second = await service.check(AUTH, habit.id);

    expect(second.completedDates).toEqual([TODAY]);
    expect(second.checkedToday).toBe(true);
    expect(second.streak).toBe(1);
  });

  it("calcule la série sur les jours consécutifs cochés", async () => {
    const service = createService();
    const habit = await createHabit(service);

    for (const offset of [2, 1, 0]) {
      await service.check(AUTH, habit.id, {
        date: habitAddDays(TODAY, -offset),
      });
    }

    const list = await service.list(AUTH);
    expect(list.items[0]?.streak).toBe(3);
    expect(list.items[0]?.rate.completed).toBe(3);
  });

  it("décoche une date sans produire d'erreur", async () => {
    const service = createService();
    const habit = await createHabit(service);

    await service.check(AUTH, habit.id);
    const unchecked = await service.uncheck(AUTH, habit.id);

    expect(unchecked.checkedToday).toBe(false);
    expect(unchecked.completedDates).toEqual([]);
  });

  it("refuse de cocher une date future", async () => {
    const service = createService();
    const habit = await createHabit(service);

    await expect(
      service.check(AUTH, habit.id, { date: habitAddDays(TODAY, 1) }),
    ).rejects.toMatchObject({ messageKey: "habit.future_date", status: 400 });
  });

  it("refuse une date mal formée", async () => {
    const service = createService();
    const habit = await createHabit(service);

    await expect(
      service.check(AUTH, habit.id, { date: "07/12/2026" }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("ignore les habitudes supprimées et reste isolé par utilisateur", async () => {
    const service = createService();
    const habit = await createHabit(service);
    await service.check(AUTH, habit.id);

    await service.remove(AUTH, habit.id);

    expect((await service.list(AUTH)).items).toEqual([]);
    await expect(service.check(AUTH, habit.id)).rejects.toMatchObject({
      messageKey: "habit.not_found",
      status: 404,
    });
  });

  it("exige un objectif quand la fréquence devient hebdomadaire", async () => {
    const service = createService();
    const habit = await createHabit(service);

    await expect(
      service.update(AUTH, habit.id, { frequency: "WEEKLY_TARGET" }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("efface l'objectif en revenant à une fréquence quotidienne", async () => {
    const service = createService();
    const habit = await createHabit(service, "WEEKLY_TARGET", 3);

    const updated = await service.update(AUTH, habit.id, {
      frequency: "DAILY",
    });

    expect(updated.frequency).toBe("DAILY");
    expect(updated.targetCount).toBeNull();
  });

  it("refuse un champ inconnu à la mise à jour", async () => {
    const service = createService();
    const habit = await createHabit(service);

    await expect(
      service.update(AUTH, habit.id, { streak: 42 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("renvoie 400 sur un identifiant qui n'est pas un uuid", async () => {
    const service = createService();

    await expect(service.check(AUTH, "abc")).rejects.toMatchObject({
      messageKey: "request.invalid_field",
      status: 400,
    });
  });
});
