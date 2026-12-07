import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { DistributorDashboardScreen } from '../screens/distributor/DistributorDashboardScreen';
import { NotificationsScreen } from '../screens/shared/NotificationsScreen';
import { ErrorScreen } from '../components/common/ErrorScreen';

const Stack = createNativeStackNavigator();

const DistributorNotFoundScreen: React.FC<{ navigation: any }> = ({ navigation }) => (
  <ErrorScreen
    status={404}
    onGoBack={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('DistributorMain'))}
    onReturnDashboard={() => navigation.navigate('DistributorMain')}
  />
);

export function DistributorNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="DistributorMain" component={DistributorDashboardScreen} />
      <Stack.Screen name="Notifications" component={NotificationsScreen} />
      <Stack.Screen name="NotFound" component={DistributorNotFoundScreen} />
    </Stack.Navigator>
  );
}

export default DistributorNavigator;
