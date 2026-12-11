import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { DistributorDashboardScreen } from '../screens/distributor/DistributorDashboardScreen';
import { NotificationsScreen } from '../screens/shared/NotificationsScreen';
import { ErrorScreen } from '../components/common/ErrorScreen';
import { useAccess } from '../context/BootstrapContext';
import { TabErrorBoundary } from '../components/common/TabErrorBoundary';

import { COLORS } from '../constants/theme';

const Stack = createNativeStackNavigator();

function WrappedDistributorDashboard(props: any) {
  return (
    <TabErrorBoundary tabName="Distributor Dashboard">
      <DistributorDashboardScreen {...props} />
    </TabErrorBoundary>
  );
}

function WrappedNotifications(props: any) {
  return (
    <TabErrorBoundary tabName="Notifications">
      <NotificationsScreen {...props} />
    </TabErrorBoundary>
  );
}

const DistributorNotFoundScreen: React.FC<{ navigation: any }> = ({ navigation }) => (
  <ErrorScreen
    status={404}
    onGoBack={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('DistributorMain'))}
    onReturnDashboard={() => navigation.navigate('DistributorMain')}
  />
);

export function DistributorNavigator() {
  // Screens are registered from the backend's navigation for this role (bootstrap.navigation).
  const access = useAccess();
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right', animationDuration: 260, contentStyle: { backgroundColor: COLORS.background } }}>
      <Stack.Screen name="DistributorMain" component={WrappedDistributorDashboard} />
      {access.nav('notifications') && <Stack.Screen name="Notifications" component={WrappedNotifications} />}
      <Stack.Screen name="NotFound" component={DistributorNotFoundScreen} />
    </Stack.Navigator>
  );
}

export default DistributorNavigator;
