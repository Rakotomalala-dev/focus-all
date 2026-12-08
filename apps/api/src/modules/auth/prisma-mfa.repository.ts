import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service";
import type { MfaRepository, MfaUserState } from "./mfa.repository";

@Injectable()
export class PrismaMfaRepository implements MfaRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async find(userId: string): Promise<MfaUserState | null> {
    const row = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: {
        id: true,
        email: true,
        mfaSecret: true,
        mfaEnabledAt: true,
        mfaRecoveryCodes: true,
      },
    });
    return row === null ? null : row;
  }

  async setSecret(userId: string, sealedSecret: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { mfaSecret: sealedSecret },
    });
  }

  async enable(userId: string, recoveryCodeHashes: readonly string[]): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        mfaEnabledAt: new Date(),
        mfaRecoveryCodes: [...recoveryCodeHashes],
      },
    });
  }

  async disable(userId: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { mfaEnabledAt: null, mfaSecret: null, mfaRecoveryCodes: [] },
    });
  }

  async replaceRecoveryCodes(
    userId: string,
    recoveryCodeHashes: readonly string[],
  ): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { mfaRecoveryCodes: [...recoveryCodeHashes] },
    });
  }
}
