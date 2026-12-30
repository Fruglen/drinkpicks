import { STORE_QUOTES_ON } from '@/lib/flags';
import { getPartyQuotes, QuotesOff } from '@/lib/store-quotes';

test('store quotes stay off until the lawyer check (ticket U1-7), even though the server has them', async () => {
  expect(STORE_QUOTES_ON).toBe(false);
  await expect(getPartyQuotes('any')).rejects.toBeInstanceOf(QuotesOff);
});
