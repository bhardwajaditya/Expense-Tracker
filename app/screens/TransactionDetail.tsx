import { useState, useEffect } from 'react';
import { View, Text, Pressable, StyleSheet, Alert, ScrollView, Platform } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { getTransaction, updateTransactionCategory, deleteTransaction, type Transaction } from '../../src/db/transactions';
import { listCategories } from '../../src/db/categories';
import { learnAndApply } from '../../src/categorize/learn';
import { getDb } from '../../src/db';
import { paiseToDisplay } from '../../src/utils/money';
import CategoryPicker from '../components/CategoryPicker';
import { colors, spacing, radius, typography } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'TransactionDetail'>;

export default function TransactionDetailScreen({ route, navigation }: Props) {
  const { id } = route.params;
  const [txn, setTxn] = useState<Transaction | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    setTxn(getTransaction(getDb(), id));
  }, [id]);

  if (!txn) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Loading…</Text>
      </View>
    );
  }

  const cat = listCategories(getDb()).find(c => c.id === txn.category_id);
  const isDebit = txn.direction === 'debit';

  function onPickCategory(categoryId: number, bulkPast: boolean) {
    const db = getDb();
    updateTransactionCategory(db, id, categoryId);
    let applied = 0;
    if (txn!.merchant_norm) {
      applied = learnAndApply(db, { merchantNorm: txn!.merchant_norm, categoryId, bulkPast });
    }
    setPickerOpen(false);
    setTxn(getTransaction(db, id));
    if (bulkPast && applied >= 1) {
      Alert.alert('Applied', `Recategorized ${applied} past transactions from this merchant.`);
    }
  }

  function onDelete() {
    Alert.alert(
      'Delete transaction?',
      'This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            deleteTransaction(getDb(), id);
            navigation.goBack();
          },
        },
      ]
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {/* Amount hero */}
      <View style={[styles.card, styles.heroCard]}>
        <Text style={[styles.amount, { color: isDebit ? colors.debit : colors.credit }]}>
          {isDebit ? '-' : '+'}{paiseToDisplay(txn.amount_paise)}
        </Text>
        {txn.merchant_raw && (
          <Text style={styles.merchant}>{txn.merchant_raw}</Text>
        )}
      </View>

      {/* Details card */}
      <View style={styles.card}>
        <Field label="Category" value={cat?.name ?? 'Misc (uncategorized)'} />
        <Pressable style={styles.changeCatButton} onPress={() => setPickerOpen(true)}>
          <Text style={styles.changeCatText}>Change category</Text>
        </Pressable>
        <Field label="When" value={new Date(txn.occurred_at).toLocaleString('en-IN', {
          timeZone: 'Asia/Kolkata',
          dateStyle: 'medium',
          timeStyle: 'short',
        })} />
        <Field label="Direction" value={txn.direction} />
        <Field label="Source" value={txn.source} />
        {txn.description && <Field label="Description" value={txn.description} />}
      </View>

      <Pressable onPress={onDelete} style={styles.deleteBtn}>
        <Text style={styles.deleteText}>Delete transaction</Text>
      </Pressable>

      <CategoryPicker visible={pickerOpen} onCancel={() => setPickerOpen(false)} onPick={onPickCategory} />
    </ScrollView>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text style={styles.fieldValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg },
  loadingText: { ...typography.body, color: colors.textSecondary },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    ...Platform.select({ android: { elevation: 2 }, ios: {} }),
  },
  heroCard: { alignItems: 'center' },
  amount: { ...typography.h1, marginBottom: spacing.xs },
  merchant: { ...typography.h3, color: colors.textSecondary, textAlign: 'center' },
  field: {
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  fieldLabel: {
    ...typography.caption,
    textTransform: 'uppercase' as const,
    color: colors.textSecondary,
    marginBottom: 2,
  },
  fieldValue: { ...typography.body, color: colors.text },
  changeCatButton: {
    backgroundColor: colors.accentLight,
    borderRadius: radius.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    alignSelf: 'flex-start',
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
  },
  changeCatText: { ...typography.caption, color: colors.accent, fontWeight: '600' as const },
  deleteBtn: {
    marginTop: spacing.xl,
    padding: spacing.md,
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.debit,
  },
  deleteText: { color: colors.debit, fontSize: 15, fontWeight: '500' as const },
});
