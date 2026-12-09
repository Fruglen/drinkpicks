// Finds the bottle in a real product photo, so the 3D bar can build that exact bottle: its outline
// (the real shape) and the photo itself as its skin (the real label). Pure code on plain pixels,
// so it runs in the bar's WebView and in tests alike.
//
// How: the background is whatever joins the left and right edges (and the corners) in one smooth
// run of similar colour. Everything else is the bottle. Each row of the bottle gives its width,
// which becomes the radius of the 3D bottle at that height.

export type Cutout = {
  /** Rows from the base (0) to the top (last). */
  rows: { v: number; c: number; hw: number }[];
  /** Height of the bottle in the photo against its widest point (tall bottles are about 3). */
  aspect: number;
  /** How clean the background is: 1 when everything around the bottle is plain background. */
  clean: number;
  /** 1 where the bottle is, 0 for background, one byte per pixel of the photo as given. */
  mask: Uint8Array;
};

type Rgb = [number, number, number];
const dist = (d: ArrayLike<number>, i: number, c: Rgb) => Math.abs(d[i] - c[0]) + Math.abs(d[i + 1] - c[1]) + Math.abs(d[i + 2] - c[2]);

/** The few colours of the photo's background, from its side edges and corners. */
function edgePalette(d: ArrayLike<number>, w: number, h: number): Rgb[] {
  const px: number[] = [];
  for (let y = 0; y < h; y++) for (const x of [0, 1, w - 2, w - 1]) px.push((y * w + x) * 4);
  const corner = Math.max(2, Math.round(w * 0.12));
  for (const y of [0, 1, h - 2, h - 1]) for (let x = 0; x < w; x++) if (x < corner || x >= w - corner) px.push((y * w + x) * 4);
  const groups: { c: Rgb; n: number }[] = [];
  for (const i of px) {
    const g = groups.find((g) => dist(d, i, g.c) < 48);
    if (g) {
      g.n++;
      // Running mean keeps each group centred on its colour.
      g.c = [g.c[0] + (d[i] - g.c[0]) / g.n, g.c[1] + (d[i + 1] - g.c[1]) / g.n, g.c[2] + (d[i + 2] - g.c[2]) / g.n];
    } else groups.push({ c: [d[i], d[i + 1], d[i + 2]], n: 1 });
  }
  return groups.filter((g) => g.n >= px.length * 0.03).map((g) => g.c);
}

function median(a: number[]) {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[s.length >> 1] : 0;
}

function smooth(a: number[], r: number) {
  return a.map((_, i) => median(a.slice(Math.max(0, i - r), i + r + 1)));
}

/**
 * The bottle's outline in an RGBA photo, or null when the photo does not show one bottle clearly
 * (a pack, a box, a busy shop shelf). Best on a photo about 200 to 300 pixels tall.
 */
export function findBottle(d: ArrayLike<number>, w: number, h: number): Cutout | null {
  if (w < 16 || h < 32) return null;
  const pal = edgePalette(d, w, h);
  if (!pal.length) return null;
  const n = w * h;
  const bg = new Uint8Array(n);
  const near = (i: number) => pal.some((c) => dist(d, i * 4, c) < 70);
  const stack: number[] = [];
  const seed = (i: number) => {
    if (!bg[i] && near(i)) {
      bg[i] = 1;
      stack.push(i);
    }
  };
  for (let y = 0; y < h; y++) {
    seed(y * w);
    seed(y * w + w - 1);
  }
  for (let x = 0; x < w; x++) {
    seed(x);
    seed((h - 1) * w + x);
  }
  // Grow through small steps of colour only, so the fill stops at the bottle's edge.
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
      if (j < 0 || j >= n || bg[j]) continue;
      if (dist(d, i * 4, [d[j * 4], d[j * 4 + 1], d[j * 4 + 2]]) < 26 && near(j)) {
        bg[j] = 1;
        stack.push(j);
      }
    }
  }
  // The biggest single piece that is not background is the bottle.
  const comp = new Int32Array(n).fill(-1);
  let best = -1, bestSize = 0;
  for (let s = 0, id = 0; s < n; s++) {
    if (bg[s] || comp[s] >= 0) continue;
    let size = 0;
    comp[s] = id;
    stack.push(s);
    while (stack.length) {
      const i = stack.pop()!;
      size++;
      const x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w])
        if (j >= 0 && j < n && !bg[j] && comp[j] < 0) {
          comp[j] = id;
          stack.push(j);
        }
    }
    if (size > bestSize) {
      best = id;
      bestSize = size;
    }
    id++;
  }
  if (best < 0 || bestSize < n * 0.05) return null;
  const L: number[] = [], R: number[] = [], Y: number[] = [];
  let touching = 0;
  for (let y = h - 1; y >= 0; y--) {
    let l = -1, r = -1;
    for (let x = 0; x < w; x++)
      if (comp[y * w + x] === best) {
        if (l < 0) l = x;
        r = x;
      }
    if (l < 0) continue;
    // A row only counts if it is mostly bottle (not a thin thread of a reflection).
    let filled = 0;
    for (let x = l; x <= r; x++) if (comp[y * w + x] === best) filled++;
    if (filled < (r - l + 1) * 0.6 && r - l > 4) continue;
    if (l <= 1 && r >= w - 2) touching++;
    L.push(l);
    R.push(r + 1);
    Y.push(y);
  }
  const top = Y[Y.length - 1], base = Y[0];
  const objH = base - top + 1;
  if (Y.length < h * 0.4 || objH < h * 0.5) return null;
  if (touching > Y.length * 0.08) return null;
  const sl = smooth(L, 3), sr = smooth(R, 3);
  const widths = sl.map((l, i) => sr[i] - l);
  const maxW = Math.max(...widths);
  const aspect = objH / maxW;
  if (aspect < 1.15 || aspect > 7.5) return null;
  // A bottle stands straight: its middle line hardly moves from row to row.
  const centres = sl.map((l, i) => (l + sr[i]) / 2);
  const mid = median(centres);
  const off = centres.reduce((s, c) => s + Math.abs(c - mid), 0) / centres.length;
  if (off > maxW * 0.12) return null;
  // The body is never much narrower than the neck: a wider top means a box lid, a glass or a hand.
  const q = Math.max(1, Math.floor(widths.length / 5));
  if (median(widths.slice(-q)) > median(widths.slice(0, 2 * q)) * 1.25) return null;
  // About 64 rows, base to top, the edge pulled in a hair so no background shows on the rim.
  const step = Math.max(1, Math.floor(Y.length / 64));
  const rows: Cutout['rows'] = [];
  for (let i = 0; i < Y.length; i += step) rows.push({ v: (Y[i] + 0.5) / h, c: centres[i] / w, hw: (Math.max(0, widths[i] - 1.2) / 2) / w });
  const last = Y.length - 1;
  if (rows[rows.length - 1].v !== (Y[last] + 0.5) / h) rows.push({ v: (Y[last] + 0.5) / h, c: centres[last] / w, hw: (Math.max(0, widths[last] - 1.2) / 2) / w });
  let bgCount = 0;
  for (let i = 0; i < n; i++) bgCount += bg[i];
  const clean = Math.min(1, bgCount / Math.max(1, n - bestSize));
  // A busy background (a kitchen, a shop) leaves bits stuck to the bottle: better shown as the photo.
  if (clean < 0.88) return null;
  const mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (comp[i] === best) mask[i] = 1;
  return { rows, aspect, clean, mask };
}
