import { Pressable, View, Text, StyleSheet, Platform } from 'react-native';
import { paiseToDisplay } from '../../src/utils/money';
import type { Transaction } from '../../src/db/transactions';
import { colors, spacing, radius, typography } from '../theme';

export interface TransactionRowProps {
  txn: Transaction;
  categoryName: string;
  onPress: () => void;
}

export default function TransactionRow({ txn, categoryName, onPress }: TransactionRowProps) {
  const isDebit = txn.direction === 'debit';
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
      <View style={{ flex: 1 }}>
        <Text style={styles.merchant} numberOfLines={1}>{txn.merchant_raw ?? '(unknown)'}</Text>
        <Text style={styles.sub}>{categoryName}</Text>
      </View>
      <Text style={[styles.amount, { color: isDebit ? colors.debit : colors.credit }]}>
        {isDebit ? '-' : '+'}₹{paiseToDisplay(txn.amount_paise)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    marginHorizontal: spacing.lg,
    marginVertical: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    ...Platform.select({ android: { elevation: 1 }, ios: {} }),
  },
  rowPressed: { opacity: 0.75 },
  merchant: { ...typography.h3, color: colors.text },
  sub: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  amount: { ...typography.h3, fontWeight: '600' as const },
});
