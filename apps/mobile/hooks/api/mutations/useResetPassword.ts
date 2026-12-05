import { useMutation } from "@tanstack/react-query";
import { AuthSession } from "@/services/authSession";

export const useResetPassword = () => {
  return useMutation({
    mutationFn: (password: string) => AuthSession.resetPassword(password),
  });
};
