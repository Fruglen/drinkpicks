// The party menu card: the drink list grouped for guests, to print or show on a screen.
// Names only. No prices, no amounts.

export type MenuSection = { title: string; names: string[] };

const GROUPS: { title: string; kinds: string[] }[] = [
  { title: 'Cocktails', kinds: ['Cocktail'] },
  { title: 'Spirits', kinds: ['Cognac', 'Whiskey', 'Tequila', 'Mezcal', 'Vodka', 'Gin', 'Rum', 'Liqueur', 'Vermouth'] },
  { title: 'Wine and bubbly', kinds: ['Wine', 'Champagne', 'Sparkling'] },
  { title: 'Beer, seltzer and cider', kinds: ['Beer', 'Seltzer', 'Cider'] },
  { title: 'Zero-proof', kinds: ['Non-alcoholic'] },
];
/** Supplies, not drinks: left off the menu. */
const SKIP = new Set(['Mixer', 'Garnish']);

export function menuSections(items: { name: string; category: string | null }[]): MenuSection[] {
  const seen = new Set<string>();
  const by = new Map<string, string[]>();
  for (const it of items) {
    const name = it.name.trim();
    const key = name.toLowerCase();
    if (!name || seen.has(key) || SKIP.has(it.category ?? '')) continue;
    seen.add(key);
    const group = GROUPS.find((g) => g.kinds.includes(it.category ?? ''))?.title ?? (/mocktail|zero|non-alc|n\/a\b/i.test(name) ? 'Zero-proof' : 'More drinks');
    by.set(group, [...(by.get(group) ?? []), name]);
  }
  const order = [...GROUPS.map((g) => g.title).slice(0, 4), 'More drinks', 'Zero-proof'];
  return order.filter((t) => by.has(t)).map((t) => ({ title: t, names: by.get(t)! }));
}
