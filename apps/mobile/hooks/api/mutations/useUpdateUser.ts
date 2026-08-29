import { useMutation, useQueryClient } from "@tanstack/react-query";
import { User } from "@/services/user";
import { ToastBox } from "@/services/toast";
import { queryKeys } from "../keys";

export const useUpdateUser = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: Parameters<typeof User.update>[0]) => User.update(data),
    onSuccess: (response) => {
      if (response.success) {
        queryClient.invalidateQueries({ queryKey: queryKeys.users.me });
        ToastBox("success", "Profile updated successfully!");
      } else {
        ToastBox("error", response.error || "Failed to update profile");
      }
    },
    onError: (error: any) => {
      ToastBox("error", error.message || "Something went wrong");
    },
  });
};
