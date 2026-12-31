import { firstDay, hourFor, openHours, partyHourLabel, partyStart } from '@/lib/party-when';

const at = (h: number, m = 0) => new Date(2026, 11, 31, h, m);

describe('planning a party for today', () => {
  it('offers today until the last start hour begins', () => {
    expect(firstDay(at(9))).toBe(0);
    expect(firstDay(at(22, 59))).toBe(0);
    expect(firstDay(at(23))).toBe(1);
  });

  it('hides hours that have begun, only for today', () => {
    expect(openHours(0, at(19, 30))).toEqual([20, 21, 22, 23]);
    expect(openHours(0, at(9))).toEqual([17, 18, 19, 20, 21, 22, 23]);
    expect(openHours(1, at(19, 30))).toHaveLength(7);
  });

  it('moves a passed hour to the next open one', () => {
    expect(hourFor(0, 20, at(21, 5))).toBe(22);
    expect(hourFor(0, 20, at(12))).toBe(20);
    expect(hourFor(3, 20, at(21, 5))).toBe(20);
    expect(hourFor(0, 20, at(23, 10))).toBeNull();
  });

  it('starts on the right calendar day, over a new year', () => {
    expect(partyStart(0, 22, at(18))).toEqual(new Date(2026, 11, 31, 22));
    expect(partyStart(1, 20, at(18))).toEqual(new Date(2027, 0, 1, 20));
  });

  it('labels hours the way people say them', () => {
    expect(partyHourLabel(17)).toBe('5 PM');
    expect(partyHourLabel(23)).toBe('11 PM');
  });
});
