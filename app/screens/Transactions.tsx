import { useMemo } from 'react';
import {
  FlatList, RefreshControl, View, Text, StyleSheet,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { useTransactions } from '../hooks/useTransactions';
import TransactionRow from '../components/TransactionRow';
import { useForegroundRescan } from '../hooks/useForegroundRescan';
import { istCalendarDay } from '../../src/utils/date';
import { readInbox } from '../../src/sms/inbox';
import { backfill } from '../../src/sms/backfill';
import { getDb } from '../../src/db';
import { listCategories } from '../../src/db/categories';
import { colors, spacing, typography } from '../theme';

type RootNav = NativeStackNavigationProp<RootStackParamList>;

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export default function TransactionsScreen() {
  const navigation = useNavigation<RootNav>();
  const { txns, refreshing, setRefreshing, reload } = useTransactions();
  useForegroundRescan(reload);

  const categoryNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const c of listCategories(getDb())) map.set(c.id, c.name);
    return map;
  }, [txns]);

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
      style={styles.list}
      data={grouped}
      keyExtractor={(g) => g.day}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onPullRefresh}
          colors={[colors.accent]}
          tintColor={colors.accent}
        />
      }
      renderItem={({ item }) => (
        <View>
          <Text style={styles.dayHeader}>{formatDay(item.day)}</Text>
          {item.txns.map(t => (
            <TransactionRow
              key={t.id}
              txn={t}
              categoryName={t.category_id != null ? (categoryNameById.get(t.category_id) ?? 'Misc') : 'Misc'}
              onPress={() => navigation.navigate('TransactionDetail', { id: t.id })}
            />
          ))}
          <View style={styles.dayGap} />
        </View>
      )}
      ListEmptyComponent={
        <View style={styles.empty}>
          <Text style={styles.emptyText}>No transactions yet.</Text>
          <Text style={styles.emptyHint}>Pull down to refresh from SMS inbox.</Text>
        </View>
      }
    />
  );
}

function formatDay(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-IN', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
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
  list: { backgroundColor: colors.bg },
  dayHeader: {
    ...typography.caption,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
    color: colors.textSecondary,
    backgroundColor: colors.bg,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xs,
  },
  dayGap: { height: spacing.sm },
  empty: { flex: 1, padding: 48, alignItems: 'center' },
  emptyText: { ...typography.h3, color: colors.textSecondary, marginBottom: spacing.sm },
  emptyHint: { ...typography.caption, color: colors.textTertiary },
});
