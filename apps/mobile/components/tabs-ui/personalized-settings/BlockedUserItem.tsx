import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { useTheme } from '@/hooks/useThemeContext';
import NetworkImage from '../networkImage';
import { Media } from '@/services/media';

interface BlockedUserItemProps {
  user: {
    id: string;
    username: string;
    image: string;
    blockedAt: string;
  };
  onUnblock: (id: string) => void;
}

export const BlockedUserItem: React.FC<BlockedUserItemProps> = ({ user, onUnblock }) => {
  const { theme } = useTheme();
  const isDark = theme === true;

  return (
    <View style={[styles.container, { borderBottomColor: isDark ? '#262626' : '#F3F4F6' }]}>
      <View style={styles.userInfo}>
        <View>
          {/* <Image source={{ uri: user.image || require  }} style={styles.avatar} /> */}
          <NetworkImage
            loadingUri={require("@/assets/images/profile-img.png")}
            uri={Media.GetProfileImageUris(user?.image).original || require("@/assets/images/profile-img.png")}
            style={styles.avatar}
          />
          <View style={[styles.statusDot, { borderColor: isDark ? '#1A1A1A' : '#fff' }]} />
        </View>
        <View style={styles.userDetails}>
          <Text style={[styles.username, { color: isDark ? '#fff' : '#020B12' }]}>{user.username}</Text>
          <Text>
            <Text style={styles.dateText}>Date blocked: </Text>
            <Text style={[styles.dateText, { color: isDark ? '#fff' : '#8F8F8F' }]}>{user.blockedAt}</Text>
          </Text>
        </View>
      </View>
      <TouchableOpacity 
        style={styles.unblockButton}
        onPress={() => onUnblock(user.id)}
      >
        <Text style={styles.unblockText}>unblock</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    marginRight: 12,
  },
  statusDot: {
    position: 'absolute',
    bottom: 0,
    right: 12,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#10B981',
    borderWidth: 2,
    borderColor: '#fff',
  },
  userDetails: {
    gap: 1,
  },
  username: {
    fontSize: 15,
    fontWeight: '700',
  },
  dateText: {
    fontSize: 12,
    color: '#020B12',
  },
  unblockButton: {
    backgroundColor: '#1D9BF0',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 4,
  },
  unblockText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '500',
  },
});
