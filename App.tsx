import { useEffect, useState } from 'react';
import { ActivityIndicator, View, StyleSheet } from 'react-native';
import RootNavigator from './app/navigation/RootNavigator';
import { getDb } from './src/db';
import { seedBuiltinCategories } from './src/db/categories';
import { ensureCashAccount } from './src/db/accounts';
import { registerAllParsers } from './src/sms/registerParsers';
import { checkSmsPermission } from './src/permissions';

export default function App() {
  const [ready, setReady] = useState(false);
  const [initialRoute, setInitialRoute] = useState<'Onboarding' | 'Main'>('Onboarding');

  useEffect(() => {
    (async () => {
      const db = getDb();
      seedBuiltinCategories(db);
      ensureCashAccount(db);
      registerAllParsers();
      const granted = await checkSmsPermission();
      setInitialRoute(granted ? 'Main' : 'Onboarding');
      setReady(true);
    })();
  }, []);

  if (!ready) {
    return <View style={styles.center}><ActivityIndicator size="large" /></View>;
  }
  return <RootNavigator initialRoute={initialRoute} />;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
