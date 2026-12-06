import type { AccountExport } from "@focus/contracts";

// RF-71 (Should V1.2) : le CSV est une projection du même export JSON. Toutes
// les entités partagent une colonne `type`, ce qui garde un seul fichier
// exploitable par un tableur sans mélanger des schémas incompatibles.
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
type Row = Partial<Record<Column, unknown>>;

// Une cellule qui commence par `=`, `+`, `@` ou `-` non numérique est exécutée
// par Excel et LibreOffice : on la neutralise par un apostrophe (CSV injection).
function guardFormula(value: string): string {
  const first = value.charAt(0);
  const isNumber = value.trim() !== "" && !Number.isNaN(Number(value));
  if ("=+@".includes(first) || first === "\t" || first === "\r" || (first === "-" && !isNumber)) {
    return `'${value}`;
  }
  return value;
}

function cell(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }
  const raw =
    typeof value === "string"
      ? value
      : typeof value === "number" || typeof value === "boolean"
        ? String(value)
        : (JSON.stringify(value) ?? "");
  const guarded = guardFormula(raw);
  return /[",\r\n]/.test(guarded) ? `"${guarded.replaceAll('"', '""')}"` : guarded;
}

function field(row: Record<string, unknown>, key: string): unknown {
  return row[key];
}

export function accountExportToCsv(payload: AccountExport): string {
  const lines: string[] = [COLUMNS.join(",")];
  const push = (row: Row): void => {
    lines.push(COLUMNS.map((column) => cell(row[column])).join(","));
  };

  push({
    type: "user",
    id: payload.user.id,
    name: payload.user.displayName,
    email: payload.user.email,
  });

  for (const workspace of payload.workspaces) {
    push({
      type: "workspace",
      id: field(workspace, "id"),
      name: field(workspace, "name"),
      createdAt: field(workspace, "createdAt"),
    });
  }

  for (const project of payload.projects) {
    push({
      type: "project",
      id: field(project, "id"),
      name: field(project, "name"),
      createdAt: field(project, "createdAt"),
      updatedAt: field(project, "updatedAt"),
    });
  }

  for (const tag of payload.tags) {
    push({
      type: "tag",
      id: field(tag, "id"),
      name: field(tag, "name"),
      createdAt: field(tag, "createdAt"),
    });
  }

  for (const task of payload.tasks) {
    push({
      type: "task",
      id: field(task, "id"),
      name: field(task, "title"),
      createdAt: field(task, "createdAt"),
      updatedAt: field(task, "updatedAt"),
      status: field(task, "status"),
      priority: field(task, "priority"),
      dueDate: field(task, "dueDate"),
      completedAt: field(task, "completedAt"),
      projectId: field(task, "projectId"),
      parentId: field(task, "parentId"),
      description: field(task, "description"),
    });
  }

  return `${lines.join("\r\n")}\r\n`;
}
