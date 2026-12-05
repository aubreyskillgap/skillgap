import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/hooks/useThemeContext';
import { BlockTabs } from './BlockTabs';
import { BlockUserForm } from './BlockUserForm';
import { BlockedUsersList } from './BlockedUsersList';
import { BlockConfirmationModal } from './BlockConfirmationModal';
import { Router } from '@/services/router';
import PageContainer from '@/components/Containers';
import { useBlockUser } from '@/hooks/api/mutations/useBlockUser';
import { User } from '@/services/user';
import { Toast } from '@/services/toast';
import { ActivityIndicator } from 'react-native';

export const BlockUserScreen: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === true;
  const [activeTab, setActiveTab] = useState<'block' | 'list'>('block');
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [pendingTag, setPendingTag] = useState('');
  const [isBlocking, setIsBlocking] = useState(false);

  const blockMutation = useBlockUser();

  const handleConfirmBlock = (tag: string) => {
    setPendingTag(tag);
    setShowConfirmModal(true);
  };

  const onBlockConfirmed = async () => {
    setIsBlocking(true);
    try {
      const normalizedTag = pendingTag.replace('@', '').trim();
      const user = await User.getUserByTag(normalizedTag);
      
      if (!user) {
        Toast.error('User not found');
        setShowConfirmModal(false);
        return;
      }

      await blockMutation.mutateAsync(user.id);
      setShowConfirmModal(false);
      setActiveTab('list');
      Toast.success(`@${normalizedTag} has been blocked`);
    } catch (error) {
      // Handled by mutation toast
      setShowConfirmModal(false);
    } finally {
      setIsBlocking(false);
    }
  };

  return (
    <PageContainer backgroundColor={isDark ? '#141414' : '#FAFAFA'}>
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => Router.back()} style={styles.backButton}>
            <Ionicons name="chevron-back" size={24} color={isDark ? "#fff" : "#020B12"} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#020B12' }]}>Personalized Settings</Text>
        </View>

      <BlockTabs activeTab={activeTab} onTabChange={setActiveTab} />

      {activeTab === 'block' ? (
        <BlockUserForm onConfirm={handleConfirmBlock} />
      ) : (
        <BlockedUsersList />
      )}

        <BlockConfirmationModal
          isVisible={showConfirmModal}
          onClose={() => setShowConfirmModal(false)}
          onConfirm={onBlockConfirmed}
          tag={pendingTag}
          isLoading={isBlocking}
        />
      </View>
    </PageContainer>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    // backgroundColor: '#FAFAFA',
    paddingHorizontal: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    minHeight: 40,
  },
  backButton: {
    position: 'absolute',
    left: 0,
    padding: 4,
    zIndex: 1,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
});
