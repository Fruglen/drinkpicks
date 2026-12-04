// Fill level helpers. Pure functions, unit tested.
export type Bucket = 'full' | 'half' | 'low' | 'empty';
export const BUCKETS: readonly Bucket[] = ['full', 'half', 'low', 'empty'];
export const BUCKET_LABEL: Record<Bucket, string> = { full: 'Full', half: 'Half', low: 'Low', empty: 'Empty' };
export const BUCKET_LEVEL: Record<Bucket, number> = { full: 1, half: 0.5, low: 0.15, empty: 0 };
export const LOW = 0.25;

export function clampLevel(level: number): number {
  if (!Number.isFinite(level)) return 0;
  return Math.min(1, Math.max(0, Math.round(level * 100) / 100));
}

export function bucketFor(level: number): Bucket {
  const l = clampLevel(level);
  if (l <= 0) return 'empty';
  if (l < LOW) return 'low';
  if (l < 0.75) return 'half';
  return 'full';
}

export const isLow = (level: number) => clampLevel(level) < LOW;
export const isEmpty = (level: number) => clampLevel(level) <= 0;
export const needsRestock = (level: number) => isLow(level);

/** Short status like the prototype: "Empty", "Low · 15%", "Full", "60% left". */
export function statusText(level: number): string {
  const l = clampLevel(level);
  const pct = Math.round(l * 100);
  if (l <= 0) return 'Empty';
  if (l < LOW) return `Low · ${pct}%`;
  if (l >= 1) return 'Full';
  return `${pct}% left`;
}

/** Long status for VoiceOver: "15 percent left, low". */
export function spokenStatus(level: number): string {
  const l = clampLevel(level);
  const pct = Math.round(l * 100);
  if (l <= 0) return 'empty';
  if (l >= 1) return 'full';
  return `${pct} percent left${l < LOW ? ', low' : ''}`;
}

export function bottleA11yLabel(name: string, category: string, level: number): string {
  return `${name}, ${category.toLowerCase()}, ${spokenStatus(level)}`;
}

/** Big status line on Bottle detail. */
export function levelHeadline(level: number): string {
  const l = clampLevel(level);
  if (l <= 0) return 'Empty';
  if (l < LOW) return 'Running low';
  if (l >= 1) return 'Full';
  return `About ${Math.round(l * 100)}% left`;
}
