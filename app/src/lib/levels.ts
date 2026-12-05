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

// Beer, seltzer and cider come in packs. They are counted, not measured: level = cans left / pack size.
export const COUNT_KINDS = ['Beer', 'Seltzer', 'Cider'] as const;
export const isCountKind = (category: string | null | undefined) => (COUNT_KINDS as readonly string[]).includes(category ?? '');
export const PACK_SIZES = [1, 4, 6, 12, 18, 24, 30] as const;
/** Cans or bottles left in a pack. */
export const leftOf = (level: number, pack: number) => Math.round(clampLevel(level) * pack);
/** The stored level for a count. */
export const levelOf = (left: number, pack: number) => (pack > 0 ? Math.min(1, Math.max(0, left / pack)) : 0);
const packOk = (pack: number | null | undefined): pack is number => !!pack && pack > 0;

/** Short status like the prototype: "Empty", "Low · 15%", "Full", "60% left". Packs: "8 left", "Full pack". */
export function statusText(level: number, pack?: number | null): string {
  if (packOk(pack)) {
    const left = leftOf(level, pack);
    if (left <= 0) return 'None left';
    if (left >= pack && pack > 1) return 'Full pack';
    return clampLevel(level) < LOW ? `Low · ${left} left` : `${left} left`;
  }
  const l = clampLevel(level);
  const pct = Math.round(l * 100);
  if (l <= 0) return 'Empty';
  if (l < LOW) return `Low · ${pct}%`;
  if (l >= 1) return 'Full';
  return `${pct}% left`;
}

/** Long status for VoiceOver: "15 percent left, low". Packs: "8 of 12 left". */
export function spokenStatus(level: number, pack?: number | null): string {
  if (packOk(pack)) {
    const left = leftOf(level, pack);
    return left <= 0 ? 'none left' : `${left} of ${pack} left${clampLevel(level) < LOW ? ', low' : ''}`;
  }
  const l = clampLevel(level);
  const pct = Math.round(l * 100);
  if (l <= 0) return 'empty';
  if (l >= 1) return 'full';
  return `${pct} percent left${l < LOW ? ', low' : ''}`;
}

export function bottleA11yLabel(name: string, category: string, level: number, pack?: number | null): string {
  return `${name}, ${category.toLowerCase()}, ${spokenStatus(level, pack)}`;
}

/** Big status line on Bottle detail. */
export function levelHeadline(level: number, pack?: number | null): string {
  if (packOk(pack)) {
    const left = leftOf(level, pack);
    if (left <= 0) return 'All gone';
    return pack === 1 ? '1 left' : `${left} of ${pack} left`;
  }
  const l = clampLevel(level);
  if (l <= 0) return 'Empty';
  if (l < LOW) return 'Running low';
  if (l >= 1) return 'Full';
  return `About ${Math.round(l * 100)}% left`;
}
