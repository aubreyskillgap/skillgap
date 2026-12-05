import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AuthSession } from "@/services/authSession";
import { queryKeys } from "../keys";

export const useLogin = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: queryKeys.auth.login,
    mutationFn: async ({ email, password }: any) => {
      const result = await AuthSession.login(email, password);
      if (!result.success) {
        throw new Error(result.message || "Login failed");
      }
      return result;
    },
    onSuccess: (data) => {
      if (data.success) {
        // Invalidate user data query if it exists
        queryClient.invalidateQueries({ queryKey: queryKeys.auth.user });
      }
    },
  });
};
