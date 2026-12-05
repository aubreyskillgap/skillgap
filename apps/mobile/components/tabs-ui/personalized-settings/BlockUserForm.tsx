import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useForm } from 'react-hook-form';
import { SettingsInput } from '../account-settings/SettingsInput';
import { useTheme } from '@/hooks/useThemeContext';
import { useCheckUsername } from '@/hooks/api/queries/useCheckUsername';
import { useState } from 'react';
import { ActivityIndicator } from 'react-native';

interface BlockUserFormProps {
  onConfirm: (tag: string) => void;
}

export const BlockUserForm: React.FC<BlockUserFormProps> = ({ onConfirm }) => {
  const { theme } = useTheme();
  const isDark = theme === true;

  const { control, handleSubmit, reset, setError, watch } = useForm({
    defaultValues: {
      tag: ''
    }
  });

  const tag = watch('tag');
  const normalizedTag = tag.replace('@', '').trim();
  const checkUsernameQuery = useCheckUsername(normalizedTag);
  const [isChecking, setIsChecking] = useState(false);

  const onSubmit = async (data: { tag: string }) => {
    setIsChecking(true);
    try {
      // Manual refetch to ensure we have the latest state before proceeding
      const { data: checkData } = await checkUsernameQuery.refetch();
      
      // available: false means the user exists
      if (checkData?.available === true) {
        setError('tag', { 
          type: 'manual', 
          message: 'User does not exist' 
        });
        return;
      }

      onConfirm(data.tag);
      reset();
    } catch (error) {
      setError('tag', { 
        type: 'manual', 
        message: 'Failed to verify user' 
      });
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={[styles.title, { color: isDark ? '#fff' : '#020B12' }]}>Block a user</Text>
      <Text style={styles.subtitle}>
        If you block this user you won't be able to see and partake in any contest hosted by them
      </Text>

      <SettingsInput
        name="tag"
        label=""
        placeholder="Type skill gap tag here"
        control={control}
        rules={{ 
          required: 'Tag is required',
        }}
      />

      <TouchableOpacity 
        style={[styles.confirmButton, (isChecking || checkUsernameQuery.isLoading) && { opacity: 0.7 }]}
        onPress={handleSubmit(onSubmit)}
        disabled={isChecking || checkUsernameQuery.isLoading}
      >
        {isChecking || checkUsernameQuery.isLoading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.confirmText}>Confirm</Text>
        )}
      </TouchableOpacity>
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
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 12,
    color: '#9CA3AF',
    marginBottom: 20,
    lineHeight: 18,
  },
  confirmButton: {
    backgroundColor: '#1D9BF0',
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 40,
    width: '100%',
    alignSelf: 'center',
  },
  confirmText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '500',
  },
});
