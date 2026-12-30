import { render, screen } from '@testing-library/react-native';

// The first render loads many modules; give it time on a busy machine.
jest.setTimeout(30_000);

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const anim = { duration: () => anim, delay: () => anim, springify: () => anim };
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (c: unknown) => c },
    FadeInDown: anim, FadeIn: anim, FadeOut: anim, LinearTransition: anim,
    useReducedMotion: () => true, useSharedValue: (v: unknown) => ({ value: v, get: () => v, set: () => {} }),
    useAnimatedStyle: () => ({}), withTiming: (v: unknown) => v, withSequence: (...v: unknown[]) => v[0], withSpring: (v: unknown) => v,
  };
});
jest.mock('react-native-safe-area-context', () => {
  const inset = { top: 0, right: 0, bottom: 0, left: 0 };
  return { SafeAreaProvider: ({ children }: { children: unknown }) => children, SafeAreaView: ({ children }: { children: unknown }) => children, useSafeAreaInsets: () => inset, useSafeAreaFrame: () => ({ x: 0, y: 0, width: 393, height: 852 }) };
});
jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() }, useLocalSearchParams: jest.fn(() => ({ recipe: 'margarita', servings: '10' })), useFocusEffect: jest.fn() }));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn() }));
jest.mock('@/lib/feel', () => ({ selectHaptic: jest.fn(), successHaptic: jest.fn(), tapHaptic: jest.fn(), warnHaptic: jest.fn() }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(async () => true), shareAsync: jest.fn() }));
jest.mock('@/lib/useNow', () => ({ useNow: () => Date.parse('2026-12-30T15:00:00Z') }));
let mockQueryData: unknown = undefined;
jest.mock('@/state/useQuery', () => ({ useQuery: () => mockQueryData }));

describe('new screens render', () => {
  it('batch calculator shows the margarita for 10', async () => {
    const Batch = require('@/app/batch').default;
    await render(<Batch />);
    expect(await screen.findByText('Margarita')).toBeTruthy();
    expect(screen.getByText('20 oz · 2½ cups')).toBeTruthy();
    expect(screen.getByText('Cold water')).toBeTruthy();
  });

  const { useStore } = require('@/state/store');
  const bottle = (id: string, name: string, category: string, extra: object = {}) => ({
    id, catalogId: null, name, category, sizeMl: 750, packSize: null, level: 1, status: 'full', boughtAtStore: null, pricePaid: null, imageUri: null,
    rating: null, notes: null, visibleToFriends: false, isSample: false, addedAt: '2026-06-01T10:00:00Z', updatedAt: '2026-06-01T10:00:00Z', location: null, ...extra,
  });

  it('Wrapped shows the year card', async () => {
    useStore.setState({ bar: [bottle('a', 'Don Julio Blanco', 'Tequila', { rating: 5 }), bottle('b', 'Buffalo Trace', 'Whiskey')], parties: [] });
    const Wrapped = require('@/app/wrapped').default;
    await render(<Wrapped />);
    expect(screen.getByText('Your 2026 at the bar')).toBeTruthy();
    expect(screen.getByText('bottles added to your bar')).toBeTruthy();
    expect(screen.getByText('Share my Wrapped')).toBeTruthy();
  });

  it('host gift helper lists ideas from a friend\'s bar', async () => {
    const router = require('expo-router');
    router.useLocalSearchParams.mockReturnValue({ id: 'f1' });
    useStore.setState({ friends: [{ id: 'f1', name: 'Ana', initials: 'AN', color: null, isSample: false, partyCount: 0, createdAt: '', bar: [{ name: 'Jameson', category: 'Whiskey', level: 0 }, { name: "Maker's Mark", category: 'Whiskey', level: 1 }] }], wishlist: [] });
    const Gift = require('@/app/gift/[id]').default;
    await render(<Gift />);
    expect(screen.getByText('A bottle for Ana')).toBeTruthy();
    expect(screen.getByText('Jameson')).toBeTruthy();
    expect(screen.getByText('Empty on their shelf')).toBeTruthy();
  });

  it('tasting night ranks scored drinks', async () => {
    const router = require('expo-router');
    router.useLocalSearchParams.mockReturnValue({ id: 'p1' });
    useStore.setState({ parties: [{ id: 'p1', title: 'Whiskey night', dateTime: '2026-12-31T02:00:00Z', isMine: true, isSample: false, guestCount: 4, kind: 'other' }] });
    const item = (id: string, name: string) => ({ id, partyId: 'p1', name, category: 'Whiskey', imageKey: null, qty: 1, unit: null, source: 'from_bar', claimedBy: null, barItemId: null, wentFast: false, rating: null, sort: 0 });
    mockQueryData = { items: [item('a', 'Buffalo Trace'), item('b', 'Eagle Rare')], guests: [], scores: [{ id: 's', partyId: 'p1', itemId: 'b', taster: 'You', score: 5, note: null, updatedAt: '' }] };
    const Tasting = require('@/app/party/[id]/tasting').default;
    await render(<Tasting />);
    expect(screen.getByText('Score cards')).toBeTruthy();
    expect(screen.getByText('★ 5.0')).toBeTruthy();
  });
});
