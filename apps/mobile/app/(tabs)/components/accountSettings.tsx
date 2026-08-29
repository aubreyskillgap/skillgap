import React from 'react';
import { ScrollView, StyleSheet, KeyboardAvoidingView, Platform, View } from 'react-native';
import PageContainer from '@/components/Containers';
import { useTheme } from '@/hooks/useThemeContext';
import { useUserContext } from '@/hooks/useAppContext';
import { AccountSettingsHeader } from '@/components/tabs-ui/account-settings/AccountSettingsHeader';
import { ProfileMediaSection } from '@/components/tabs-ui/account-settings/ProfileMediaSection';
import { AccountSettingsForm } from '@/components/tabs-ui/account-settings/AccountSettingsForm';
import { SafeAreaView } from 'react-native-safe-area-context';

import * as ImagePicker from 'expo-image-picker';
import { User } from '@/services/user';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/hooks/api/keys';
import { ToastBox } from '@/services/toast';
import { useUpdateProfilePhoto } from '@/hooks/api/mutations/useUpdateProfilePhoto';
import { useUpdateCoverPhoto } from '@/hooks/api/mutations/useUpdateCoverPhoto';

const AccountSettingsScreen = () => {
  const { theme } = useTheme();
  const { user } = useUserContext();
  const queryClient = useQueryClient();
  const isDark = theme !== false;

  const updateProfilePhoto = useUpdateProfilePhoto();
  const updateCoverPhoto = useUpdateCoverPhoto();

  const [localProfileImage, setLocalProfileImage] = React.useState<string | undefined>();
  const [localCoverImage, setLocalCoverImage] = React.useState<string | undefined>();

  const handlePickProfileImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      alert('Sorry, we need camera roll permissions to make this work!');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (!result.canceled) {
      const asset = result.assets[0];
      setLocalProfileImage(asset.uri);
      updateProfilePhoto.mutate(asset);
    }
  };

  const handlePickCoverImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      alert('Sorry, we need camera roll permissions to make this work!');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [16, 9],
      quality: 0.8,
    });

    if (!result.canceled) {
      const asset = result.assets[0];
      setLocalCoverImage(asset.uri);
      updateCoverPhoto.mutate(asset);
    }
  };

  return (
    <PageContainer backgroundColor={isDark ? '#141414' : '#FAFAFA'}>
      <AccountSettingsHeader />
      
      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView 
          showsVerticalScrollIndicator={false}
          style={{ paddingHorizontal: 0, marginHorizontal: 0 }}
          contentContainerStyle={styles.scrollContent}
        >
          <ProfileMediaSection 
            user={user}
            profileImageUri={localProfileImage}
            coverImageUri={localCoverImage}
            onPickProfileImage={handlePickProfileImage}
            onPickCoverImage={handlePickCoverImage}
          />
          
          <AccountSettingsForm />
        </ScrollView>
      </KeyboardAvoidingView>
    </PageContainer>
  );
};

const styles = StyleSheet.create({
  keyboardView: {
    flex: 1,
    width: '100%',
    paddingHorizontal: 0,
    marginHorizontal: 0,
  },
  scrollContent: {
    flexGrow: 1,
    width: '100%',
    paddingHorizontal: 0,
    marginHorizontal: 0,
  }
});

export default AccountSettingsScreen;
