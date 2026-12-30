/** @jest-environment node */
import type { BarItem } from '@/data/types';
import { barValue, csvCell, inventoryCsv } from '@/lib/bar-inventory';

function item(p: Partial<BarItem> & { id: string; name: string; category: string }): BarItem {
  return {
    catalogId: null, level: 1, packSize: null, sizeMl: 750, status: 'full', boughtAtStore: null, pricePaid: null, imageUri: null, rating: null, notes: null,
    isSample: false, visibleToFriends: false, addedAt: '2026-05-04T10:00:00Z', updatedAt: '2026-05-04T10:00:00Z', location: null, ...p,
  } as BarItem;
}

describe('bar value and insurance list', () => {
  const bar = [
    item({ id: 'a', name: 'Macallan 12', category: 'Whiskey', pricePaid: 79.99, boughtAtStore: "Spec's", location: 'Bar cart' }),
    item({ id: 'b', name: 'Don Julio, Blanco', category: 'Tequila', pricePaid: 45.5, level: 0.4, notes: 'Gift from "Ana"' }),
    item({ id: 'c', name: 'Lone Star', category: 'Beer', packSize: 12, sizeMl: 355 }),
    item({ id: 's', name: 'Sample', category: 'Rum', pricePaid: 999, isSample: true }),
  ];

  it('adds up only the prices the person typed in', () => {
    expect(barValue(bar)).toEqual({ paid: 125.49, priced: 2, unpriced: 1 });
  });

  it('writes one row per real bottle, sorted by kind', () => {
    const lines = inventoryCsv(bar).trim().split('\r\n');
    expect(lines[0]).toBe('Bottle,Kind,Size,How full,Price paid (USD),Bought at,Added,Where it is,Notes');
    expect(lines).toHaveLength(4);
    expect(lines[1]).toBe('Lone Star,Beer,12-pack,100%,,,2026-05-04,,');
    expect(lines[2]).toBe('"Don Julio, Blanco",Tequila,750 ml,40%,45.50,,2026-05-04,,"Gift from ""Ana"""');
    expect(lines[3]).toBe("Macallan 12,Whiskey,750 ml,100%,79.99,Spec's,2026-05-04,Bar cart,");
  });

  it('keeps spreadsheet formulas from running', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('-5')).toBe("'-5");
    expect(csvCell(null)).toBe('');
  });
});
