import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { notificationCenterRepository } from "../../../data/notifications/notification-center-instance";

export const NOTIFICATION_CENTER_KEY = ["notifications", "center"] as const;

export function useNotificationCenter() {
  return useInfiniteQuery({
    queryKey: NOTIFICATION_CENTER_KEY,
    initialPageParam: "",
    queryFn: ({ pageParam }) =>
      notificationCenterRepository.list(pageParam.length === 0 ? {} : { cursor: pageParam }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
}

export function useNotificationCenterActions() {
  const queryClient = useQueryClient();
  const invalidate = async (): Promise<void> => {
    await queryClient.invalidateQueries({ queryKey: NOTIFICATION_CENTER_KEY });
  };

  const markRead = useMutation({
    mutationFn: (id: string) => notificationCenterRepository.markRead(id),
    onSuccess: invalidate,
  });
  const markAllRead = useMutation({
    mutationFn: () => notificationCenterRepository.markAllRead(),
    onSuccess: invalidate,
  });

  return { markRead, markAllRead };
}
