import { z } from "zod";
import { authTokensSchema } from "./auth";
import { isoDateTimeSchema } from "./task";

// RF-70 — second facteur. Le serveur ne connaît que le secret TOTP (chiffré au
// repos) et les empreintes des codes de secours : le client affiche le secret
// une seule fois, puis n'envoie que des codes à 6 chiffres.

export const MFA_CODE_LENGTH = 6;
export const MFA_RECOVERY_CODE_COUNT = 10;

export const mfaCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Code à 6 chiffres");

export const mfaStatusSchema = z.object({
  enabled: z.boolean(),
  enabledAt: isoDateTimeSchema.nullable(),
  recoveryCodesRemaining: z.number().int().min(0),
  /** Un secret a été généré mais aucun code n'a encore été confirmé. */
  pendingEnrollment: z.boolean(),
});

export type MfaStatus = z.output<typeof mfaStatusSchema>;

export const mfaEnrollResponseSchema = z.object({
  secret: z.string().min(16),
  otpauthUri: z.string().startsWith("otpauth://totp/"),
});

export type MfaEnrollResponse = z.output<typeof mfaEnrollResponseSchema>;

export const mfaVerifySchema = z.object({ code: mfaCodeSchema });
export type MfaVerify = z.output<typeof mfaVerifySchema>;

export const mfaVerifyResponseSchema = z.object({
  recoveryCodes: z.array(z.string().min(8)).length(MFA_RECOVERY_CODE_COUNT),
});

export type MfaVerifyResponse = z.output<typeof mfaVerifyResponseSchema>;

// Un code de secours est accepté à la place du TOTP là où il sert de preuve.
export const mfaDisableSchema = z.object({
  code: z.string().trim().min(6).max(32),
});

export type MfaDisable = z.output<typeof mfaDisableSchema>;

// Réponse de `/auth/login` quand la MFA est active : le mot de passe seul ne
// suffit pas, le client doit présenter un code avec ce jeton de défi.
export const mfaChallengeSchema = z.object({
  mfaRequired: z.literal(true),
  challengeToken: z.string().min(10),
});

export type MfaChallenge = z.output<typeof mfaChallengeSchema>;

export const loginResultSchema = z.union([authTokensSchema, mfaChallengeSchema]);
export type LoginResult = z.output<typeof loginResultSchema>;

export const mfaLoginSchema = z.object({
  challengeToken: z.string().min(10).max(2048),
  code: z.string().trim().min(6).max(32),
});

export type MfaLogin = z.output<typeof mfaLoginSchema>;
