import { Inject, Injectable } from "@nestjs/common";

export type HealthStatus = "ok" | "degraded";

export type DependencyStatus = "up" | "down" | "not_configured";

export type LivenessReport = {
  readonly status: HealthStatus;
  readonly uptimeSeconds: number;
  readonly timestamp: string;
};

export type ReadinessReport = {
  readonly status: HealthStatus;
  readonly checks: Record<string, DependencyStatus>;
};

// Port minimal : la sonde n'a besoin que d'un ping, pas du client Prisma
// complet. Le module branche l'implémentation sur `PrismaService`, les tests
// fournissent une promesse résolue ou rejetée.
export type DatabaseProbe = {
  readonly ping: () => Promise<void>;
};

export const DATABASE_PROBE = Symbol("DatabaseProbe");

// Une base distante endormie peut dépasser plusieurs secondes : au-delà de
// ce délai la sonde répond « down » pour que l'orchestrateur ne reste pas
// suspendu sur une instance qui ne sert plus.
const PROBE_TIMEOUT_MS = 2_000;

async function probe(probeFn: DatabaseProbe): Promise<DependencyStatus> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("health probe timeout")), PROBE_TIMEOUT_MS);
  });

  try {
    await Promise.race([probeFn.ping(), timeout]);
    return "up";
  } catch {
    return "down";
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

@Injectable()
export class HealthService {
  constructor(@Inject(DATABASE_PROBE) private readonly database: DatabaseProbe) {}

  liveness(): LivenessReport {
    return {
      status: "ok",
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  // Redis n'a pas encore de module branché : il reste « not_configured » plutôt
  // que faussement « up ». La base, elle, est réellement interrogée.
  async readiness(): Promise<ReadinessReport> {
    const checks: Record<string, DependencyStatus> = {
      database: await probe(this.database),
      redis: "not_configured",
    };
    const hasFailure = Object.values(checks).includes("down");

    return { status: hasFailure ? "degraded" : "ok", checks };
  }
}
