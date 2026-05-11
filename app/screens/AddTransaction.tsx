import { useState, useMemo } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet, Alert, Platform } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { colors, spacing, radius, typography } from '../theme';
import { getDb } from '../../src/db';
import { listAccounts, ensureCashAccount, type Account } from '../../src/db/accounts';
import { listCategories, getCategoryByName, type Category } from '../../src/db/categories';
import { insertTransaction } from '../../src/db/transactions';
import { normalizeMerchant } from '../../src/categorize/normalize';
import { parseAmountString } from '../../src/utils/money';
import { nowIso } from '../../src/utils/date';

type Props = NativeStackScreenProps<RootStackParamList, 'AddTransaction'>;

type Direction = 'debit' | 'credit';

export default function AddTransactionScreen({ navigation }: Props) {
  const db = getDb();
  const cashAccount = useMemo(() => ensureCashAccount(db), [db]);
  const allAccounts = useMemo(() => listAccounts(db), [db]);
  const allCategories = useMemo(() => listCategories(db), [db]);
  const miscCategory = useMemo(() => getCategoryByName(db, 'Misc'), [db]);

  const [amount, setAmount] = useState('');
  const [direction, setDirection] = useState<Direction>('debit');
  const [accountId, setAccountId] = useState<number>(cashAccount.id);
  const [categoryId, setCategoryId] = useState<number | null>(miscCategory?.id ?? null);
  const [merchant, setMerchant] = useState('');
  const [description, setDescription] = useState('');
  const [occurredAt, setOccurredAt] = useState<Date>(new Date());
  const [showPicker, setShowPicker] = useState(false);

  function onSave() {
    const amountPaise = parseAmountString(amount);
    if (amountPaise === null || amountPaise <= 0) {
      Alert.alert('Invalid amount', 'Enter a positive amount.');
      return;
    }
    if (!accountId) {
      Alert.alert('Pick an account', 'Choose which account this is from.');
      return;
    }
    const merchantRaw = merchant.trim() || (direction === 'debit' ? 'Cash expense' : 'Cash income');
    const merchantNorm = normalizeMerchant(merchantRaw);
    insertTransaction(
      db,
      {
        occurredAt: occurredAt.toISOString(),
        amountPaise,
        direction,
        accountId,
        categoryId,
        merchantRaw,
        merchantNorm,
        description: description.trim() || null,
        source: 'manual',
        sourceRef: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      },
      { skipDedupe: true }
    );
    navigation.goBack();
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      <Section label="Amount">
        <View style={styles.amountRow}>
          <Text style={styles.rupee}>₹</Text>
          <TextInput
            style={styles.amountInput}
            value={amount}
            onChangeText={setAmount}
            placeholder="0"
            placeholderTextColor={colors.textTertiary}
            keyboardType="decimal-pad"
            autoFocus
          />
        </View>
      </Section>

      <Section label="Type">
        <View style={styles.segment}>
          <SegmentBtn label="Expense" active={direction === 'debit'} onPress={() => setDirection('debit')} />
          <SegmentBtn label="Income" active={direction === 'credit'} onPress={() => setDirection('credit')} />
        </View>
      </Section>

      <Section label="Account">
        <ChipStrip>
          {allAccounts.map(a => (
            <Chip key={a.id} label={a.name} active={accountId === a.id} onPress={() => setAccountId(a.id)} />
          ))}
        </ChipStrip>
      </Section>

      <Section label="Category">
        <ChipStrip>
          {allCategories.map(c => (
            <Chip key={c.id} label={c.name} active={categoryId === c.id} onPress={() => setCategoryId(c.id)} />
          ))}
        </ChipStrip>
      </Section>

      <Section label="Merchant">
        <TextInput
          style={styles.textInput}
          value={merchant}
          onChangeText={setMerchant}
          placeholder="e.g. Grocery shop"
          placeholderTextColor={colors.textTertiary}
        />
      </Section>

      <Section label="Date">
        <Pressable style={styles.dateBtn} onPress={() => setShowPicker(true)}>
          <Text style={styles.dateText}>
            {occurredAt.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' })}
          </Text>
        </Pressable>
        {showPicker && (
          <DateTimePicker
            value={occurredAt}
            mode="date"
            onChange={(_event, selected) => {
              if (Platform.OS === 'android') setShowPicker(false);
              if (selected) setOccurredAt(selected);
            }}
            maximumDate={new Date()}
          />
        )}
      </Section>

      <Section label="Note (optional)">
        <TextInput
          style={[styles.textInput, styles.multiline]}
          value={description}
          onChangeText={setDescription}
          placeholder="Anything to remember about this"
          placeholderTextColor={colors.textTertiary}
          multiline
        />
      </Section>

      <Pressable style={styles.saveBtn} onPress={onSave}>
        <Text style={styles.saveText}>Save</Text>
      </Pressable>
    </ScrollView>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel}>{label}</Text>
      {children}
    </View>
  );
}

function SegmentBtn({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.segmentBtn, active && styles.segmentBtnActive]}>
      <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{label}</Text>
    </Pressable>
  );
}

function ChipStrip({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  section: { marginBottom: spacing.lg },
  sectionLabel: { ...typography.caption, marginBottom: spacing.sm, textTransform: 'uppercase' },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', backgroundColor: colors.card, borderRadius: radius.md, borderWidth: 1, borderColor: colors.cardBorder, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  rupee: { fontSize: 28, color: colors.textSecondary, marginRight: spacing.sm },
  amountInput: { flex: 1, fontSize: 32, fontWeight: '700', color: colors.text, padding: 0 },
  segment: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: radius.md, borderWidth: 1, borderColor: colors.cardBorder, padding: 4, gap: 4 },
  segmentBtn: { flex: 1, paddingVertical: spacing.md, borderRadius: radius.sm, alignItems: 'center' },
  segmentBtnActive: { backgroundColor: colors.accent },
  segmentText: { fontSize: 15, color: colors.textSecondary, fontWeight: '500' },
  segmentTextActive: { color: '#ffffff' },
  chipRow: { gap: spacing.sm, paddingVertical: 2 },
  chip: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: 999, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card },
  chipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { ...typography.caption, color: colors.text, textTransform: 'none' },
  chipTextActive: { color: '#ffffff' },
  textInput: { backgroundColor: colors.card, borderRadius: radius.md, borderWidth: 1, borderColor: colors.cardBorder, paddingHorizontal: spacing.md, paddingVertical: spacing.md, fontSize: 15, color: colors.text },
  multiline: { minHeight: 80, textAlignVertical: 'top' },
  dateBtn: { backgroundColor: colors.card, borderRadius: radius.md, borderWidth: 1, borderColor: colors.cardBorder, paddingHorizontal: spacing.md, paddingVertical: spacing.md },
  dateText: { fontSize: 15, color: colors.text },
  saveBtn: { backgroundColor: colors.accent, padding: spacing.lg, borderRadius: radius.md, alignItems: 'center', marginTop: spacing.md },
  saveText: { color: '#ffffff', fontSize: 16, fontWeight: '600' },
});
