import { BadRequestException, Inject, Injectable, Logger } from "@nestjs/common";
import { createHash, randomBytes } from "node:crypto";
import {
  MFA_RECOVERY_CODE_COUNT,
  mfaDisableSchema,
  mfaVerifySchema,
  type MfaEnrollResponse,
  type MfaStatus,
  type MfaVerifyResponse,
} from "@focus/contracts";
import { DomainError } from "../../common/domain-error";
import { describeIssues } from "../../common/zod-issues";
import { MfaCrypto } from "./mfa-crypto";
import type { MfaRepository } from "./mfa.repository";
import { MFA_REPOSITORY } from "./mfa.repository";
import { generateTotpSecret, verifyTotp } from "./totp";

const ISSUER = "Focus";
// Alphabet sans caractères ambigus (0/O, 1/I) : les codes de secours sont lus
// et recopiés à la main.
const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function normalizeRecoveryCode(code: string): string {
  return code.replace(/[\s-]/g, "").toUpperCase();
}

function hashRecoveryCode(code: string): string {
  // 10 caractères tirés dans un alphabet de 32 ⇒ 50 bits d'entropie : un
  // hachage SHA-256 sans sel suffit, comme pour un jeton aléatoire.
  return createHash("sha256").update(normalizeRecoveryCode(code)).digest("hex");
}

function newRecoveryCode(): string {
  const bytes = randomBytes(10);
  let raw = "";
  for (const byte of bytes) {
    raw += RECOVERY_ALPHABET.charAt(byte % RECOVERY_ALPHABET.length);
  }
  return `${raw.slice(0, 5)}-${raw.slice(5)}`;
}

@Injectable()
export class MfaService {
  private readonly logger = new Logger(MfaService.name);

  constructor(
    @Inject(MFA_REPOSITORY) private readonly users: MfaRepository,
    @Inject(MfaCrypto) private readonly crypto: MfaCrypto,
  ) {}

  async status(userId: string): Promise<MfaStatus> {
    const user = await this.users.find(userId);
    if (user === null) {
      throw new DomainError("user.not_found");
    }
    return {
      enabled: user.mfaEnabledAt !== null,
      enabledAt: user.mfaEnabledAt?.toISOString() ?? null,
      recoveryCodesRemaining: user.mfaRecoveryCodes.length,
      pendingEnrollment: user.mfaEnabledAt === null && user.mfaSecret !== null,
    };
  }

  /**
   * Génère un secret et le conserve chiffré jusqu'à confirmation d'un code :
   * tant que `mfaEnabledAt` reste nul, le second facteur n'est pas exigé à la
   * connexion et une inscription abandonnée n'enferme pas l'utilisateur dehors.
   */
  async enroll(userId: string): Promise<MfaEnrollResponse> {
    const user = await this.users.find(userId);
    if (user === null) {
      throw new DomainError("user.not_found");
    }
    if (user.mfaEnabledAt !== null) {
      throw new DomainError("mfa.already_enabled");
    }

    const secret = generateTotpSecret();
    await this.users.setSecret(userId, this.crypto.seal(secret));

    const label = encodeURIComponent(`${ISSUER}:${user.email}`);
    const otpauthUri =
      `otpauth://totp/${label}?secret=${secret}` +
      `&issuer=${encodeURIComponent(ISSUER)}&algorithm=SHA1&digits=6&period=30`;

    return { secret, otpauthUri };
  }

  async verifyEnrollment(
    userId: string,
    rawBody: unknown,
  ): Promise<MfaVerifyResponse> {
    const parsed = mfaVerifySchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }

    const user = await this.users.find(userId);
    if (user === null) {
      throw new DomainError("user.not_found");
    }
    if (user.mfaEnabledAt !== null) {
      throw new DomainError("mfa.already_enabled");
    }
    if (user.mfaSecret === null) {
      throw new DomainError("mfa.not_enrolled");
    }

    const secret = this.openSecret(user.mfaSecret, userId);
    if (!verifyTotp(secret, parsed.data.code, Date.now())) {
      throw new DomainError("mfa.invalid_code");
    }

    const recoveryCodes = Array.from({ length: MFA_RECOVERY_CODE_COUNT }, newRecoveryCode);
    await this.users.enable(userId, recoveryCodes.map(hashRecoveryCode));
    return { recoveryCodes };
  }

  async disable(userId: string, rawBody: unknown): Promise<void> {
    const parsed = mfaDisableSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException(describeIssues(parsed.error.issues));
    }
    if (!(await this.verifyCode(userId, parsed.data.code))) {
      throw new DomainError("mfa.invalid_code");
    }
    await this.users.disable(userId);
  }

  /**
   * Vérifie un code TOTP ou un code de secours. Un code de secours consommé est
   * retiré immédiatement de la liste (usage unique).
   */
  async verifyCode(userId: string, code: string): Promise<boolean> {
    const user = await this.users.find(userId);
    if (
      user === null ||
      user.mfaEnabledAt === null ||
      user.mfaSecret === null
    ) {
      return false;
    }

    const secret = this.tryOpenSecret(user.mfaSecret, userId);
    const trimmed = code.trim();
    if (
      secret !== null &&
      /^\d{6}$/.test(trimmed) &&
      verifyTotp(secret, trimmed, Date.now())
    ) {
      return true;
    }

    const hash = hashRecoveryCode(trimmed);
    if (!user.mfaRecoveryCodes.includes(hash)) {
      return false;
    }
    await this.users.replaceRecoveryCodes(
      userId,
      user.mfaRecoveryCodes.filter((candidate) => candidate !== hash),
    );
    return true;
  }

  private openSecret(sealed: string, userId: string): string {
    const secret = this.tryOpenSecret(sealed, userId);
    if (secret === null) {
      // Secret indéchiffrable : la clé a changé ou la ligne est corrompue. On
      // refuse plutôt que de comparer des codes sur une valeur vide.
      throw new DomainError("mfa.not_enrolled");
    }
    return secret;
  }

  private tryOpenSecret(sealed: string, userId: string): string | null {
    try {
      return this.crypto.open(sealed);
    } catch {
      this.logger.error(`Secret MFA indéchiffrable (userId=${userId})`);
      return null;
    }
  }
}
