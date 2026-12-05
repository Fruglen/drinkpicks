import { bottlePhotoUri, isBottlePhoto } from '@/lib/bottle-photos';

// Bundled bottle photos (see design-kit/IMAGE-SOURCES.md). Keyed by imageKey.
export const bottleImages = {
  'b-bourbon': require('../../assets/photos/b-bourbon.jpg'),
  'b-champagne': require('../../assets/photos/b-champagne.jpg'),
  'b-cognac-vs': require('../../assets/photos/b-cognac-vs.jpg'),
  'b-cognac-xo': require('../../assets/photos/b-cognac-xo.jpg'),
  'b-cream': require('../../assets/photos/b-cream.jpg'),
  'b-gin': require('../../assets/photos/b-gin.jpg'),
  'b-irish': require('../../assets/photos/b-irish.jpg'),
  'b-japanese': require('../../assets/photos/b-japanese.jpg'),
  'b-mezcal': require('../../assets/photos/b-mezcal.jpg'),
  'b-prosecco': require('../../assets/photos/b-prosecco.jpg'),
  'b-redwine': require('../../assets/photos/b-redwine.jpg'),
  'b-rum': require('../../assets/photos/b-rum.jpg'),
  'b-scotch': require('../../assets/photos/b-scotch.jpg'),
  'b-tequila': require('../../assets/photos/b-tequila.jpg'),
  'b-vodka': require('../../assets/photos/b-vodka.jpg'),
} as const;

export const sceneImages = {
  shelfHero: require('../../assets/photos/shelf-hero.jpg'),
  lineup: require('../../assets/photos/lineup.jpg'),
  party: require('../../assets/photos/party.jpg'),
} as const;

export type BottleImageKey = keyof typeof bottleImages;

const byCategory: Record<string, BottleImageKey> = {
  cognac: 'b-cognac-vs',
  brandy: 'b-cognac-vs',
  whiskey: 'b-scotch',
  whisky: 'b-scotch',
  scotch: 'b-scotch',
  bourbon: 'b-bourbon',
  tequila: 'b-tequila',
  mezcal: 'b-mezcal',
  vodka: 'b-vodka',
  gin: 'b-gin',
  rum: 'b-rum',
  liqueur: 'b-cream',
  champagne: 'b-champagne',
  sparkling: 'b-prosecco',
  prosecco: 'b-prosecco',
  wine: 'b-redwine',
};

/** Photo for a bar item: the person's own photo, a product photo url, a bundled key, or the category's photo. */
export function imageFor(imageUri: string | null | undefined, category?: string): number | { uri: string } | null {
  if (imageUri) {
    if (isBottlePhoto(imageUri)) {
      const uri = bottlePhotoUri(imageUri);
      if (uri) return { uri };
    } else if (imageUri in bottleImages) return bottleImages[imageUri as BottleImageKey];
    else if (/^(file|https?):/.test(imageUri)) return { uri: imageUri };
  }
  const key = category ? byCategory[category.toLowerCase()] : undefined;
  return key ? bottleImages[key] : null;
}

/** The bundled photo for a kind of drink. Shown while a product photo loads, or if it can't (offline). */
export function kindPhoto(category?: string | null): number | null {
  const key = category ? byCategory[category.toLowerCase()] : undefined;
  return key ? bottleImages[key] : null;
}
