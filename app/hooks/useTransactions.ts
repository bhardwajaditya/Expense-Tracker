import { useCallback, useEffect, useState } from 'react';
import { listTransactions } from '../../src/db/transactions';
import { getDb } from '../../src/db';
import type { Transaction } from '../../src/db/transactions';

export function useTransactions() {
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const reload = useCallback(() => {
    setTxns(listTransactions(getDb(), { limit: 500 }));
  }, []);

  useEffect(() => { reload(); }, [reload]);

  return { txns, refreshing, setRefreshing, reload };
}
