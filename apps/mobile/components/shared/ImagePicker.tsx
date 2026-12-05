import React from 'react';
import { TouchableOpacity, View, Alert, StyleSheet } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Logger } from '@/services/logger';

interface ImagePickerResult {
  fileObject: {
    uri: string;
    type: string;
    name: string;
  };
  uri: string;
}

interface IImagePickerProps {
  onImageSelected: (result: ImagePickerResult) => void;
  children: React.ReactNode;
}

const CustomImagePicker: React.FC<IImagePickerProps> = ({ onImageSelected, children }) => {
  const pickImage = async () => {
    try {
      // Check permissions
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      
      if (status !== 'granted') {
        Alert.alert(
          'Permission Required',
          'Sorry, we need camera roll permissions to make this work!'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        const { uri } = asset;

        const fileName = uri.split('/').pop() || 'profile-image.jpg';
        const match = /\.(\w+)$/.exec(fileName);
        const fileType = match ? `image/${match[1]}` : `image/jpeg`;

        const fileObject = {
          uri,
          type: fileType,
          name: fileName,
        };

        onImageSelected({
          fileObject,
          uri,
        });
      }
    } catch (error) {
      Logger.error('Error picking image:', error);
      Alert.alert('Error', 'An error occurred while picking the image.');
    }
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity onPress={pickImage} activeOpacity={0.7}>
        {children}
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 5,
  },
});

export default CustomImagePicker;
