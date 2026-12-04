const mockStore = new Map<string, string>();
const mockSent: unknown[][] = [];
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => mockStore.get(k) ?? null,
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
    removeItem: async (k: string) => void mockStore.delete(k),
  },
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.0.0' } } }));
jest.mock('@/lib/supabase', () => ({
  supabase: () => ({ rpc: async (_n: string, a: { events: unknown[] }) => { mockSent.push(a.events); return { error: null }; } }),
}));

import { cleanProps, flush, isAnalyticsOn, screenName, setAnalyticsOn, track } from '@/lib/analytics';

const settle = () => new Promise((r) => setTimeout(r, 0));

describe('analytics', () => {
  it('keeps only short plain props, never typed text', () => {
    expect(cleanProps({ kind: 'wedding', found: true, items: 3, name: 'Hennessy VS 750ml', 'Bad Key': 'x', note: 'my friend Ada' })).toEqual({ kind: 'wedding', found: true, items: 3 });
  });
  it('names screens without groups or ids', () => {
    expect(screenName(['(tabs)', 'bar'])).toBe('/bar');
    expect(screenName(['party', '[id]', 'claim', '[itemId]'])).toBe('/party/[id]/claim/[itemId]');
  });
  it('sends events with a random install id and no account data', async () => {
    track('bottle_added', { via: 'scan' });
    await settle();
    await flush();
    const ev = mockSent.flat()[0] as Record<string, unknown>;
    expect(ev).toMatchObject({ name: 'bottle_added', props: { via: 'scan' }, app_version: '1.0.0', os: 'ios' });
    expect(String(ev.install_id)).toMatch(/^[A-Za-z0-9]{24}$/);
    expect(Object.keys(ev).sort()).toEqual(['app_version', 'at', 'install_id', 'name', 'os', 'props', 'screen', 'session_id']);
  });
  it('sends nothing after opting out, and forgets the install id', async () => {
    mockSent.length = 0;
    await setAnalyticsOn(false);
    expect(await isAnalyticsOn()).toBe(false);
    expect(mockStore.has('analytics_install_id')).toBe(false);
    track('party_created', { kind: 'birthday' });
    await settle();
    await flush();
    expect(mockSent).toEqual([]);
    await setAnalyticsOn(true);
    expect(await isAnalyticsOn()).toBe(true);
  });
});
