// What the home screen widget, the party-day countdown and the iMessage app get from the app.
// They can't open the encrypted bar database, so the app hands them only these few facts:
// names of low bottles, party titles and times, and drink lists. Never prices, notes, places or guests.
import type { BarItem, Party, PartyItem } from '@/data/types';
import { isLow } from './levels';

export const SHOW_BEFORE_MS = 6 * 3_600_000;
export const OVER_AFTER_MS = 3 * 3_600_000;
const MAX_PARTIES = 5;
const MAX_ITEMS = 30;

export type SharedState = {
  ok: boolean;
  me: string;
  bottles: number;
  lowCount: number;
  low: string[];
  parties: { id: string; title: string; at: number; mine: boolean; items: { id: string; name: string; qty: number; unit: string | null; covered: boolean; by: string | null }[] }[];
};

/** Parties that are not over, soonest first. */
export function upcoming(parties: Party[], now: number): Party[] {
  return parties
    .filter((p) => !p.isSample && Date.parse(p.dateTime) + OVER_AFTER_MS > now)
    .sort((a, b) => Date.parse(a.dateTime) - Date.parse(b.dateTime));
}

/** With App Lock on, names stay inside the app: the widget shows only how many bottles are low. */
export function buildShared(o: { me: string; bar: BarItem[]; parties: Party[]; items: Record<string, PartyItem[]>; locked: boolean; now: number }): SharedState {
  const low = o.bar.filter((b) => isLow(b.level)).sort((a, b) => a.level - b.level);
  return {
    ok: true,
    me: o.me,
    bottles: o.bar.length,
    lowCount: low.length,
    low: o.locked ? [] : low.slice(0, 4).map((b) => b.name),
    parties: upcoming(o.parties, o.now).slice(0, MAX_PARTIES).map((p) => ({
      id: p.id,
      title: o.locked ? 'Your party' : p.title,
      at: Date.parse(p.dateTime),
      mine: p.isMine,
      items: o.locked ? [] : (o.items[p.id] ?? []).slice(0, MAX_ITEMS).map((it) => ({
        id: it.id, name: it.name, qty: it.qty, unit: it.unit, covered: it.source !== 'needed', by: it.source === 'claimed' ? it.claimedBy : null,
      })),
    })),
  };
}

/** The countdown for the next party, from six hours before it starts. Null when there is none. */
export function countdownFor(shared: SharedState, now: number) {
  const p = shared.parties[0];
  if (!p) return null;
  return { partyId: p.id, title: p.title, startsAt: p.at, showAt: Math.max(now, p.at - SHOW_BEFORE_MS), covered: p.items.filter((i) => i.covered).length, total: p.items.length };
}

export type ChatAnswer = { id: string; by: string; at: number };

export function parseAnswers(text: string): ChatAnswer[] {
  try {
    const list: unknown = JSON.parse(text);
    if (!Array.isArray(list)) return [];
    return list.filter((a): a is ChatAnswer => !!a && typeof a.id === 'string' && typeof a.by === 'string' && typeof a.at === 'number');
  } catch {
    return [];
  }
}

/**
 * Which party drinks change because of answers in the group chat. Each answer counts once (`seen`),
 * so a claim the host later clears in the app does not come back. Drinks from the host's own bar
 * and gifts are never touched.
 */
export function chatChanges(items: PartyItem[], answers: ChatAnswer[], seen: Record<string, number>): { changes: { id: string; by: string | null }[]; seen: Record<string, number> } {
  const next = { ...seen };
  const changes: { id: string; by: string | null }[] = [];
  for (const a of answers) {
    const it = items.find((x) => x.id === a.id);
    if (!it || a.at <= (next[a.id] ?? 0)) continue;
    next[a.id] = a.at;
    const by = a.by.trim().slice(0, 24) || null;
    if (by && it.source === 'needed') changes.push({ id: it.id, by });
    else if (by && it.source === 'claimed' && it.claimedBy !== by) changes.push({ id: it.id, by });
    else if (!by && it.source === 'claimed') changes.push({ id: it.id, by: null });
  }
  return { changes, seen: next };
}
