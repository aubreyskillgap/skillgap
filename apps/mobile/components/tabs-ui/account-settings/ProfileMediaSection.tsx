import React from 'react';
import { View, Image, TouchableOpacity, StyleSheet, ImageBackground, Text, Dimensions } from 'react-native';
import { CameraIcon } from 'react-native-heroicons/solid';
import { useTheme } from '@/hooks/useThemeContext';
import { Media } from '@/services/media';
import { IUserRecord } from '@/services/user';
import { widthPercentageToDP as wp } from 'react-native-responsive-screen';

interface ProfileMediaSectionProps {
  user: IUserRecord | null;
  profileImageUri?: string;
  coverImageUri?: string;
  onPickProfileImage: () => void;
  onPickCoverImage: () => void;
}

export const ProfileMediaSection: React.FC<ProfileMediaSectionProps> = ({
  user,
  profileImageUri,
  coverImageUri,
  onPickProfileImage,
  onPickCoverImage,
}) => {
  const { theme } = useTheme();
  const isDark = theme !== false;

  const coverSource = coverImageUri 
    ? { uri: coverImageUri } 
    : user?.backgroundImage 
      ? { uri: Media.GetCoverImageUris(user.backgroundImage).original }
      : require('@/assets/images/bg-placeholder.png');

  const profileSource = profileImageUri
    ? { uri: profileImageUri }
    : user?.image
      ? { uri: Media.GetProfileImageUris(user.image).medium }
      : require('@/assets/images/no-image.png');

  return (
    <View style={styles.container}>
      {/* Cover Image Section */}
      <ImageBackground source={coverSource} style={styles.coverImage}>
        <TouchableOpacity 
          style={styles.changeCoverButton}
          onPress={onPickCoverImage}
        >
          <CameraIcon size={16} color="#1D9BF0" />
          <Text style={styles.changeCoverText}>Change cover</Text>
        </TouchableOpacity>
      </ImageBackground>

      {/* Profile Image Section (Overlapping) */}
      <View style={styles.avatarContainer}>
        <View style={styles.avatarWrapper}>
          <Image source={profileSource} style={styles.avatar} />
          <TouchableOpacity 
            style={styles.editAvatarButton}
            onPress={onPickProfileImage}
          >
            <Image source={require('@/assets/icons/edit.png')} style={styles.editIcon} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

const { width: screenWidth } = Dimensions.get('window');

const styles = StyleSheet.create({
  container: {
    width: screenWidth,
    marginBottom: 60,
  },
  coverImage: {
    height: 140,
    width: screenWidth,
    justifyContent: 'flex-end',
    alignItems: 'flex-end',
    padding: 16,
  },
  changeCoverButton: {
    backgroundColor: 'white',
    borderRadius: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  changeCoverText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#333',
    marginLeft: 6,
  },
  avatarContainer: {
    position: 'absolute',
    top: 80, // Half of cover height + offset
    left: '50%',
    transform: [{ translateX: -60 }],
    zIndex: 10,
  },
  avatarWrapper: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 4,
    borderColor: 'white',
    backgroundColor: '#E5E7EB',
    overflow: 'visible', // To allow edit button to sit on edge
  },
  avatar: {
    width: '100%',
    height: '100%',
    borderRadius: 60,
  },
  editAvatarButton: {
    position: 'absolute',
    bottom: 0,
    right: 4,
    backgroundColor: '#338AF3', // Blue from mockup
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'white',
  },
  editIcon: {
    width: 14,
    height: 14,
    tintColor: 'white',
  },
});
