import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { StatsService } from "./stats.service";

const POLL_INTERVAL_MS = 60 * 60 * 1000;

// RF-52/RF-45 : envoi automatique des résumés. Un tour par heure suffit : le
// service ne délivre qu'à l'heure locale choisie (8 h) et jamais deux fois le
// même jour. Comme les autres workers, il ne tourne pas sous NODE_ENV=test.
@Injectable()
export class DigestWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DigestWorker.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(@Inject(StatsService) private readonly stats: StatsService) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === "test") {
      return;
    }
    this.timer = setInterval(() => {
      void this.tick();
    }, POLL_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private async tick(): Promise<void> {
    if (this.running) {
      return;
    }
    this.running = true;
    try {
      const run = await this.stats.sendDueDigests();
      if (run.dailySummaries > 0 || run.weeklyReviews > 0) {
        this.logger.log(
          `Résumés envoyés: ${run.dailySummaries} quotidien(s), ${run.weeklyReviews} hebdomadaire(s)`,
        );
      }
    } catch (error) {
      this.logger.warn(`Envoi des résumés interrompu: ${String(error)}`);
    } finally {
      this.running = false;
    }
  }
}
