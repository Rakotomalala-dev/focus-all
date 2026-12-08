import { describe, expect, it } from "vitest";
import { DomainError } from "../../common/domain-error";
import { MfaCrypto } from "./mfa-crypto";
import type { MfaRepository, MfaUserState } from "./mfa.repository";
import { MfaService } from "./mfa.service";
import { totpCode } from "./totp";

const USER_ID = "018f3b3c-1a2b-7c3d-8e4f-000000000001";

class FakeMfaRepository implements MfaRepository {
  private state: MfaUserState = {
    id: USER_ID,
    email: "ada@example.com",
    mfaSecret: null,
    mfaEnabledAt: null,
    mfaRecoveryCodes: [],
  };

  snapshot(): MfaUserState {
    return this.state;
  }

  async find(userId: string): Promise<MfaUserState | null> {
    return userId === USER_ID ? this.state : null;
  }

  async setSecret(_userId: string, sealedSecret: string): Promise<void> {
    this.state = { ...this.state, mfaSecret: sealedSecret };
  }

  async enable(_userId: string, recoveryCodeHashes: readonly string[]): Promise<void> {
    this.state = {
      ...this.state,
      mfaEnabledAt: new Date(),
      mfaRecoveryCodes: recoveryCodeHashes,
    };
  }

  async disable(): Promise<void> {
    this.state = {
      ...this.state,
      mfaEnabledAt: null,
      mfaSecret: null,
      mfaRecoveryCodes: [],
    };
  }

  async replaceRecoveryCodes(
    _userId: string,
    recoveryCodeHashes: readonly string[],
  ): Promise<void> {
    this.state = { ...this.state, mfaRecoveryCodes: recoveryCodeHashes };
  }
}

function createService(): { service: MfaService; users: FakeMfaRepository } {
  const users = new FakeMfaRepository();
  return { service: new MfaService(users, new MfaCrypto("application-secret")), users };
}

async function enabledService(): Promise<{
  service: MfaService;
  users: FakeMfaRepository;
  secret: string;
  recoveryCodes: readonly string[];
}> {
  const { service, users } = createService();
  const enrollment = await service.enroll(USER_ID);
  const verified = await service.verifyEnrollment(USER_ID, {
    code: totpCode(enrollment.secret, Date.now()),
  });
  return { service, users, secret: enrollment.secret, recoveryCodes: verified.recoveryCodes };
}

describe("MfaService", () => {
  it("rapporte un état désactivé par défaut", async () => {
    const { service } = createService();

    expect(await service.status(USER_ID)).toEqual({
      enabled: false,
      enabledAt: null,
      recoveryCodesRemaining: 0,
      pendingEnrollment: false,
    });
  });

  it("génère un secret et une URI otpauth, stockés chiffrés", async () => {
    const { service, users } = createService();

    const enrollment = await service.enroll(USER_ID);

    expect(enrollment.secret).toMatch(/^[A-Z2-7]+$/);
    expect(enrollment.otpauthUri).toContain(`secret=${enrollment.secret}`);
    expect(enrollment.otpauthUri).toContain("issuer=Focus");
    expect(users.snapshot().mfaSecret).not.toContain(enrollment.secret);
    expect((await service.status(USER_ID)).pendingEnrollment).toBe(true);
  });

  it("active la MFA après un premier code valide et délivre dix codes de secours", async () => {
    const { service, users, recoveryCodes } = await enabledService();

    const status = await service.status(USER_ID);

    expect(status.enabled).toBe(true);
    expect(status.enabledAt).not.toBeNull();
    expect(status.recoveryCodesRemaining).toBe(10);
    expect(recoveryCodes).toHaveLength(10);
    // Les codes ne sont pas stockés en clair.
    expect(users.snapshot().mfaRecoveryCodes).not.toContain(recoveryCodes[0]);
  });

  it("refuse un code d'inscription invalide", async () => {
    const { service } = createService();
    await service.enroll(USER_ID);

    await expect(
      service.verifyEnrollment(USER_ID, { code: "000000" }),
    ).rejects.toMatchObject({ messageKey: "mfa.invalid_code" });
  });

  it("refuse une confirmation sans secret généré", async () => {
    const { service } = createService();

    await expect(
      service.verifyEnrollment(USER_ID, { code: "123456" }),
    ).rejects.toMatchObject({ messageKey: "mfa.not_enrolled" });
  });

  it("refuse une seconde activation quand la MFA est déjà active", async () => {
    const { service } = await enabledService();

    await expect(service.enroll(USER_ID)).rejects.toMatchObject({
      messageKey: "mfa.already_enabled",
    });
  });

  it("accepte un code TOTP courant", async () => {
    const { service, secret } = await enabledService();

    expect(await service.verifyCode(USER_ID, totpCode(secret, Date.now()))).toBe(true);
  });

  it("consomme un code de secours une seule fois", async () => {
    const { service, recoveryCodes } = await enabledService();
    const code = recoveryCodes[0];

    expect(code).toBeDefined();
    expect(await service.verifyCode(USER_ID, code ?? "")).toBe(true);
    expect(await service.verifyCode(USER_ID, code ?? "")).toBe(false);
    expect((await service.status(USER_ID)).recoveryCodesRemaining).toBe(9);
  });

  it("refuse un code inconnu", async () => {
    const { service } = await enabledService();

    expect(await service.verifyCode(USER_ID, "123456")).toBe(false);
    expect(await service.verifyCode(USER_ID, "ZZZZZ-ZZZZZ")).toBe(false);
  });

  it("désactive la MFA avec un code valide et efface le secret", async () => {
    const { service, users, secret } = await enabledService();

    await service.disable(USER_ID, { code: totpCode(secret, Date.now()) });

    expect((await service.status(USER_ID)).enabled).toBe(false);
    expect(users.snapshot().mfaSecret).toBeNull();
    expect(users.snapshot().mfaRecoveryCodes).toEqual([]);
  });

  it("refuse la désactivation avec un code faux", async () => {
    const { service } = await enabledService();

    await expect(
      service.disable(USER_ID, { code: "000000" }),
    ).rejects.toBeInstanceOf(DomainError);
  });
});
