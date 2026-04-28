import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { NavigationContainer } from '@react-navigation/native';
import OnboardingScreen from '../screens/Onboarding';
import TransactionsScreen from '../screens/Transactions';
import TransactionDetailScreen from '../screens/TransactionDetail';

export type RootStackParamList = {
  Onboarding: undefined;
  Transactions: undefined;
  TransactionDetail: { id: number };
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export interface RootNavigatorProps {
  initialRoute: 'Onboarding' | 'Transactions';
}

export default function RootNavigator({ initialRoute }: RootNavigatorProps) {
  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName={initialRoute}>
        <Stack.Screen name="Onboarding" component={OnboardingScreen} options={{ headerShown: false }} />
        <Stack.Screen name="Transactions" component={TransactionsScreen} options={{ title: 'Transactions' }} />
        <Stack.Screen name="TransactionDetail" component={TransactionDetailScreen} options={{ title: 'Transaction' }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
