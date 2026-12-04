import { guessCategory, lookupOpenFoodFacts, parseSizeMl } from '@/lib/barcode';

describe('barcode helpers', () => {
  it('guesses categories', () => {
    expect(guessCategory('en:cognacs en:brandies')).toBe('Cognac');
    expect(guessCategory('en:irish-whiskeys')).toBe('Whiskey');
    expect(guessCategory('en:sparkling-wines prosecco')).toBe('Sparkling');
    expect(guessCategory('something else')).toBe('Other');
  });
  it('parses sizes', () => {
    expect(parseSizeMl('750 ml')).toBe(750);
    expect(parseSizeMl('70 cl')).toBe(700);
    expect(parseSizeMl('1.75 L')).toBe(1750);
    expect(parseSizeMl(undefined)).toBeNull();
  });
  it('maps an Open Food Facts product', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: 1, product: { product_name: 'Irish Whiskey', brands: 'Jameson', categories_tags: ['en:irish-whiskeys'], quantity: '750 ml' } }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;
    expect(await lookupOpenFoodFacts('5011007003005')).toEqual({ name: 'Jameson Irish Whiskey', brand: 'Jameson', category: 'Whiskey', sizeMl: 750 });
  });
  it('returns null when not found or offline', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ status: 0 }) }) as unknown as typeof fetch;
    expect(await lookupOpenFoodFacts('123456789')).toBeNull();
    global.fetch = jest.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch;
    expect(await lookupOpenFoodFacts('123456789')).toBeNull();
    expect(await lookupOpenFoodFacts('abc')).toBeNull();
  });
});
