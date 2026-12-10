import { z } from "zod";
import { meResponseSchema } from "./auth";
import { uuidSchema } from "./task";

// RF-71 : l'export est préparé par un job serveur. Le statut est pollable et le
// lien signé n'est exposé qu'une fois le fichier prêt, pour 24 h.
export const EXPORT_JOB_STATUSES = [
  "PENDING",
  "PROCESSING",
  "READY",
  "FAILED",
  "EXPIRED",
] as const;

export const exportJobStatusSchema = z.enum(EXPORT_JOB_STATUSES);
export type ExportJobStatus = z.infer<typeof exportJobStatusSchema>;

export const exportJobSchema = z.object({
  id: uuidSchema,
  status: exportJobStatusSchema,
  createdAt: z.string().datetime(),
  completedAt: z.string().datetime().nullable(),
  expiresAt: z.string().datetime().nullable(),
  // Chemin relatif à l'API (`/api/v1/...`) : le client le résout avec sa base
  // publique, le serveur n'a pas à connaître l'origine du navigateur.
  downloadUrl: z.string().min(1).nullable(),
});

export type ExportJob = z.output<typeof exportJobSchema>;

// Export complet (RF-71) : profil, espaces, projets, tâches et tags. Aucun
// secret (hash de mot de passe, jeton de session, jeton push) n'y figure.
export const accountExportSchema = z.object({
  exportedAt: z.string().datetime(),
  // `hasPassword` est arrivé après les premiers exports : un fichier antérieur
  // reste réimportable, le champ n'y est simplement pas lu.
  user: meResponseSchema.extend({ hasPassword: z.boolean().optional() }),
  workspaces: z.array(z.record(z.string(), z.unknown())),
  projects: z.array(z.record(z.string(), z.unknown())),
  tasks: z.array(z.record(z.string(), z.unknown())),
  tags: z.array(z.record(z.string(), z.unknown())),
});

export type AccountExport = z.output<typeof accountExportSchema>;

// Le même lien signé sert les deux formats : le CSV est dérivé du payload JSON
// déjà préparé, aucun second job ni stockage supplémentaire.
export const EXPORT_DOWNLOAD_FORMATS = ["json", "csv"] as const;

export const exportDownloadFormatSchema = z.enum(EXPORT_DOWNLOAD_FORMATS);
export type ExportDownloadFormat = z.infer<typeof exportDownloadFormatSchema>;

// RF-71 : réimportation. Le corps est exactement l'export JSON produit par
// `GET /me/export/:id/download`, ce qui rend le fichier réutilisable tel quel.
// CSV réimportable : même fichier que l'export `format=csv`, envoyé comme texte
// brut. Le serveur n'accepte pas un corps JSON déguisé en CSV.
export const importCsvRequestSchema = z.object({
  format: z.literal("csv"),
  content: z.string().min(1).max(5_000_000),
});

export type ImportCsvRequest = z.output<typeof importCsvRequestSchema>;

export const importSummarySchema = z.object({
  projectsCreated: z.number().int().min(0),
  tagsCreated: z.number().int().min(0),
  tasksCreated: z.number().int().min(0),
  tasksSkipped: z.number().int().min(0),
});

export type ImportSummary = z.output<typeof importSummarySchema>;

export const exportDownloadQuerySchema = z.object({
  token: z.string().min(20).max(4096),
  format: exportDownloadFormatSchema.default("json"),
});
