// Shelves: where bottles live at home. A few common ones plus whatever the person typed.

export const COMMON_SHELVES = ['Bar cart', 'Kitchen', 'Cabinet', 'Fridge', 'Freezer', 'Basement', 'Garage fridge'] as const;

/** Shelves to offer: the ones in use first (most bottles first), then the common ones. */
export function shelfOptions(bar: { location: string | null }[]): string[] {
  const counts = new Map<string, number>();
  for (const b of bar) {
    const l = b.location?.trim();
    if (l) counts.set(l, (counts.get(l) ?? 0) + 1);
  }
  const used = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([l]) => l);
  return [...used, ...COMMON_SHELVES.filter((c) => !counts.has(c))];
}

/** Shelves that have bottles, for the filter on My Bar. Empty when no bottle has one. */
export function shelvesInUse(bar: { location: string | null }[]): string[] {
  return shelfOptions(bar).filter((l) => bar.some((b) => b.location?.trim() === l));
}

/** A typed shelf name, tidied: "  bar   cart " becomes "Bar cart". Null when empty. */
export function cleanShelf(s: string): string | null {
  const t = s.replace(/\s+/g, ' ').trim().slice(0, 30);
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : null;
}
