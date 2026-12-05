import React from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { useSocketContext } from '@/hooks/SocketProvider';
import { useEffect, useRef } from 'react';

export const ConnectionStatusBanner = () => {
  const { isNotificationConnected } = useSocketContext();
  const slideAnim = useRef(new Animated.Value(-100)).current;

  useEffect(() => {
    if (!isNotificationConnected) {
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(slideAnim, {
        toValue: -100,
        duration: 300,
        useNativeDriver: true,
      }).start();
    }
  }, [isNotificationConnected]);

  if (isNotificationConnected) return null;

  return (
    <Animated.View style={[styles.container, { transform: [{ translateY: slideAnim }] }]}>
      <View style={styles.dot} />
      <Text style={styles.text}>Connecting to real-time service...</Text>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FF9500',
    paddingTop: 45, // Safe area roughly
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 9999,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FFF',
    marginRight: 8,
  },
  text: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '600',
  },
});
