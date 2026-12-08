import React, { useEffect, useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { useAccess } from '../context/BootstrapContext';
import { AuthNavigator } from './AuthNavigator';
import { WaterPlantNavigator } from './WaterPlantNavigator';
import { DistributorNavigator } from './DistributorNavigator';
import { AdminLandingScreen } from '../screens/admin/AdminLandingScreen';
import { WaitingForApprovalScreen, RegistrationRejectedScreen } from '../screens/auth/StatusScreens';
import { AppErrorBoundary } from '../components/common/AppErrorBoundary';
import { ErrorScreen } from '../components/common/ErrorScreen';
import { BrandedLoadingOverlay } from '../components/common/BrandedLoadingOverlay';
import { CONFIG, hydrateRuntimeConfig, subscribeConfigChanges } from '../constants/config';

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
    return <BrandedLoadingOverlay visible={true} message="Restoring your session..." />;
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
    <NavigationContainer linking={LINKING_CONFIG}>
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
