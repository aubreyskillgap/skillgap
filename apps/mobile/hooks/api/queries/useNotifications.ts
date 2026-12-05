import { useAuthenticatedInfiniteQuery } from "../useAuthenticatedQuery";
import { NotificationService } from "@/services/notification";
import { queryKeys } from "../keys";

export const useNotifications = (limit: number = 20) => {
  return useAuthenticatedInfiniteQuery({
    queryKey: queryKeys.notifications.list(),
    queryFn: ({ pageParam = 1 }) => NotificationService.getNotification(pageParam as number, limit),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      return lastPage.links.next ?? undefined;
    },
  });
};
