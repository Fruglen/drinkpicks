import Database from 'better-sqlite3';
import type { Db, Param } from '@/data/db';
import { migrate } from '@/data/migrations';

/** In-memory SQLite for tests. Same SQL as the app, real engine. */
export async function memoryDb(): Promise<Db> {
  const raw = new Database(':memory:');
  const db: Db = {
    exec: async (sql) => {
      raw.exec(sql);
    },
    run: async (sql, params: Param[] = []) => {
      raw.prepare(sql).run(...params);
    },
    all: async <T,>(sql: string, params: Param[] = []) => raw.prepare(sql).all(...params) as T[],
    first: async <T,>(sql: string, params: Param[] = []) => (raw.prepare(sql).get(...params) as T | undefined) ?? null,
    tx: async (fn) => {
      raw.exec('BEGIN');
      try {
        await fn();
        raw.exec('COMMIT');
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
  };
  await migrate(db);
  return db;
}
