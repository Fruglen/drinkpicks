// iPad and wide windows. On a phone (or an iPad app in Slide Over / a narrow Split View) everything stays
// the phone layout. When the window is wide, content sits in a centered readable column like iOS's
// readable content guide, grids gain columns instead of stretching tiles, and sheets become centered cards.
import { useWindowDimensions } from 'react-native';

/** Window width where the wide (iPad) layout starts. A half-screen Split View on an 11" iPad is below it. */
export const WIDE_AT = 700;
/** Widest the readable column gets. */
export const READABLE = 760;
/** Side padding of the column, same as the phone. */
export const GUTTER = 20;

export type Layout = {
  width: number;
  height: number;
  wide: boolean;
  landscape: boolean;
  /** Width of the readable column, gutters included. */
  columnWidth: number;
};

export function layoutFor(width: number, height: number): Layout {
  const wide = width >= WIDE_AT;
  return { width, height, wide, landscape: width > height, columnWidth: wide ? Math.min(width, READABLE) : width };
}

export function useLayout(): Layout {
  const { width, height } = useWindowDimensions();
  return layoutFor(width, height);
}

/** Columns for a tile grid: the phone's count, more on wide windows so tiles keep their size. */
export function gridColumns(width: number, phoneColumns: number, tileTarget: number): number {
  if (width < WIDE_AT) return phoneColumns;
  return Math.max(phoneColumns, Math.floor(width / tileTarget));
}

/** React Native Modals only rotate with the iPad when they list every orientation. */
export const MODAL_ORIENTATIONS = ['portrait', 'portrait-upside-down', 'landscape-left', 'landscape-right'] as const;
