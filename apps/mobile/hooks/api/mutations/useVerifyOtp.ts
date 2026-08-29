import { useMutation } from "@tanstack/react-query";
import { AuthSession } from "@/services/authSession";

export const useVerifyOtp = () => {
  return useMutation({
    mutationFn: (otp: string) => AuthSession.validatePasswordResetCode(otp),
  });
};
