import { ageOn, checkAge } from '@/lib/age';

const now = new Date(2026, 11, 4); // Dec 4, 2026

describe('age gate', () => {
  it('counts birthdays correctly', () => {
    expect(ageOn(2005, 12, 4, now)).toBe(21);
    expect(ageOn(2005, 12, 5, now)).toBe(20);
    expect(ageOn(1990, 1, 1, now)).toBe(36);
  });
  it('lets 21+ in and stops under 21', () => {
    expect(checkAge('2005', '12', '4', now)).toBe('ok');
    expect(checkAge('2005', '12', '5', now)).toBe('under');
    expect(checkAge('2010', '6', '1', now)).toBe('under');
  });
  it('rejects dates that are not real', () => {
    expect(checkAge('2001', '2', '30', now)).toBe('invalid');
    expect(checkAge('2001', '13', '1', now)).toBe('invalid');
    expect(checkAge('1800', '1', '1', now)).toBe('invalid');
    expect(checkAge('2030', '1', '1', now)).toBe('invalid');
    expect(checkAge('', '', '', now)).toBe('invalid');
  });
});
