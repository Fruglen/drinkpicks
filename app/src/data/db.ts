// Small async DB interface. The app uses expo-sqlite (expo-db.ts); tests use better-sqlite3.
export type Param = string | number | null;

export interface Db {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: Param[]): Promise<void>;
  all<T>(sql: string, params?: Param[]): Promise<T[]>;
  first<T>(sql: string, params?: Param[]): Promise<T | null>;
  tx(fn: () => Promise<void>): Promise<void>;
}
