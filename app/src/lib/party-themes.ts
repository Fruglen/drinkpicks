// Party themes: a ready drink list to start from. Every theme has a drink without alcohol on it.
// Picking one adds its drinks to the list; bottles already on the host's shelf count as "From your bar".
import type { BarItem } from '@/data/types';

export type ThemeDrink = { name: string; category: string };
export type PartyTheme = { id: string; name: string; line: string; drinks: ThemeDrink[] };

export const PARTY_THEMES: PartyTheme[] = [
  {
    id: 'taco', name: 'Taco night', line: 'Margaritas and cold beer',
    drinks: [{ name: 'Blanco tequila', category: 'Tequila' }, { name: 'Triple sec', category: 'Liqueur' }, { name: 'Mexican lager', category: 'Beer' }, { name: 'Limes', category: 'Other' }, { name: 'Agua fresca', category: 'Non-alcoholic' }],
  },
  {
    id: 'whiskey', name: 'Whiskey tasting', line: 'Four styles side by side',
    drinks: [{ name: 'Bourbon', category: 'Whiskey' }, { name: 'Rye whiskey', category: 'Whiskey' }, { name: 'Scotch', category: 'Whiskey' }, { name: 'Irish whiskey', category: 'Whiskey' }, { name: 'Sparkling water', category: 'Non-alcoholic' }],
  },
  {
    id: 'wine', name: 'Wine and cheese', line: 'Red, white and rosé',
    drinks: [{ name: 'Red wine', category: 'Wine' }, { name: 'White wine', category: 'Wine' }, { name: 'Rosé', category: 'Wine' }, { name: 'Sparkling water', category: 'Non-alcoholic' }],
  },
  {
    id: 'tiki', name: 'Tiki night', line: 'Rum drinks and fruit',
    drinks: [{ name: 'White rum', category: 'Rum' }, { name: 'Dark rum', category: 'Rum' }, { name: 'Pineapple juice', category: 'Non-alcoholic' }, { name: 'Orgeat syrup', category: 'Other' }, { name: 'Limes', category: 'Other' }],
  },
  {
    id: 'game', name: 'Game day', line: 'Beer, seltzer and a bourbon',
    drinks: [{ name: 'Light beer', category: 'Beer' }, { name: 'IPA', category: 'Beer' }, { name: 'Hard seltzer', category: 'Seltzer' }, { name: 'Bourbon', category: 'Whiskey' }, { name: 'Soda', category: 'Non-alcoholic' }],
  },
  {
    id: 'brunch', name: 'Bubbly brunch', line: 'Mimosas and spritzes',
    drinks: [{ name: 'Prosecco', category: 'Sparkling' }, { name: 'Aperol', category: 'Liqueur' }, { name: 'Orange juice', category: 'Non-alcoholic' }, { name: 'Soda water', category: 'Non-alcoholic' }],
  },
  {
    id: 'holiday', name: 'Holiday party', line: 'Cozy drinks for the season',
    drinks: [{ name: 'Bourbon', category: 'Whiskey' }, { name: 'Red wine', category: 'Wine' }, { name: 'Champagne', category: 'Champagne' }, { name: 'Eggnog', category: 'Non-alcoholic' }, { name: 'Sparkling cider', category: 'Non-alcoholic' }],
  },
];

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * The drinks a theme adds, skipping ones already on the list. A shelf bottle of the same kind
 * stands in for a general drink ("Bourbon" uses your Buffalo Trace) so the host sees what they have.
 */
export function themeItems(theme: PartyTheme, bar: BarItem[], onList: string[]): { name: string; category: string; source: 'from_bar' | 'needed'; barItemId: string | null; imageKey: string | null }[] {
  const listed = new Set(onList.map(key));
  const used = new Set<string>();
  const out: ReturnType<typeof themeItems> = [];
  for (const d of theme.drinks) {
    const word = key(d.name).split(' ').filter((w) => w.length > 3)[0] ?? key(d.name);
    const own = bar.find(
      (b) => !used.has(b.id) && b.level > 0.1 && (key(b.name) === key(d.name) || (d.category !== 'Other' && d.category !== 'Non-alcoholic' && b.category === d.category && key(b.name).includes(word))),
    );
    const name = own?.name ?? d.name;
    if (listed.has(key(name)) || listed.has(key(d.name))) continue;
    if (own) used.add(own.id);
    listed.add(key(name));
    out.push({ name, category: own?.category ?? d.category, source: own ? 'from_bar' : 'needed', barItemId: own?.id ?? null, imageKey: own?.imageUri ?? null });
  }
  return out;
}
