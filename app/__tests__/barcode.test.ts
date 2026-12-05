import { codeVariants, guessCategory, lookupBarcode, lookupOpenFoodFacts, parseSizeMl } from '@/lib/barcode';

// A fake Supabase client: the table answers from `table`, the Edge Function from `fn`.
let mockSb: null | { table: Record<string, unknown>[]; fn: { data: unknown; error: unknown }; invoked: string[] } = null;
jest.mock('@/lib/supabase', () => ({
  supabase: () =>
    mockSb && {
      from: () => ({ select: () => ({ in: (_c: string, codes: string[]) => ({ limit: async () => ({ data: mockSb!.table.filter((r) => codes.includes(r.barcode as string)) }) }) }) }),
      functions: { invoke: async (_n: string, o: { body: { barcode: string } }) => { mockSb!.invoked.push(o.body.barcode); return mockSb!.fn; } },
    },
}));


describe('barcode helpers', () => {
  it('guesses categories', () => {
    expect(guessCategory('en:cognacs en:brandies')).toBe('Cognac');
    expect(guessCategory('en:hard-seltzers')).toBe('Seltzer');
    expect(guessCategory('en:ciders')).toBe('Cider');
    expect(guessCategory('en:beers en:lagers')).toBe('Beer');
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

  it('tries UPC and EAN forms of the same code', () => {
    expect(codeVariants('088076161863')).toEqual(['088076161863', '0088076161863']);
    expect(codeVariants('0088076161863')).toEqual(['0088076161863', '088076161863']);
  });
});

describe('lookupBarcode', () => {
  const row = { barcode: '0088076161863', name: 'Hennessy VS', brand: 'Hennessy', category: 'Cognac', size_ml: 750, image_url: null };
  afterEach(() => { mockSb = null; });

  it('reads our Supabase table first and skips the API', async () => {
    mockSb = { table: [row], fn: { data: null, error: null }, invoked: [] };
    global.fetch = jest.fn() as unknown as typeof fetch;
    expect(await lookupBarcode('088076161863')).toMatchObject({ name: 'Hennessy VS', category: 'Cognac', sizeMl: 750, from: 'table' });
    expect(mockSb.invoked).toEqual([]);
    expect(global.fetch).not.toHaveBeenCalled();
  });
  it('asks the lookup function only when the table misses', async () => {
    mockSb = { table: [], fn: { data: { product: row }, error: null }, invoked: [] };
    expect(await lookupBarcode('0088076161863')).toMatchObject({ name: 'Hennessy VS', from: 'api' });
    expect(mockSb.invoked).toEqual(['0088076161863']);
  });
  it('returns null when nobody knows the code', async () => {
    mockSb = { table: [], fn: { data: { product: null }, error: null }, invoked: [] };
    global.fetch = jest.fn() as unknown as typeof fetch;
    expect(await lookupBarcode('123456789')).toBeNull();
    expect(global.fetch).not.toHaveBeenCalled();
  });
  it('falls back to Open Food Facts on the phone without Supabase', async () => {
    mockSb = null;
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ status: 1, product: { product_name: 'Lager', brands: 'Yuengling', categories_tags: ['en:beers'] } }) }) as unknown as typeof fetch;
    expect(await lookupBarcode('089924788874')).toMatchObject({ name: 'Yuengling Lager', category: 'Beer', from: 'device' });
  });
});
