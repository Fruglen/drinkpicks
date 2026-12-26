// What leaves the phone when people share: photos without hidden details, and only a first name in public.
import type { Party } from '@/data/types';

const mockUpload = jest.fn();
const mockUpsert = jest.fn();
const mockInsert = jest.fn();
const mockSave = jest.fn();
const mockManipulate = jest.fn();
const mockRead: string[] = [];

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: { manipulate: (...a: unknown[]) => mockManipulate(...a) },
}));
jest.mock('expo-file-system', () => ({
  File: class {
    uri: string;
    constructor(uri: string) {
      this.uri = uri;
    }
    async bytes() {
      mockRead.push(this.uri);
      return new Uint8Array([1, 2, 3]);
    }
    delete() {}
  },
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'photo-1' }));
jest.mock('@/lib/supabase', () => ({
  supabase: () => ({
    auth: {
      getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }),
      getUser: async () => ({ data: { user: { id: 'u1' } } }),
    },
    storage: { from: () => ({ upload: mockUpload }) },
    from: () => ({
      insert: mockInsert,
      upsert: mockUpsert,
      delete: () => ({ eq: async () => ({ error: null }) }),
    }),
  }),
}));

import { shareParty } from '@/lib/community';
import { addHostPhoto } from '@/lib/invites';
import { firstName } from '@/lib/share-text';

beforeEach(() => {
  jest.clearAllMocks();
  mockRead.length = 0;
  mockUpload.mockResolvedValue({ error: null });
  mockInsert.mockResolvedValue({ error: null });
  mockSave.mockResolvedValue({ uri: 'file:///cache/copy.jpg' });
  mockManipulate.mockReturnValue({ renderAsync: async () => ({ saveAsync: mockSave }) });
  mockUpsert.mockReturnValue({ select: () => ({ single: async () => ({ data: { id: 'r1', share_token: 't1' }, error: null }) }) });
});

test('an album photo is redrawn as a new JPEG, and only that copy is uploaded', async () => {
  await addHostPhoto('inv1', 'file:///picker/IMG_1.HEIC', 'Glen');
  expect(mockManipulate).toHaveBeenCalledWith('file:///picker/IMG_1.HEIC', { maxWidth: 2048, maxHeight: 2048 });
  expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ format: 'jpeg' }));
  expect(mockRead).toEqual(['file:///cache/copy.jpg']);
  expect(mockUpload).toHaveBeenCalledTimes(1);
});

test('a photo that cannot be redrawn is not uploaded at all', async () => {
  mockManipulate.mockReturnValue({ renderAsync: async () => { throw new Error('unreadable'); } });
  await expect(addHostPhoto('inv1', 'file:///picker/IMG_1.HEIC', 'Glen')).rejects.toThrow('unreadable');
  expect(mockUpload).not.toHaveBeenCalled();
  expect(mockInsert).not.toHaveBeenCalled();
});

test('a party link and public list carry the first name only', async () => {
  const party = { id: 'p1', title: 'Game night', dateTime: '2026-12-31T20:00:00.000Z', guestCount: 8, kind: 'other', kindLabel: null, crowd: null } as unknown as Party;
  await shareParty(party, [], { hostName: ' Glen Smith ', city: null, isPublic: true, listTitle: 'Game night list' });
  expect(mockUpsert.mock.calls[0][0].host_name).toBe('Glen');
});

test('first name copes with odd input', () => {
  expect(firstName('Glen')).toBe('Glen');
  expect(firstName('  Ana   Maria Lopez')).toBe('Ana');
  expect(firstName('   ')).toBe('');
});
