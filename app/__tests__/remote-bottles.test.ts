// 3D bottles made on request: which bottles are asked for, and how a finished one comes back.
const mockFiles = new Map<string, string>();
jest.mock('expo-file-system', () => ({
  Paths: { document: 'doc' },
  File: class {
    uri: string;
    constructor(dir: string, name: string) {
      this.uri = `${dir}/${name}`;
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    async text() {
      return mockFiles.get(this.uri)!;
    }
    async write(s: string) {
      mockFiles.set(this.uri, s);
    }
  },
}));

type Row = { key: string; status: string; h: number | null; n: number | null; d: number | null; image_webp: string | null };
const mockTable = new Map<string, Row>();
const mockRpcCalls: Record<string, unknown>[] = [];
const mockFake = {
  from: () => ({
    select: (cols: string) => ({
      in: async (_c: string, keys: string[]) => ({
        data: keys.filter((k) => mockTable.has(k)).map((k) => (cols.includes('image_webp') ? { key: k, image_webp: mockTable.get(k)!.image_webp } : { ...mockTable.get(k)!, image_webp: undefined })),
        error: null,
      }),
    }),
  }),
  rpc: async (_name: string, args: Record<string, unknown>) => {
    mockRpcCalls.push(args);
    const k = args.p_key as string;
    if (!mockTable.has(k)) mockTable.set(k, { key: k, status: 'pending', h: null, n: null, d: null, image_webp: null });
    return { data: mockTable.get(k)!.status, error: null };
  },
};
jest.mock('@/lib/supabase', () => ({ supabase: () => mockFake }));

import { artKey, artOnItsWay, remoteArtFor, resetRemoteArt } from '@/data/remote-bottles';

beforeEach(() => {
  mockTable.clear();
  mockFiles.clear();
  mockRpcCalls.length = 0;
  resetRemoteArt();
});

describe('3D bottles made on request', () => {
  it('uses the same key as the bottle names', () => {
    expect(artKey('Woodinville Straight Bourbon Whiskey 750ml')).toBe('woodinville');
    expect(artKey('Jameson Black Barrel')).toBe('jameson black barrel');
    expect(artKey('')).toBeNull();
    expect(artKey('!!!')).toBeNull();
  });

  it('asks once for a bottle with no picture, never for one the app already has', async () => {
    const r = await remoteArtFor([{ name: 'Jameson Black Barrel', category: 'Whiskey' }, { name: 'Jameson Irish Whiskey' }]);
    expect(mockRpcCalls.map((a) => a.p_key)).toEqual(['jameson black barrel']);
    expect(artOnItsWay(r['jameson black barrel'])).toBe(true);
    expect(r['jameson']).toBeUndefined();
    await remoteArtFor([{ name: 'Jameson Black Barrel' }]);
    expect(mockRpcCalls).toHaveLength(1);
  });

  it('brings a finished bottle back as a picture and keeps a copy on the phone', async () => {
    mockTable.set('jameson black barrel', { key: 'jameson black barrel', status: 'done', h: 0.3, n: 2, d: 1, image_webp: 'UklGRg' });
    const r = await remoteArtFor([{ name: 'Jameson Black Barrel Irish Whiskey' }]);
    expect(r['jameson black barrel']).toEqual({ status: 'done', h: 0.3, n: 2, d: 1, data: 'data:image/webp;base64,UklGRg' });
    expect(mockRpcCalls).toHaveLength(0);
    resetRemoteArt();
    mockTable.clear();
    const again = await remoteArtFor([{ name: 'Jameson Black Barrel' }]);
    expect(again['jameson black barrel']?.data).toBe('data:image/webp;base64,UklGRg');
  });

  it('a bottle with no clean photo stays a plate with nothing on its way', async () => {
    mockTable.set('jameson black barrel', { key: 'jameson black barrel', status: 'not_found', h: null, n: null, d: null, image_webp: null });
    const r = await remoteArtFor([{ name: 'Jameson Black Barrel' }]);
    expect(artOnItsWay(r['jameson black barrel'])).toBe(false);
  });
});
