import { gridColumns, layoutFor, READABLE } from '@/design/layout';

describe('iPad layout', () => {
  it('keeps the phone layout on phones and narrow iPad windows', () => {
    expect(layoutFor(393, 852)).toMatchObject({ wide: false, columnWidth: 393, landscape: false });
    // Slide Over and a narrow Split View on iPad
    expect(layoutFor(320, 1024).wide).toBe(false);
    expect(layoutFor(507, 834).wide).toBe(false);
  });

  it('uses a centered readable column on wide windows', () => {
    expect(layoutFor(834, 1194)).toMatchObject({ wide: true, columnWidth: READABLE });
    expect(layoutFor(1366, 1024)).toMatchObject({ wide: true, landscape: true, columnWidth: READABLE });
    expect(layoutFor(720, 1000).columnWidth).toBe(720);
  });

  it('adds grid columns instead of stretching tiles', () => {
    expect(gridColumns(393, 4, 150)).toBe(4);
    expect(gridColumns(READABLE, 4, 150)).toBe(5);
    expect(gridColumns(READABLE, 3, 170)).toBe(4);
  });
});
