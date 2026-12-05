import { canonicalCode, codeVariants, expandUpcE, guessCategory, lookupBarcode, lookupOpenFoodFacts, parseSizeMl, teachBarcode } from '@/lib/barcode';

// A fake Supabase client: barcode_product answers from `table`, barcode_tip from `tips`, Edge Functions from `fn`.
type MockSb = { table: Record<string, unknown>[]; tips?: Record<string, unknown>[]; fn: { data: unknown; error: unknown }; invoked: string[]; sent?: { name: string; body: Record<string, unknown> }[] };
let mockSb: null | MockSb = null;
jest.mock('@/lib/supabase', () => ({
  supabase: () =>
    mockSb && {
      from: (t: string) => ({
        select: () => ({
          in: (_c: string, codes: string[]) => {
            const rows = (t === 'barcode_tip' ? mockSb!.tips ?? [] : mockSb!.table).filter((r) => codes.includes(r.barcode as string));
            const res = { limit: async () => ({ data: rows }) };
            return { ...res, order: () => res };
          },
        }),
      }),
      functions: {
        invoke: async (n: string, o: { body: Record<string, unknown> }) => {
          (mockSb!.sent ??= []).push({ name: n, body: o.body });
          if (n === 'barcode-lookup') mockSb!.invoked.push(o.body.barcode as string);
          return mockSb!.fn;
        },
      },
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

  it('turns a short UPC-E into the full UPC-A', () => {
    // Known pairs: 04252614 is 042100005264, 01234565 is 012345000065, 01234531 is 012300000451.
    expect(expandUpcE('04252614')).toBe('042100005264');
    expect(expandUpcE('01234565')).toBe('012345000065');
    expect(expandUpcE('01234531')).toBe('012300000451');
    expect(expandUpcE('5012345678900')).toBeNull();
    expect(codeVariants('04252614')).toEqual(['04252614', '042100005264', '0042100005264']);
  });

  it('spells one product one way for taught barcodes', () => {
    expect(canonicalCode('088076161863')).toBe('0088076161863');
    expect(canonicalCode('0088076161863')).toBe('0088076161863');
    expect(canonicalCode('04252614')).toBe('0042100005264');
    expect(canonicalCode('5099873089798')).toBe('5099873089798');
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
  it('uses a barcode people taught the app before asking the API', async () => {
    mockSb = { table: [], tips: [{ barcode: '0082184000434', name: "Jack Daniel's Tennessee Apple", category: 'Whiskey', size_ml: 750 }], fn: { data: null, error: null }, invoked: [] };
    expect(await lookupBarcode('082184000434')).toMatchObject({ name: "Jack Daniel's Tennessee Apple", category: 'Whiskey', sizeMl: 750, from: 'tip' });
    expect(mockSb.invoked).toEqual([]);
  });
  it('asks the API for a UPC-E in its long form', async () => {
    mockSb = { table: [], fn: { data: { product: null }, error: null }, invoked: [] };
    await lookupBarcode('04252614');
    expect(mockSb.invoked).toEqual(['042100005264']);
  });
  it('teaches a barcode with only the barcode and the bottle', async () => {
    mockSb = { table: [], fn: { data: { ok: true }, error: null }, invoked: [] };
    await teachBarcode('082184000434', { name: " Jack Daniel's Tennessee Apple ", category: 'Whiskey', sizeMl: 750 });
    expect(mockSb.sent).toEqual([{ name: 'barcode-learn', body: { barcode: '0082184000434', name: "Jack Daniel's Tennessee Apple", category: 'Whiskey', size_ml: 750 } }]);
  });
  it('falls back to Open Food Facts on the phone without Supabase', async () => {
    mockSb = null;
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ status: 1, product: { product_name: 'Lager', brands: 'Yuengling', categories_tags: ['en:beers'] } }) }) as unknown as typeof fetch;
    expect(await lookupBarcode('089924788874')).toMatchObject({ name: 'Yuengling Lager', category: 'Beer', from: 'device' });
  });
});
