import PageContainer from '@/components/Containers';
import { useUserContext } from '@/hooks/useAppContext';
import { useTheme } from '@/hooks/useThemeContext';
import { Media } from '@/services/media';
import { NotificationType } from '@/services/notification';
// import {
//   askNotificationPermission,
//   ensureAndroidChannel,
//   getExpoPushTokenOrThrow,
// } from "@/services/notificationPermission";
import { Router } from '@/services/router';
import { SessionUser, User } from '@/services/user';
import { useFocusEffect } from '@react-navigation/native';
import { useUser } from '@/hooks/api/queries/useUser';
import { getExpoPushTokenAsync } from 'expo-notifications';
import { useCallback, useEffect, useState, useRef } from 'react';
import {
    FlatList,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
    RefreshControl,
} from 'react-native';
import { PlusIcon } from 'react-native-heroicons/outline';
import FloatingWallet from '@/components/tabs-ui/floatingWallet';
import NetworkImage from '@/components/tabs-ui/networkImage';
import TrendingCategory from '@/components/tabs-ui/trendingCategories';
import { Nodata } from '@/components/tabs-ui/nodata';
import LeaderBoard from '@/components/tabs-ui/leaderboard';
import SplashScreen from '../splashScreen';
import { useMyContests } from '@/hooks/api/queries/useMyContests';
import { ContestListItem } from '@/components/tabs-ui/contest/contestListItem';
import { ContestListItemSkeleton } from '@/components/tabs-ui/skelentonLoader';
import { useInfiniteScroll } from '@/hooks/useInfiniteScroll';

