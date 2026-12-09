import { BadRequestException } from "@nestjs/common";
import { describe, expect, it } from "vitest";
import { parseAccountCsv } from "./account-import-csv";

const COLUMNS = [
  "type",
  "id",
  "createdAt",
  "updatedAt",
  "name",
  "email",
  "status",
  "priority",
  "dueDate",
  "completedAt",
  "projectId",
  "parentId",
  "description",
] as const;

type Column = (typeof COLUMNS)[number];

const HEADER = COLUMNS.join(",");

// Un tableau de valeurs nommées évite les décalages de colonnes dans les
// fixtures : c'est exactement l'erreur que ce test doit détecter côté produit.
function line(values: Partial<Record<Column, string>>): string {
  return COLUMNS.map((column) => values[column] ?? "").join(",");
}

const PROJECT = "018f3b3c-1a2b-7c3d-8e4f-000000000001";
const TAG = "018f3b3c-1a2b-7c3d-8e4f-000000000002";
const TASK = "018f3b3c-1a2b-7c3d-8e4f-000000000003";

describe("parseAccountCsv", () => {
  it("sépare projets, tags et tâches comme l'export", () => {
    const csv = [
      HEADER,
      line({ type: "project", id: PROJECT, name: "Parité", createdAt: "2026-12-01T00:00:00.000Z" }),
      line({ type: "tag", id: TAG, name: "courses" }),
      line({
        type: "task",
        id: TASK,
        name: "Acheter du pain",
        status: "TODO",
        priority: "HIGH",
        dueDate: "2026-12-10T00:00:00.000Z",
        projectId: PROJECT,
        description: "sans virgule",
      }),
      line({ type: "user", id: "11111111-1111-7111-8111-111111111111", name: "Ada" }),
    ].join("\r\n");

    const rows = parseAccountCsv(csv);

    expect(rows.projects).toEqual([{ id: PROJECT, name: "Parité" }]);
    expect(rows.tags).toEqual([{ id: TAG, name: "courses" }]);
    expect(rows.tasks).toHaveLength(1);
    expect(rows.tasks[0]).toMatchObject({
      id: TASK,
      title: "Acheter du pain",
      status: "TODO",
      priority: "HIGH",
      projectId: PROJECT,
      description: "sans virgule",
    });
  });

  it("lit les cellules entre guillemets (virgule et guillemet échappé)", () => {
    const quoted = COLUMNS.map((column) => {
      if (column === "type") return "task";
      if (column === "id") return TASK;
      if (column === "name") return "Titre";
      if (column === "description") return '"ligne, avec ""guillemet"""';
      return "";
    }).join(",");
    const csv = [HEADER, quoted].join("\n");

    const rows = parseAccountCsv(csv);

    expect(rows.tasks[0]?.title).toBe("Titre");
    expect(rows.tasks[0]?.description).toBe('ligne, avec "guillemet"');
  });

  it("refuse un fichier sans colonne type", () => {
    expect(() => parseAccountCsv("id,name\nx,y")).toThrow(BadRequestException);
  });

  it("refuse un guillemet non fermé", () => {
    expect(() => parseAccountCsv(`${HEADER}\nproject,"abc`)).toThrow(BadRequestException);
  });
});
