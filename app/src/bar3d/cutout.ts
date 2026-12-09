// The outline of a brand bottle, read from its see-through picture (the brand bottles are cut out
// ahead of time, see tools/brand-bottles). Each row's width becomes the 3D bottle's radius at that
// height, so the 3D bottle has the real bottle's shape and the picture fits it exactly.
// Pure code on plain pixels, so it runs in the bar's WebView and in tests alike.

export type Cutout = {
  /** Rows from the base (0) to the top (last). v: 0 at the picture's top, 1 at its bottom. c, hw: centre and half width, as parts of the picture's width. */
  rows: { v: number; c: number; hw: number }[];
  /** Height of the bottle in the picture against its widest point (tall bottles are about 3). */
  aspect: number;
};

/** The bottle's outline from the picture's alpha (RGBA pixels, w by h). Null when there is no bottle. */
export function alphaCutout(d: ArrayLike<number>, w: number, h: number): Cutout | null {
  const raw: { v: number; c: number; hw: number }[] = [];
  for (let y = 0; y < h; y++) {
    let l = -1, r = -1;
    for (let x = 0; x < w; x++)
      if (d[(y * w + x) * 4 + 3] > 127) {
        if (l < 0) l = x;
        r = x;
      }
    if (l < 0) continue;
    raw.push({ v: (y + 0.5) / h, c: (l + r + 1) / 2 / w, hw: (r - l + 1) / 2 / w });
  }
  if (raw.length < 8) return null;
  // Soften the pixel steps a little (1-2-1 over neighbouring rows), keeping the very top and base.
  const rows = raw.map((p, i) => {
    if (i === 0 || i === raw.length - 1) return p;
    const a = raw[i - 1], b = raw[i + 1];
    return { v: p.v, c: (a.c + 2 * p.c + b.c) / 4, hw: (a.hw + 2 * p.hw + b.hw) / 4 };
  });
  // Square off the top and the base at the picture's edges, so the bottle stands flat.
  const top = rows[0], base = rows[rows.length - 1];
  rows.unshift({ v: Math.max(0, top.v - 0.5 / h), c: top.c, hw: top.hw });
  rows.push({ v: Math.min(1, base.v + 0.5 / h), c: base.c, hw: base.hw });
  rows.reverse();
  const widest = Math.max(...rows.map((r) => r.hw)) * 2 * w;
  const tall = (rows[0].v - rows[rows.length - 1].v) * h;
  return { rows, aspect: tall / widest };
}
