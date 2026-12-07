import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { PlantDashboardScreen } from '../screens/plant/PlantDashboardScreen';
import { NotificationsScreen } from '../screens/shared/NotificationsScreen';
import { ErrorScreen } from '../components/common/ErrorScreen';
import { TabErrorBoundary } from '../components/common/TabErrorBoundary';

const Stack = createNativeStackNavigator();

function WrappedPlantDashboard(props: any) {
  return (
    <TabErrorBoundary tabName="Plant Dashboard">
      <PlantDashboardScreen {...props} />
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

const PlantNotFoundScreen: React.FC<{ navigation: any }> = ({ navigation }) => (
  <ErrorScreen
    status={404}
    onGoBack={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('PlantMain'))}
    onReturnDashboard={() => navigation.navigate('PlantMain')}
  />
);

export function PlantNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="PlantMain" component={WrappedPlantDashboard} />
      <Stack.Screen name="Notifications" component={WrappedNotifications} />
      <Stack.Screen name="NotFound" component={PlantNotFoundScreen} />
    </Stack.Navigator>
  );
}

export default PlantNavigator;
