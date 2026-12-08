import React, { useEffect } from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './src/context/AuthContext';
import { LocationProvider } from './src/context/LocationContext';
import { BootstrapProvider } from './src/context/BootstrapContext';
import { RootNavigator } from './src/navigation/RootNavigator';
import { AppErrorBoundary } from './src/components/common/AppErrorBoundary';
import { hydrateRuntimeConfig } from './src/constants/config';

export default function App() {
  useEffect(() => {
    hydrateRuntimeConfig().catch(() => {});
  }, []);

  return (
    <SafeAreaProvider>
      <AppErrorBoundary screenName="AppRoot">
        <AuthProvider>
          <BootstrapProvider>
          <LocationProvider>
            <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
            <RootNavigator />
          </LocationProvider>
          </BootstrapProvider>
        </AuthProvider>
      </AppErrorBoundary>
    </SafeAreaProvider>
  );
}
