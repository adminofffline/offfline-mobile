import React from 'react';
import { View, Text, Image, StyleSheet, ActivityIndicator } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { AuthNavigator } from './AuthNavigator';
import { PlantNavigator } from './PlantNavigator';
import { DistributorNavigator } from './DistributorNavigator';
import { WaitingForApprovalScreen, RegistrationRejectedScreen } from '../screens/auth/StatusScreens';
import { AppErrorBoundary } from '../components/common/AppErrorBoundary';
import { ErrorScreen } from '../components/common/ErrorScreen';
import { COLORS, SPACING, TYPOGRAPHY } from '../constants/theme';

const O_MARK = require('../../assets/branding/offfline-o-mark.png');

function LoadingScreen() {
  return (
    <View style={styles.loadingContainer}>
      <Image source={O_MARK} style={styles.logoMark} resizeMode="contain" accessibilityLabel="Offfline" />
      <Text style={styles.loadingTitle}>Offfline</Text>
      <ActivityIndicator size="small" color={COLORS.distributorAccent} style={{ marginTop: SPACING.md }} />
    </View>
  );
}

export function RootNavigator() {
  const { user, token, role, loading, signOut } = useAuth();

  if (loading) {
    return <LoadingScreen />;
  }

  return (
    <NavigationContainer>
      <AppErrorBoundary screenName="RootNavigation">
        {!token || !user ? (
          <AuthNavigator />
        ) : user.status === 'Pending' || user.status === 'Pending Approval' ? (
          <WaitingForApprovalScreen />
        ) : user.status === 'Rejected' ? (
          <RegistrationRejectedScreen />
        ) : role === 'DISTRIBUTOR' ? (
          <DistributorNavigator />
        ) : role === 'WATER_PLANT' ? (
          <PlantNavigator />
        ) : (
          <ErrorScreen
            status={403}
            message="This mobile app is exclusively for Water Plant and Distributor operations."
            onReturnDashboard={signOut}
          />
        )}
      </AppErrorBoundary>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    backgroundColor: COLORS.slate50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoMark: {
    width: 64,
    height: 64,
    marginBottom: SPACING.sm,
  },
  loadingTitle: {
    ...TYPOGRAPHY.lg,
    fontWeight: '900',
    color: COLORS.slate900,
  },
});

export default RootNavigator;
