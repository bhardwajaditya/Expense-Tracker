import { useState, useMemo, useCallback } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet, Platform } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { getDb } from '../../src/db';
import {
  sumDebitsByCategory,
  sumDebitsByAccount,
  monthlyDebitTotals,
  type CategorySum,
  type AccountSum,
  type MonthlyTotal,
} from '../../src/db/transactions';
import { paiseToDisplay } from '../../src/utils/money';
import { colors, spacing, radius, typography } from '../theme';

type Period = 'this_month' | 'last_month' | 'last_30_days';

const PERIOD_LABELS: Record<Period, string> = {
  this_month: 'This month',
  last_month: 'Last month',
  last_30_days: 'Last 30 days',
};

function getPeriodRange(period: Period): { from: string; to: string } {
  const now = new Date();
  // IST now
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
  const ist = new Date(istMs);

  if (period === 'this_month') {
    const year = ist.getUTCFullYear();
    const month = ist.getUTCMonth();
    const from = new Date(Date.UTC(year, month, 1) - 5.5 * 60 * 60 * 1000).toISOString();
    const to = new Date(Date.UTC(year, month + 1, 1) - 5.5 * 60 * 60 * 1000).toISOString();
    return { from, to };
  }
  if (period === 'last_month') {
    const year = ist.getUTCFullYear();
    const month = ist.getUTCMonth();
    const from = new Date(Date.UTC(year, month - 1, 1) - 5.5 * 60 * 60 * 1000).toISOString();
    const to = new Date(Date.UTC(year, month, 1) - 5.5 * 60 * 60 * 1000).toISOString();
    return { from, to };
  }
  // last_30_days
  const to = now.toISOString();
  const from = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
  return { from, to };
}

/** Deterministic HSL color from a category id */
function categoryColor(id: number | null): string {
  const hue = id == null ? 0 : (id * 137) % 360;
  return `hsl(${hue}, 60%, 50%)`;
}

function monthLabel(iso: string): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const m = parseInt(iso.split('-')[1], 10) - 1;
  return months[m] ?? iso;
}

interface ReportData {
  totalPaise: number;
  txnCount: number;
  categories: CategorySum[];
  accounts: AccountSum[];
  monthly: MonthlyTotal[];
}

function computeReports(period: Period): ReportData {
  const db = getDb();
  const { from, to } = getPeriodRange(period);
  const categories = sumDebitsByCategory(db, from, to);
  const accounts = sumDebitsByAccount(db, from, to);
  const monthly = monthlyDebitTotals(db, 6);
  const totalPaise = categories.reduce((s, c) => s + c.totalPaise, 0);
  const txnCount = categories.reduce((s, c) => s + c.count, 0);
  return { totalPaise, txnCount, categories, accounts, monthly };
}

const MAX_CATEGORY_ROWS = 8;

