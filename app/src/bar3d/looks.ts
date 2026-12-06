// How the best-selling bottles look on the 3D shelf: bottle shape, glass, liquid, closure and
// label colours, and a price tier (3 top shelf, 2 middle, 1 well) used only to order the shelves.
// No prices are stored or shown. Matched by words in the bottle name (lower case, no accents).
// Sources for the list: public US sales rankings of spirits and wine brands (case volume).
export type Shape = 'vodka' | 'square' | 'tequila' | 'cognac' | 'wine' | 'bubbly' | 'beer' | 'tall' | 'flask' | 'squat' | 'liqueur' | 'can';
export type Look = {
  match: string[]; // every word must be in the name
  shape: Shape;
  glass: number; // glass colour
  liquid?: number; // liquid colour (clear glass only)
  opaque?: boolean; // dark or painted glass: show a percentage, not the liquid
  frosted?: boolean;
  cap: number;
  label: [bg: string, ink: string, accent: string];
  tier: 1 | 2 | 3;
};

const CLEAR = 0xeef4f2, AMBER = 0x7a3a12, WHITE = 0xf3f0e6, GOLD = 0xc9a24a;
export const LOOKS: Look[] = [
  // Vodka
  { match: ['tito'], shape: 'vodka', glass: CLEAR, liquid: WHITE, cap: 0x2b2b2b, label: ['#e9dcc4', '#1f1f1f', '#a0632f'], tier: 2 },
  { match: ['grey', 'goose'], shape: 'tall', glass: 0xf1f4f6, liquid: WHITE, frosted: true, cap: 0x9aa6b2, label: ['#ffffff', '#1d3557', '#9aa6b2'], tier: 3 },
  { match: ['ketel', 'one'], shape: 'vodka', glass: CLEAR, liquid: WHITE, cap: 0x1b2a4a, label: ['#f4f1ea', '#1b2a4a', '#b08d57'], tier: 2 },
  { match: ['absolut'], shape: 'squat', glass: CLEAR, liquid: WHITE, cap: 0x1d3b8f, label: ['#00000000', '#1d3b8f', '#1d3b8f'], tier: 2 },
  { match: ['smirnoff'], shape: 'vodka', glass: CLEAR, liquid: WHITE, cap: 0xb3121b, label: ['#ffffff', '#b3121b', '#c9a24a'], tier: 1 },
  { match: ['belvedere'], shape: 'tall', glass: CLEAR, liquid: WHITE, frosted: true, cap: 0xe8e3d8, label: ['#00000000', '#2a2a2a', '#c9a24a'], tier: 3 },
  { match: ['new', 'amsterdam'], shape: 'vodka', glass: CLEAR, liquid: WHITE, cap: 0x1a1a1a, label: ['#ffffff', '#1a1a1a', '#c3a46b'], tier: 1 },
  { match: ['deep', 'eddy'], shape: 'vodka', glass: CLEAR, liquid: WHITE, cap: 0x1a1a1a, label: ['#f6f1e8', '#1a1a1a', '#3a7d44'], tier: 1 },
  // Tequila and mezcal
  { match: ['don', 'julio', '1942'], shape: 'tall', glass: CLEAR, liquid: 0xc98a2b, cap: 0x6b4a2b, label: ['#00000000', '#3a2a1a', '#c9a24a'], tier: 3 },
  { match: ['don', 'julio'], shape: 'tequila', glass: CLEAR, liquid: WHITE, cap: 0x5b3a22, label: ['#f4efe6', '#1d1d1d', '#8a6a3a'], tier: 3 },
  { match: ['casamigos'], shape: 'square', glass: CLEAR, liquid: WHITE, cap: 0x1a1a1a, label: ['#00000000', '#1a1a1a', '#1a1a1a'], tier: 3 },
  { match: ['patron'], shape: 'squat', glass: CLEAR, liquid: WHITE, cap: 0xd9c9a0, label: ['#e6ddc6', '#2e4b2e', '#2e4b2e'], tier: 3 },
  { match: ['clase', 'azul'], shape: 'squat', glass: 0xf4f4f2, opaque: true, cap: 0x1f3c88, label: ['#f4f4f2', '#1f3c88', '#c9a24a'], tier: 3 },
  { match: ['jose', 'cuervo'], shape: 'vodka', glass: CLEAR, liquid: 0xe0b04a, cap: 0x1a1a1a, label: ['#f2e3c0', '#1a1a1a', '#b3121b'], tier: 1 },
  { match: ['1800'], shape: 'square', glass: CLEAR, liquid: WHITE, cap: 0x2b2b2b, label: ['#00000000', '#2b2b2b', '#c9a24a'], tier: 2 },
  { match: ['espolon'], shape: 'tequila', glass: CLEAR, liquid: WHITE, cap: 0x1a1a1a, label: ['#f7f3ea', '#c8102e', '#1a1a1a'], tier: 2 },
  { match: ['hornitos'], shape: 'tequila', glass: CLEAR, liquid: WHITE, cap: 0x1a1a1a, label: ['#f0e8d8', '#1a1a1a', '#b3121b'], tier: 2 },
  { match: ['teremana'], shape: 'square', glass: CLEAR, liquid: WHITE, cap: 0x2b1d14, label: ['#00000000', '#2b1d14', '#c9a24a'], tier: 2 },
  { match: ['lunazul'], shape: 'vodka', glass: CLEAR, liquid: WHITE, cap: 0x1a2f6b, label: ['#ffffff', '#1a2f6b', '#1a2f6b'], tier: 1 },
  // Whiskey
  { match: ['jack', 'daniel'], shape: 'square', glass: 0xf2efe8, liquid: AMBER, cap: 0x111111, label: ['#111111', '#f2f2f2', '#d8d8d8'], tier: 2 },
  { match: ['crown', 'royal'], shape: 'squat', glass: CLEAR, liquid: 0x9a4a14, cap: 0xc9a24a, label: ['#4b2a6b', '#e9d9b0', '#c9a24a'], tier: 2 },
  { match: ['jameson'], shape: 'vodka', glass: 0x2f5a2a, opaque: true, cap: 0x1a1a1a, label: ['#f1ead6', '#1a3a1a', '#b38b3a'], tier: 2 },
  { match: ['jim', 'beam'], shape: 'square', glass: CLEAR, liquid: AMBER, cap: 0x1a1a1a, label: ['#ffffff', '#1a1a1a', '#b3121b'], tier: 1 },
  { match: ['maker', 'mark'], shape: 'square', glass: CLEAR, liquid: 0x8a3a10, cap: 0xb3121b, label: ['#f3ead6', '#1a1a1a', '#b3121b'], tier: 2 },
  { match: ['bulleit'], shape: 'flask', glass: CLEAR, liquid: 0x9a4a14, cap: 0x1a1a1a, label: ['#e6d3a8', '#1a1a1a', '#b3121b'], tier: 2 },
  { match: ['woodford'], shape: 'flask', glass: CLEAR, liquid: 0x8a3a10, cap: 0x3a2a1a, label: ['#e9dcc0', '#3a2a1a', '#7a5a2a'], tier: 3 },
  { match: ['johnnie', 'walker', 'blue'], shape: 'square', glass: 0x1f3c88, opaque: true, cap: 0xc9a24a, label: ['#1f3c88', '#f2e6c8', '#c9a24a'], tier: 3 },
  { match: ['johnnie', 'walker'], shape: 'square', glass: CLEAR, liquid: 0x9a4a14, cap: 0x1a1a1a, label: ['#111111', '#f2e6c8', '#c9a24a'], tier: 2 },
  { match: ['buchanan'], shape: 'squat', glass: 0x1a1a1a, opaque: true, cap: 0xc9a24a, label: ['#1a1a1a', '#e9d9b0', '#c9a24a'], tier: 3 },
  { match: ['fireball'], shape: 'vodka', glass: CLEAR, liquid: 0xb3501a, cap: 0xc9301a, label: ['#f3d27a', '#b3121b', '#1a1a1a'], tier: 1 },
  { match: ['macallan'], shape: 'vodka', glass: CLEAR, liquid: 0xa8551a, cap: 0x2b1d14, label: ['#f4efe6', '#2b1d14', '#c9a24a'], tier: 3 },
  // Rum, cognac, gin
  { match: ['bacardi'], shape: 'square', glass: CLEAR, liquid: WHITE, cap: 0x1a1a1a, label: ['#ffffff', '#1a1a1a', '#b3121b'], tier: 1 },
  { match: ['captain', 'morgan'], shape: 'vodka', glass: CLEAR, liquid: 0xa8551a, cap: 0x1a1a1a, label: ['#f4e9cf', '#b3121b', '#1a1a1a'], tier: 1 },
  { match: ['malibu'], shape: 'liqueur', glass: 0xf5f5f5, opaque: true, cap: 0x1a1a1a, label: ['#f5f5f5', '#1a1a1a', '#e3a32a'], tier: 1 },
  { match: ['hennessy'], shape: 'cognac', glass: 0x2a1a10, opaque: true, cap: 0x1c1410, label: ['#1c1a18', '#e9d9b0', '#c9a45a'], tier: 3 },
  { match: ['remy', 'martin'], shape: 'cognac', glass: CLEAR, liquid: 0x8a3c10, cap: 0x1a1a1a, label: ['#1a1a1a', '#e9d9b0', '#c9a24a'], tier: 3 },
  { match: ['dusse'], shape: 'flask', glass: 0x1a1a1a, opaque: true, cap: 0xc9a24a, label: ['#1a1a1a', '#c9a24a', '#c9a24a'], tier: 3 },
  { match: ['hendrick'], shape: 'squat', glass: 0x2a2018, opaque: true, cap: 0x1a1a1a, label: ['#f1ead6', '#1a1a1a', '#1a1a1a'], tier: 3 },
  { match: ['tanqueray'], shape: 'squat', glass: 0x1e4a2a, opaque: true, cap: 0xb3121b, label: ['#f1ead6', '#b3121b', '#c9a24a'], tier: 2 },
  { match: ['bombay', 'sapphire'], shape: 'square', glass: 0x3a6fb0, opaque: true, cap: 0xc9c9c9, label: ['#cfe0f0', '#1a2f6b', '#c9a24a'], tier: 2 },
  // Liqueurs and aperitifs
  { match: ['baileys'], shape: 'liqueur', glass: 0x2a1a10, opaque: true, cap: 0x1a1a1a, label: ['#1a1a1a', '#e9d9b0', '#c9a24a'], tier: 2 },
  { match: ['kahlua'], shape: 'liqueur', glass: 0x2a1a10, opaque: true, cap: 0xe3a32a, label: ['#f2c94c', '#3a2a1a', '#b3121b'], tier: 1 },
  { match: ['aperol'], shape: 'liqueur', glass: CLEAR, liquid: 0xf05a22, cap: 0xf05a22, label: ['#ffffff', '#f05a22', '#1a1a1a'], tier: 2 },
  { match: ['jagermeister'], shape: 'square', glass: 0x1e3a24, opaque: true, cap: 0xe36a1a, label: ['#f1e6c8', '#1a1a1a', '#e36a1a'], tier: 1 },
  { match: ['disaronno'], shape: 'square', glass: CLEAR, liquid: 0xb3501a, cap: 0x8a5a2a, label: ['#00000000', '#8a5a2a', '#c9a24a'], tier: 2 },
  { match: ['grand', 'marnier'], shape: 'cognac', glass: CLEAR, liquid: 0xc96a1a, cap: 0xb3121b, label: ['#b3121b', '#f2e6c8', '#c9a24a'], tier: 3 },
  { match: ['cointreau'], shape: 'square', glass: 0xd07020, opaque: true, cap: 0xb3121b, label: ['#ffffff', '#b3121b', '#1a1a1a'], tier: 2 },
  // Wine and bubbly
  { match: ['moet'], shape: 'bubbly', glass: 0x1e3a24, opaque: true, cap: GOLD, label: ['#f6f1e6', '#1b1b1b', '#b8913d'], tier: 3 },
  { match: ['veuve', 'clicquot'], shape: 'bubbly', glass: 0x1e3a24, opaque: true, cap: 0xf2a400, label: ['#f2a400', '#1a1a1a', '#1a1a1a'], tier: 3 },
  { match: ['dom', 'perignon'], shape: 'bubbly', glass: 0x1a2a1a, opaque: true, cap: 0x1a1a1a, label: ['#1a1a1a', '#c9a24a', '#c9a24a'], tier: 3 },
  { match: ['la', 'marca'], shape: 'bubbly', glass: 0x5a6a3a, opaque: true, cap: 0x9ad0e6, label: ['#9ad0e6', '#1a1a1a', '#c9a24a'], tier: 2 },
  { match: ['josh'], shape: 'wine', glass: 0x1d2a18, opaque: true, cap: 0x1a1a1a, label: ['#efe8da', '#222222', '#7a1d22'], tier: 2 },
  { match: ['kendall', 'jackson'], shape: 'wine', glass: 0x3a4a2a, opaque: true, cap: 0xc9a24a, label: ['#f4efe6', '#1a1a1a', '#c9a24a'], tier: 2 },
  { match: ['barefoot'], shape: 'wine', glass: 0x1d2a18, opaque: true, cap: 0x7a1d22, label: ['#ffffff', '#1a1a1a', '#7a1d22'], tier: 1 },
  // Beer and seltzer
  { match: ['modelo'], shape: 'beer', glass: 0x5a2c0a, liquid: 0xd9a032, cap: 0xc9a24a, label: ['#1a2f6b', '#f2e6c8', '#c9a24a'], tier: 1 },
  { match: ['corona'], shape: 'beer', glass: CLEAR, liquid: 0xf2c94c, cap: 0xc9a24a, label: ['#00000000', '#1a2f6b', '#c9a24a'], tier: 1 },
  { match: ['michelob', 'ultra'], shape: 'beer', glass: CLEAR, liquid: 0xf2d06a, cap: 0x1a2f6b, label: ['#ffffff', '#1a2f6b', '#c9c9c9'], tier: 1 },
  { match: ['shiner'], shape: 'beer', glass: 0x5a2c0a, liquid: 0x9a5a12, cap: 0xc9c9c9, label: ['#f1e6c8', '#122a4a', '#122a4a'], tier: 1 },
  { match: ['lone', 'star'], shape: 'beer', glass: 0x5a2c0a, liquid: 0xd9a032, cap: 0xb3121b, label: ['#ffffff', '#b3121b', '#1a2f6b'], tier: 1 },
  { match: ['white', 'claw'], shape: 'can', glass: 0xf2f2f2, opaque: true, cap: 0xc9c9c9, label: ['#f2f2f2', '#1a1a1a', '#6ad0c8'], tier: 1 },
  { match: ['high', 'noon'], shape: 'can', glass: 0xf2f2f2, opaque: true, cap: 0xc9c9c9, label: ['#f2f2f2', '#1a1a1a', '#e36a1a'], tier: 1 },
];

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ');

