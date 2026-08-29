// Critical: Load polyfills FIRST using require (not import) to avoid ES6 hoisting
// ES6 imports are hoisted, so they run before any inline code at the top of the file.
// Using require() ensures the polyfill executes before those hoisted imports.
require('./polyfill');

import { registerRootComponent } from 'expo';
import { ExpoRoot } from 'expo-router';
import { QueryClient, QueryClientProvider, focusManager, onlineManager } from '@tanstack/react-query';
import Toast from 'react-native-toast-message';
import CustomToast from './components/tabs-ui/customToast';
import NetInfo from '@react-native-community/netinfo';
import { AppState, Platform } from 'react-native';

// Configure React Query for React Native
onlineManager.setEventListener((setOnline) => {
  return NetInfo.addEventListener((state) => {
    setOnline(!!state.isConnected);
  });
});

focusManager.setEventListener((handleFocus) => {
  const subscription = AppState.addEventListener('change', (status) => {
    if (Platform.OS !== 'web') {
      focusManager.setFocused(status === 'active');
    }
  });

  return () => {
    subscription.remove();
  };
});

import { queryClient } from './services/queryClient';
import { SocketProvider } from './hooks/SocketProvider';
import { ConnectionStatusBanner } from './components/common/ConnectionStatusBanner';

// Must be exported for registerRootComponent to work correctly
export function App() {
  const ctx = require.context('./app', true, /^(?:\.\/.*(?:\.js|\.jsx|\.ts|\.tsx)|(?:\.\/.*\/index(?:\.js|\.jsx|\.ts|\.tsx)))$/);
  return (
    <QueryClientProvider client={queryClient}>
      <SocketProvider>
        {/* <ConnectionStatusBanner /> */}
        <ExpoRoot context={ctx} />
        <Toast
          config={{
            success: (props) => <CustomToast {...props} />,
            error: (props) => <CustomToast {...props} />,
            info: (props) => <CustomToast {...props} />,
            warning: (props) => <CustomToast {...props} />,
            custom: (props) => <CustomToast {...props} />,
          }}
        />
      </SocketProvider>
    </QueryClientProvider>
  );
}

registerRootComponent(App);
