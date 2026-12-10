import { BadRequestException } from "@nestjs/common";
import { describe, expect, it } from "vitest";
import type { AuthContext } from "../auth/auth-context";
import type { ImportProject, ImportRepository, ImportTag, ImportTask } from "./import.repository";
import { ImportService } from "./import.service";

const USER_ID = "018f3b3c-1a2b-7c3d-8e4f-000000000001";
const WORKSPACE_ID = "018f3b3c-1a2b-7c3d-8e4f-000000000002";
const AUTH: AuthContext = { userId: USER_ID, workspaceId: WORKSPACE_ID };

const PROJECT_ID = "018f3b3c-1a2b-7c3d-8e4f-000000000101";
const TAG_ID = "018f3b3c-1a2b-7c3d-8e4f-000000000102";
const TASK_ID = "018f3b3c-1a2b-7c3d-8e4f-000000000103";

class FakeImportRepository implements ImportRepository {
  readonly projects = new Map<string, ImportProject>();
  readonly tags = new Map<string, ImportTag>();
  readonly tasks = new Map<string, ImportTask>();

  async projectExists(id: string): Promise<boolean> {
    return this.projects.has(id);
  }

  async createProject(project: ImportProject): Promise<void> {
    this.projects.set(project.id, project);
  }

  async tagExists(name: string, workspaceId: string): Promise<boolean> {
    return [...this.tags.values()].some(
      (tag) =>
        tag.workspaceId === workspaceId &&
        tag.name.toLowerCase() === name.toLowerCase(),
    );
  }

  async createTag(tag: ImportTag): Promise<void> {
    this.tags.set(tag.id, tag);
  }

  async taskExists(id: string): Promise<boolean> {
    return this.tasks.has(id);
  }

  async createTask(task: ImportTask): Promise<void> {
    this.tasks.set(task.id, task);
  }

  async findProjectInWorkspace(
    id: string,
    workspaceId: string,
  ): Promise<string | null> {
    return this.projects.get(id)?.workspaceId === workspaceId ? id : null;
  }
}

function exportPayload(overrides?: {
  readonly projects?: readonly Record<string, unknown>[];
  readonly tags?: readonly Record<string, unknown>[];
  readonly tasks?: readonly Record<string, unknown>[];
}) {
  return {
    exportedAt: "2026-12-07T09:00:00.000Z",
    user: {
      id: USER_ID,
      email: "ada@example.com",
      displayName: "Ada",
      avatarUrl: null,
      timezone: "Europe/Paris",
      locale: "fr",
      weekStartsOn: "MONDAY",
      timeFormat: "H24",
      theme: "SYSTEM",
      quickAddParsingEnabled: true,
      telemetryEnabled: false,
      hasPassword: true,
      workspaces: [
        { id: WORKSPACE_ID, name: "Perso", isPersonal: true, role: "OWNER" },
      ],
    },
    workspaces: [
      { id: WORKSPACE_ID, name: "Perso", isPersonal: true, role: "OWNER" },
    ],
    projects: overrides?.projects ?? [
      { id: PROJECT_ID, name: "Maison", color: "#123456", workspaceId: WORKSPACE_ID },
    ],
    tags: overrides?.tags ?? [{ id: TAG_ID, name: "Urgent", color: null }],
    tasks: overrides?.tasks ?? [
      {
        id: TASK_ID,
        title: "Sortir les poubelles",
        description: null,
        status: "DONE",
        priority: "LOW",
        dueDate: "2026-12-07T18:00:00.000Z",
        completedAt: "2026-12-07T19:00:00.000Z",
        projectId: PROJECT_ID,
        workspaceId: "018f3b3c-1a2b-7c3d-8e4f-0000000000ff",
      },
    ],
  };
}

function createService(): { service: ImportService; repo: FakeImportRepository } {
  const repo = new FakeImportRepository();
  return { service: new ImportService(repo), repo };
}

describe("ImportService — réimportation d'export (RF-71)", () => {
  it("recrée projets, tags et tâches dans l'espace courant", async () => {
    const { service, repo } = createService();

    const summary = await service.import(AUTH, exportPayload());

    expect(summary).toEqual({
      projectsCreated: 1,
      tagsCreated: 1,
      tasksCreated: 1,
      tasksSkipped: 0,
    });
    expect(repo.projects.get(PROJECT_ID)?.workspaceId).toBe(WORKSPACE_ID);
    expect(repo.tags.get(TAG_ID)?.workspaceId).toBe(WORKSPACE_ID);
    const task = repo.tasks.get(TASK_ID);
    expect(task?.projectId).toBe(PROJECT_ID);
    expect(task?.status).toBe("DONE");
    expect(task?.completedAt?.toISOString()).toBe("2026-12-07T19:00:00.000Z");
  });

  it("accepte un export antérieur au champ hasPassword", async () => {
    const { service, repo } = createService();
    const { hasPassword, ...legacyUser } = exportPayload().user;
    void hasPassword;

    const summary = await service.import(AUTH, { ...exportPayload(), user: legacyUser });

    expect(summary.tasksCreated).toBe(1);
    expect(repo.tasks.has(TASK_ID)).toBe(true);
  });

  it("est idempotent : réimporter le même fichier ne crée rien", async () => {
    const { service } = createService();
    await service.import(AUTH, exportPayload());

    const second = await service.import(AUTH, exportPayload());

    expect(second).toEqual({
      projectsCreated: 0,
      tagsCreated: 0,
      tasksCreated: 0,
      tasksSkipped: 1,
    });
  });

  it("ne rattache pas une tâche à un projet absent de l'espace d'accueil", async () => {
    const { service, repo } = createService();

    await service.import(
      AUTH,
      exportPayload({
        projects: [],
        tags: [],
        tasks: [
          {
            id: TASK_ID,
            title: "Tâche orpheline",
            projectId: PROJECT_ID,
          },
        ],
      }),
    );

    expect(repo.tasks.get(TASK_ID)?.projectId).toBeNull();
  });

  it("ne duplique pas un tag de même nom", async () => {
    const { service } = createService();
    await service.import(AUTH, exportPayload({ projects: [], tasks: [] }));

    const second = await service.import(
      AUTH,
      exportPayload({
        projects: [],
        tags: [
          {
            id: "018f3b3c-1a2b-7c3d-8e4f-000000000104",
            name: "urgent",
          },
        ],
        tasks: [],
      }),
    );

    expect(second.tagsCreated).toBe(0);
  });

  it("refuse un fichier dont une ligne est inexploitable", async () => {
    const { service } = createService();

    await expect(
      service.import(
        AUTH,
        exportPayload({ tasks: [{ id: TASK_ID, title: "" }] }),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("refuse un corps qui n'est pas un export", async () => {
    const { service } = createService();

    await expect(service.import(AUTH, { hello: "world" })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
