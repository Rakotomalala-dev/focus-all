import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { DigestWorker } from "./digest.worker";
import { PrismaStatsRepository } from "./prisma-stats.repository";
import { STATS_REPOSITORY } from "./stats.repository";
import { StatsController } from "./stats.controller";
import { StatsService } from "./stats.service";

@Module({
  // `AuthModule` expose le port e-mail : le bilan part par le même canal que
  // les autres messages transactionnels.
  imports: [AuthModule],
  controllers: [StatsController],
  providers: [
    StatsService,
    DigestWorker,
    { provide: STATS_REPOSITORY, useClass: PrismaStatsRepository },
  ],
  exports: [StatsService],
})
export class StatsModule {}
