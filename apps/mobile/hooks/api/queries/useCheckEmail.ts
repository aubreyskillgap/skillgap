import { useQuery } from "@tanstack/react-query";
import { AuthSession } from "@/services/authSession";
import { queryKeys } from "../keys";

export const useCheckEmail = (email: string) => {
  return useQuery({
    queryKey: queryKeys.auth.checkEmail(email),
    queryFn: () => AuthSession.checkEmailAvailability(email),
    enabled: !!email && email.includes("@"), // Only enable if email looks somewhat valid
    staleTime: 1000 * 60 * 5, // Cache for 5 minutes
  });
};
