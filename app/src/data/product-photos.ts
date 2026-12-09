// Clean product photos for the bottles in the built-in catalog.
// - catalog-images.json: Open Food Facts photos (CC BY-SA), made by tools/catalog-images.mjs.
// - hand-picked-photos.json: photos checked by hand, from Open Food Facts or Wikimedia Commons, each with its
//   author and licence. Commons photos are cropped to the bottle and hosted on the Drinkpicks site.
// Credits: Settings > Photo credits (docs/credits/) and docs/PRODUCT-PHOTOS.md.
import photos from './catalog-images.json';
import handPicked from './hand-picked-photos.json';

export type PhotoCredit = { name: string; url: string; source: string; author: string; licence: string; licenceUrl: string; changes: string };

export const HAND_PICKED: PhotoCredit[] = handPicked;

const byName: Record<string, string> = { ...photos, ...Object.fromEntries(HAND_PICKED.map((p) => [p.name, p.url])) };

/**
 * Catalog bottles whose only photos found are of something else (a spice paste, a bag of salt), a
 * price-tagged pack or too dark to read. They ask for a photo instead (see MISSING-BOTTLE-PHOTOS.md).
 */
export const NO_GOOD_PHOTO = new Set(['Bumbu', 'Pacifico', 'Blue Moon Belgian White', 'Guinness Draught', "Tito's Handmade Vodka"]);

/** The product photo url for a catalog bottle, by its exact catalog name. Null when there isn't one. */
export function productPhotoFor(name: string): string | null {
  return byName[name] ?? null;
}

/** True for a product photo from the web (as opposed to the person's own photo or a bundled one). */
export const isWebPhoto = (key: string | null | undefined): key is string => !!key && /^https?:\/\//.test(key);
