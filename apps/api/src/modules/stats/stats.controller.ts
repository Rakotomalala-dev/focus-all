import { Controller, Get, Inject, Query } from "@nestjs/common";
import type { WeeklyReview } from "@focus/contracts";
import type { AuthContext } from "../auth/auth-context";
import { CurrentAuth } from "../auth/current-auth.decorator";
import { StatsService } from "./stats.service";

@Controller("stats")
export class StatsController {
  constructor(@Inject(StatsService) private readonly stats: StatsService) {}

  // RF-45 : `weekStart` optionnel, sinon la semaine courante de l'utilisateur.
  @Get("weekly")
  weekly(
    @CurrentAuth() auth: AuthContext,
    @Query("weekStart") weekStart?: string,
  ): Promise<WeeklyReview> {
    return this.stats.weekly(auth, weekStart);
  }
}
