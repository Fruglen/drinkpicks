// The brands' own bottle pictures (Glen, December 9 and 11): the official bottle photos from the
// Drinkpicks website and from each brand's own website, cut out of their studio background
// (tools/brand-bottles/make.sh). Real photos of the real bottle only. These are the only
// pictures the 3D bar builds bottles from. A bottle with no brand picture here gets a name plate on
// the shelf, never a drawn bottle and never someone's own photo. See MISSING-BOTTLE-PHOTOS.md.
//
// A bottle matches only its exact product (Hennessy VS, not Hennessy XO): names are compared after
// dropping kind words ("vodka", "whisky"), sizes, strength and punctuation. Scanned and library names
// often carry more words than ours ("Grey Goose Original Vodka", "Irish Whiskey Jameson (40%)"): such a
// name still matches when every word of one of our names is in it and each word left over only says
// where it is from or that it is the standard bottle (NEUTRAL). Any other word ("Black Barrel", "18",
// "Citron") means another product, which gets a name plate.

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

type Entry = Omit<BrandBottle, 'slug'> & {
  names: string[];
  /** A word the name must also carry, where dropping kind words would let another product match. */
  must?: RegExp;
};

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
  woodford: { image: require('../../assets/bottles/woodford.webp'), h: 0.27, n: 3, d: 0.62, names: ['woodford reserve'] },  // Added December 11: each brand's own bottle photo from the brand's own website. The address of every
  // photo is in design-kit/images/brand-bottles/SOURCES.md. Cans are real cans: the height is the can's.
  '1800-silver': { image: require('../../assets/bottles/1800-silver.webp'), h: 0.27, n: 4, d: 1, names: ['1800 silver', '1800 blanco', '1800 silver blanco'] },
  angelsenvy: { image: require('../../assets/bottles/angelsenvy.webp'), h: 0.32, n: 2, d: 0.9, names: ['angels envy'] },
  angryorchard: { image: require('../../assets/bottles/angryorchard.webp'), h: 0.122, n: 2, d: 1, names: ['angry orchard crisp apple', 'angry orchard'] },
  balcones: { image: require('../../assets/bottles/balcones.webp'), h: 0.28, n: 2, d: 1, names: ['balcones texas single malt', 'balcones texas single malt classic edition', 'balcones single malt'], must: /single malt/ },
  buffalotrace: { image: require('../../assets/bottles/buffalotrace.webp'), h: 0.27, n: 2, d: 1, names: ['buffalo trace'] },
  'bulleit-rye': { image: require('../../assets/bottles/bulleit-rye.webp'), h: 0.27, n: 2.4, d: 0.7, names: ['bulleit rye', 'bulleit 95 rye'] },
  buschlight: { image: require('../../assets/bottles/buschlight.webp'), h: 0.122, n: 2, d: 1, names: ['busch light'] },
  ciroc: { image: require('../../assets/bottles/ciroc.webp'), h: 0.33, n: 2, d: 1, names: ['ciroc', 'ciroc snap frost'] },
  'corona-extra': { image: require('../../assets/bottles/corona-extra.webp'), h: 0.24, n: 2, d: 1, names: ['corona extra', 'corona'] },
  'corona-premier': { image: require('../../assets/bottles/corona-premier.webp'), h: 0.24, n: 2, d: 1, names: ['corona premier'] },
  crownroyal: { image: require('../../assets/bottles/crownroyal.webp'), h: 0.24, n: 2, d: 0.9, names: ['crown royal', 'crown royal deluxe', 'crown royal fine de luxe', 'crown royal canadian'] },
  disaronno: { image: require('../../assets/bottles/disaronno.webp'), h: 0.23, n: 4, d: 0.8, names: ['disaronno', 'disaronno originale', 'disaronno amaretto'] },
  'dolin-dry': { image: require('../../assets/bottles/dolin-dry.webp'), h: 0.3, n: 2, d: 1, names: ['dolin dry vermouth', 'dolin dry', 'dolin dry vermouth de chambery'], must: /\bdry\b/ },
  'donjulio-1942': { image: require('../../assets/bottles/donjulio-1942.webp'), h: 0.35, n: 2, d: 1, names: ['don julio 1942', 'don julio 1942 anejo'] },
  'dusse-vsop': { image: require('../../assets/bottles/dusse-vsop.webp'), h: 0.28, n: 2, d: 1, names: ['dusse vsop'] },
  'espolon-blanco': { image: require('../../assets/bottles/espolon-blanco.webp'), h: 0.27, n: 2, d: 1, names: ['espolon blanco'] },
  garrison: { image: require('../../assets/bottles/garrison.webp'), h: 0.27, n: 2, d: 1, names: ['garrison brothers small batch', 'garrison brothers texas small batch'] },
  grandmarnier: { image: require('../../assets/bottles/grandmarnier.webp'), h: 0.24, n: 2, d: 1, names: ['grand marnier', 'grand marnier cordon rouge'] },
  'hennessy-vsop': { image: require('../../assets/bottles/hennessy-vsop.webp'), h: 0.27, n: 2, d: 0.75, names: ['hennessy vsop', 'hennessy v s o p', 'hennessy vsop privilege', 'hennessy v s o p privilege'] },
  'hennessy-xo': { image: require('../../assets/bottles/hennessy-xo.webp'), h: 0.24, n: 2, d: 0.6, names: ['hennessy xo', 'hennessy x o'] },
  'herradura-reposado': { image: require('../../assets/bottles/herradura-reposado.webp'), h: 0.26, n: 4, d: 0.9, names: ['herradura reposado'] },
  ketelone: { image: require('../../assets/bottles/ketelone.webp'), h: 0.31, n: 2, d: 1, names: ['ketel one'] },
  lagunitas: { image: require('../../assets/bottles/lagunitas.webp'), h: 0.122, n: 2, d: 1, names: ['lagunitas ipa'] },
  lonestar: { image: require('../../assets/bottles/lonestar.webp'), h: 0.122, n: 2, d: 1, names: ['lone star', 'lone star beer'] },
  'martini-rosso': { image: require('../../assets/bottles/martini-rosso.webp'), h: 0.3, n: 2, d: 1, names: ['martini rossi sweet vermouth', 'martini rossi rosso', 'martini rossi rosso vermouth', 'martini rosso', 'martini rosso vermouth'] },
  meiomi: { image: require('../../assets/bottles/meiomi.webp'), h: 0.3, n: 2, d: 1, names: ['meiomi pinot noir'] },
  'modelo-especial': { image: require('../../assets/bottles/modelo-especial.webp'), h: 0.2, n: 2, d: 1, names: ['modelo especial'] },
  mountgay: { image: require('../../assets/bottles/mountgay.webp'), h: 0.29, n: 2, d: 1, names: ['mount gay eclipse'] },
  naturallight: { image: require('../../assets/bottles/naturallight.webp'), h: 0.122, n: 2, d: 1, names: ['natural light'] },
  'remy-vsop': { image: require('../../assets/bottles/remy-vsop.webp'), h: 0.29, n: 2, d: 1, names: ['remy martin vsop', 'remy martin v s o p'] },
  samadams: { image: require('../../assets/bottles/samadams.webp'), h: 0.122, n: 2, d: 1, names: ['samuel adams boston lager', 'sam adams boston lager'] },
  shiner: { image: require('../../assets/bottles/shiner.webp'), h: 0.23, n: 2, d: 1, names: ['shiner bock'] },
  truly: { image: require('../../assets/bottles/truly.webp'), h: 0.156, n: 2, d: 1, names: ['truly hard seltzer', 'truly wild berry', 'truly hard seltzer wild berry'] },
  tullamore: { image: require('../../assets/bottles/tullamore.webp'), h: 0.3, n: 2, d: 1, names: ['tullamore dew', 'tullamore d e w', 'tullamore dew original'] },
  voodooranger: { image: require('../../assets/bottles/voodooranger.webp'), h: 0.122, n: 2, d: 1, names: ['voodoo ranger ipa', 'new belgium voodoo ranger ipa'] },
  // Added December 12, second pass: again each brand's own photo from the brand's own website, listed in SOURCES.md.
  beefeater: { image: require('../../assets/bottles/beefeater.webp'), h: 0.27, n: 3, d: 0.9, names: ['beefeater'] },
  budweiser: { image: require('../../assets/bottles/budweiser.webp'), h: 0.23, n: 2, d: 1, names: ['budweiser'] },
  captainmorgan: { image: require('../../assets/bottles/captainmorgan.webp'), h: 0.28, n: 2, d: 1, names: ['captain morgan spiced', 'captain morgan original spiced'] },
  cointreau: { image: require('../../assets/bottles/cointreau.webp'), h: 0.23, n: 5, d: 1, names: ['cointreau'] },
  'donjulio-blanco': { image: require('../../assets/bottles/donjulio-blanco.webp'), h: 0.25, n: 2.4, d: 0.8, names: ['don julio blanco'] },
  'glenlivet-12': { image: require('../../assets/bottles/glenlivet-12.webp'), h: 0.3, n: 2, d: 1, names: ['glenlivet 12'] },
  highnoon: { image: require('../../assets/bottles/highnoon.webp'), h: 0.156, n: 2, d: 1, names: ['high noon sun sips', 'high noon', 'high noon peach', 'high noon vodka seltzer'] },
  jimbeam: { image: require('../../assets/bottles/jimbeam.webp'), h: 0.3, n: 5, d: 0.9, names: ['jim beam'] },
  kahlua: { image: require('../../assets/bottles/kahlua.webp'), h: 0.27, n: 2, d: 1, names: ['kahlua', 'kahlua original'] },
  'lagavulin-16': { image: require('../../assets/bottles/lagavulin-16.webp'), h: 0.3, n: 2, d: 1, names: ['lagavulin 16'] },
  'macallan-12': { image: require('../../assets/bottles/macallan-12.webp'), h: 0.31, n: 2, d: 1, names: ['macallan 12', 'macallan 12 double cask', 'macallan double cask 12'] },
  malibu: { image: require('../../assets/bottles/malibu.webp'), h: 0.29, n: 2, d: 1, names: ['malibu', 'malibu original', 'malibu coconut'] },
  'martell-blueswift': { image: require('../../assets/bottles/martell-blueswift.webp'), h: 0.3, n: 2, d: 0.8, names: ['martell blue swift'] },
  sierranevada: { image: require('../../assets/bottles/sierranevada.webp'), h: 0.122, n: 2, d: 1, names: ['sierra nevada pale ale'] },
  titos: { image: require('../../assets/bottles/titos.webp'), h: 0.3, n: 2, d: 1, names: ['titos handmade', 'titos'] },
  whiteclaw: { image: require('../../assets/bottles/whiteclaw.webp'), h: 0.156, n: 2, d: 1, names: ['white claw hard seltzer', 'white claw', 'white claw black cherry', 'white claw hard seltzer black cherry'] },
  // Added December 21: the last catalog bottles. The brand's own photo from its website, or its studio photo from a shop's catalog (SOURCES.md).
  aviation: { image: require('../../assets/bottles/aviation.webp'), h: 0.26, n: 3, d: 0.8, names: ['aviation', 'aviation gin batch distilled'] },
  belvedere: { image: require('../../assets/bottles/belvedere.webp'), h: 0.33, n: 2, d: 1, names: ['belvedere', 'belvedere pure'] },
  bluemoon: { image: require('../../assets/bottles/bluemoon.webp'), h: 0.23, n: 2, d: 1, names: ['blue moon belgian white', 'blue moon', 'blue moon belgian white ale'] },
  budlight: { image: require('../../assets/bottles/budlight.webp'), h: 0.23, n: 2, d: 1, names: ['bud light'] },
  'bulleit-bourbon': { image: require('../../assets/bottles/bulleit-bourbon.webp'), h: 0.27, n: 2.4, d: 0.7, names: ['bulleit bourbon', 'bulleit bourbon frontier whiskey'], must: /bourbon|frontier/ },
  bumbu: { image: require('../../assets/bottles/bumbu.webp'), h: 0.23, n: 2, d: 1, names: ['bumbu', 'bumbu the original'] },
  'casamigos-blanco': { image: require('../../assets/bottles/casamigos-blanco.webp'), h: 0.29, n: 2, d: 1, names: ['casamigos blanco'] },
  'casamigos-reposado': { image: require('../../assets/bottles/casamigos-reposado.webp'), h: 0.29, n: 2, d: 1, names: ['casamigos reposado'] },
  'caymus-cabernet': { image: require('../../assets/bottles/caymus-cabernet.webp'), h: 0.3, n: 2, d: 1, names: ['caymus cabernet', 'caymus napa valley cabernet sauvignon', 'caymus vineyards cabernet sauvignon', 'caymus vineyards napa valley cabernet sauvignon'], must: /\bcab/ },
  'claseazul-reposado': { image: require('../../assets/bottles/claseazul-reposado.webp'), h: 0.33, n: 2, d: 1, names: ['clase azul reposado'] },
  coorslight: { image: require('../../assets/bottles/coorslight.webp'), h: 0.23, n: 2, d: 1, names: ['coors light'] },
  'courvoisier-vs': { image: require('../../assets/bottles/courvoisier-vs.webp'), h: 0.27, n: 2, d: 0.85, names: ['courvoisier vs', 'courvoisier v s'] },
  domperignon: { image: require('../../assets/bottles/domperignon.webp'), h: 0.3, n: 2, d: 1, names: ['dom perignon', 'dom perignon vintage'] },
  'dosequis-lager': { image: require('../../assets/bottles/dosequis-lager.webp'), h: 0.23, n: 2, d: 1, names: ['dos equis lager', 'dos equis lager especial', 'dos equis xx lager especial'] },
  fireball: { image: require('../../assets/bottles/fireball.webp'), h: 0.29, n: 4, d: 0.6, names: ['fireball', 'fireball cinnamon'] },
  guinness: { image: require('../../assets/bottles/guinness.webp'), h: 0.169, n: 2, d: 1, names: ['guinness draught', 'guinness', 'guinness draught stout'] },
  hendricks: { image: require('../../assets/bottles/hendricks.webp'), h: 0.22, n: 2, d: 1, names: ['hendricks'] },
  'josh-cabernet': { image: require('../../assets/bottles/josh-cabernet.webp'), h: 0.3, n: 2, d: 1, names: ['josh cellars cabernet', 'josh cellars cabernet sauvignon', 'josh cabernet sauvignon'], must: /\bcab/ },
  'jw-red': { image: require('../../assets/bottles/jw-red.webp'), h: 0.29, n: 7, d: 1, names: ['johnnie walker red'], must: /\bred\b/ },
  'kona-bigwave': { image: require('../../assets/bottles/kona-bigwave.webp'), h: 0.23, n: 2, d: 1, names: ['kona big wave', 'kona big wave golden ale', 'kona brewing big wave golden ale'] },
  michelobultra: { image: require('../../assets/bottles/michelobultra.webp'), h: 0.23, n: 2, d: 1, names: ['michelob ultra'] },
  millerlite: { image: require('../../assets/bottles/millerlite.webp'), h: 0.122, n: 2, d: 1, names: ['miller lite'] },
  'modelo-negra': { image: require('../../assets/bottles/modelo-negra.webp'), h: 0.2, n: 2, d: 1, names: ['modelo negra', 'negra modelo'] },
  pacifico: { image: require('../../assets/bottles/pacifico.webp'), h: 0.24, n: 2, d: 1, names: ['pacifico', 'pacifico clara'] },
  peroni: { image: require('../../assets/bottles/peroni.webp'), h: 0.24, n: 2, d: 1, names: ['peroni nastro azzurro', 'peroni'] },
  'remy-1738': { image: require('../../assets/bottles/remy-1738.webp'), h: 0.28, n: 2, d: 0.85, names: ['remy martin 1738', 'remy martin 1738 accord royal'] },
  smirnoff: { image: require('../../assets/bottles/smirnoff.webp'), h: 0.31, n: 2, d: 1, names: ['smirnoff no 21', 'smirnoff', 'smirnoff 21'] },
  stella: { image: require('../../assets/bottles/stella.webp'), h: 0.24, n: 2, d: 1, names: ['stella artois'] },
  stgermain: { image: require('../../assets/bottles/stgermain.webp'), h: 0.34, n: 3, d: 1, names: ['st germain', 'st germain elderflower'] },
  strongbow: { image: require('../../assets/bottles/strongbow.webp'), h: 0.23, n: 2, d: 1, names: ['strongbow', 'strongbow original', 'strongbow original apple cider'] },
  tecate: { image: require('../../assets/bottles/tecate.webp'), h: 0.23, n: 2, d: 1, names: ['tecate', 'tecate original'] },
  toki: { image: require('../../assets/bottles/toki.webp'), h: 0.28, n: 6, d: 1, names: ['suntory toki', 'toki', 'suntory whisky toki'] },
  topochico: { image: require('../../assets/bottles/topochico.webp'), h: 0.156, n: 2, d: 1, names: ['topo chico hard seltzer', 'topo chico hard seltzer tangy lemon lime'] },
  'wildturkey-101': { image: require('../../assets/bottles/wildturkey-101.webp'), h: 0.3, n: 2, d: 1, names: ['wild turkey 101'] },
  yuengling: { image: require('../../assets/bottles/yuengling.webp'), h: 0.23, n: 2, d: 1, names: ['yuengling lager', 'yuengling', 'yuengling traditional lager'] },
  'heineken-00': { image: require('../../assets/bottles/heineken-00.webp'), h: 0.23, n: 2, d: 1, names: ['heineken 0.0', 'heineken 0.0 alcohol free', 'heineken 0.0 non alcoholic'] },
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
    // Strength: "40%", "40 % vol", "80 proof", "alc. 40% by vol".
    // A 0% bottle is another product (Heineken 0.0), so "0%" stays and blocks a match.
    .replace(/\b(?:[1-9]\d*(\.\d+)?|0\.\d*[1-9]\d*)\s*%(\s*(abv|vol))?/g, ' ')
    .replace(/\b\d+(\.\d+)?\s*proof\b/g, ' ')
    .replace(/\b(abv|alc|vol|by)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return s
    .split(' ')
    .filter((w) => w && !FILLER.has(w))
    .join(' ');
}

