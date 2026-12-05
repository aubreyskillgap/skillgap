import { ReactNode } from "react";
import { View } from "react-native";
import {
  heightPercentageToDP as hp
} from "react-native-responsive-screen";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface IPageContainer {
  children: ReactNode;
  paddingBottom?: string;
  style?: any;
  backgroundColor?: string;
  disableTopPadding?: boolean;
}
const PageContainer = ({
  children,
  paddingBottom,
  style,
  backgroundColor,
  disableTopPadding = false,
}: IPageContainer) => {
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        {
          flex: 1,
          paddingTop: disableTopPadding ? 0 : insets.top + 10,
          paddingBottom: paddingBottom === "0" ? 0 : (paddingBottom ? insets.bottom : 0),
          backgroundColor: backgroundColor,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
};

export default PageContainer;
