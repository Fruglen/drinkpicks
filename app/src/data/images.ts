import { bottlePhotoUri, isBottlePhoto } from '@/lib/bottle-photos';
import { worldPhotoFor } from '@/lib/world-drinks';
import { NO_GOOD_PHOTO, productPhotoFor } from './product-photos';

// Bottles show real photos only: the person's own photo, or the real product photo of that bottle
// from Open Food Facts (CC BY-SA, credited in Settings; sources in docs/PRODUCT-PHOTOS.md).
// The AI-made stand-in bottle pictures are gone. A bottle with no real photo asks for one ("Add a
// photo"), never a drawn bottle and never a photo of another brand's bottle.
// Older bars and the first sample data stored a stand-in key such as "b-cognac-vs"; it now means "no photo".

// Scene pictures. The My Bar header keeps the first lit-shelves picture (Glen, December 9: the bar
// looked right that way). The welcome screen and invite covers use real photos from Wikimedia
// Commons, CC BY 2.0, credited in Settings > Photo credits. See design-kit/IMAGE-SOURCES.md.
export const sceneImages = {
  shelfHero: require('../../assets/photos/shelf-hero.jpg'),
  barCabinet: require('../../assets/photos/bar-cabinet.jpg'),
  party: require('../../assets/photos/party.jpg'),
} as const;

/**
 * The real photo of a bottle: the person's own photo, a product photo url, or, found by the bottle's
 * exact name, the product photo of that bottle. Null when there is no real photo.
 */
export function bottlePhoto(imageUri: string | null | undefined, name: string | null | undefined): { uri: string } | null {
  if (imageUri) {
    if (isBottlePhoto(imageUri)) {
      const uri = bottlePhotoUri(imageUri);
      if (uri) return { uri };
    } else if (/^(file|https?):/.test(imageUri)) return { uri: imageUri };
  }
  // The checked catalog photo first, then the world drinks library's photo (once it has loaded).
  const product = name && !NO_GOOD_PHOTO.has(name.trim()) ? (productPhotoFor(name.trim()) ?? worldPhotoFor(name)) : null;
  return product ? { uri: product } : null;
}
