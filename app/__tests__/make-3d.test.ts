// "Make it 3D": a person's own photo becomes the bottle's 3D picture.
let mockCut: string | null = 'file:///tmp/cut.png';
const mockDeleted: string[] = [];
const mockCalls: { name: string; args: Record<string, unknown> }[] = [];
let mockAnswer: { data: unknown; error: unknown } = { data: 'pending', error: null };
let mockSize = [300, 1200];
const mockKept = jest.fn(async () => {});
jest.mock('../modules/drinkpicks-extras', () => ({ __esModule: true, default: { cutOutBottle: async () => mockCut } }));
jest.mock('expo-file-system', () => ({
  Paths: { document: 'doc' },
  File: class {
    exists = true;
    uri: string;
    constructor(u: string) {
      this.uri = u;
    }
    async base64() {
      return 'iVBORw0KGgoAAAA';
    }
    delete() {
      mockDeleted.push(this.uri);
    }
  },
}));
jest.mock('react-native', () => ({ Image: { getSize: (_u: string, ok: (w: number, h: number) => void) => ok(mockSize[0], mockSize[1]) } }));
jest.mock('@/lib/supabase', () => ({ supabase: () => ({ rpc: async (name: string, args: Record<string, unknown>) => (mockCalls.push({ name, args }), mockAnswer) }) }));
jest.mock('@/data/remote-bottles', () => ({ artKey: (n: string) => (n ? n.toLowerCase() : null), keepOwnCutout: () => mockKept() }));
jest.mock('@/data/brand-bottles', () => ({ brandBottleFor: (n: string) => (n === 'Jameson' ? { slug: 'jameson' } : null) }));

import { bottleShape, labelSays, make3D, offersMake3D } from '@/lib/make-3d';

const LALO = { name: 'Lalo Tequila Blanco', category: 'Tequila', sizeMl: 750 };
const SHOT = { uri: 'file:///tmp/photo.jpg', lines: ['LALO', 'TEQUILA', 'BLANCO'] };

beforeEach(() => {
  mockCut = 'file:///tmp/cut.png';
  mockAnswer = { data: 'pending', error: null };
  mockSize = [300, 1200];
  mockCalls.length = 0;
  mockDeleted.length = 0;
  mockKept.mockClear();
});

test('sends only the cut-out, keeps it on the shelf and deletes the temporary file', async () => {
  expect(await make3D(LALO, SHOT)).toBe('sent');
  expect(mockCalls).toEqual([{ name: 'send_bottle_photo', args: { p_key: 'lalo tequila blanco', p_name: LALO.name, p_category: 'Tequila', p_size_ml: 750, p_photo: 'iVBORw0KGgoAAAA' } }]);
  expect(mockKept).toHaveBeenCalledTimes(1);
  expect(mockDeleted).toEqual(['file:///tmp/cut.png']);
});

test('nothing is sent when the label is another bottle, no bottle stands out, or it is not whole', async () => {
  expect(await make3D(LALO, { ...SHOT, lines: ['SMIRNOFF', 'VODKA'] })).toBe('wrong_label');
  mockCut = null;
  expect(await make3D(LALO, SHOT)).toBe('no_bottle');
  mockCut = 'file:///tmp/cut.png';
  mockSize = [900, 1000];
  expect(await make3D(LALO, SHOT)).toBe('not_straight');
  expect(mockCalls).toHaveLength(0);
});

test('says so when it did not send, or the bottle is already made', async () => {
  mockAnswer = { data: null, error: null };
  expect(await make3D(LALO, SHOT)).toBe('offline');
  mockAnswer = { data: 'done', error: null };
  expect(await make3D(LALO, SHOT)).toBe('made');
  expect(mockKept).not.toHaveBeenCalled();
});

test('is offered only when no real picture was found', () => {
  expect(offersMake3D('Lalo', { status: 'not_found' })).toBe(true);
  expect(offersMake3D('Lalo', { status: 'pending' })).toBe(false);
  expect(offersMake3D('Lalo', { status: 'done' })).toBe(false);
  expect(offersMake3D('Jameson', { status: 'not_found' })).toBe(false);
});

test('label and shape checks', () => {
  expect(labelSays(['Lalo'], 'Lalo Tequila Blanco')).toBe(true);
  expect(labelSays([], 'Lalo Tequila Blanco')).toBe(false);
  expect(bottleShape(300, 1200)).toBe(true);
  expect(bottleShape(300, 400)).toBe(false);
});
