import { authenticatedHttp } from "../auth/auth-instance";
import { createWeeklyReviewRepository } from "./weekly-review-repository";

export const weeklyReviewRepository =
  createWeeklyReviewRepository(authenticatedHttp);
