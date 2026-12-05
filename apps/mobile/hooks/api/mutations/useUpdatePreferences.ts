import { useMutation, useQueryClient } from "@tanstack/react-query";
import { User } from "@/services/user";
import { queryKeys } from "../keys";

export const useUpdatePreferences = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ openToContest, darkMode }: { openToContest: boolean; darkMode: boolean }) =>
      User.updatePreferences(openToContest, darkMode),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.users.me });
      queryClient.invalidateQueries({ queryKey: queryKeys.users.preferences });
    },
  });
};
