import React, { useEffect } from 'react';
import { ImageBackground, StatusBar, Text, View, StyleSheet, Dimensions } from 'react-native';
import * as NavigationBar from "expo-navigation-bar";
import SplashIcon from '@/assets/images/splash-icon.svg';

const { height: screenHeight, width: screenWidth } = Dimensions.get('screen');

export default function SplashScreen() {
  useEffect(() => {
    (async () => {
      // Use transparent background for a seamless edge-to-edge look
      await NavigationBar.setPositionAsync("absolute");
      await NavigationBar.setBackgroundColorAsync("transparent");
      await NavigationBar.setButtonStyleAsync("light");
      await NavigationBar.setVisibilityAsync("visible");
    })();
  }, []);

  return (
    <ImageBackground 
      source={require('@/assets/images/splash-bg.png')}
      style={styles.container}
      resizeMode="cover"
    >
      <View style={styles.content}>
        <View style={styles.logoContainer}>
          <SplashIcon />
        </View>
        <Text style={styles.slogan}>.....Bank on your skill</Text>
      </View>
      <StatusBar backgroundColor="transparent" translucent barStyle={"light-content"} />
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    width: screenWidth,
    height: screenHeight,
    backgroundColor: "#0E80CE",
  },
  content: {
    flex: 1,
    alignItems: "center",
  },
  logoContainer: {
    marginTop: screenHeight * 0.28, // Position logo roughly at the top 1/3
  },
  slogan: {
    fontSize: 16,
    fontWeight: "600",
    color: "#fff",
    fontStyle: "italic",
    position: "absolute",
    bottom: 80, // Position slogan higher to match UI
  },
});
