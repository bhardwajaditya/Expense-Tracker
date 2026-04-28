import { Modal, View, Text, Pressable, FlatList, StyleSheet, Switch } from 'react-native';
import { useState, useEffect } from 'react';
import { listCategories, type Category } from '../../src/db/categories';
import { getDb } from '../../src/db';

export interface CategoryPickerProps {
  visible: boolean;
  onCancel: () => void;
  onPick: (categoryId: number, bulkPast: boolean) => void;
  initialBulk?: boolean;
}

export default function CategoryPicker({ visible, onCancel, onPick, initialBulk = true }: CategoryPickerProps) {
  const [cats, setCats] = useState<Category[]>([]);
  const [bulk, setBulk] = useState(initialBulk);

  useEffect(() => {
    if (visible) setCats(listCategories(getDb()));
  }, [visible]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onCancel}>
      <View style={styles.container}>
        <Text style={styles.title}>Pick a category</Text>
        <View style={styles.bulkRow}>
          <Text>Apply to all past transactions from this merchant</Text>
          <Switch value={bulk} onValueChange={setBulk} />
        </View>
        <FlatList
          data={cats}
          keyExtractor={c => String(c.id)}
          renderItem={({ item }) => (
            <Pressable onPress={() => onPick(item.id, bulk)} style={styles.row}>
              <Text style={styles.rowText}>{item.name}</Text>
            </Pressable>
          )}
        />
        <Pressable onPress={onCancel} style={styles.cancel}>
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  title: { fontSize: 22, fontWeight: '700', marginBottom: 12 },
  bulkRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  row: { padding: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#eee' },
  rowText: { fontSize: 16 },
  cancel: { padding: 16, alignItems: 'center' },
  cancelText: { color: '#888', fontSize: 16 },
});
