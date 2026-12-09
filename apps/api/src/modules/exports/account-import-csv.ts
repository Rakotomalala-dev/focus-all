import { BadRequestException } from "@nestjs/common";

// RF-71 (Should V1.2) : le CSV produit par `accountExportToCsv` doit pouvoir
// être réimporté. Une seule colonne `type` sépare les entités, exactement comme
// à l'export, et le lecteur suit RFC 4180 (guillemets, `""`, CRLF).
export type ImportCsvRows = {
  readonly projects: readonly Record<string, unknown>[];
  readonly tags: readonly Record<string, unknown>[];
  readonly tasks: readonly Record<string, unknown>[];
};

const REQUIRED_COLUMNS = ["type", "id", "name"] as const;

function invalid(detail: string): BadRequestException {
  return new BadRequestException({ field: "csv", detail });
}

// Découpe le document en lignes de cellules. Aucun `split` naïf : une
// description peut contenir virgules, guillemets et retours à la ligne.
export function parseCsvRecords(content: string): readonly (readonly string[])[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < content.length; index += 1) {
    const character = content.charAt(index);

    if (quoted) {
      if (character === '"') {
        if (content.charAt(index + 1) === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += character;
      }
      continue;
    }

    if (character === '"') {
      quoted = true;
    } else if (character === ",") {
      row.push(field);
      field = "";
    } else if (character === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (character !== "\r") {
      field += character;
    }
  }

  if (quoted) {
    throw invalid("guillemet non fermé");
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((cells) => cells.some((cell) => cell.trim().length > 0));
}

export function parseAccountCsv(content: string): ImportCsvRows {
  const rows = parseCsvRecords(content.replace(/^\uFEFF/, ""));
  const header = rows[0];
  if (header === undefined) {
    throw invalid("fichier vide");
  }

  const positions = new Map<string, number>();
  header.forEach((name, position) => {
    positions.set(name.trim().toLowerCase(), position);
  });
  for (const column of REQUIRED_COLUMNS) {
    if (!positions.has(column)) {
      throw invalid(`colonne « ${column} » absente`);
    }
  }

  // L'en-tête est normalisé en minuscules : les colonnes `projectId` et
  // `dueDate` de l'export doivent être retrouvées malgré leur casse camelCase.
  const value = (cells: readonly string[], column: string): string | undefined => {
    const position = positions.get(column.toLowerCase());
    if (position === undefined) {
      return undefined;
    }
    const raw = (cells[position] ?? "").trim();
    return raw.length === 0 ? undefined : raw;
  };

  const projects: Record<string, unknown>[] = [];
  const tags: Record<string, unknown>[] = [];
  const tasks: Record<string, unknown>[] = [];

  for (let index = 1; index < rows.length; index += 1) {
    const cells = rows[index];
    if (cells === undefined) {
      continue;
    }
    const type = value(cells, "type")?.toLowerCase();

    if (type === "project") {
      projects.push({
        id: value(cells, "id"),
        name: value(cells, "name"),
        ...(value(cells, "color") === undefined ? {} : { color: value(cells, "color") }),
      });
    } else if (type === "tag") {
      tags.push({
        id: value(cells, "id"),
        name: value(cells, "name"),
        ...(value(cells, "color") === undefined ? {} : { color: value(cells, "color") }),
      });
    } else if (type === "task") {
      tasks.push({
        id: value(cells, "id"),
        // L'export écrit le titre dans `name` : c'est la seule colonne commune
        // aux projets, tags et tâches.
        title: value(cells, "name"),
        ...(value(cells, "description") === undefined
          ? {}
          : { description: value(cells, "description") }),
        ...(value(cells, "status") === undefined ? {} : { status: value(cells, "status") }),
        ...(value(cells, "priority") === undefined ? {} : { priority: value(cells, "priority") }),
        ...(value(cells, "dueDate") === undefined ? {} : { dueDate: value(cells, "dueDate") }),
        ...(value(cells, "completedAt") === undefined
          ? {}
          : { completedAt: value(cells, "completedAt") }),
        ...(value(cells, "projectId") === undefined
          ? {}
          : { projectId: value(cells, "projectId") }),
      });
    }
    // Les lignes `user` et `workspace` de l'export ne se réimportent pas :
    // l'identité et l'espace d'accueil viennent de la session.
  }

  return { projects, tags, tasks };
}
