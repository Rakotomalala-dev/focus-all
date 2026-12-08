import { habitSummarySchema, type HabitSummary } from "@focus/contracts";
import { describe, expect, it } from "vitest";
import type { HttpClient, HttpQuery, ResponseSchema } from "../http/client";
import { createHabitRepository, HABITS_PATH } from "./habit-repository";

const HABIT: HabitSummary = {
  id: "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e5f",
  userId: "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e60",
  name: "Méditer",
  icon: null,
  frequency: "DAILY",
  targetCount: null,
  completedDates: ["2026-12-07"],
  streak: 1,
  rate: { completed: 1, expected: 30, rate: 1 / 30 },
  checkedToday: true,
  createdAt: "2026-12-06T09:00:00Z",
  updatedAt: "2026-12-07T09:00:00Z",
};

type RecordedCall = {
  readonly method: "get" | "post" | "patch" | "delete";
  readonly path: string;
  readonly body?: unknown;
  readonly query?: HttpQuery;
};

function createRecordingClient(response: unknown) {
  const calls: RecordedCall[] = [];
  const reply = <T>(schema: ResponseSchema<T>): T => schema.parse(response);

  const client: HttpClient = {
    get: async (path, schema, query) => {
      calls.push({ method: "get", path, ...(query === undefined ? {} : { query }) });
      return reply(schema);
    },
    post: async (path, body, schema) => {
      calls.push({ method: "post", path, body });
      return reply(schema);
    },
    patch: async (path, body, schema) => {
      calls.push({ method: "patch", path, body });
      return reply(schema);
    },
    delete: async (path, schema, query) => {
      calls.push({ method: "delete", path, ...(query === undefined ? {} : { query }) });
      return reply(schema);
    },
  };

  return { client, calls };
}

describe("habitRepository", () => {
  it("liste les habitudes avec leur progression", async () => {
    const { client, calls } = createRecordingClient(
      { items: [HABIT], nextCursor: null },
    );

    const page = await createHabitRepository(client).list();

    expect(calls).toEqual([{ method: "get", path: HABITS_PATH }]);
    expect(page.items[0]?.streak).toBe(1);
  });

  it("crée une habitude en laissant le contrat appliquer la fréquence par défaut", async () => {
    const { client, calls } = createRecordingClient(
      habitSummarySchema.parse({ ...HABIT, streak: 0, completedDates: [], checkedToday: false }),
    );

    await createHabitRepository(client).create({ name: "Méditer" });

    expect(calls).toEqual([
      { method: "post", path: HABITS_PATH, body: { name: "Méditer", frequency: "DAILY" } },
    ]);
  });

  it("coche aujourd'hui sans envoyer de date quand elle est omise", async () => {
    const { client, calls } = createRecordingClient(HABIT);

    await createHabitRepository(client).check(HABIT.id);

    expect(calls).toEqual([
      { method: "post", path: `${HABITS_PATH}/${HABIT.id}/check`, body: {} },
    ]);
  });

  it("transmet la date explicite d'une coche", async () => {
    const { client, calls } = createRecordingClient(HABIT);

    await createHabitRepository(client).check(HABIT.id, "2026-12-06");

    expect(calls).toEqual([
      {
        method: "post",
        path: `${HABITS_PATH}/${HABIT.id}/check`,
        body: { date: "2026-12-06" },
      },
    ]);
  });

  it("décoche via une suppression idempotente", async () => {
    const { client, calls } = createRecordingClient(HABIT);

    await createHabitRepository(client).uncheck(HABIT.id, "2026-12-07");

    expect(calls).toEqual([
      {
        method: "delete",
        path: `${HABITS_PATH}/${HABIT.id}/check`,
        query: { date: "2026-12-07" },
      },
    ]);
  });

  it("met à jour la fréquence et l'objectif", async () => {
    const { client, calls } = createRecordingClient(
      habitSummarySchema.parse({
        ...HABIT,
        frequency: "WEEKLY_TARGET",
        targetCount: 3,
      }),
    );

    await createHabitRepository(client).update(HABIT.id, {
      frequency: "WEEKLY_TARGET",
      targetCount: 3,
    });

    expect(calls).toEqual([
      {
        method: "patch",
        path: `${HABITS_PATH}/${HABIT.id}`,
        body: { frequency: "WEEKLY_TARGET", targetCount: 3 },
      },
    ]);
  });
});
