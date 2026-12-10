// The brands' own bottle pictures (Glen, December 9): the official bottle photos from the Drinkpicks
// website, cut out of their studio background (tools/brand-bottles/make.sh). These are the only
// pictures the 3D bar builds bottles from. A bottle with no brand picture here gets a name plate on
// the shelf, never a drawn bottle and never someone's own photo. See MISSING-BOTTLE-PHOTOS.md.
//
// A bottle matches only its exact product (Hennessy VS, not Hennessy XO): names are compared after
// dropping kind words ("vodka", "whisky"), sizes and punctuation.

export type BrandBottle = {
  slug: string;
  /** The picture: a see-through WebP 640 pixels tall, trimmed to the bottle. */
  image: number;
  /** Real height of the bottle, about metres. */
  h: number;
  /** Cross-section: 2 is round, higher is squarer. */
  n: number;
  /** Depth against width (flat bottles are under 1). */
  d: number;
};

type Entry = Omit<BrandBottle, 'slug'> & { names: string[] };

const ENTRIES: Record<string, Entry> = {
  absolut: { image: require('../../assets/bottles/absolut.webp'), h: 0.27, n: 2, d: 1, names: ['absolut', 'absolut original', 'absolut blue'] },
  aperol: { image: require('../../assets/bottles/aperol.webp'), h: 0.3, n: 2, d: 1, names: ['aperol', 'aperol aperitivo'] },
  bacardi: { image: require('../../assets/bottles/bacardi.webp'), h: 0.3, n: 2.6, d: 1, names: ['bacardi superior', 'bacardi superior white', 'bacardi white', 'bacardi carta blanca'] },
  baileys: { image: require('../../assets/bottles/baileys.webp'), h: 0.3, n: 2, d: 1, names: ['baileys', 'baileys original', 'baileys cream', 'baileys original cream'] },
  bombay: { image: require('../../assets/bottles/bombay.webp'), h: 0.28, n: 3, d: 0.9, names: ['bombay sapphire'] },
  campari: { image: require('../../assets/bottles/campari.webp'), h: 0.3, n: 2, d: 1, names: ['campari', 'campari bitter'] },
  delmaguey: { image: require('../../assets/bottles/delmaguey.webp'), h: 0.3, n: 2, d: 1, names: ['del maguey vida', 'del maguey vida de san luis del rio'] },
  'donjulio-reposado': { image: require('../../assets/bottles/donjulio-reposado.webp'), h: 0.25, n: 2.4, d: 0.8, names: ['don julio reposado'] },
  diplomatico: { image: require('../../assets/bottles/diplomatico.webp'), h: 0.26, n: 2, d: 1, names: ['diplomatico reserva', 'diplomatico reserva exclusiva'] },
  glenfiddich: { image: require('../../assets/bottles/glenfiddich.webp'), h: 0.29, n: 3.4, d: 1, names: ['glenfiddich 12'] },
  greygoose: { image: require('../../assets/bottles/greygoose.webp'), h: 0.33, n: 2, d: 1, names: ['grey goose'] },
  havana: { image: require('../../assets/bottles/havana.webp'), h: 0.3, n: 2, d: 1, names: ['havana club 7', 'havana club anejo 7'] },
  heineken: { image: require('../../assets/bottles/heineken.webp'), h: 0.23, n: 2, d: 1, names: ['heineken', 'heineken original', 'heineken lager', 'heineken premium lager'] },
  hennessy: { image: require('../../assets/bottles/hennessy.webp'), h: 0.25, n: 2, d: 0.75, names: ['hennessy', 'hennessy vs', 'hennessy v s', 'hennessy very special'] },
  hibiki: { image: require('../../assets/bottles/hibiki.webp'), h: 0.25, n: 4, d: 0.95, names: ['hibiki harmony', 'hibiki suntory harmony', 'suntory hibiki harmony'] },
  jack: { image: require('../../assets/bottles/jack.webp'), h: 0.26, n: 7, d: 1, names: ['jack daniels', 'jack daniels no 7', 'jack daniels tennessee'] },
  jameson: { image: require('../../assets/bottles/jameson.webp'), h: 0.29, n: 2, d: 1, names: ['jameson'] },
  'jw-black': { image: require('../../assets/bottles/jw-black.webp'), h: 0.29, n: 7, d: 1, names: ['johnnie walker black', 'johnnie walker black 12', 'johnnie walker 12 black'] },
  'jw-blue': { image: require('../../assets/bottles/jw-blue.webp'), h: 0.29, n: 7, d: 1, names: ['johnnie walker blue'] },
  'jw-double': { image: require('../../assets/bottles/jw-double.webp'), h: 0.29, n: 7, d: 1, names: ['johnnie walker double black'] },
  'jw-gold': { image: require('../../assets/bottles/jw-gold.webp'), h: 0.29, n: 7, d: 1, names: ['johnnie walker gold', 'johnnie walker gold reserve'] },
  'jw-green': { image: require('../../assets/bottles/jw-green.webp'), h: 0.29, n: 7, d: 1, names: ['johnnie walker green', 'johnnie walker green 15'] },
  lamarca: { image: require('../../assets/bottles/lamarca.webp'), h: 0.3, n: 2, d: 1, names: ['la marca', 'la marca prosecco'] },
  madre: { image: require('../../assets/bottles/madre.webp'), h: 0.31, n: 2, d: 1, names: ['madre', 'madre artesanal', 'madre ensamble'] },
  makers: { image: require('../../assets/bottles/makers.webp'), h: 0.24, n: 3.2, d: 0.95, names: ['makers mark'] },
  mionetto: { image: require('../../assets/bottles/mionetto.webp'), h: 0.3, n: 2, d: 1, names: ['mionetto', 'mionetto prestige'] },
  moet: { image: require('../../assets/bottles/moet.webp'), h: 0.3, n: 2, d: 1, names: ['moet imperial', 'moet chandon', 'moet chandon imperial'] },
  patron: { image: require('../../assets/bottles/patron.webp'), h: 0.22, n: 2.4, d: 0.9, names: ['patron silver'] },
  penfolds: { image: require('../../assets/bottles/penfolds.webp'), h: 0.31, n: 2, d: 1, names: ['penfolds bin 389', 'penfolds bin 389 shiraz'] },
  tanqueray: { image: require('../../assets/bottles/tanqueray.webp'), h: 0.28, n: 2.6, d: 1, names: ['tanqueray'] },
  veuve: { image: require('../../assets/bottles/veuve.webp'), h: 0.3, n: 2, d: 1, names: ['veuve clicquot', 'veuve clicquot yellow'] },
  woodford: { image: require('../../assets/bottles/woodford.webp'), h: 0.27, n: 3, d: 0.62, names: ['woodford reserve'] },
};

