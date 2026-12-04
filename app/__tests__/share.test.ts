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
  expect(bar).toContain('Please drink responsibly.');
  for (const t of [invite, bar]) expect(t).not.toMatch(/\$|price|deal|coupon|order now/i);
});
