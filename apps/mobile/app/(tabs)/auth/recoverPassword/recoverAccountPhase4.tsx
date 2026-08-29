import { Router } from "@/services/router";
import { useEffect } from "react";
import { Image, Text, TouchableOpacity, View } from "react-native";
import successImg from "@/assets/images/success-img.png";
import SuccessImgDark from "@/assets/images/success-img-dark.svg"
import { useTheme } from "@/hooks/useThemeContext";

interface IPhase4{
  next: ()=>void;
}
const RecoverAccountPhase4 = ({next}:IPhase4) => {
  const { theme } = useTheme();

  useEffect(() => {
    Router.clearHistory();
  }, []);

  return (
    <View style={{backgroundColor: theme == false ? "#fff" : "#141414",height:"100%",display:"flex",justifyContent:"center",alignItems:"center"}}>
      <View
        style={{
          justifyContent: "center",
          alignItems: "center",
          flexDirection: "column",
        }}
      >
        {theme == false ? (
          <Image
          source={successImg}
          style={{
            width: 100,
            height: 100,
            marginBottom: 20,
          }}
        />
        ) : (
          <SuccessImgDark />
        )}

        <Text
          style={{
            fontSize: 24,
            fontWeight: "600",
            marginBottom: 4,
            color: theme == false ? "#020B12" : "#fff",
          }}
        >
          Congratulations
        </Text>

        <Text
          style={{
            color: theme == false ? "#344054" : "#8F8F8F",
            fontWeight: "500",
            marginBottom: 40,
          }}
        >
          Your password reset was successful
        </Text>

        <TouchableOpacity
          onPress={() => {
            next()
            Router.clearHistory();
            Router.push("/(tabs)/auth/login");
          }}
        >
          <Text
            style={{
              color: "#1D9BF0",
              fontWeight: "500",
            }}
          >
            Proceed to login
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

export default RecoverAccountPhase4;
