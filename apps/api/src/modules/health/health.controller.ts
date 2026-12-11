import { Controller, Get, Inject, Res } from "@nestjs/common";
import type { FastifyReply } from "fastify";
import { Public } from "../auth/public.decorator";
import { HealthService } from "./health.service";
import type { LivenessReport, ReadinessReport } from "./health.service";

// Sondes d'infrastructure : hors authentification, par définition (doc 03 §2.4).
@Public()
@Controller("health")
export class HealthController {
  // Jeton explicite : le type seul ne suffit pas au runtime, et l'import
  // doit rester une valeur (emitDecoratorMetadata) — cf. TS-4 du doc 04.
  constructor(@Inject(HealthService) private readonly health: HealthService) {}

  @Get()
  liveness(): LivenessReport {
    return this.health.liveness();
  }

  @Get("ready")
  async readiness(@Res({ passthrough: true }) reply: FastifyReply): Promise<ReadinessReport> {
    const report = await this.health.readiness();
    // 503 : un orchestrateur qui voit 200 continue d'envoyer du trafic à une
    // instance qui ne peut pas servir (doc 03 §2.6).
    reply.status(report.status === "ok" ? 200 : 503);
    return report;
  }
}
