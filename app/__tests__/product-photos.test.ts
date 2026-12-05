import photos from '../src/data/catalog-images.json';
import { CATALOG } from '../src/data/catalog';
import { isWebPhoto, productPhotoFor } from '../src/data/product-photos';

describe('product photos for the built-in catalog', () => {
  const names = new Set(CATALOG.map((c) => c.name));

  it('only has photos for bottles in the catalog', () => {
    for (const name of Object.keys(photos)) expect(names.has(name)).toBe(true);
  });

  it('only uses Open Food Facts photos over https', () => {
    for (const url of Object.values(photos)) expect(url).toMatch(/^https:\/\/images\.openfoodfacts\.org\/images\/products\/.+\.jpg$/);
  });

  it('finds a photo by exact catalog name', () => {
    expect(productPhotoFor('Hennessy VS')).toMatch(/^https:/);
    expect(productPhotoFor('Not a bottle')).toBeNull();
  });

  it('tells web photos from own and bundled ones', () => {
    expect(isWebPhoto('https://images.openfoodfacts.org/x.jpg')).toBe(true);
    expect(isWebPhoto('photo:abc.jpg')).toBe(false);
    expect(isWebPhoto('b-vodka')).toBe(false);
    expect(isWebPhoto(null)).toBe(false);
  });
});
