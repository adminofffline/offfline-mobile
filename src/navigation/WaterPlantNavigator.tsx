import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { WaterPlantDashboardScreen } from '../screens/water-plant/WaterPlantDashboardScreen';
import { NotificationsScreen } from '../screens/shared/NotificationsScreen';
import { ErrorScreen } from '../components/common/ErrorScreen';
import { useAccess } from '../context/BootstrapContext';
import { TabErrorBoundary } from '../components/common/TabErrorBoundary';

import { COLORS } from '../constants/theme';

const Stack = createNativeStackNavigator();

function WrappedWaterPlantDashboard(props: any) {
  return (
    <TabErrorBoundary tabName="Plant Dashboard">
      <WaterPlantDashboardScreen {...props} />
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

const WaterPlantNotFoundScreen: React.FC<{ navigation: any }> = ({ navigation }) => (
  <ErrorScreen
    status={404}
    onGoBack={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('WaterPlantMain'))}
    onReturnDashboard={() => navigation.navigate('WaterPlantMain')}
  />
);

export function WaterPlantNavigator() {
  // Screens are registered from the backend's navigation for this role (bootstrap.navigation).
  const access = useAccess();
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right', animationDuration: 260, contentStyle: { backgroundColor: COLORS.background } }}>
      <Stack.Screen name="WaterPlantMain" component={WrappedWaterPlantDashboard} />
      {access.nav('notifications') && <Stack.Screen name="Notifications" component={WrappedNotifications} />}
      <Stack.Screen name="NotFound" component={WaterPlantNotFoundScreen} />
    </Stack.Navigator>
  );
}

export default WaterPlantNavigator;
