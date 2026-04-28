import { useState, useEffect } from 'react';
import { View, Text, Button, StyleSheet, Alert, ScrollView } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { getTransaction, updateTransactionCategory, type Transaction } from '../../src/db/transactions';
import { listCategories } from '../../src/db/categories';
import { learnAndApply } from '../../src/categorize/learn';
import { getDb } from '../../src/db';
import { paiseToDisplay } from '../../src/utils/money';
import CategoryPicker from '../components/CategoryPicker';

type Props = NativeStackScreenProps<RootStackParamList, 'TransactionDetail'>;

export default function TransactionDetailScreen({ route }: Props) {
  const { id } = route.params;
  const [txn, setTxn] = useState<Transaction | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    setTxn(getTransaction(getDb(), id));
  }, [id]);

  if (!txn) return <View style={styles.container}><Text>Loading…</Text></View>;

  const cat = listCategories(getDb()).find(c => c.id === txn.category_id);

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

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.amount}>{txn.direction === 'debit' ? '-' : '+'}{paiseToDisplay(txn.amount_paise)}</Text>
      <Text style={styles.merchant}>{txn.merchant_raw}</Text>
      <Field label="Category" value={cat?.name ?? 'Misc (uncategorized)'} />
      <Button title="Change category" onPress={() => setPickerOpen(true)} />
      <Field label="When" value={new Date(txn.occurred_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} />
      <Field label="Direction" value={txn.direction} />
      <Field label="Source" value={txn.source} />
      <Text style={styles.label}>Description</Text>
      <Text style={styles.desc}>{txn.description ?? '—'}</Text>
      <CategoryPicker visible={pickerOpen} onCancel={() => setPickerOpen(false)} onPick={onPickCategory} />
    </ScrollView>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ marginVertical: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20 },
  amount: { fontSize: 32, fontWeight: '700' },
  merchant: { fontSize: 20, marginBottom: 16 },
  label: { fontSize: 12, color: '#888', textTransform: 'uppercase', marginTop: 12 },
  value: { fontSize: 16 },
  desc: { fontSize: 16, color: '#444' },
});
