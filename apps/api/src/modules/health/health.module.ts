import { Module } from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service";
import { HealthController } from "./health.controller";
import { DATABASE_PROBE, HealthService, type DatabaseProbe } from "./health.service";

@Module({
  controllers: [HealthController],
  providers: [
    HealthService,
    {
      provide: DATABASE_PROBE,
      useFactory: (prisma: PrismaService): DatabaseProbe => ({
        ping: async () => {
          await prisma.$queryRaw`SELECT 1`;
        },
      }),
      inject: [PrismaService],
    },
  ],
})
export class HealthModule {}
