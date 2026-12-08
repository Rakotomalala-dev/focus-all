import { randomBytes } from "node:crypto";
import { performance } from "node:perf_hooks";
import { PrismaClient, type Prisma } from "@prisma/client";
import { syncPullResponseSchema } from "@focus/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { uuidV7 } from "../../src/common/uuid-v7";
import { loadRootEnv } from "../../src/config/load-env";
import { startTestApi, type HttpResult, type TestApi, type TestWorkspace } from "../helpers/test-api";

// Harnais de mesure des RNF de performance (doc 02 §16). Il passe par la vraie
// application (Fastify + Nest + Prisma) et par la vraie base : on mesure la
// latence du chemin complet, pas celle d'un mock.
//
// Ce harnais est volontairement hors de `pnpm test` : il insère 10 000 lignes et
// prend ~400 mesures. Lancement : `pnpm --filter @focus/api perf:p95`.
//
// Ce qu'il ne mesure pas, faute de matériel ici : RNF-01 (démarrage Android,
// trace de démarrage), RNF-02 (Lighthouse CI), RNF-07 (fps de défilement,
// profilage), RNF-08 (taille APK, build EAS), RNF-09 (mémoire, profilage natif).
// Le rapport les liste explicitement pour qu'aucun de ces seuils ne passe pour
// vérifié.

const TASK_COUNT = 10_000;
const WARMUP_RUNS = 3;
const SAMPLES = 30;

// Seuils du cahier des charges (doc 02 §16), en millisecondes.
const THRESHOLD_READS_MS = 200;
const THRESHOLD_WRITES_MS = 350;
const THRESHOLD_SEARCH_MS = 150;
const THRESHOLD_SYNC_MS = 5_000;

// Le seed écrit 10 000 tâches : hors base locale jetable, c'est une action
// destructive qu'un agent n'a pas à déclencher par accident (AGENTS O7).
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

function assertDisposableDatabase(): string {
  const raw = process.env.DATABASE_URL;
  if (raw === undefined || raw.length === 0) {
    throw new Error(
      "DATABASE_URL est requis : le harnais a besoin d'une base migrée (doc 03 §2.4).",
    );
  }

  const url = new URL(raw);
  if (LOOPBACK_HOSTS.has(url.hostname)) {
    return url.hostname;
  }

  if (process.env.PERF_ALLOW_REMOTE === "1") {
    return url.hostname;
  }

  throw new Error(
    `Base refusée (${url.hostname}) : le harnais insère ${String(TASK_COUNT)} tâches et supprime son workspace. ` +
      "Utiliser un Postgres local, ou une base jetable avec PERF_ALLOW_REMOTE=1.",
  );
}

type Sample = {
  readonly rnf: string;
  readonly label: string;
  readonly durations: readonly number[];
  readonly thresholdMs: number;
};

function percentile(durations: readonly number[], ratio: number): number {
  const sorted = [...durations].sort((left, right) => left - right);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(ratio * sorted.length) - 1));
  return sorted[index] ?? 0;
}

// L'index est monotone sur toute la mesure, échauffements compris : une écriture
// consomme sa cible (version incrémentée), donc rejouer l'index 0 après un
// échauffement ferait échouer le `If-Match` suivant.
async function measure(
  rnf: string,
  label: string,
  thresholdMs: number,
  run: (index: number) => Promise<void>,
): Promise<Sample> {
  let step = 0;
  for (; step < WARMUP_RUNS; step += 1) {
    await run(step);
  }

  const durations: number[] = [];
  for (let sample = 0; sample < SAMPLES; sample += 1, step += 1) {
    const startedAt = performance.now();
    await run(step);
    durations.push(performance.now() - startedAt);
  }

  return { rnf, label, durations, thresholdMs };
}

async function expectStatus(
  pending: Promise<HttpResult>,
  expected: number,
): Promise<HttpResult> {
  const result = await pending;
  if (result.status !== expected) {
    const body: unknown = result.body;
    const code =
      typeof body === "object" && body !== null && "code" in body && typeof body.code === "string"
        ? ` (${body.code})`
        : "";
    throw new Error(`HTTP ${String(result.status)} au lieu de ${String(expected)}${code}`);
  }
  return result;
}

function formatRow(sample: Sample): string {
  const p50 = percentile(sample.durations, 0.5);
  const p95 = percentile(sample.durations, 0.95);
  const p99 = percentile(sample.durations, 0.99);
  const verdict = p95 <= sample.thresholdMs ? "OK" : "DÉPASSÉ";

  return [
    sample.rnf.padEnd(6),
    sample.label.padEnd(34),
    `n=${String(sample.durations.length).padStart(2)}`,
    `p50=${p50.toFixed(1).padStart(7)}`,
    `p95=${p95.toFixed(1).padStart(7)}`,
    `p99=${p99.toFixed(1).padStart(7)}`,
    `seuil=${String(sample.thresholdMs).padStart(5)}`,
    verdict,
  ].join(" | ");
}

