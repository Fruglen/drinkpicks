import * as SQLite from 'expo-sqlite';
import type { Db, Param } from './db';

export async function openExpoDb(name = 'drinkpicks.db'): Promise<Db> {
  const db = await SQLite.openDatabaseAsync(name);
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  return {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params: Param[] = []) => {
      await db.runAsync(sql, params);
    },
    all: <T,>(sql: string, params: Param[] = []) => db.getAllAsync<T>(sql, params),
    first: async <T,>(sql: string, params: Param[] = []) => (await db.getFirstAsync<T>(sql, params)) ?? null,
    tx: (fn) => db.withTransactionAsync(fn),
  };
}
