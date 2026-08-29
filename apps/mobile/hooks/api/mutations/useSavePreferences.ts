import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AuthSession } from "../../../services/authSession";
import { queryKeys } from "../keys";
import { ToastBox } from "../../../services/toast";

export const useSavePreferredCategories = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (categoryIds: string[]) => AuthSession.savePreferredCategories(categoryIds),
    onSuccess: (data) => {
      if (data.success) {
        queryClient.invalidateQueries({ queryKey: queryKeys.users.preferredCategories });
        queryClient.invalidateQueries({ queryKey: queryKeys.auth.user });
      } else {
        ToastBox("error", data.error || "Failed to save preferences");
      }
    },
    onError: (error: any) => {
      ToastBox("error", error.message || "Something went wrong while saving your preferences.");
    },
  });
};
