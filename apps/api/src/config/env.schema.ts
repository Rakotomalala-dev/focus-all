import { z } from "zod";

// Configuration d'environnement de l'API : une seule source typée, validée au
// démarrage (doc 03 §4, R4). Ne déclarer ici qu'une variable réellement lue par
// le code ; une variable documentée mais inutilisée n'a pas sa place dans le
// schéma (O9).
const emptyAsUndefined = (value: unknown): unknown =>
  value === undefined || value === "" ? undefined : value;

// Une valeur vide retombe sur le défaut ; une valeur non numérique échoue au
// démarrage au lieu de faire écouter l'API sur un port arbitraire.
const portSchema = z.preprocess(
  emptyAsUndefined,
  z.coerce.number().int().min(1).max(65_535).default(4000),
);

// CORS : liste explicite séparée par des virgules, jamais une origine
// permissive par défaut (doc 03 §4.2). Les origines locales de la webview
// Tauri sont toujours ajoutées : un `.env` qui ne liste que le web ne doit pas
// casser le client desktop. Windows sert la webview depuis
// `http://tauri.localhost`, macOS/Linux depuis `tauri://localhost`.
const DESKTOP_WEBVIEW_ORIGINS: readonly string[] = [
  "http://tauri.localhost",
  "tauri://localhost",
];

const corsOriginsSchema = z.preprocess(
  emptyAsUndefined,
  z
    .string()
    .default("http://localhost:8081")
    .transform((value) => {
      const origins = value
        .split(",")
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0);
      return [...new Set([...origins, ...DESKTOP_WEBVIEW_ORIGINS])];
    }),
);

export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: portSchema,
  API_PREFIX: z.string().startsWith("/", "Le préfixe doit commencer par « / »").default("/api/v1"),
  CORS_ORIGINS: corsOriginsSchema,
  JWT_ACCESS_SECRET: z
    .string()
    .min(32, "Le secret doit contenir au moins 32 caractères (doc 03 §4.2)"),
  // Format `<nombre><s|m|h|d>` : la durée est convertie en secondes par le
  // service d'authentification, jamais interprétée à la volée.
  JWT_ACCESS_TTL: z.string().regex(/^\d+[smhd]$/, "Durée attendue : 15m, 30d…").default("15m"),
  JWT_REFRESH_TTL: z.string().regex(/^\d+[smhd]$/, "Durée attendue : 15m, 30d…").default("30d"),
  JWT_ISSUER: z.string().min(1).default("focus-api"),
  JWT_AUDIENCE: z.string().min(1).default("focus-clients"),
  // RF-80 : battement de cœur du canal WebSocket. Un client qui ne répond pas
  // au ping suivant est fermé, sinon un socket mort resterait abonné.
  REALTIME_HEARTBEAT_MS: z.coerce.number().int().min(100).default(30_000),
  // Coûts Argon2id (doc 01 §15) : bornes basses pour qu'une valeur fautive
  // n'affaiblisse pas silencieusement le hachage.
  ARGON2_MEMORY_KIB: z.coerce.number().int().min(8 * 1024).default(19_456),
  ARGON2_TIME_COST: z.coerce.number().int().min(1).max(10).default(2),
  // Livraison des e-mails de sécurité (RF-02/RF-06). Deux formes acceptées :
  // une URL complète (`SMTP_URL`, prioritaire) ou le quadruplet hôte/port/
  // identifiants. Sans aucune configuration, le service journalise un
  // avertissement et n'envoie rien : jamais de jeton en clair dans les logs.
  SMTP_URL: z.preprocess(emptyAsUndefined, z.string().url().optional()),
  SMTP_HOST: z.preprocess(emptyAsUndefined, z.string().min(1).optional()),
  // 587 = soumission avec STARTTLS, 465 = TLS implicite (voir `mailer.ts`).
  SMTP_PORT: z.preprocess(
    emptyAsUndefined,
    z.coerce.number().int().min(1).max(65_535).default(587),
  ),
  SMTP_USER: z.preprocess(emptyAsUndefined, z.string().min(1).optional()),
  SMTP_PASSWORD: z.preprocess(emptyAsUndefined, z.string().min(1).optional()),
  MAIL_FROM: z.string().min(1).default("Focus <no-reply@focus.local>"),
  // Jeton Expo optionnel pour l'envoi de push (RF-51). Sans jeton, l'API
  // appelle le service public Expo sans authentification (suffisant en dev).
  EXPO_ACCESS_TOKEN: z.preprocess(emptyAsUndefined, z.string().min(1).optional()),
  // Web Push (RF-51) : sans les deux clés, le canal est simplement inactif et
  // l'API continue de servir les notifications locales/Expo.
  VAPID_PUBLIC_KEY: z.preprocess(emptyAsUndefined, z.string().min(1).optional()),
  VAPID_PRIVATE_KEY: z.preprocess(emptyAsUndefined, z.string().min(1).optional()),
  VAPID_SUBJECT: z.preprocess(emptyAsUndefined, z.string().min(1).optional()),
  // Base des liens envoyés par e-mail (web/PWA).
  APP_PUBLIC_URL: z.preprocess(
    emptyAsUndefined,
    z.string().url().default("http://localhost:8081"),
  ),
  // RF-05 : OAuth Google avec un client « Web ». Sans identifiants ou sans
  // redirection déclarée, les routes OAuth répondent 503 et le reste de
  // l'authentification continue de fonctionner.
  GOOGLE_CLIENT_ID: z.preprocess(emptyAsUndefined, z.string().min(1).optional()),
  GOOGLE_CLIENT_SECRET: z.preprocess(emptyAsUndefined, z.string().min(1).optional()),
  GOOGLE_REDIRECT_URI: z.preprocess(emptyAsUndefined, z.string().url().optional()),
  // Page ou deep link qui reçoit `?oauthCode=` au retour de Google.
  OAUTH_APP_REDIRECT: z.preprocess(emptyAsUndefined, z.string().url().optional()),
  // RF-21 : stockage des pièces jointes. `local` (défaut) écrit sur le disque de
  // l'hôte ; `cloudinary` délègue les octets au stockage objet, ce qui rend les
  // fichiers accessibles depuis plusieurs instances.
  ATTACHMENT_DRIVER: z.enum(["local", "cloudinary"]).default("local"),
  ATTACHMENT_DIR: z.preprocess(emptyAsUndefined, z.string().min(1).optional()),
  CLOUDINARY_URL: z.preprocess(
    emptyAsUndefined,
    z
      .string()
      .regex(
        /^cloudinary:\/\/[^:\s]+:[^@\s]+@[A-Za-z0-9_-]+$/,
        "Format attendu : cloudinary://<api_key>:<api_secret>@<cloud_name>",
      )
      .optional(),
  ),
}).superRefine((env, ctx) => {
  // Un pilote Cloudinary sans identifiants échouerait au premier envoi : mieux
  // vaut refuser le démarrage, sans jamais recopier la valeur reçue.
  if (env.ATTACHMENT_DRIVER === "cloudinary" && env.CLOUDINARY_URL === undefined) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["CLOUDINARY_URL"],
      message: "requise quand ATTACHMENT_DRIVER=cloudinary",
    });
  }
});

export type Env = z.output<typeof envSchema>;

// Le message ne recopie jamais une valeur reçue : il ne doit pas y avoir de
// secret dans un log de démarrage (S-5/S-12), même en cas d'échec.
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join(" ; ");
    throw new Error(`Environnement invalide — ${details}`);
  }
  return parsed.data;
}
