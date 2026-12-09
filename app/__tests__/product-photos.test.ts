import photos from '../src/data/catalog-images.json';
import { CATALOG } from '../src/data/catalog';
import { HAND_PICKED, isWebPhoto, productPhotoFor } from '../src/data/product-photos';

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

describe('hand-picked bottle photos', () => {
  const names = new Set(CATALOG.map((c) => c.name));

  it('are catalog bottles with a source, author and free licence', () => {
    for (const p of HAND_PICKED) {
      expect(names.has(p.name)).toBe(true);
      expect(p.url).toMatch(/^https:\/\/(fruglen\.github\.io\/drinkpicks\/bottles\/|images\.openfoodfacts\.org\/images\/products\/).+\.jpg$/);
      expect(p.source).toMatch(/^https:\/\/(commons\.wikimedia\.org|world\.openfoodfacts\.org)\//);
      expect(p.author.length).toBeGreaterThan(0);
      expect(p.licence).toMatch(/^CC (BY|BY-SA|0) [\d.]+$/);
    }
  });

  it('are found by name, including the sample bottles that had none', () => {
    for (const n of ['Don Julio Blanco', 'Johnnie Walker Black', 'Casamigos Reposado', 'Hennessy XO']) expect(productPhotoFor(n)).toMatch(/^https:/);
  });
});
