import { brandBottleFor } from './brand-bottles';
import { worldPhotoFor } from '@/lib/world-drinks';
import { NO_GOOD_PHOTO, productPhotoFor } from './product-photos';

// Bottles show real pictures only: the brand's own bottle picture (brand-bottles.ts) first, else the
// real product photo of that bottle from Open Food Facts (CC BY-SA, credited in Settings; sources in
// docs/PRODUCT-PHOTOS.md). Never a drawn bottle, never another brand's bottle, and never the person's
// own photo (Glen, December 9: a photo only identifies the bottle). Older bars stored their own photo
// ("photo:...") or a stand-in key such as "b-cognac-vs"; both now mean "no photo".

// Scene pictures. The My Bar header keeps the first lit-shelves picture (Glen, December 9: the bar
// looked right that way). The welcome screen and invite covers use real photos from Wikimedia
// Commons, CC BY 2.0, credited in Settings > Photo credits. See design-kit/IMAGE-SOURCES.md.
export const sceneImages = {
  shelfHero: require('../../assets/photos/shelf-hero.jpg'),
  barCabinet: require('../../assets/photos/bar-cabinet.jpg'),
  party: require('../../assets/photos/party.jpg'),
} as const;

/**
 * The real picture of a bottle: the brand's own bottle picture (a bundled image) when Drinkpicks has
 * it, else its product photo url, else the product photo found by the bottle's exact name. Null when
 * there is no real picture.
 */
export function bottlePhoto(imageUri: string | null | undefined, name: string | null | undefined): number | { uri: string } | null {
  const brand = brandBottleFor(name);
  if (brand) return brand.image;
  // A photo known to be wrong (another size, a hand in the shot) is never shown, even if a bar stored it.
  if (name && NO_GOOD_PHOTO.has(name.trim())) return null;
  if (imageUri && /^https?:/.test(imageUri)) return { uri: imageUri };
  // The checked catalog photo first, then the world drinks library's photo (once it has loaded).
  const product = name ? (productPhotoFor(name.trim()) ?? worldPhotoFor(name)) : null;
  return product ? { uri: product } : null;
}
