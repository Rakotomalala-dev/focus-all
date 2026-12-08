import { weeklyReviewSchema, type WeeklyReview } from "@focus/contracts";
import type { HttpClient, HttpQuery } from "../http/client";

export const WEEKLY_REVIEW_PATH = "/stats/weekly";

export type WeeklyReviewRepository = {
  /** Sans `weekStart`, le serveur renvoie la semaine courante de l'utilisateur. */
  readonly get: (weekStart?: string) => Promise<WeeklyReview>;
};

export function createWeeklyReviewRepository(
  http: HttpClient,
): WeeklyReviewRepository {
  return {
    get: async (weekStart) => {
      const query: HttpQuery = weekStart === undefined ? {} : { weekStart };
      return http.get(WEEKLY_REVIEW_PATH, weeklyReviewSchema, query);
    },
  };
}
