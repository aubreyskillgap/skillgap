import { useMutation, useQueryClient } from "@tanstack/react-query";
import { User } from "@/services/user";
import { ToastBox } from "@/services/toast";
import { queryKeys } from "../keys";

export const useUpdateCoverPhoto = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (file: any) => User.uploadCoverImage(file),
    onSuccess: (success) => {
      if (success) {
        queryClient.invalidateQueries({ queryKey: queryKeys.users.me });
        ToastBox("success", "Cover photo updated!");
      } else {
        ToastBox("error", "Failed to upload cover photo");
      }
    },
    onError: (error: any) => {
      ToastBox("error", error.message || "Something went wrong");
    },
  });
};
