import { importSummarySchema, type ImportSummary } from "@focus/contracts";
import type { HttpClient } from "../http/client";

export const IMPORT_PATH = "/me/import";

export type ImportRepository = {
  /** Le corps est l'export JSON tel que téléchargé (RF-71). */
  readonly run: (payload: unknown) => Promise<ImportSummary>;
};

export function createImportRepository(http: HttpClient): ImportRepository {
  return {
    run: (payload) => http.post(IMPORT_PATH, payload, importSummarySchema),
  };
}