type SeedContext = {
  readonly projectId: string;
  readonly taskIds: readonly string[];
};

// Insertion directe : elle ne fait pas partie des mesures, elle prépare le
// volume. Les écritures mesurées, elles, passent par HTTP.
async function seedTasks(
  prisma: PrismaClient,
  workspace: TestWorkspace,
): Promise<SeedContext> {
  const projectId = uuidV7();
  await prisma.project.create({
    data: { id: projectId, workspaceId: workspace.workspaceId, name: "Perf p95" },
  });

  const taskIds: string[] = [];
  const chunkSize = 500;
  const today = Date.UTC(2026, 0, 1);

  for (let start = 0; start < TASK_COUNT; start += chunkSize) {
    const rows: Prisma.TaskCreateManyInput[] = [];

    for (let offset = 0; offset < chunkSize && start + offset < TASK_COUNT; offset += 1) {
      const position = start + offset;
      const id = uuidV7();
      taskIds.push(id);

      const status: "TODO" | "IN_PROGRESS" | "DONE" =
        position % 11 === 0 ? "DONE" : position % 5 === 0 ? "IN_PROGRESS" : "TODO";
      const priority: "NONE" | "LOW" | "MEDIUM" | "HIGH" | "URGENT" =
        position % 17 === 0 ? "URGENT" : position % 7 === 0 ? "HIGH" : "NONE";
      // 1 % des descriptions porte un jeton unique : la recherche sélective doit
      // rester sous le seuil sans profiter d'un index vide.
      const description =
        position % 100 === 0
          ? `Description p95marqueur ${String(position)}`
          : `Description ordinaire de la tâche ${String(position)}`;

      rows.push({
        id,
        workspaceId: workspace.workspaceId,
        projectId: position % 4 === 0 ? null : projectId,
        title: `Tâche seed ${String(position)}`,
        description,
        status,
        priority,
        dueDate: new Date(today + (position % 30) * 86_400_000),
        completedAt: status === "DONE" ? new Date(today) : null,
        sortOrder: position + 1,
        tagIds: [],
        reminders: [],
        reminderOffsets: [],
      });
    }

    await prisma.task.createMany({ data: rows });
  }

  return { projectId, taskIds };
}

