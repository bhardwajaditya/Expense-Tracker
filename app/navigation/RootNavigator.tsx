import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { NavigationContainer } from '@react-navigation/native';
import OnboardingScreen from '../screens/Onboarding';
import TransactionDetailScreen from '../screens/TransactionDetail';
import AddTransactionScreen from '../screens/AddTransaction';
import MainTabs from './MainTabs';
import { colors } from '../theme';

export type RootStackParamList = {
  Onboarding: undefined;
  Main: undefined;
  TransactionDetail: { id: number };
  AddTransaction: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export interface RootNavigatorProps {
  initialRoute: 'Onboarding' | 'Main';
}

export default function RootNavigator({ initialRoute }: RootNavigatorProps) {
  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName={initialRoute}
        screenOptions={{
          headerStyle: { backgroundColor: colors.card },
          headerTintColor: colors.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="Onboarding" component={OnboardingScreen} options={{ headerShown: false }} />
        <Stack.Screen name="Main" component={MainTabs} options={{ headerShown: false }} />
        <Stack.Screen name="TransactionDetail" component={TransactionDetailScreen} options={{ title: 'Transaction', presentation: 'card' }} />
        <Stack.Screen name="AddTransaction" component={AddTransactionScreen} options={{ title: 'Add transaction' }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
