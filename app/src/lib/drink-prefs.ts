// What guests like to drink, picked when they answer an invite. Only the host sees it.
// It helps the host plan the drink list; nothing is sold or ordered. Same ids as the server check.

export const DRINK_PREFS = [
  { id: 'beer', label: 'Beer' },
  { id: 'wine', label: 'Wine' },
  { id: 'bubbly', label: 'Bubbly' },
  { id: 'cocktails', label: 'Cocktails' },
  { id: 'whiskey', label: 'Whiskey' },
  { id: 'tequila', label: 'Tequila' },
  { id: 'vodka', label: 'Vodka' },
  { id: 'rum', label: 'Rum' },
  { id: 'gin', label: 'Gin' },
  { id: 'seltzer', label: 'Seltzer' },
  { id: 'na', label: 'Non-alcoholic' },
] as const;

export type DrinkPref = (typeof DRINK_PREFS)[number]['id'];

const IDS = new Set<string>(DRINK_PREFS.map((d) => d.id));

/** Known ids only, each once, in the list's order. */
export function cleanPrefs(list: readonly unknown[] | null | undefined): DrinkPref[] {
  if (!list) return [];
  return DRINK_PREFS.map((d) => d.id).filter((id) => list.includes(id) && IDS.has(id));
}

export const prefLabel = (id: DrinkPref) => DRINK_PREFS.find((d) => d.id === id)?.label ?? id;

/**
 * What the people coming like, most picked first. Counts Going and Maybe guests only,
 * and each guest once (plus-ones are not asked).
 */
export function prefSummary(rsvps: { answer: string; approval?: string; drinks?: readonly string[] | null }[]): { id: DrinkPref; label: string; count: number }[] {
  const counts = new Map<DrinkPref, number>();
  for (const r of rsvps) {
    if (r.answer !== 'going' && r.answer !== 'maybe') continue;
    if (r.approval && r.approval !== 'approved') continue;
    for (const id of cleanPrefs(r.drinks)) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return DRINK_PREFS.filter((d) => counts.has(d.id))
    .map((d) => ({ id: d.id, label: d.label, count: counts.get(d.id)! }))
    .sort((a, b) => b.count - a.count);
}
