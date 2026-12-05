import React, { useEffect, useState } from 'react';
import { Image, ImageStyle, StyleProp, ImageResizeMode } from 'react-native';

interface NetworkImageProps {
  uri: string | null | undefined;
  loadingUri: any;
  style: StyleProp<ImageStyle>;
  resizeMode?: ImageResizeMode;
}

const isProbablyValidUri = (uri: any): boolean => {
  if (typeof uri !== 'string' || !uri) return false;
  return (
    uri.startsWith('http') ||
    uri.startsWith('file://') ||
    uri.startsWith('data:image')
  );
};

const NetworkImage: React.FC<NetworkImageProps> = ({
  uri,
  loadingUri,
  style,
  resizeMode = 'cover',
}) => {
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    setIsLoaded(false);
    setHasFailed(false);
  }, [uri]);

  const isValidUri = isProbablyValidUri(uri);
  const shouldShowPlaceholder = !isValidUri || !isLoaded || hasFailed;

  return (
    <Image
      source={shouldShowPlaceholder ? loadingUri : { uri }}
      style={style}
      resizeMode={resizeMode}
      onLoad={() => setIsLoaded(true)}
      onError={() => {
        setIsLoaded(false);
        setHasFailed(true);
      }}
    />
  );
};

export default NetworkImage;