export default function HomePage() {
    const { theme, setTheme } = useTheme();
    const { setUser, user: contextUser } = useUserContext();
    const [refreshing, setRefreshing] = useState(false);

    // User Data
    const { data: user, refetch: refetchUser } = useUser();

    // Contest Data
    const {
        contests,
        isLoading: contestsLoading,
        isFetchingNextPage,
        hasNextPage,
        fetchNextPage,
        refetch: refetchContests,
    } = useMyContests();

    const { onEndReached, onMomentumScrollBegin } = useInfiniteScroll(
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        contestsLoading,
    );

    const onRefresh = () => {
        setRefreshing(true);
        const promises = [refetchUser(), refetchContests()];
        Promise.all(promises).finally(() => setRefreshing(false));
    };

    useFocusEffect(
        useCallback(() => {
            Router.clearHistory('/(tabs)/mainApp');
            refetchUser();
        }, [refetchUser]),
    );

    const renderHeader = () => (
        <View
            style={{
                width: '100%',
                paddingTop: 16,
                paddingHorizontal: 16,
                paddingBottom: 0,
                backgroundColor: theme == false ? '#FAFAFA' : '#131315',
            }}
        >
            <FloatingWallet refreshing={refreshing} />
            <TrendingCategory refreshing={refreshing} />
        </View>
    );

    const renderStickySection = () => (
        <View
            style={{
                paddingHorizontal: 16,
                backgroundColor: theme == false ? '#FAFAFA' : '#131315',
            }}
        >
            {/* <TrendingCategory refreshing={refreshing} /> */}
            <LeaderBoard refreshing={refreshing} />

            {/* My Contest Title */}
            <View
                style={{
                    borderTopLeftRadius: 16,
                    borderTopRightRadius: 16,
                    flexDirection: 'row',
                    width: '100%',
                    padding: 16,
                    backgroundColor: theme == false ? '#FFFFFF' : '#1D1F20',
                    borderBottomWidth: 1,
                    borderBottomColor: theme == false ? '#F3F4F6' : '#374151',
                    marginTop: 10,
                }}
            >
                <Text
                    style={{
                        fontFamily: 'General Sans Variable',
                        fontStyle: 'normal',
                        fontWeight: '700',
                        fontSize: 16,
                        letterSpacing: -0.16,
                        color: theme == false ? '#020B12' : '#8F8F8F',
                    }}
                >
                    My Contests
                </Text>
            </View>
        </View>
    );

    const renderContestItem = ({ item }: { item: any }) => {
        if (item.type === 'sticky-header') {
            return renderStickySection();
        }
        if (item.type === 'skeleton') {
            return (
                <View style={{ paddingHorizontal: 16 }}>
                    <ContestListItemSkeleton dark={theme !== false} />
                </View>
            );
        }
        if (item.type === 'empty') {
            return (
                <View
                    style={{
                        height: 200,
                        justifyContent: 'center',
                        alignItems: 'center',
                        backgroundColor: theme == false ? '#FFFFFF' : '#1D1F20',
                        marginHorizontal: 16,
                    }}
                >
                    <Nodata />
                </View>
            );
        }
        return (
            <View style={{ paddingHorizontal: 16 }}>
                <ContestListItem contest={item} />
            </View>
        );
    };

    // Prepend special object for sticky header
    const contestItems =
        contestsLoading && contests.length === 0
            ? Array.from({ length: 6 }).map((_, i) => ({
                  id: `skeleton-${i}`,
                  type: 'skeleton',
              }))
            : contests.length === 0
              ? [{ id: 'empty', type: 'empty' }]
              : contests;

    const listData = [
        { id: 'sticky-header', type: 'sticky-header' },
        ...contestItems,
    ];
    // const listData = contests;

    return !user ? (
        <SplashScreen />
    ) : (
        <PageContainer backgroundColor={theme == false ? '#FAFAFA' : '#0A0A0A'}>
            <TouchableOpacity
                onPress={() => Router.push('/(tabs)/mainApp/profile')}
                activeOpacity={0.7}
                style={{
                    flexDirection: 'row',
                    marginBottom: 5,
                    alignItems: 'center',
                    paddingTop: 5,
                    paddingHorizontal: 16,
                }}
            >
                <View
                    style={{
                        borderStyle: 'solid',
                        borderColor: 'red', // Debug border? Keeping as is.
                        width: 'auto',
                        borderRadius: 100,
                        marginRight: 10,
                        position: 'relative',
                    }}
                >
                    <NetworkImage
                        style={{
                            width: 50,
                            height: 50,
                            borderRadius: 50,
                        }}
                        uri={Media.GetProfileImageUris(user?.image)?.medium}
                        loadingUri={require('../../../assets/images/profile-img.png')}
                    />
                </View>

                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                    }}
                >
                    <Text
                        style={{
                            fontWeight: '600',
                            color: '#8F8F8F',
                            marginRight: 4,
                        }}
                    >
                        Howdy,
                    </Text>
                    <Text
                        style={{
                            fontWeight: '600',
                            color: theme == false ? '#000000' : '#ffffff',
                            textTransform: 'capitalize',
                        }}
                    >
                        {user?.firstname} 🤩
                    </Text>
                </View>
            </TouchableOpacity>

            <FlatList
                data={listData}
                keyExtractor={(item) => String(item.id)}
                renderItem={renderContestItem}
                ListHeaderComponent={renderHeader}
                // stickyHeaderIndices={[1]} // Anchors the Categories/Leaderboard section (index 1 of the list)
                keyboardShouldPersistTaps='handled'
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                    />
                }
                onMomentumScrollBegin={onMomentumScrollBegin}
                onEndReached={onEndReached}
                onEndReachedThreshold={0.5}
                ListFooterComponent={
                    <View
                        style={{
                            backgroundColor:
                                theme == false ? '#FFFFFF' : '#1D1F20',
                            borderBottomLeftRadius: 16,
                            borderBottomRightRadius: 16,
                            marginHorizontal: 16,
                            padding: 16,
                            alignItems: 'center',
                        }}
                    >
                        {isFetchingNextPage ? (
                            <Text style={{ color: '#888' }}>
                                Loading more...
                            </Text>
                        ) : hasNextPage ? null : contests.length > 0 ? (
                            <Text
                                style={{
                                    textAlign: 'center',
                                    opacity: 0.6,
                                    color: '#888',
                                    fontSize: 12,
                                }}
                            >
                                No more contests
                            </Text>
                        ) : null}
                    </View>
                }
                contentContainerStyle={{ paddingBottom: 4 }} // Space for floating button
            />

            <View style={{ flex: 1 }}>
                <TouchableOpacity
                    style={styles.floatingButton}
                    onPress={() =>
                        Router.push('/(tabs)/components/contest/createContest')
                    }
                >
                    <PlusIcon size={30} color='#fff' />
                </TouchableOpacity>
            </View>
        </PageContainer>
    );
}

const styles = StyleSheet.create({
    floatingButton: {
        backgroundColor: '#1D9BF0',
        width: 50,
        height: 50,
        borderRadius: 30,
        justifyContent: 'center',
        alignItems: 'center',
        position: 'absolute',
        bottom: 30,
        right: 30,
        elevation: 5,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 3.84,
    },
});
