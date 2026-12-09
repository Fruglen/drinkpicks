import { inviteFriendText, shareBarText, VISIBILITY_TEXT } from '@/lib/share';

test('visibility lines match the prototype', () => {
  expect(VISIBILITY_TEXT.private).toBe('Only you can see your bar.');
  expect(VISIBILITY_TEXT.friends).toBe('Only friends and groups you add can see it.');
});

test('invite and share texts say 21+ / drink responsibly and carry no prices', () => {
  const invite = inviteFriendText('Glen');
  expect(invite).toContain('Glen uses Drinkpicks');
  expect(invite).toContain('https://fruglen.github.io/drinkpicks/');
  expect(invite).toContain('21+');
  const bar = shareBarText('Glen', Array.from({ length: 8 }, (_, n) => ({ name: `Bottle ${n + 1}` })));
  expect(bar).toContain("Glen's bar on Drinkpicks: 8 bottles.");
  expect(bar).toContain('and 2 more');
  expect(bar).toContain('This is my bar.');
  expect(bar).toContain('Build your own bar in Drinkpicks');
  expect(bar).toContain('https://fruglen.github.io/drinkpicks/');
  expect(bar).toContain('Please drink responsibly.');
  for (const t of [invite, bar]) expect(t).not.toMatch(/\$|price|deal|coupon|order now/i);
});

describe('thank-you notes', () => {
  const { thanksMessage } = jest.requireActual('@/lib/share-text') as typeof import('@/lib/share-text');

  test('to everyone, warm, with the photos link', () => {
    expect(thanksMessage({ tone: 'warm', title: 'Game night', link: 'https://x/i', host: 'Glen Smith' })).toBe(
      'Thank you for coming to Game night. It meant a lot to have you there. Hope you got home safe.\n– Glen\n\nPhotos from the night: https://x/i',
    );
  });

  test('to one guest by first name, with what they brought', () => {
    expect(thanksMessage({ tone: 'short', title: 'Game night', guest: 'Ana Ruiz', brought: ['Hennessy', 'tonic', 'Hennessy'] })).toBe(
      'Ana, thanks for coming to Game night! And for bringing the Hennessy and the tonic.',
    );
    expect(thanksMessage({ tone: 'fun', title: 'Game night', guest: 'Ana', brought: ['ice', 'limes', 'cups'] })).toBe(
      'Ana! Game night was a good one, and you made it better. Thanks for bringing the ice, the limes and the cups. Same time next year?',
    );
  });
});
