import { View, Text, Pressable, StyleSheet } from 'react-native';
import { paiseToDisplay } from '../../src/utils/money';
import type { Transaction } from '../../src/db/transactions';

export interface TransactionRowProps {
  txn: Transaction;
  categoryName: string;
  onPress: () => void;
}

export default function TransactionRow({ txn, categoryName, onPress }: TransactionRowProps) {
  const isDebit = txn.direction === 'debit';
  return (
    <Pressable onPress={onPress} style={styles.row}>
      <View style={{ flex: 1 }}>
        <Text style={styles.merchant} numberOfLines={1}>{txn.merchant_raw ?? '(unknown)'}</Text>
        <Text style={styles.sub}>{categoryName}</Text>
      </View>
      <Text style={[styles.amount, { color: isDebit ? '#c0392b' : '#27ae60' }]}>
        {isDebit ? '-' : '+'}{paiseToDisplay(txn.amount_paise)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', padding: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#ccc', alignItems: 'center' },
  merchant: { fontSize: 16, fontWeight: '500' },
  sub: { fontSize: 13, color: '#666', marginTop: 2 },
  amount: { fontSize: 16, fontWeight: '600' },
});
