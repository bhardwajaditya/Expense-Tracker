import { useMemo } from 'react';
import { FlatList, RefreshControl, View, Text, StyleSheet } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { useTransactions } from '../hooks/useTransactions';
import TransactionRow from '../components/TransactionRow';
import { useForegroundRescan } from '../hooks/useForegroundRescan';
import { istCalendarDay } from '../../src/utils/date';
import { readInbox } from '../../src/sms/inbox';
import { backfill } from '../../src/sms/backfill';
import { getDb } from '../../src/db';
import { listCategories } from '../../src/db/categories';

type Props = NativeStackScreenProps<RootStackParamList, 'Transactions'>;

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export default function TransactionsScreen({ navigation }: Props) {
  const { txns, refreshing, setRefreshing, reload } = useTransactions();
  useForegroundRescan(reload);

  const categoryNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const c of listCategories(getDb())) map.set(c.id, c.name);
    return map;
  }, [txns]);  // refresh when txn list changes (cheap; categories stable usually)

  const grouped = groupByDay(txns);

  async function onPullRefresh() {
    setRefreshing(true);
    try {
      const sms = await readInbox({ minDateMs: Date.now() - SEVEN_DAYS_MS });
      backfill(getDb(), sms);
      reload();
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <FlatList
      data={grouped}
      keyExtractor={(g) => g.day}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onPullRefresh} />}
      renderItem={({ item }) => (
        <View>
          <Text style={styles.dayHeader}>{item.day}</Text>
          {item.txns.map(t => (
            <TransactionRow
              key={t.id}
              txn={t}
              categoryName={t.category_id != null ? (categoryNameById.get(t.category_id) ?? 'Misc') : 'Misc'}
              onPress={() => navigation.navigate('TransactionDetail', { id: t.id })}
            />
          ))}
        </View>
      )}
      ListEmptyComponent={<View style={styles.empty}><Text>No transactions yet.</Text></View>}
    />
  );
}

function groupByDay(txns: ReturnType<typeof useTransactions>['txns']) {
  const map = new Map<string, typeof txns>();
  for (const t of txns) {
    const day = istCalendarDay(t.occurred_at);
    if (!map.has(day)) map.set(day, []);
    map.get(day)!.push(t);
  }
  return Array.from(map.entries()).map(([day, txns]) => ({ day, txns }));
}

const styles = StyleSheet.create({
  dayHeader: { padding: 10, backgroundColor: '#f4f4f4', fontWeight: '600' },
  empty: { padding: 40, alignItems: 'center' },
});
