import React from 'react';
import { View, Text, StyleSheet, Image } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import SkIcon from '../../../assets/icons/sk.svg';

export const RewardPromoBanner: React.FC = () => {
  return (
    <LinearGradient
      colors={['#7E22CE', '#3B82F6']}
      start={{ x: 0, y: 0.5 }}
      end={{ x: 1, y: 0.5 }}
      style={styles.banner}
    >
      <View style={styles.leftIconContainer}>
        <View style={styles.iconCircle}>
           <Text style={styles.skText}>SK</Text>
        </View>
      </View>
      
      <View style={styles.content}>
        <Text style={styles.title}>Trade your SK coins for swags</Text>
        <Text style={styles.subtitle}>Coming soon...</Text>
        
        <View style={styles.dots}>
          <View style={[styles.dot, styles.activeDot]} />
          <View style={styles.dot} />
          <View style={styles.dot} />
        </View>
      </View>

      <View style={styles.rightIconContainer}>
        <View style={styles.largeIconCircle}>
           <Text style={styles.largeSkText}>SK</Text>
        </View>
      </View>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  banner: {
    height: 100,
    borderRadius: 4,
    marginHorizontal: 20,
    marginBottom: 24,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  leftIconContainer: {
    position: 'absolute',
    left: -20,
    top: -10,
    opacity: 0.8,
  },
  rightIconContainer: {
    position: 'absolute',
    right: -30,
    bottom: -20,
    opacity: 0.8,
  },
  iconCircle: {
     width: 60,
     height: 60,
     borderRadius: 30,
     backgroundColor: '#FFDA44',
     justifyContent: 'center',
     alignItems: 'center',
  },
  skText: {
     fontSize: 24,
     fontWeight: '900',
     color: '#fff',
  },
  largeIconCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#FFDA44',
    justifyContent: 'center',
    alignItems: 'center',
  },
  largeSkText: {
    fontSize: 40,
    fontWeight: '900',
    color: '#fff',
  },
  content: {
    flex: 1,
    alignItems: 'center',
    zIndex: 10,
  },
  title: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 12,
    marginTop: 2,
    textAlign: 'center',
  },
  dots: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 8,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  activeDot: {
    backgroundColor: '#fff',
  },
});