export default function ReportsScreen() {
  const [period, setPeriod] = useState<Period>('this_month');
  const [seq, setSeq] = useState(0);

  useFocusEffect(useCallback(() => { setSeq(s => s + 1); }, []));

  const data = useMemo(() => computeReports(period), [period, seq]);
  const { totalPaise, txnCount, categories, accounts, monthly } = data;

  const isEmpty = totalPaise === 0;

  const maxMonthly = Math.max(...monthly.map(m => m.totalPaise), 1);
  const extraCategories = categories.length > MAX_CATEGORY_ROWS ? categories.length - MAX_CATEGORY_ROWS : 0;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {/* Period selector */}
      <View style={styles.chips}>
        {(Object.keys(PERIOD_LABELS) as Period[]).map(p => (
          <Pressable
            key={p}
            onPress={() => setPeriod(p)}
            style={[styles.chip, period === p && styles.chipActive]}
          >
            <Text style={[styles.chipText, period === p && styles.chipTextActive]}>
              {PERIOD_LABELS[p]}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Total card */}
      <View style={styles.card}>
        <Text style={styles.totalAmount}>{isEmpty ? '₹0.00' : `₹${paiseToDisplay(totalPaise)}`}</Text>
        <Text style={styles.totalCaption}>{txnCount} transaction{txnCount !== 1 ? 's' : ''}</Text>
      </View>

      {isEmpty ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyText}>No transactions in this period.</Text>
        </View>
      ) : (
        <>
          {/* 6-month bar chart */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>6-Month Trend</Text>
            <View style={styles.chartRow}>
              {monthly.map((m) => {
                const barHeight = Math.round((m.totalPaise / maxMonthly) * 80);
                const isMax = m.totalPaise === maxMonthly && m.totalPaise > 0;
                return (
                  <View key={m.monthIso} style={styles.barColumn}>
                    {isMax && (
                      <Text style={styles.barTopLabel}>
                        {`₹${paiseToDisplay(m.totalPaise)}`}
                      </Text>
                    )}
                    <View style={styles.barContainer}>
                      <View style={[styles.bar, { height: barHeight || 2 }]} />
                    </View>
                    <Text style={styles.barLabel}>{monthLabel(m.monthIso)}</Text>
                  </View>
                );
              })}
            </View>
          </View>

          {/* Category breakdown */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>By Category</Text>
            {categories.slice(0, MAX_CATEGORY_ROWS).map((c) => (
              <View key={String(c.categoryId)} style={styles.breakdownRow}>
                <View style={[styles.dot, { backgroundColor: categoryColor(c.categoryId) }]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.breakdownName}>{c.categoryName}</Text>
                  <Text style={styles.breakdownCaption}>{c.count} txn{c.count !== 1 ? 's' : ''}</Text>
                </View>
                <Text style={styles.breakdownAmount}>₹{paiseToDisplay(c.totalPaise)}</Text>
              </View>
            ))}
            {extraCategories > 0 && (
              <Text style={styles.moreLink}>+{extraCategories} more categories</Text>
            )}
          </View>

          {/* Account breakdown */}
          {accounts.length > 0 && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>By Account</Text>
              {accounts.map((a) => (
                <View key={a.accountId} style={styles.breakdownRow}>
                  <View style={[styles.dot, { backgroundColor: categoryColor(a.accountId + 100) }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.breakdownName}>{a.accountName}</Text>
                    <Text style={styles.breakdownCaption}>{a.count} txn{a.count !== 1 ? 's' : ''}</Text>
                  </View>
                  <Text style={styles.breakdownAmount}>₹{paiseToDisplay(a.totalPaise)}</Text>
                </View>
              ))}
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  chips: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg, flexWrap: 'wrap' },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  chipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { ...typography.caption, color: colors.textSecondary },
  chipTextActive: { color: '#fff' },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    ...Platform.select({ android: { elevation: 2 }, ios: {} }),
  },
  cardTitle: { ...typography.h3, color: colors.text, marginBottom: spacing.md },
  totalAmount: { ...typography.h1, color: colors.text, textAlign: 'center', marginBottom: spacing.xs },
  totalCaption: { ...typography.caption, textAlign: 'center', color: colors.textSecondary },
  emptyState: { alignItems: 'center', padding: spacing.xxl },
  emptyText: { ...typography.body, color: colors.textSecondary },
  chartRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 110 },
  barColumn: { flex: 1, alignItems: 'center' },
  barContainer: { width: '60%', height: 80, justifyContent: 'flex-end' },
  bar: { backgroundColor: colors.accent, borderRadius: radius.sm },
  barTopLabel: { fontSize: 9, color: colors.textSecondary, marginBottom: 2, textAlign: 'center' },
  barLabel: { marginTop: spacing.xs, fontSize: 11, color: colors.textSecondary },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  dot: { width: 10, height: 10, borderRadius: 5, marginRight: spacing.sm },
  breakdownName: { ...typography.body, color: colors.text },
  breakdownCaption: { ...typography.caption, color: colors.textSecondary },
  breakdownAmount: { ...typography.body, color: colors.text, fontWeight: '600' as const },
  moreLink: { ...typography.caption, color: colors.accent, marginTop: spacing.sm, textAlign: 'center' },
});
