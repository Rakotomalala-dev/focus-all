import { Module } from "@nestjs/common";
import { PrismaStatsRepository } from "./prisma-stats.repository";
import { STATS_REPOSITORY } from "./stats.repository";
import { StatsController } from "./stats.controller";
import { StatsService } from "./stats.service";

@Module({
  controllers: [StatsController],
  providers: [
    StatsService,
    { provide: STATS_REPOSITORY, useClass: PrismaStatsRepository },
  ],
  exports: [StatsService],
})
export class StatsModule {}
