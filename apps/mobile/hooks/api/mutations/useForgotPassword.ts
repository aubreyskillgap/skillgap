import { useMutation } from "@tanstack/react-query";
import { AuthSession } from "@/services/authSession";

export const useForgotPassword = () => {
  return useMutation({
    mutationFn: (email: string) => AuthSession.sendPasswordResetCode(email),
  });
};
