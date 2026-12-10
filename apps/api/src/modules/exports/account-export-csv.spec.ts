import { accountExportSchema } from "@focus/contracts";
import { describe, expect, it } from "vitest";
import { accountExportToCsv } from "./account-export-csv";

const EXPORT = accountExportSchema.parse({
  exportedAt: "2026-12-06T10:00:00.000Z",
  user: {
    id: "018f3b3c-1a2b-7c3d-8e4f-0a1b2c3d4e91",
    email: "ada@focus.local",
    displayName: "Ada Lovelace",
    avatarUrl: null,
    timezone: "Europe/Paris",
    locale: "fr",
    weekStartsOn: "MONDAY",
    timeFormat: "H24",
    theme: "SYSTEM",
    quickAddParsingEnabled: true,
    telemetryEnabled: false,
    hasPassword: true,
    workspaces: [],
  },
  workspaces: [{ id: "workspace-1", name: "Espace d'Ada" }],
  projects: [{ id: "project-1", name: "Focus, v1" }],
  tags: [{ id: "tag-1", name: "=TODO" }],
  tasks: [
    {
      id: "task-1",
      title: 'Corriger le "CSV"',
      status: "TODO",
      priority: "HIGH",
      dueDate: null,
      completedAt: null,
      projectId: "project-1",
      parentId: null,
      description: "Une ligne, avec une virgule",
    },
  ],
});

describe("accountExportToCsv", () => {
  it("produit un en-tête et une ligne par entité", () => {
    const csv = accountExportToCsv(EXPORT);
    const lines = csv.trimEnd().split("\r\n");

    expect(lines[0]).toBe(
      "type,id,createdAt,updatedAt,name,email,status,priority,dueDate,completedAt,projectId,parentId,description",
    );
    expect(lines).toHaveLength(6);
    expect(lines[1]).toContain("user,");
    expect(lines[2]).toContain("workspace,");
    expect(lines[3]).toContain("project,");
    expect(lines[4]).toContain("tag,");
    expect(lines[5]).toContain("task,");
  });

  it("échappe les guillemets, les virgules et les retours à la ligne", () => {
    const csv = accountExportToCsv(EXPORT);

    expect(csv).toContain('"Corriger le ""CSV"""');
    expect(csv).toContain('"Une ligne, avec une virgule"');
  });

  it("neutralise les formules exécutables par un tableur", () => {
    const csv = accountExportToCsv(EXPORT);

    expect(csv).toContain("'=TODO");
    expect(csv).not.toMatch(/(^|,)=TODO/);
  });

  it("conserve les nombres négatifs intacts", () => {
    const csv = accountExportToCsv({
      ...EXPORT,
      tasks: [{ id: "task-2", title: -42 }],
    });

    expect(csv).toContain(",-42,");
  });
});
