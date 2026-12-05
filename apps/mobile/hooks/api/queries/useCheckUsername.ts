import { useQuery } from "@tanstack/react-query";
import { AuthSession } from "@/services/authSession";
import { queryKeys } from "../keys";

export const useCheckUsername = (username: string) => {
  return useQuery({
    queryKey: queryKeys.auth.checkUsername(username),
    queryFn: () => AuthSession.checkUsernameAvailability(username),
    enabled: !!username && username.length >= 3, // Minimal length for username check
    staleTime: 1000 * 60 * 5, // Cache for 5 minutes
  });
};
