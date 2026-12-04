import { useEffect, useState } from 'react';
import type { Db } from '@/data/db';
import { useStore } from './store';

/** Read from the DB and re-run after every write (store.version). */
export function useQuery<T>(fn: (db: Db) => Promise<T>, deps: unknown[] = []): T | undefined {
  const db = useStore((s) => s.db);
  const version = useStore((s) => s.version);
  const [data, setData] = useState<T>();
  useEffect(() => {
    if (!db) return;
    let alive = true;
    fn(db).then((d) => {
      if (alive) setData(d);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, version, ...deps]);
  return data;
}
