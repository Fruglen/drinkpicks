import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { STORE_QUOTES_ON } from '@/lib/flags';

const read = (p: string) => readFileSync(join(__dirname, '../..', p), 'utf8');

// Apple compares the app with its listing, so the switch and these texts change together.
test('the listing, review notes, privacy page and terms say whether store quotes are on', () => {
  expect(/STORE QUOTES/.test(read('app-store/README.md'))).toBe(STORE_QUOTES_ON);
  expect(/If you ask stores for quotes/.test(read('docs/privacy/index.html'))).toBe(STORE_QUOTES_ON);
  expect(/store quotes/i.test(read('docs/terms/index.html'))).toBe(STORE_QUOTES_ON);
});
