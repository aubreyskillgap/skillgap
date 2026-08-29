import AsyncStorage from "@react-native-async-storage/async-storage";
const tokenKey: string = "skillGap_tokenKey";

export const setTokenToStorage = async (value: any) => {
  try {
    await AsyncStorage.setItem(tokenKey, JSON.stringify(value));
    return true;
  } catch (error) {
    return false;
  }
};

export const getTokenFromStorage = async () => {
  const token: any = await AsyncStorage.getItem(tokenKey);
  if (token !== null) {
    return JSON.parse(token);
  }
  return null;
};

export const clearTokenFromStorage = async () => {
  await AsyncStorage.removeItem(tokenKey);
  return true;
};

const themeKey: string = "skillGap_theme_preference";

export const setThemeToStorage = async (value: boolean) => {
  try {
    await AsyncStorage.setItem(themeKey, JSON.stringify(value));
    return true;
  } catch (error) {
    return false;
  }
};

export const getThemeFromStorage = async (): Promise<boolean | null> => {
  try {
    const theme = await AsyncStorage.getItem(themeKey);
    if (theme !== null) {
      return JSON.parse(theme);
    }
    return null;
  } catch (error) {
    return null;
  }
};