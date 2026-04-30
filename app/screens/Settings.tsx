import { useState, useCallback } from 'react';
import {
  View, Text, ScrollView, Pressable, StyleSheet,
  Alert, ActivityIndicator, Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Constants from 'expo-constants';
import { getDb } from '../../src/db';
import { listCategories, type Category } from '../../src/db/categories';
import { listLearnedRules, deleteRule, type MerchantRule } from '../../src/db/merchantRules';
import { requestSmsPermission } from '../../src/permissions';
import { readInbox } from '../../src/sms/inbox';
import { backfill, type BackfillResult } from '../../src/sms/backfill';
import { colors, spacing, radius, typography } from '../theme';

const SIX_MONTHS_MS = 180 * 24 * 60 * 60 * 1000;

function ruleCategoryName(rule: MerchantRule, categories: Category[]): string {
  return categories.find(c => c.id === rule.category_id)?.name ?? `#${rule.category_id}`;
}

function categoryRuleCount(categoryId: number, rules: MerchantRule[]): number {
  return rules.filter(r => r.category_id === categoryId).length;
}

export default function SettingsScreen() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [rules, setRules] = useState<MerchantRule[]>([]);
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<BackfillResult | null>(null);

  const reload = useCallback(() => {
    const db = getDb();
    setCategories(listCategories(db));
    setRules(listLearnedRules(db));
  }, []);

  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  async function onRescanSms() {
    setScanning(true);
    setScanResult(null);
    try {
      const perm = await requestSmsPermission();
      if (perm !== 'granted') {
        Alert.alert('Permission required', 'SMS read permission is needed to re-scan.');
        return;
      }
      const sms = await readInbox({ minDateMs: Date.now() - SIX_MONTHS_MS });
      const result = backfill(getDb(), sms);
      setScanResult(result);
      Alert.alert(
        'Rescan complete',
        `New: ${result.parsed}  Duplicates: ${result.duplicates}  Unparsed: ${result.unparsed}  Ignored: ${result.ignored}`,
      );
      reload();
    } finally {
      setScanning(false);
    }
  }

  function onForgetRule(rule: MerchantRule) {
    Alert.alert(
      'Forget rule',
      `Remove learned rule for "${rule.pattern}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Forget',
          style: 'destructive',
          onPress: () => {
            deleteRule(getDb(), rule.id);
            reload();
          },
        },
      ],
    );
  }

  const appVersion = Constants.expoConfig?.version ?? '—';

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>

      {/* ── Re-scan SMS ── */}
      <Text style={styles.sectionHeader}>SMS Rescan</Text>
      <View style={styles.card}>
        <Text style={styles.bodyText}>
          Pull the last 180 days of bank SMS and import any new transactions.
        </Text>
        {scanResult && (
          <Text style={styles.scanSummary}>
            Last scan: {scanResult.parsed} new · {scanResult.duplicates} dupes · {scanResult.unparsed} unparsed
          </Text>
        )}
        <Pressable
          style={[styles.button, scanning && styles.buttonDisabled]}
          onPress={onRescanSms}
          disabled={scanning}
        >
          {scanning
            ? <ActivityIndicator color="#fff" />
            : <Text style={styles.buttonText}>Re-scan SMS</Text>
          }
        </Pressable>
      </View>

      {/* ── Categories ── */}
      <Text style={styles.sectionHeader}>Categories</Text>
      <View style={styles.card}>
        {categories.map((cat, idx) => {
          const count = categoryRuleCount(cat.id, rules);
          return (
            <View
              key={cat.id}
              style={[
                styles.listRow,
                idx < categories.length - 1 && styles.listRowBorder,
              ]}
            >
              <Text style={styles.listRowName}>{cat.name}</Text>
              <Text style={styles.listRowMeta}>{count} rule{count !== 1 ? 's' : ''}</Text>
            </View>
          );
        })}
      </View>

      {/* ── Learned merchant rules ── */}
      <Text style={styles.sectionHeader}>Learned Merchant Rules</Text>
      <View style={styles.card}>
        {rules.length === 0 ? (
          <Text style={styles.emptyText}>No learned rules yet.</Text>
        ) : (
          rules.map((rule, idx) => (
            <View
              key={rule.id}
              style={[
                styles.listRow,
                idx < rules.length - 1 && styles.listRowBorder,
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.listRowName}>{rule.pattern}</Text>
                <Text style={styles.listRowMeta}>{ruleCategoryName(rule, categories)}</Text>
              </View>
              <Pressable onPress={() => onForgetRule(rule)} style={styles.forgetButton}>
                <Text style={styles.forgetButtonText}>Forget</Text>
              </Pressable>
            </View>
          ))
        )}
      </View>

      {/* ── About ── */}
      <Text style={styles.sectionHeader}>About</Text>
      <View style={styles.card}>
        <View style={[styles.listRow, styles.listRowBorder]}>
          <Text style={styles.listRowName}>Version</Text>
          <Text style={styles.listRowMeta}>{appVersion}</Text>
        </View>
        <View style={styles.listRow}>
          <Text style={styles.listRowName}>Build mode</Text>
          <Text style={styles.listRowMeta}>{__DEV__ ? 'Development' : 'Production'}</Text>
        </View>
      </View>

      <Text style={styles.footer}>More features coming in future updates.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  sectionHeader: {
    ...typography.caption,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
    marginTop: spacing.lg,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: spacing.lg,
    marginBottom: spacing.sm,
    ...Platform.select({ android: { elevation: 1 }, ios: {} }),
  },
  bodyText: { ...typography.body, color: colors.text, marginBottom: spacing.md },
  scanSummary: { ...typography.caption, color: colors.textSecondary, marginBottom: spacing.sm },
  button: {
    backgroundColor: colors.accent,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center' as const,
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: '#fff', ...typography.h3 },
  listRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    paddingVertical: spacing.md,
  },
  listRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  listRowName: { flex: 1, ...typography.body, color: colors.text },
  listRowMeta: { ...typography.caption, color: colors.textSecondary },
  forgetButton: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.debit,
  },
  forgetButtonText: { ...typography.caption, color: colors.debit },
  emptyText: { ...typography.body, color: colors.textTertiary, textAlign: 'center' as const },
  footer: {
    ...typography.caption,
    color: colors.textTertiary,
    textAlign: 'center' as const,
    marginTop: spacing.xl,
    marginBottom: spacing.lg,
  },
});
