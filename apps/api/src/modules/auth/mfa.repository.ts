export type MfaUserState = {
  readonly id: string;
  readonly email: string;
  /** Secret TOTP chiffré, `null` tant qu'aucune inscription n'a commencé. */
  readonly mfaSecret: string | null;
  readonly mfaEnabledAt: Date | null;
  /** Empreintes SHA-256 des codes de secours non encore consommés. */
  readonly mfaRecoveryCodes: readonly string[];
};

export interface MfaRepository {
  find(userId: string): Promise<MfaUserState | null>;
  setSecret(userId: string, sealedSecret: string): Promise<void>;
  enable(userId: string, recoveryCodeHashes: readonly string[]): Promise<void>;
  disable(userId: string): Promise<void>;
  replaceRecoveryCodes(
    userId: string,
    recoveryCodeHashes: readonly string[],
  ): Promise<void>;
}

export const MFA_REPOSITORY = "MFA_REPOSITORY";
