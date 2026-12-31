import { opensScreen } from '@/lib/notification-links';

const ID = '00000000-0000-4000-8000-0000000000e1';

test('opens the screens our alerts point at', () => {
  for (const url of ['/parties', '/weekend-check', '/party/new', '/bar-stats', '/party/abc_1-2/invite/guests', '/party/abc/quotes', '/party/abc/share', `/public-party/${ID}`]) {
    expect(opensScreen(url)).toBe(true);
  }
});

test('ignores anything else', () => {
  for (const url of [undefined, 5, '', '/settings', 'https://example.com', '/party/abc/delete', '/party/../x/share', '/public-party/abc', `/public-party/${ID}/x`, '/party/abc/share\n']) {
    expect(opensScreen(url)).toBe(false);
  }
});