// Words that say the kind, size or style, not which bottle it is.
const FILLER = new Set(
  ('vodka whisky whiskey tequila mezcal gin rum cognac liqueur bourbon scotch single malt blended irish kentucky straight ' +
    'tennessee sour mash japanese london dry label year years yr yo old the and of aged brut champagne prosecco doc wine cream ' +
    'aperitivo bitter red cabernet sauvignon shiraz ml cl l oz bottle').split(' '),
);
/** A bottle name reduced to the words that say which bottle it is. */
export function canonical(name: string): string {
  const s = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’]/g, '')
    .replace(/\b\d+(\.\d+)?\s*(ml|cl|l|oz|ltr|liter|litre)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return s
    .split(' ')
    .filter((w) => w && !FILLER.has(w))
    .join(' ');
}

const BY_NAME = new Map<string, string>();
for (const [slug, e] of Object.entries(ENTRIES)) for (const n of e.names) BY_NAME.set(canonical(n), slug);

/** The brand's own bottle for this name, or null when Drinkpicks has none (it then gets a name plate). */
export function brandBottleFor(name: string | null | undefined): BrandBottle | null {
  if (!name) return null;
  const slug = BY_NAME.get(canonical(name));
  if (!slug) return null;
  const { names: _names, ...e } = ENTRIES[slug];
  return { slug, ...e };
}

/** Every brand bottle, for tests and the missing list. */
export const BRAND_BOTTLE_SLUGS = Object.keys(ENTRIES);
export const BRAND_BOTTLE_NAMES: Record<string, string[]> = Object.fromEntries(Object.entries(ENTRIES).map(([k, e]) => [k, e.names]));
