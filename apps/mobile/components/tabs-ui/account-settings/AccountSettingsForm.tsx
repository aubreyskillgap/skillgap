import React from 'react';
import { View, StyleSheet, TouchableOpacity, Text, ScrollView, ActivityIndicator } from 'react-native';
import { useForm, useWatch } from 'react-hook-form';
import { useUserContext } from '@/hooks/useAppContext';
import { SettingsInput } from './SettingsInput';
import { TagWarningBanner } from './TagWarningBanner';
import { useTheme } from '@/hooks/useThemeContext';
import { widthPercentageToDP as wp } from 'react-native-responsive-screen';
import { useUpdateUser } from '@/hooks/api/mutations/useUpdateUser';
import { useDebounce } from '@/hooks/useDebounce';
import { useCheckUsername } from '@/hooks/api/queries/useCheckUsername';
import { useEffect } from 'react';
import { Router } from '@/services/router';

interface AccountFormData {
  firstname: string;
  lastname: string;
  username: string;
  bio: string;
  twitter: string;
  tikTok: string;
  facebook: string;
  youtube: string;
  instagram: string;
}

export const AccountSettingsForm: React.FC = () => {
  const { user } = useUserContext();
  const { theme } = useTheme();
  const isDark = theme !== false;
  const updateUser = useUpdateUser();

  const { control, handleSubmit, setError, clearErrors } = useForm<AccountFormData>({
    defaultValues: {
      firstname: user?.firstname || '',
      lastname: user?.lastname || '',
      username: user?.username || '',
      bio: user?.bio || '',
      twitter: user?.socials?.twitter || '',
      tikTok: user?.socials?.tikTok || '',
      facebook: user?.socials?.facebook || '',
      youtube: user?.socials?.youtube || '',
      instagram: user?.socials?.instagram || '',
    }
  });

  const watchedUsername = useWatch({ control, name: 'username' });
  const debouncedUsername = useDebounce(watchedUsername, 500);
  const { data: checkData, isFetching: isCheckingUsername } = useCheckUsername(debouncedUsername);

  useEffect(() => {
    if (debouncedUsername && debouncedUsername !== user?.username) {
      if (checkData && !checkData.available) {
        setError('username', {
          type: 'manual',
          message: 'This tag is already taken. Please choose another one.',
        });
      } else if (checkData && checkData.available) {
        clearErrors('username');
      }
    } else {
      clearErrors('username');
    }
  }, [debouncedUsername, checkData, user?.username, setError, clearErrors]);

  const onSubmit = async (data: AccountFormData) => {
    const result = await updateUser.mutateAsync(data);
    if (result.success) {
      Router.back();
    }
  };

  return (
    <View style={styles.container}>
      <SettingsInput
        name="firstname"
        label="First Name"
        placeholder="Enter your first name"
        control={control}
        rules={{ required: 'First name is required' }}
      />

      <SettingsInput
        name="lastname"
        label="Last Name"
        placeholder="Enter your last name"
        control={control}
        rules={{ required: 'Last name is required' }}
      />

      <SettingsInput
        name="username"
        label="Skillgap Tag"
        placeholder="e.g. @wisdom"
        control={control}
        rules={{ required: 'Tag is required' }}
      />
      {user?.usernameUpdateStatus && (
        <Text style={[styles.limitText, { color: isDark ? '#A1A1A1' : '#666666' }]}>
          {user.usernameUpdateStatus.updatesRemaining > 0 ? (
            `You have ${user.usernameUpdateStatus.updatesRemaining} Skillgap tag modification${user.usernameUpdateStatus.updatesRemaining > 1 ? 's' : ''} left this year.`
          ) : (
            `Next modification available on ${new Date(user.usernameUpdateStatus.nextAvailableAt!).toLocaleDateString()} at ${new Date(user.usernameUpdateStatus.nextAvailableAt!).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`
          )}
        </Text>
      )}
      
      <TagWarningBanner />

      <SettingsInput
        name="bio"
        label="Bio"
        placeholder="Enter a short bio about yourself"
        control={control}
        multiline={true}
        numberOfLines={4}
      />

      <SettingsInput
        name="twitter"
        label="Twitter (x)"
        placeholder="Paste link here"
        control={control}
      />

      <SettingsInput
        name="tikTok"
        label="Tiktok"
        placeholder="Paste link here"
        control={control}
      />

      <SettingsInput
        name="facebook"
        label="Facebook"
        placeholder="Paste link here"
        control={control}
      />

      <SettingsInput
        name="youtube"
        label="Youtube"
        placeholder="Paste link here"
        control={control}
      />

      <SettingsInput
        name="instagram"
        label="Instagram"
        placeholder="Paste link here"
        control={control}
      />

      <View style={styles.buttonContainer}>
        <TouchableOpacity 
          style={[styles.submitButton, updateUser.isPending && { opacity: 0.7 }]}
          onPress={handleSubmit(onSubmit)}
          disabled={updateUser.isPending}
        >
          {updateUser.isPending ? (
            <ActivityIndicator color="white" />
          ) : (
            <Text style={styles.submitButtonText}>Update changes</Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingTop: 0,
  },
  buttonContainer: {
    marginTop: 12,
    marginBottom: 4,
    alignItems: 'center',
  },
  submitButton: {
    width: wp('90%'),
    height: 56,
    backgroundColor: '#1D9BF0',
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
  },
  submitButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
  limitText: {
    fontSize: 12,
    marginTop: -14,
    marginBottom: 12,
    paddingHorizontal: 4,
  },
});
