import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AuthSession } from "@/services/authSession";
import { ToastBox } from "@/services/toast";
import { queryKeys } from "../keys";

export const useCreatePin = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: queryKeys.auth.createPin,
    mutationFn: async (pin: string) => {
      const result = await AuthSession.createPin(pin);
      if (!result.success) {
        throw new Error(result.error || "Failed to create PIN");
      }
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.auth.user });
      ToastBox("success", "PIN created successfully");
    },
    onError: (error: any) => {
      ToastBox("error", error.message || "Failed to create PIN, please try again.");
    },
  });
};
