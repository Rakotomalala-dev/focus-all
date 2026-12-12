import { taskListResponseSchema, type TaskSort } from "@focus/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  startTestApi,
  type HttpResult,
  type RequestOptions,
  type TestApi,
} from "../../../test/helpers/test-api";

// RNF-05 : la recherche plein texte passe par une page SQL (`searchPageIds`),
// alors que le reste de la liste passe par Prisma. Ce spec compare les deux
// chemins sur les MÊMES données : le jeton est présent dans chaque tâche du
// workspace, donc `q=Refpondiv` doit rendre exactement la liste sans recherche.
// Toute divergence future (filtre, tri, curseur) casse cette égalité.
let api: TestApi;
let authorization = "";

const TOKEN = "Refpondiv";

function request(
  path: string,
  options?: Omit<RequestOptions, "authorization">,
): Promise<HttpResult> {
  return api.request(path, { ...options, authorization });
}

async function createTask(payload: Record<string, unknown>): Promise<string> {
  const result = await request("/api/v1/tasks", { method: "POST", body: payload });
  expect(result.status).toBe(201);
  return (result.body as { id: string }).id;
}

async function patchTask(
  id: string,
  version: number,
  body: Record<string, unknown>,
): Promise<void> {
  const result = await request(`/api/v1/tasks/${id}`, {
    method: "PATCH",
    body: { ...body, version },
  });
  expect(result.status).toBe(200);
}

// Parcourt toutes les pages et rend la suite d'ids dans l'ordre reçu.
async function traversal(path: string): Promise<readonly string[]> {
  const ids: string[] = [];
  let cursor: string | null = null;

  for (let page = 0; page < 20; page += 1) {
    const suffix = cursor === null ? "" : `&cursor=${encodeURIComponent(cursor)}`;
    const result = await request(`${path}${suffix}`);
    expect(result.status).toBe(200);
    const parsed = taskListResponseSchema.parse(result.body);
    ids.push(...parsed.items.map((task) => task.id));
    if (parsed.nextCursor === null) {
      return ids;
    }
    cursor = parsed.nextCursor;
  }

  throw new Error("Pagination sans fin : le curseur ne progresse plus.");
}

let projectId = "";
let tagId = "";

// Le montage enchaîne 17 appels HTTP (~3 s chacun sur une base distante) :
// au-delà du plafond global de 60 s, le hook échoue sans qu'aucune assertion
// ne soit en cause. Le délai reste borné pour garder une garde anti-blocage.
const SETUP_TIMEOUT_MS = 240_000;

beforeAll(async () => {
  api = await startTestApi();
  authorization = await api.bearerToken(await api.createWorkspace("search-parity"));

  const project = await request("/api/v1/projects", {
    method: "POST",
    body: { name: "Parité" },
  });
  expect(project.status).toBe(201);
  projectId = (project.body as { id: string }).id;

  const tag = await request("/api/v1/tags", { method: "POST", body: { name: "parite" } });
  expect(tag.status).toBe(201);
  tagId = (tag.body as { id: string }).id;

  const alpha = await createTask({ title: `${TOKEN} alpha`, priority: "LOW" });
  const beta = await createTask({
    title: `${TOKEN} beta`,
    priority: "HIGH",
    dueDate: "2026-01-10",
    projectId,
    tagIds: [tagId],
  });
  const gamma = await createTask({ title: `${TOKEN} gamma`, dueDate: "2026-01-20" });
  const delta = await createTask({ title: `${TOKEN} delta`, projectId });
  const done = await createTask({ title: `${TOKEN} done`, dueDate: "2026-01-15" });
  const cancelled = await createTask({ title: `${TOKEN} cancelled` });
  const urgent = await createTask({ title: `${TOKEN} urgent`, priority: "URGENT" });
  const inProgress = await createTask({
    title: `${TOKEN} progress`,
    dueDate: "2026-01-05",
  });

  await patchTask(alpha, 0, { description: "Description commune" });
  await patchTask(beta, 0, { description: "Description commune" });
  await patchTask(done, 0, { status: "DONE" });
  await patchTask(cancelled, 0, { status: "CANCELLED" });
  await patchTask(inProgress, 0, { status: "IN_PROGRESS" });
  void gamma;
  void delta;
  void urgent;
}, SETUP_TIMEOUT_MS);

afterAll(async () => {
  await api?.close();
}, SETUP_TIMEOUT_MS);

const SORTS: readonly TaskSort[] = ["MANUAL", "DUE_DATE", "PRIORITY", "CREATED_AT", "TITLE"];

describe.each(SORTS)("parité de la recherche — tri %s", (sort) => {
  it("rend les mêmes ids et le même ordre que le chemin Prisma", async () => {
    const plain = await traversal(`/api/v1/tasks?sort=${sort}&limit=2`);
    const searched = await traversal(`/api/v1/tasks?sort=${sort}&limit=2&q=${TOKEN}`);

    expect(plain.length).toBeGreaterThan(4);
    expect(searched).toEqual(plain);
  });
});

const FILTERS: readonly string[] = [
  "status=TODO",
  "status=DONE",
  "priority=HIGH",
  "priority=URGENT",
  "due=NONE",
  "due=OVERDUE",
  "due=NEXT_7_DAYS",
  "inbox=true",
  "includeCompleted=true",
];

describe("parité de la recherche — filtres", () => {
  it("applique les mêmes filtres que Prisma", async () => {
    let nonEmpty = 0;

    for (const filter of FILTERS) {
      const plain = await traversal(`/api/v1/tasks?${filter}&sort=MANUAL&limit=2`);
      const searched = await traversal(
        `/api/v1/tasks?${filter}&sort=MANUAL&limit=2&q=${TOKEN}`,
      );
      expect(searched).toEqual(plain);
      if (plain.length > 0) nonEmpty += 1;
    }

    // Sans cela, une erreur des deux côtés passerait pour une parité.
    expect(nonEmpty).toBeGreaterThan(4);
  });

  it("applique les mêmes filtres de projet et de tags", async () => {
    for (const filter of [
      `projectId=${projectId}`,
      `tagIds=${tagId}`,
      `projectId=${projectId}&sort=TITLE`,
      `tagIds=${tagId}&sort=PRIORITY`,
    ]) {
      const plain = await traversal(`/api/v1/tasks?${filter}&limit=2`);
      const searched = await traversal(`/api/v1/tasks?${filter}&limit=2&q=${TOKEN}`);
      expect(searched).toEqual(plain);
    }

    expect(await traversal(`/api/v1/tasks?projectId=${projectId}&limit=2`)).not.toHaveLength(0);
  });
});
