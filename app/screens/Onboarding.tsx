import { useState } from 'react';
import { View, Text, Button, ActivityIndicator, Alert, StyleSheet } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { requestSmsPermission } from '../../src/permissions';
import { readInbox } from '../../src/sms/inbox';
import { backfill } from '../../src/sms/backfill';
import { getDb } from '../../src/db';

type Props = NativeStackScreenProps<RootStackParamList, 'Onboarding'>;

const SIX_MONTHS_MS = 180 * 24 * 60 * 60 * 1000;

export default function OnboardingScreen({ navigation }: Props) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  async function onContinue() {
    setBusy(true);
    setStatus('Requesting permission…');
    const perm = await requestSmsPermission();
    if (perm !== 'granted') {
      setBusy(false);
      Alert.alert(
        'Permission required',
        'This app needs SMS read access to track your bank transactions. ' +
        'No data leaves your phone.',
      );
      return;
    }
    setStatus('Reading SMS inbox…');
    const since = Date.now() - SIX_MONTHS_MS;
    const sms = await readInbox({ minDateMs: since });
    setStatus(`Parsing ${sms.length} messages…`);
    const result = backfill(getDb(), sms);
    setBusy(false);
    Alert.alert(
      'Backfill complete',
      `Imported: ${result.parsed}\nDuplicates: ${result.duplicates}\nUnparsed: ${result.unparsed}\nIgnored (non-bank): ${result.ignored}`,
      [{ text: 'OK', onPress: () => navigation.replace('Transactions') }]
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Expense Tracker</Text>
      <Text style={styles.body}>
        This app reads bank SMS from HDFC and Axis to track your spending.
        All data stays on this phone — nothing is uploaded.
      </Text>
      {busy ? (
        <>
          <ActivityIndicator />
          <Text style={styles.body}>{status}</Text>
        </>
      ) : (
        <Button title="Grant access and import" onPress={onContinue} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, justifyContent: 'center' },
  title: { fontSize: 28, fontWeight: '700', marginBottom: 16 },
  body: { fontSize: 16, marginBottom: 24, lineHeight: 22 },
});
