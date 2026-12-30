import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import * as repo from '@/data/repos';
import type { Db } from '@/data/db';
import type { PartyItem } from '@/data/types';
import { isLockOn } from '@/lib/app-lock';
import { buildShared, chatChanges, countdownFor, parseAnswers, upcoming } from '@/lib/native-extras';
import { useStore } from '@/state/store';
import Extras from '../../../modules/drinkpicks-extras';

const SEEN = 'chat_answers_seen';

/** Bring "I'll bring it" answers from the group chat into the host's parties. True when something changed. */
async function takeChatAnswers(db: Db): Promise<boolean> {
  const inbox = Extras?.chatClaims() ?? {};
  let changed = false;
  let seen: Record<string, number> = JSON.parse((await repo.kvGet(db, SEEN)) ?? '{}');
  for (const [partyId, text] of Object.entries(inbox)) {
    const party = await repo.getParty(db, partyId);
    if (!party?.isMine) continue;
    const r = chatChanges(await repo.listItems(db, partyId), parseAnswers(text), seen);
    for (const c of r.changes) await repo.setItemSource(db, c.id, c.by ? 'claimed' : 'needed', c.by);
    if (JSON.stringify(r.seen) !== JSON.stringify(seen)) await repo.kvSet(db, SEEN, JSON.stringify(r.seen));
    seen = r.seen;
    changed ||= r.changes.length > 0;
  }
  return changed;
}

async function share(db: Db) {
  const { profile, bar, parties } = useStore.getState();
  const now = Date.now();
  const items: Record<string, PartyItem[]> = {};
  for (const p of upcoming(parties, now).slice(0, 5)) items[p.id] = await repo.listItems(db, p.id);
  const shared = buildShared({ me: profile?.name ?? '', bar, parties, items, locked: await isLockOn(db), now });
  Extras?.setShared(JSON.stringify(shared));
  await Extras?.setCountdown(countdownFor(shared, now));
}

/** Keeps the widget, the party-day countdown and the iMessage app up to date. */
export function useNativeExtras(ready: boolean, allowed: boolean) {
  const db = useStore((s) => s.db);
  const version = useStore((s) => s.version);
  const [opened, setOpened] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      // Going to the background too: App Lock may have been switched since the last write.
      if (s === 'active' || s === 'background') setOpened((n) => n + 1);
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!Extras || !ready || !db) return;
    if (!allowed) {
      // Under the age gate, or after Delete all my data: nothing may stay outside the app.
      Extras.setShared(null);
      Extras.setCountdown(null).catch(() => {});
      return;
    }
    const t = setTimeout(async () => {
      try {
        if (await takeChatAnswers(db)) await useStore.getState().refresh();
        else await share(db);
      } catch {
        // The widget keeps its last facts; the next change tries again.
      }
    }, 400);
    return () => clearTimeout(t);
  }, [ready, allowed, db, version, opened]);
}
