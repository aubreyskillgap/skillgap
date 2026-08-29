import { useAuthenticatedQuery } from "../useAuthenticatedQuery";
import { Contest } from "@/services/contest";
import { queryKeys } from "../keys";
import { useIsFocused } from "@react-navigation/native";

export const useTrendingCategories = () => {
    const isFocused = useIsFocused();

    return useAuthenticatedQuery({
        queryKey: queryKeys.categories.trending,
        queryFn: Contest.getTrendingCategories,
        staleTime: 1000 * 60 * 5, // 5 minutes
        enabled: isFocused,
    });
};
