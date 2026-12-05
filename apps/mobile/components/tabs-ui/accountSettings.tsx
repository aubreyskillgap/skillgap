import PageContainer from "@/components/Containers";
import Input from "@/components/ui/Input";
import { useUserContext } from "@/hooks/useAppContext";
import { useTheme } from "@/hooks/useThemeContext";
import { useUpdateUser } from "@/hooks/api/mutations/useUpdateUser";
import { useCheckUsername } from "@/hooks/api/queries/useCheckUsername";
import { Logger } from "@/services/logger";
import { Router } from "@/services/router";
import { User } from "@/services/user";
import { Media } from "@/services/media";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import * as ImagePicker from "expo-image-picker";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  ImageBackground,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { ChevronLeftIcon } from "react-native-heroicons/outline";
import { widthPercentageToDP as wp } from "react-native-responsive-screen";
import { SafeAreaView } from "react-native-safe-area-context";

const AccountSettings = () => {
  const { theme } = useTheme();
  const { user } = useUserContext();
  const { mutate: updateUser, isPending: isUpdating } = useUpdateUser();

  const [getProfileImg, setGetProfileImg] = useState<any>();
  const [getCoverImg, setGetCoverImg] = useState<any>();
  const [coverImageUrl, setCoverImageUrl] = useState("");
  const [firstname, setFirstname] = useState(user?.firstname ?? "");
  const [lastname, setLastname] = useState(user?.lastname ?? "");
  const [username, setUsername] = useState(user?.username ?? "");
  const [twitter, setTwitter] = useState(user?.socials?.twitter ?? "");
  const [instagram, setInstagram] = useState(user?.socials?.instagram ?? "");
  const [tikTok, setTikTok] = useState(user?.socials?.tikTok ?? "");
  const [youtube, setYoutube] = useState(user?.socials?.youtube ?? "");
  const [bio, setBio] = useState(user?.bio ?? "");
  const [canChangeTag, setCanChangeTag] = useState(
    user?.canChangeTag ?? false
  );

  const { data: usernameCheck } = useCheckUsername(username);
  const usernameError = usernameCheck?.available === false && username !== user?.username;
  const [profileImageUrl, setProfileImageUrl] = useState("");

  const NoStyles = StyleSheet.create({
    container: {
      backgroundColor: "transparent",
      padding: 10,
      borderRadius: 100,
      borderWidth: 1,
      borderColor: theme == false ? "#D0D5DD" : "#fff",
      width: "100%",
      alignSelf: "center",
    },
    text: {
      color: "#1D9BF0",
      fontSize: 14,
    },
  });

  const pickCoverImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: "images",
      allowsEditing: true,
      aspect: [4, 3],
      quality: 1,
    });
    if (!result.canceled) {
      setGetCoverImg(result.assets[0]);
      setCoverImageUrl(result.assets[0].uri);
    }
  };

  const pickProfileImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: "images",
      allowsEditing: true,
      aspect: [4, 3],
      quality: 1,
    });
    if (!result.canceled) {
      setGetProfileImg(result.assets[0]);
      setProfileImageUrl(result.assets[0].uri);
    }
  };

  const handleSave = async () => {
    if (getProfileImg) {
      await User.uploadProfileImage(getProfileImg).then((success) => {
        if (success) setGetProfileImg(null);
      });
    }

    if (getCoverImg) {
      await User.uploadCoverImage(getCoverImg).then((success) => {
        if (success) setGetCoverImg(null);
      });
    }

    updateUser({
      firstname,
      lastname,
      username,
      bio,
      twitter,
      instagram,
      youtube,
      tikTok,
    });
  };

  const formValidation = () => {
    return (
      firstname.length > 0 && username.length > 0 && !usernameError
    );
  };

  useEffect(() => {
    if (user) {
      setFirstname(user.firstname ?? "");
      setLastname(user.lastname ?? "");
      setUsername(user.username ?? "");
      setTwitter(user.socials?.twitter ?? "");
      setInstagram(user.socials?.instagram ?? "");
      setTikTok(user.socials?.tikTok ?? "");
      setYoutube(user.socials?.youtube ?? "");
      setBio(user.bio ?? "");
      setCanChangeTag(user.canChangeTag ?? false);
    }
  }, [user]);

  return (
    <PageContainer backgroundColor={theme == false ? "#FAFAFA" : "#141414"}>
      <SafeAreaView
        edges={["bottom"]}
        style={{
          backgroundColor: theme === false ? "#fff" : "#000",
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          keyboardVerticalOffset={Platform.OS === "ios" ? 100 : 0}
        >
          <ScrollView>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 10,
                marginTop: 40,
              }}
            >
              <View style={{ position: "absolute", top: 0, left: 12 }}>
                <TouchableOpacity
                  onPress={() => {
                    Router.back();
                  }}
                  style={{
                    paddingLeft: 3,
                    marginBottom: 24, // mb-6 → 6 × 4
                    width: 30, // w-[30px]
                    borderRadius: 9999,
                  }}
                >
                  <ChevronLeftIcon size={24} color={"#292D32"} />
                </TouchableOpacity>
              </View>

              <Text
                style={{
                  fontSize: 16,
                  fontWeight: "600",
                  color: theme === false ? "#FFFFFF" : "#020B12",
                }}
              >
                Account Settings
              </Text>
            </View>
            <KeyboardAvoidingView>
              <ImageBackground
                source={
                  coverImageUrl
                    ? { uri: coverImageUrl }
                    : user?.backgroundImage
                    ? { uri: Media.GetCoverImageUris(user.backgroundImage).original }
                    : require("../../assets/images/profile-bg.png")
                }
                style={{ height: 140, width: "100%" }}
              >
                <View
                  style={{
                    position: "absolute",
                    marginBottom: 24,
                    marginRight: 24,
                    overflow: "hidden",
                    backgroundColor: "#E5E7EB",
                    borderRadius: 9999,
                    top: 80,
                    left: "50%",
                    transform: [{ translateX: -60 }],
                    zIndex: 10,
                    height: 120,
                    width: 120,
                  }}
                >
                  <Image
                    source={
                      profileImageUrl
                        ? { uri: profileImageUrl }
                        : user?.image
                        ? { uri: Media.GetProfileImageUris(user.image).medium }
                        : require("../../assets/images/no-image.png")
                    }
                    style={{ width: "100%", height: "100%" }}
                  />
                </View>
                <TouchableOpacity
                  onPress={() => pickProfileImage()}
                  style={{
                    position: "relative",
                    top: 160,
                    left: "60%",
                    zIndex: 10,
                    width: 15,
                  }}
                >
                  <Image source={require("../../assets/icons/edit.png")} />
                </TouchableOpacity>
              </ImageBackground>
              <TouchableOpacity
                style={{ position: "absolute", top: 80, left: "65%" }}
                onPress={() => pickCoverImage()}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    backgroundColor: "white",
                    paddingVertical: 7,
                    paddingHorizontal: 5,
                    borderRadius: 10,
                    elevation: 2,
                    shadowColor: "#000",
                    shadowOffset: { width: 0, height: 2 },
                    shadowOpacity: 0.2,
                    shadowRadius: 3,
                    gap: 5,
                    width: 107,
                  }}
                >
                  <Image source={require("../../assets/icons/edit.png")} />
                  <Text style={{ fontSize: 12 }}>Change cover</Text>
                </View>
              </TouchableOpacity>

              <View
                style={{
                  paddingHorizontal: 16,
                  paddingBottom: 16,
                  marginTop: 64,
                }}
              >
                {/* Form fields are unchanged as they're using custom components */}
              </View>
              <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
                <View style={{ width: "100%", marginBottom: 16 }}>
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: "400",
                      color: theme == false ? "#020B12" : "#fff",
                    }}
                  >
                    First Name
                  </Text>
                  <Input
                    type="text"
                    placeholder={user?.firstname ?? ""}
                    value={firstname}
                    onChangeText={(e) => setFirstname(e)}
                  />
                </View>

                <View style={{ width: "100%", marginBottom: 16 }}>
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: "400",
                      color: theme == false ? "#020B12" : "#fff",
                    }}
                  >
                    Last Name
                  </Text>
                  <Input
                    type="text"
                    placeholder={user?.lastname ?? ""}
                    value={lastname}
                    onChangeText={(e) => setLastname(e)}
                  />
                </View>

                <View style={{ width: "100%", marginBottom: 16 }}>
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: "400",
                      color: theme == false ? "#020B12" : "#fff",
                    }}
                  >
                    Bio
                  </Text>
                  <Input
                    type="text"
                    placeholder={user?.bio ?? ""}
                    value={bio}
                    onChangeText={(e) => setBio(e)}
                  />
                </View>

                <View style={{ width: "100%", marginBottom: 16 }}>
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: "400",
                      color: theme == false ? "#020B12" : "#fff",
                      paddingBottom: 10,
                    }}
                  >
                    Username
                  </Text>
                  {canChangeTag ? (
                    <View>
                      <Input
                        type="text"
                        placeholder={`@ ${user?.username ?? ""}`}
                        value={username}
                        onChangeText={(e) => setUsername(e)}
                      />
                      {usernameError ? (
                        <Text
                          style={{
                            color: "#FF4444",
                            fontSize: 10,
                            marginTop: 5,
                          }}
                        >
                          Username already in use
                        </Text>
                      ) : null}
                    </View>
                  ) : (
                    <View style={NoStyles.container}>
                      <Text style={NoStyles.text}>@{user?.username}</Text>
                    </View>
                  )}

                  {canChangeTag ? (
                    <View style={styles.container}>
                      <MaterialIcons
                        name="error-outline"
                        size={20}
                        color="#1D9BF0"
                        style={styles.icon}
                      />
                      <Text style={{ color: "#1D9BF0", fontSize: 9 }}>
                        You are Eligible to change your username
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.container}>
                      <MaterialIcons
                        name="error-outline"
                        size={20}
                        color="#FF5733"
                        style={styles.icon}
                      />
                      <Text style={styles.text}>
                        Your username can only be changed twice in 12
                        months (a year)
                      </Text>
                    </View>
                  )}
                </View>

                <View style={{ width: "100%", marginBottom: 16 }}>
                  <Text
                    style={{
                      fontSize: 14, // text-2xl
                      fontWeight: "400", // font-semibold
                      color: theme == false ? "#020B12" : "#fff",
                    }}
                  >
                    Twitter (x)
                  </Text>
                  <Input
                    type="text"
                    placeholder={
                      user?.socials?.twitter ?? "https://x.com/SkillgapCo"
                    }
                    value={twitter}
                    onChangeText={(e) => {
                      setTwitter(e);
                    }}
                  />
                  <Text style={{ color: "#FB5631" }}>
                    {/* {validTwitterUrl(twitter) ? null : "Invalid URl"} */}
                  </Text>
                </View>

                <View style={{ width: "100%", marginBottom: 16 }}>
                  <Text
                    style={{
                      fontSize: 14, // text-2xl
                      fontWeight: "400", // font-semibold
                      color: theme == false ? "#020B12" : "#fff",
                    }}
                  >
                    Tiktok
                  </Text>
                  <Input
                    type="text"
                    placeholder={
                      user?.socials?.tikTok ?? "https://www.tiktok.com"
                    }
                    value={tikTok}
                    onChangeText={(e) => {
                      setTikTok(e);
                    }}
                  />
                  <Text style={{ color: "#FB5631" }}>
                    {/* {validTiktokUrl(tikTok) ? null : "Invalid URl"} */}
                  </Text>
                </View>

                <View style={{ width: "100%", marginBottom: 16 }}>
                  <Text
                    style={{
                      fontSize: 14, // text-2xl
                      fontWeight: "400", // font-semibold
                      color: theme == false ? "#020B12" : "#fff",
                    }}
                  >
                    Instagram
                  </Text>
                  <Input
                    type="text"
                    placeholder={
                      user?.socials?.instagram ??
                      "https://instagram.com/skillgap.co"
                    }
                    value={instagram}
                    onChangeText={(e) => {
                      setInstagram(e);
                    }}
                  />
                  <Text style={{ color: "#FB5631" }}>
                    {/* {validInstagramUrl(instagram) ? null : "Invalid URl"} */}
                  </Text>
                </View>

                <View style={{ width: "100%", marginBottom: 16 }}>
                  <Text
                    style={{
                      fontSize: 14, // text-2xl
                      fontWeight: "400", // font-semibold
                      color: theme == false ? "#020B12" : "#fff",
                    }}
                  >
                    Youtube
                  </Text>
                  <Input
                    type="text"
                    placeholder={
                      user?.socials?.youtube ?? "https://youtube.com"
                    }
                    value={youtube}
                    onChangeText={(e) => {
                      setYoutube(e);
                    }}
                  />
                  <Text style={{ color: "#FB5631" }}>
                    {/* {validYoutubeUrl(youtube) ? null : "Invalid URl"} */}
                  </Text>
                </View>
              </View>
            </KeyboardAvoidingView>

            <View style={{ width: "100%", marginBottom: 16 }}>
              <TouchableOpacity
                onPress={handleSave}
                disabled={!formValidation()}
                style={{
                  width: wp("90%"),
                  height: 56,
                  borderRadius: 100,
                  padding: 10,
                  backgroundColor: formValidation() ? "#1D9BF0" : "#8F8F8F",
                  display: "flex",
                  flexDirection: "row",
                  justifyContent: "center",
                  alignItems: "center",
                  marginHorizontal: "auto",
                }}
              >
                <Text style={{ color: "#ffffff", fontSize: 14 }}>
                  {isUpdating ? (
                    <ActivityIndicator size={30} color={"#ffffff"} />
                  ) : (
                    "Update"
                  )}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </PageContainer>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "transparent",
    padding: 10,
    borderRadius: 8,
    marginHorizontal: 10,
    marginTop: 5,
    borderWidth: 1,
    borderColor: "#27292B",
  },
  icon: {
    marginRight: 8,
  },
  text: {
    color: "#FB5631",
    fontSize: 9,
  },
});

const NoStyles = StyleSheet.create({
  container: {
    backgroundColor: "transparent",
    padding: 10,
    borderRadius: 100,
    borderWidth: 1,
    borderColor: "#333",
    width: "100%",
    alignSelf: "center",
  },
  text: {
    color: "#1D9BF0",
    fontSize: 14,
  },
});

export default AccountSettings;
