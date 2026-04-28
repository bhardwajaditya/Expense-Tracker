export type SqlParam = string | number | null;

export interface DbDriver {
  exec(sql: string): void;
  run(sql: string, params?: SqlParam[]): { lastInsertRowId: number; changes: number };
  all<T = unknown>(sql: string, params?: SqlParam[]): T[];
  get<T = unknown>(sql: string, params?: SqlParam[]): T | undefined;
  close(): void;
}

// Default export is the *device* driver (expo-sqlite). Implemented in Task 6.
// In tests, jest moduleNameMapper substitutes driver.node.ts.
export { openDevice as openDriver } from './driver.expo';
