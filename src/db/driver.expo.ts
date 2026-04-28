// STUB — replaced by the real expo-sqlite implementation in Task 6.
// This file exists only so TypeScript can resolve the re-export in driver.ts
// until the device driver is implemented.
import type { DbDriver } from './driver';

export function openDevice(_path?: string): DbDriver {
  throw new Error('expo-sqlite driver not yet implemented (Task 6)');
}
