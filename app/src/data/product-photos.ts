// Clean product photos for the bottles in the built-in catalog, from Open Food Facts (photos: CC BY-SA).
// Made by tools/catalog-images.mjs. The app credits Open Food Facts wherever it adds a bottle (OFF_ATTRIBUTION).
import photos from './catalog-images.json';

const byName: Record<string, string> = photos;

/** The product photo url for a catalog bottle, by its exact catalog name. Null when there isn't one. */
export function productPhotoFor(name: string): string | null {
  return byName[name] ?? null;
}

/** True for a product photo from the web (as opposed to the person's own photo or a bundled one). */
export const isWebPhoto = (key: string | null | undefined): key is string => !!key && /^https?:\/\//.test(key);