describe("p95 des RNF mesurables (RNF-03 à RNF-06)", () => {
  let api: TestApi;
  let prisma: PrismaClient;
  let seed: SeedContext;
  let authorization = "";

  beforeAll(async () => {
    loadRootEnv();
    const host = assertDisposableDatabase();

    api = await startTestApi();
    const workspace = await api.createWorkspace("perf-p95");
    authorization = await api.bearerToken(workspace);

    prisma = new PrismaClient();
    const seededAt = performance.now();
    seed = await seedTasks(prisma, workspace);
    const seedSeconds = (performance.now() - seededAt) / 1000;

    process.stdout.write(
      [
        `Base : ${host} · ${String(TASK_COUNT)} tâches insérées en ${seedSeconds.toFixed(1)} s`,
        `Échantillons : ${String(SAMPLES)} par mesure, ${String(WARMUP_RUNS)} échauffements ignorés`,
        "",
      ].join("\n"),
    );
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await api?.close();
  });

  it("mesure les lectures, écritures, recherche et synchronisation sous leurs seuils", async () => {
    const readTaskId = seed.taskIds[0] ?? "";
    const detailPath = `/api/v1/tasks/${readTaskId}`;
    const kanbanPath = `/api/v1/views/kanban?projectId=${seed.projectId}`;
    const search = (query: string): string =>
      `/api/v1/tasks?q=${encodeURIComponent(query)}&limit=50`;

    // Écritures mesurées : les cibles sont créées avant la mesure pour que le
    // PATCH ne mesure que la mise à jour, pas la création. Chaque mesure a son
    // propre jeu de cibles : les échauffements incrémentent la version, donc
    // réutiliser les mêmes ids ferait échouer le second `If-Match`.
    async function createTargets(prefix: string): Promise<readonly string[]> {
      const ids: string[] = [];
      for (let index = 0; index < SAMPLES + WARMUP_RUNS; index += 1) {
        const created = await expectStatus(
          api.request("/api/v1/tasks", {
            method: "POST",
            authorization,
            body: { title: `${prefix} ${String(index)}` },
          }),
          201,
        );
        const body: unknown = created.body;
        const id =
          typeof body === "object" && body !== null && "id" in body && typeof body.id === "string"
            ? body.id
            : "";
        if (id.length === 0) {
          throw new Error("Création de cible sans id : la mesure d'écriture serait fausse.");
        }
        ids.push(id);
      }
      return ids;
    }

    const patchTargets = await createTargets("Cible update");
    const completeTargets = await createTargets("Cible complete");

    // Le journal contient déjà les écritures de préparation : on part de sa fin,
    // sinon le pull de mesure resterait bloqué sur les plus anciens changements.
    let syncCursor = 0;
    for (;;) {
      const drained = await expectStatus(
        api.request(`/api/v1/sync/pull?since=${String(syncCursor)}&limit=100`, { authorization }),
        200,
      );
      const page = syncPullResponseSchema.parse(drained.body);
      syncCursor = page.nextCursor;
      if (!page.hasMore) {
        break;
      }
    }

    const samples: readonly Sample[] = [
      await measure("RNF-03", "lecture liste paginée (50)", THRESHOLD_READS_MS, async () => {
        await expectStatus(
          api.request("/api/v1/tasks?limit=50", { authorization }),
          200,
        );
      }),
      await measure("RNF-03", "lecture détail de tâche", THRESHOLD_READS_MS, async () => {
        await expectStatus(api.request(detailPath, { authorization }), 200);
      }),
      await measure("RNF-03", "vue Aujourd'hui", THRESHOLD_READS_MS, async () => {
        await expectStatus(api.request("/api/v1/views/today", { authorization }), 200);
      }),
      await measure("RNF-03", "vue À venir", THRESHOLD_READS_MS, async () => {
        await expectStatus(api.request("/api/v1/views/upcoming", { authorization }), 200);
      }),
      await measure("RNF-03", "vue Kanban (projet)", THRESHOLD_READS_MS, async () => {
        await expectStatus(api.request(kanbanPath, { authorization }), 200);
      }),
      await measure("RNF-03", "projets et tags", THRESHOLD_READS_MS, async () => {
        await expectStatus(api.request("/api/v1/projects", { authorization }), 200);
        await expectStatus(api.request("/api/v1/tags", { authorization }), 200);
      }),
      await measure("RNF-04", "création de tâche", THRESHOLD_WRITES_MS, async (index) => {
        await expectStatus(
          api.request("/api/v1/tasks", {
            method: "POST",
            authorization,
            body: { title: `Écriture p95 ${String(index)} ${randomBytes(4).toString("hex")}` },
          }),
          201,
        );
      }),
      await measure("RNF-04", "mise à jour (If-Match)", THRESHOLD_WRITES_MS, async (index) => {
        const id = patchTargets[index] ?? "";
        await expectStatus(
          api.request(`/api/v1/tasks/${id}`, {
            method: "PATCH",
            authorization,
            headers: { "if-match": '"0"' },
            body: { title: `Renommée ${String(index)}` },
          }),
          200,
        );
      }),
      await measure("RNF-04", "complétion de tâche", THRESHOLD_WRITES_MS, async (index) => {
        const id = completeTargets[index] ?? "";
        await expectStatus(
          api.request(`/api/v1/tasks/${id}`, {
            method: "PATCH",
            authorization,
            headers: { "if-match": '"0"' },
            body: { status: "DONE" },
          }),
          200,
        );
      }),
      await measure("RNF-05", "recherche sélective (1 %)", THRESHOLD_SEARCH_MS, async () => {
        await expectStatus(api.request(search("p95marqueur"), { authorization }), 200);
      }),
      await measure("RNF-05", "recherche large (tache)", THRESHOLD_SEARCH_MS, async () => {
        await expectStatus(api.request(search("tache"), { authorization }), 200);
      }),
      await measure(
        "RNF-06",
        "push → pull (mutation visible)",
        THRESHOLD_SYNC_MS,
        async () => {
          const entityId = uuidV7();
          await expectStatus(
            api.request("/api/v1/sync/push", {
              method: "POST",
              authorization,
              body: {
                mutations: [
                  {
                    clientMutationId: uuidV7(),
                    entityType: "task",
                    entityId,
                    operation: "CREATE",
                    payload: { title: "Mutation p95" },
                  },
                ],
              },
            }),
            200,
          );

          const pulled = await expectStatus(
            api.request(`/api/v1/sync/pull?since=${String(syncCursor)}&limit=100`, {
              authorization,
            }),
            200,
          );
          const page = syncPullResponseSchema.parse(pulled.body);
          syncCursor = page.nextCursor;

          if (!page.changes.some((change) => change.entityId === entityId)) {
            throw new Error("La mutation poussée n'apparaît pas dans le pull : RNF-06 faussé.");
          }
        },
      ),
    ];

    const failures = samples.filter(
      (sample) => percentile(sample.durations, 0.95) > sample.thresholdMs,
    );

    const report = [
      "RNF    | mesure                             | n   |     p50 |     p95 |     p99 | seuil | verdict",
      ...samples.map(formatRow),
      "",
      "Non mesuré par ce harnais (voir doc 03 §8.4) :",
      "  RNF-01 démarrage Android ... trace de démarrage sur appareil",
      "  RNF-02 interactif web ...... Lighthouse CI sur le build web",
      "  RNF-07 fluidité des listes . profilage (fps), pas une latence serveur",
      "  RNF-08 taille APK .......... artefact EAS Build",
      "  RNF-09 mémoire app ......... profilage natif, session de 30 min",
    ].join("\n");

    process.stdout.write(`${report}\n`);

    expect(failures.map((sample) => `${sample.rnf} ${sample.label}`)).toEqual([]);
  });
});
