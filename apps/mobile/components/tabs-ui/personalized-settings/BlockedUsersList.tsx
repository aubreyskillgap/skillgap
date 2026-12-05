import React from 'react';
import { View, Text, StyleSheet, FlatList } from 'react-native';
import { BlockedUserItem } from './BlockedUserItem';
import { useTheme } from '@/hooks/useThemeContext';

import { useBlocks } from '@/hooks/api/queries/useBlocks';
import { useUnblockUser } from '@/hooks/api/mutations/useUnblockUser';
import { ActivityIndicator } from 'react-native';
import { IBlockedUserRecord } from '@/services/blocks';
import { UnblockConfirmationModal } from './UnblockConfirmationModal';
import { useState } from 'react';
import { Toast } from '@/services/toast';

export const BlockedUsersList: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === true;
  
  const { data, isLoading: isFetching } = useBlocks();
  const unblockMutation = useUnblockUser();
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [pendingUser, setPendingUser] = useState<{ id: string, username: string } | null>(null);
  const [isUnblocking, setIsUnblocking] = useState(false);

  const handleUnblockPress = (id: string, username: string) => {
    setPendingUser({ id, username });
    setShowConfirmModal(true);
  };

  const handleConfirmUnblock = async () => {
    if (!pendingUser) return;
    
    setIsUnblocking(true);
    try {
      await unblockMutation.mutateAsync(pendingUser.id);
      Toast.success(`@${pendingUser.username} has been unblocked`);
      setShowConfirmModal(false);
    } catch (error) {
      // Handled by mutation toast
    } finally {
      setIsUnblocking(false);
    }
  };

  if (isFetching) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator size="large" color="#1D9BF0" />
      </View>
    );
  }

  const blockedUsers = data?.data || [];

  return (
    <View style={styles.container}>
      <Text style={[styles.title, { color: isDark ? '#fff' : '#020B12' }]}>Blocked Users</Text>
      {blockedUsers.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={[styles.emptyText, { color: isDark ? '#8F8F8F' : '#6B7280' }]}>
            No blocked users found.
          </Text>
        </View>
      ) : (
        <FlatList
          data={blockedUsers}
          renderItem={({ item }: { item: IBlockedUserRecord }) => (
            <BlockedUserItem 
              user={{
                id: item.blocked.id,
                username: item.blocked.username,
                image: item.blocked.image || '',
                blockedAt: new Date(item.createdAt).toLocaleDateString('en-GB') + ' | ' + new Date(item.createdAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }).toLowerCase()
              }} 
              onUnblock={(id) => handleUnblockPress(id, item.blocked.username)} 
            />
          )}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
        />
      )}

      <UnblockConfirmationModal
        isVisible={showConfirmModal}
        onClose={() => setShowConfirmModal(false)}
        onConfirm={handleConfirmUnblock}
        username={pendingUser?.username || ''}
        isLoading={isUnblocking}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 8,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 20,
  },
  centered: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 40,
  },
  emptyText: {
    fontSize: 14,
    textAlign: 'center',
  },
});
