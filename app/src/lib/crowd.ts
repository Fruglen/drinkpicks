// Optional "Who's the crowd?" for a party. It describes the party as a whole, as the host
// chooses to, and only shapes drink suggestions. It is never asked about, guessed for, or stored
// on any one person, and it is never required. The host can edit or remove every suggestion.
//
// The picks below are starting points from general US drinks-market reporting on what parties
// like these often stock (brand trackers and retailer sales trends). Drinks the guests actually
// have or like always come first. A future prediction model can replace these lists
// (see lib/predict.ts).

export const CROWDS = [
  { id: 'african', label: 'African' },
  { id: 'black_american', label: 'Black American' },
  { id: 'hispanic', label: 'Hispanic / Latino' },
  { id: 'caribbean', label: 'Caribbean' },
  { id: 'mixed', label: 'Mixed' },
  { id: 'other', label: 'Other' },
] as const;

export type Crowd = (typeof CROWDS)[number]['id'];

export const isCrowd = (v: unknown): v is Crowd => CROWDS.some((c) => c.id === v);
export const crowdLabel = (c: Crowd | null | undefined) => CROWDS.find((x) => x.id === c)?.label ?? null;

export const CROWD_NOTE = 'Describes the party as a whole, never any one guest. Used only to suggest drinks you can change.';

export const CROWD_PICKS: Record<Crowd, string[]> = {
  african: ['Guinness', 'Stella Artois', 'Heineken', 'Hennessy VS', 'Rémy Martin 1738', "D'ussé VSOP", 'Don Julio Reposado', 'Moët Impérial'],
  black_american: ['Hennessy VS', 'Crown Royal', 'Cîroc', "D'ussé VSOP", 'Casamigos Blanco', 'Patrón Silver', 'Moscato', 'Corona Extra'],
  hispanic: ['Modelo Especial', 'Corona Extra', 'Michelob Ultra', 'Don Julio Blanco', "Buchanan's 12", 'Patrón Silver', 'Hennessy VS', 'Casamigos Reposado'],
  caribbean: ['Red Stripe', 'Guinness Foreign Extra', 'Heineken', 'Appleton Estate', 'Wray & Nephew Overproof', 'Hennessy VS', 'Bacardi Superior', 'Moët Impérial'],
  mixed: ["Tito's Vodka", 'Casamigos Blanco', 'Jameson', 'Crown Royal', 'Hennessy VS', 'Modelo Especial', 'Michelob Ultra', 'Prosecco'],
  other: [],
};

/** Split what the host typed ("Guinness, Hennessy; Don Julio") into clean names. */
export function parseLikes(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/[,;\n]+/)) {
    const name = raw.trim().replace(/\s+/g, ' ');
    if (name.length < 2 || name.length > 60) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out.slice(0, 12);
}
