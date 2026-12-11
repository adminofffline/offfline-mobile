import React, { useEffect, useState } from 'react';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { COLORS } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { useAccess } from '../context/BootstrapContext';
import { AuthNavigator } from './AuthNavigator';
import { WaterPlantNavigator } from './WaterPlantNavigator';
import { DistributorNavigator } from './DistributorNavigator';
import { AdminLandingScreen } from '../screens/admin/AdminLandingScreen';
import { WaitingForApprovalScreen, RegistrationRejectedScreen } from '../screens/auth/StatusScreens';
import { AppErrorBoundary } from '../components/common/AppErrorBoundary';
import { ErrorScreen } from '../components/common/ErrorScreen';
import { SessionSplash } from '../components/common/SessionSplash';
import { CONFIG, hydrateRuntimeConfig, subscribeConfigChanges } from '../constants/config';

/** Paper background under every screen, so transitions never flash white or black. */
const NAV_THEME = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: COLORS.background, card: COLORS.white, primary: COLORS.brandBlue, border: COLORS.line, text: COLORS.ink },
};

const LINKING_CONFIG = {
  prefixes: ['offfline://', 'https://offfline.in'],
  config: {
    screens: {
      NotFound: '*',
    },
  },
};

export function RootNavigator() {
  const { user, token, loading, sessionError, retrySession, signOut } = useAuth();
  const { surface } = useAccess();
  const [maintenanceMode, setMaintenanceMode] = useState(CONFIG.MAINTENANCE_MODE);

  useEffect(() => {
    return subscribeConfigChanges((cfg) => {
      setMaintenanceMode(cfg.MAINTENANCE_MODE);
    });
  }, []);

  if (loading) {
    return <SessionSplash message="Restoring your session…" />;
  }

  if (maintenanceMode) {
    return (
      <ErrorScreen
        status={503}
        title="Scheduled Maintenance"
        message="Offfline is currently undergoing maintenance. Please try again shortly."
        onRetry={() => {
          hydrateRuntimeConfig().catch(() => {});
        }}
      />
    );
  }

  if (sessionError && !user) {
    return (
      <ErrorScreen
        status="NETWORK"
        message={sessionError}
        onRetry={retrySession}
        onReturnDashboard={signOut}
      />
    );
  }

  return (
    <NavigationContainer linking={LINKING_CONFIG} theme={NAV_THEME}>
      <AppErrorBoundary screenName="RootNavigation">
        {!token || !user ? (
          <AuthNavigator />
        ) : user.status === 'Pending' || user.status === 'Pending Approval' ? (
          <WaitingForApprovalScreen />
        ) : user.status === 'Rejected' ? (
          <RegistrationRejectedScreen />
        ) : surface === 'admin' ? (
          <AdminLandingScreen />
        ) : surface === 'distributor' ? (
          <DistributorNavigator />
        ) : surface === 'plant' ? (
          <WaterPlantNavigator />
        ) : (
          <ErrorScreen
            status={403}
            message="This account has no mobile experience. Please use the Offfline web portal."
            onReturnDashboard={signOut}
          />
        )}
      </AppErrorBoundary>
    </NavigationContainer>
  );
}

export default RootNavigator;
