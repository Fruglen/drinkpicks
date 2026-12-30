// Bar value and an insurance list (future feature 44). Uses only the prices the person typed in
// themselves ("Price paid"), which only they see. Drinkpicks never looks up or shows store prices.
import type { BarItem } from '@/data/types';

export type BarValue = {
  /** What they paid for the bottles that have a price, added up. */
  paid: number;
  priced: number;
  /** Bottles with no price typed in, so the total is only part of the bar. */
  unpriced: number;
};

export function barValue(bar: BarItem[]): BarValue {
  const real = bar.filter((b) => !b.isSample);
  const priced = real.filter((b) => b.pricePaid != null && b.pricePaid > 0);
  return {
    paid: Math.round(priced.reduce((s, b) => s + (b.pricePaid ?? 0), 0) * 100) / 100,
    priced: priced.length,
    unpriced: real.length - priced.length,
  };
}

/** A CSV cell: quoted when it holds a comma, quote or line break; formulas made safe for spreadsheets. */
export function csvCell(v: string | number | null | undefined): string {
  if (v == null) return '';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const percent = (level: number) => `${Math.round(Math.max(0, Math.min(1, level)) * 100)}%`;
const size = (b: BarItem) => (b.packSize ? `${b.packSize}-pack` : b.sizeMl ? `${b.sizeMl} ml` : '');

/** One row per bottle, for an insurer or a home inventory. Sorted by kind, then name. */
export function inventoryCsv(bar: BarItem[]): string {
  const rows = bar
    .filter((b) => !b.isSample)
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))
    .map((b) => [b.name, b.category, size(b), percent(b.level), b.pricePaid != null && b.pricePaid > 0 ? b.pricePaid.toFixed(2) : '', b.boughtAtStore ?? '', b.addedAt.slice(0, 10), b.location ?? '', b.notes ?? '']);
  const head = ['Bottle', 'Kind', 'Size', 'How full', 'Price paid (USD)', 'Bought at', 'Added', 'Where it is', 'Notes'];
  return [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
