import { useMemo, useState } from 'react';
import {
  FlatList, RefreshControl, View, Text, StyleSheet,
  TextInput, ScrollView, Pressable,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { useTransactions } from '../hooks/useTransactions';
import TransactionRow from '../components/TransactionRow';
import { useForegroundRescan } from '../hooks/useForegroundRescan';
import { istCalendarDay } from '../../src/utils/date';
import { readInbox } from '../../src/sms/inbox';
import { backfill } from '../../src/sms/backfill';
import { getDb } from '../../src/db';
import { listCategories } from '../../src/db/categories';
import { colors, spacing, radius, typography } from '../theme';

type RootNav = NativeStackNavigationProp<RootStackParamList>;

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

export default function TransactionsScreen() {
  const navigation = useNavigation<RootNav>();
  const { txns, refreshing, setRefreshing, reload } = useTransactions();
  useForegroundRescan(reload);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<number | null>(null); // null = All

  const allCategories = useMemo(() => listCategories(getDb()), [txns]);

  const categoryNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const c of allCategories) map.set(c.id, c.name);
    return map;
  }, [allCategories]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return txns.filter(t => {
      if (categoryFilter !== null) {
        const miscId = allCategories.find(c => c.name === 'Misc')?.id ?? null;
        const effectiveCatId = t.category_id ?? miscId;
        if (effectiveCatId !== categoryFilter) return false;
      }
      if (q && !(t.merchant_raw ?? '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [txns, search, categoryFilter, allCategories]);

  const grouped = groupByDay(filtered);

  const filtersActive = search.length > 0 || categoryFilter !== null;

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

  const ListHeader = (
    <View>
      <View style={styles.searchWrap}>
        <Ionicons name="search-outline" size={18} color={colors.textSecondary} />
        <TextInput
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
          placeholder="Search merchant"
          placeholderTextColor={colors.textTertiary}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
        />
        {search.length > 0 && (
          <Pressable onPress={() => setSearch('')}>
            <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
          </Pressable>
        )}
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
        keyboardShouldPersistTaps="handled"
      >
        <Chip label="All" active={categoryFilter === null} onPress={() => setCategoryFilter(null)} />
        {allCategories.map(c => (
          <Chip
            key={c.id}
            label={c.name}
            active={categoryFilter === c.id}
            onPress={() => setCategoryFilter(c.id)}
          />
        ))}
      </ScrollView>
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        style={styles.list}
        data={grouped}
        keyExtractor={(g) => g.day}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onPullRefresh}
            colors={[colors.accent]}
            tintColor={colors.accent}
          />
        }
        ListHeaderComponent={ListHeader}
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
            {filtersActive ? (
              <>
                <Text style={styles.emptyText}>No matching transactions.</Text>
                <Text style={styles.emptyHint}>Try a different search or category.</Text>
              </>
            ) : (
              <>
                <Text style={styles.emptyText}>No transactions yet.</Text>
                <Text style={styles.emptyHint}>Pull down to refresh from SMS inbox.</Text>
              </>
            )}
          </View>
        }
      />
      <Pressable
        style={styles.fab}
        onPress={() => navigation.navigate('AddTransaction')}
      >
        <Ionicons name="add" size={28} color="#fff" />
      </Pressable>
    </View>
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
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    margin: spacing.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  searchInput: { flex: 1, color: colors.text, paddingVertical: 0, fontSize: 15 },
  chipRow: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: 'transparent',
  },
  chipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { ...typography.caption, color: colors.text },
  chipTextActive: { color: '#ffffff' },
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
  fab: {
    position: 'absolute',
    bottom: spacing.xl,
    right: spacing.xl,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
});
