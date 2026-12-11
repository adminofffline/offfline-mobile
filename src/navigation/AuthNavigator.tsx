import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { UnifiedLoginScreen } from '../screens/auth/UnifiedLoginScreen';
import { WaterPlantRegisterScreen } from '../screens/auth/WaterPlantRegisterScreen';
import { DistributorRegisterScreen } from '../screens/auth/DistributorRegisterScreen';
import { ForgotPasswordScreen } from '../screens/auth/ForgotPasswordScreen';
import { ErrorScreen } from '../components/common/ErrorScreen';

import { COLORS } from '../constants/theme';

const Stack = createNativeStackNavigator();

const AuthNotFoundScreen: React.FC<{ navigation: any }> = ({ navigation }) => (
  <ErrorScreen
    status={404}
    onGoBack={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('UnifiedLogin'))}
    onReturnDashboard={() => navigation.navigate('UnifiedLogin')}
  />
);

export function AuthNavigator() {
  return (
    <Stack.Navigator
      initialRouteName="UnifiedLogin"
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        animationDuration: 260,
        contentStyle: { backgroundColor: COLORS.background },
      }}
    >
      <Stack.Screen name="UnifiedLogin" component={UnifiedLoginScreen} />
      <Stack.Screen name="WaterPlantRegister" component={WaterPlantRegisterScreen} />
      <Stack.Screen name="DistributorRegister" component={DistributorRegisterScreen} />
      <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
      <Stack.Screen name="NotFound" component={AuthNotFoundScreen} />
    </Stack.Navigator>
  );
}

export default AuthNavigator;
