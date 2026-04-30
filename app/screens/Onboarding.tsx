import { useState } from 'react';
import { View, Text, Pressable, ActivityIndicator, Alert, StyleSheet } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { requestSmsPermission } from '../../src/permissions';
import { readInbox } from '../../src/sms/inbox';
import { backfill } from '../../src/sms/backfill';
import { getDb } from '../../src/db';
import { colors, spacing, radius, typography } from '../theme';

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
      [{ text: 'OK', onPress: () => navigation.replace('Main') }]
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Expense{'\n'}Tracker</Text>
      <Text style={styles.body}>
        Reads bank SMS from HDFC and Axis to track your spending automatically.
        All data stays on this phone — nothing is uploaded.
      </Text>
      {busy ? (
        <View style={styles.busyRow}>
          <ActivityIndicator color={colors.accent} />
          <Text style={styles.statusText}>{status}</Text>
        </View>
      ) : (
        <Pressable style={styles.button} onPress={onContinue}>
          <Text style={styles.buttonText}>Grant access and import</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: spacing.xl,
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  title: {
    ...typography.h1,
    fontSize: 40,
    color: colors.text,
    marginBottom: spacing.lg,
  },
  body: {
    ...typography.body,
    color: colors.textSecondary,
    marginBottom: spacing.xxl,
    lineHeight: 22,
  },
  busyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  statusText: { ...typography.body, color: colors.textSecondary },
  button: {
    backgroundColor: colors.accent,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  buttonText: { color: '#fff', ...typography.h3 },
});
