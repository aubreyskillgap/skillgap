import { Switch, type SwitchProps } from "react-native";

/**
 * Single source of truth for the app's toggle palette.
 *
 * React Native falls back to the platform default track colour (green/teal on
 * iOS, purple on Android) when `trackColor` is omitted, which reads as
 * off-brand. Every toggle must render through this component so the palette
 * cannot drift again.
 */
export const TOGGLE_TRACK_COLOR = {
  false: "#767577",
  true: "#1D9BF0",
} as const;

export const TOGGLE_THUMB_COLOR = "#FFFFFF";
export const TOGGLE_IOS_BACKGROUND_COLOR = "#767577";

const ThemedSwitch = ({
  trackColor,
  thumbColor = TOGGLE_THUMB_COLOR,
  ios_backgroundColor = TOGGLE_IOS_BACKGROUND_COLOR,
  ...rest
}: SwitchProps) => (
  <Switch
    trackColor={{ ...TOGGLE_TRACK_COLOR, ...trackColor }}
    thumbColor={thumbColor}
    ios_backgroundColor={ios_backgroundColor}
    {...rest}
  />
);

export default ThemedSwitch;
