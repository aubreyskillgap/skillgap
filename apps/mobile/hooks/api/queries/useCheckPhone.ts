import { useQuery } from "@tanstack/react-query";
import { AuthSession } from "@/services/authSession";
import { queryKeys } from "../keys";

export const useCheckPhone = (phone: string) => {
  return useQuery({
    queryKey: queryKeys.auth.checkPhone(phone),
    queryFn: () => AuthSession.checkPhoneAvailability(phone),
    enabled: !!phone && phone.length >= 7, // Basic length check for phone
    staleTime: 1000 * 60 * 5, // Cache for 5 minutes
  });
};