/** The look for a bottle name, most specific match first (longest match list wins). */
export function lookFor(name: string): Look | null {
  const words = ` ${norm(name).replace(/\s+/g, ' ')} `;
  let best: Look | null = null;
  for (const l of LOOKS) if (l.match.every((w) => words.includes(` ${w}`)) && (!best || l.match.length > best.match.length)) best = l;
  return best;
}

/** Shelf tier when the brand is not in the list: by kind. 3 is the top shelf. */
const KIND_TIER: Record<string, 1 | 2 | 3> = {
  Cognac: 3, Champagne: 3, Whiskey: 2, Tequila: 2, Mezcal: 2, Vodka: 2, Gin: 2, Rum: 2, Liqueur: 2, Vermouth: 2, Sparkling: 2, Wine: 2,
};

/** A plain look for a bottle we have no brand look for, from its kind. */
export function kindLook(category: string): Look {
  const t = KIND_TIER[category] ?? 1;
  switch (category) {
    case 'Cognac': return { match: [], shape: 'cognac', glass: CLEAR, liquid: 0x8a3c10, cap: 0x1a1a1a, label: ['#1c1a18', '#e9d9b0', '#c9a45a'], tier: t };
    case 'Whiskey': return { match: [], shape: 'square', glass: CLEAR, liquid: AMBER, cap: 0x2b1d14, label: ['#efe4cc', '#2b1d14', '#9a6a2a'], tier: t };
    case 'Tequila': case 'Mezcal': return { match: [], shape: 'tequila', glass: CLEAR, liquid: category === 'Mezcal' ? 0xe8dcc0 : WHITE, cap: 0x5b3a22, label: ['#f4efe6', '#1d1d1d', '#8a6a3a'], tier: t };
    case 'Vodka': return { match: [], shape: 'vodka', glass: CLEAR, liquid: WHITE, cap: 0x2b2b2b, label: ['#f2f0ea', '#1a2f6b', '#9aa6b2'], tier: t };
    case 'Gin': return { match: [], shape: 'squat', glass: CLEAR, liquid: WHITE, cap: 0x1e4a2a, label: ['#f1ead6', '#1e4a2a', '#c9a24a'], tier: t };
    case 'Rum': return { match: [], shape: 'vodka', glass: CLEAR, liquid: 0xa8551a, cap: 0x1a1a1a, label: ['#f4e9cf', '#5a2a10', '#c9a24a'], tier: t };
    case 'Liqueur': case 'Vermouth': return { match: [], shape: 'liqueur', glass: CLEAR, liquid: 0x9a3a1a, cap: 0x3a2a1a, label: ['#f2e6c8', '#3a2a1a', '#b3121b'], tier: t };
    case 'Champagne': case 'Sparkling': return { match: [], shape: 'bubbly', glass: 0x1e3a24, opaque: true, cap: GOLD, label: ['#f6f1e6', '#1b1b1b', '#b8913d'], tier: t };
    case 'Wine': return { match: [], shape: 'wine', glass: 0x1d2a18, opaque: true, cap: 0x5a0f1c, label: ['#efe8da', '#222222', '#7a1d22'], tier: t };
    case 'Beer': case 'Cider': return { match: [], shape: 'beer', glass: 0x5a2c0a, liquid: 0xd9a032, cap: 0xc9a24a, label: ['#f1e6c8', '#3a2a1a', '#b3121b'], tier: t };
    case 'Seltzer': case 'Non-alcoholic': case 'Mixer': return { match: [], shape: 'can', glass: 0xe9edf0, opaque: true, cap: 0xc9c9c9, label: ['#e9edf0', '#1a1a1a', '#4aa3c8'], tier: t };
    default: return { match: [], shape: 'vodka', glass: CLEAR, liquid: WHITE, cap: 0x2b2b2b, label: ['#efe8da', '#222222', '#9a6a2a'], tier: t };
  }
}

/** The look for a bottle: its brand look if we know it, else the plain one for its kind. */
export function bottleLook(name: string, category: string): Look {
  return lookFor(name) ?? kindLook(category);
}

/** Label words: the brand big, the rest small ("Tito's" / "HANDMADE VODKA"). */
export function labelWords(name: string): [big: string, small: string] {
  const w = name.trim().split(/\s+/);
  let n = 1;
  while (n < w.length && n < 3 && (w.slice(0, n + 1).join(' ').length <= 11 || /^(no\.?|&|de|la|el)$/i.test(w[n]))) n++;
  // Never end the brand on a joining word ("Moët &" becomes "Moët & Chandon").
  if (n < w.length && /^(no\.?|&|de|la|el)$/i.test(w[n - 1])) n++;
  if (/^\d/.test(w[n] ?? '') && n < w.length && w.slice(0, n + 1).join(' ').length <= 14) n++;
  return [w.slice(0, n).join(' '), w.slice(n).join(' ').toUpperCase()];
}
