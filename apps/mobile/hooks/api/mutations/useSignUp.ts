import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AuthSession } from "@/services/authSession";
import { ToastBox } from "@/services/toast";
import { queryKeys } from "../keys";

export const useSignUp = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: queryKeys.auth.signup,
    mutationFn: async ({
      firstName,
      lastName,
      email,
      country,
      phoneNumber,
      password,
      username,
      confirmPassword,
      profileImage,
    }: any) => {
      const result = await AuthSession.signup(
        firstName,
        lastName,
        email,
        country,
        phoneNumber,
        password,
        username,
        confirmPassword,
        profileImage
      );
      if (!result.success) {
        throw new Error(result.error || "Signup failed");
      }
      return result;
    },
    onError: (error: any) => {
      ToastBox("error", error.message || "Signup failed, please try again.");
    },
  });
};