const BY_NAME = new Map<string, string>();
for (const [slug, e] of Object.entries(ENTRIES)) for (const n of e.names) BY_NAME.set(canonical(n), slug);

// Words a scanned or library name may carry beyond ours without it being another bottle: where it is
// made, who makes it, and words that only say it is the standard bottle.
const NEUTRAL = new Set(
  ('original imported import classic de du la le el des di del product products made in from bottled distilled distillery distillers ' +
    'company co spirit spirits agave beer bitters aperitif handmade maison house ' +
    'ireland france french mexico mexican scotland scottish sweden swedish italy italian holland dutch netherlands england english ' +
    'usa us american america texas canada canadian cuba cuban venezuela jamaica jamaican australia australian japan ' +
    'diageo pernod ricard davide suntory lvmh').split(' '),
);
/** Same word, allowing a dropped "s" ("Tito Handmade" for "Tito's Handmade"). */
const same = (a: string, b: string) => a === b || a + 's' === b || a === b + 's';

const ENTRY_WORDS: { slug: string; words: string[] }[] = [];
for (const [slug, e] of Object.entries(ENTRIES)) for (const n of e.names) ENTRY_WORDS.push({ slug, words: canonical(n).split(' ').filter(Boolean) });

/** The slug whose name fits this one with only neutral words left over; the most specific fit wins, a tie is no match. */
function looseSlug(key: string): string | null {
  const words = key.split(' ').filter(Boolean);
  if (!words.length) return null;
  let best: string | null = null;
  let bestLen = 0;
  let tie = false;
  for (const { slug, words: ours } of ENTRY_WORDS) {
    if (!ours.length || ours.length < bestLen) continue;
    if (!ours.every((w) => words.some((x) => same(x, w)))) continue;
    if (!words.every((x) => ours.some((w) => same(x, w)) || NEUTRAL.has(x))) continue;
    if (ours.length > bestLen) {
      best = slug;
      bestLen = ours.length;
      tie = false;
    } else if (slug !== best) tie = true;
  }
  return tie ? null : best;
}

/** The brand's own bottle for this name, or null when Drinkpicks has none (it then gets a name plate). */
export function brandBottleFor(name: string | null | undefined): BrandBottle | null {
  if (!name) return null;
  const key = canonical(name);
  const slug = BY_NAME.get(key) ?? looseSlug(key);
  if (!slug) return null;
  const { names: _names, must, ...e } = ENTRIES[slug];
  if (must && !must.test(name.toLowerCase())) return null;
  return { slug, ...e };
}

/** Every brand bottle, for tests and the missing list. */
export const BRAND_BOTTLE_SLUGS = Object.keys(ENTRIES);
export const BRAND_BOTTLE_NAMES: Record<string, string[]> = Object.fromEntries(Object.entries(ENTRIES).map(([k, e]) => [k, e.names]));
