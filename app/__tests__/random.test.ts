import { randomString, randomUuid } from '@/lib/random';

describe('secure random ids', () => {
  it('makes version 4 ids that do not repeat', () => {
    const ids = new Set(Array.from({ length: 2000 }, () => randomUuid()));
    expect(ids.size).toBe(2000);
    for (const id of [...ids].slice(0, 50)) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('makes letter and digit strings of the asked length', () => {
    const s = randomString(32);
    expect(s).toMatch(/^[A-Za-z0-9]{32}$/);
    expect(randomString(32)).not.toBe(s);
  });
});
