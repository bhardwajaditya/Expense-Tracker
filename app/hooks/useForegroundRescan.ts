import { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { readInbox } from '../../src/sms/inbox';
import { backfill } from '../../src/sms/backfill';
import { getDb } from '../../src/db';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * On every transition to active state, scan the last 7 days of SMS and
 * run backfill. Dedupe ensures this is idempotent. Calls onDone when finished
 * so the caller can refresh the UI.
 */
export function useForegroundRescan(onDone: () => void) {
  const inFlight = useRef(false);

  useEffect(() => {
    let cancelled = false;

    async function rescan() {
      if (inFlight.current) return;
      inFlight.current = true;
      try {
        const since = Date.now() - SEVEN_DAYS_MS;
        const sms = await readInbox({ minDateMs: since });
        backfill(getDb(), sms);
        if (!cancelled) onDone();
      } finally {
        inFlight.current = false;
      }
    }

    rescan();  // initial

    const sub = AppState.addEventListener('change', (s: AppStateStatus) => {
      if (s === 'active') rescan();
    });
    return () => { cancelled = true; sub.remove(); };
  }, [onDone]);
}
