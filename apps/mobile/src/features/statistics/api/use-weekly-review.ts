import { useQuery } from "@tanstack/react-query";
import { weeklyReviewRepository } from "../../../data/stats/weekly-review-repository-instance";

const WEEKLY_REVIEW_KEY = ["stats", "weekly"] as const;

export function useWeeklyReview(weekStart?: string) {
  return useQuery({
    queryKey: [...WEEKLY_REVIEW_KEY, weekStart ?? "current"],
    queryFn: () => weeklyReviewRepository.get(weekStart),
  });
}
