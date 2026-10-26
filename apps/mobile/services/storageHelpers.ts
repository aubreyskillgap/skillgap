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

// Version of the latest release the user dismissed the optional-update banner
// for. Stored as the plain version string so a new `latestVersion` re-shows it.
const dismissedUpdateVersionKey: string = "skillgap_update_dismissed_version";

export const getDismissedUpdateVersion = async (): Promise<string | null> => {
  try {
    const value = await AsyncStorage.getItem(dismissedUpdateVersionKey);
    return value && value.length > 0 ? value : null;
  } catch {
    return null;
  }
};

export const setDismissedUpdateVersion = async (
  value: string
): Promise<boolean> => {
  try {
    await AsyncStorage.setItem(dismissedUpdateVersionKey, value);
    return true;
  } catch {
    return false;
  }
};