// Runs inside the bar's WebView (iOS draws WebGL there through Metal). The app hands over each
// brand bottle picture once (addPhoto), then the shelves (drawBar). This reads each bottle's outline
// from its see-through picture, builds it in 3D, draws the bar and sends back where each bottle
// stands, so the app can put a button on it. Bottles with no brand picture get a name plate.
// Bundled into ../web-bundle.ts by tools/build-bar3d.mjs. Not imported by the app directly.
import * as THREE from 'three';
import { alphaCutout } from '../cutout';
import type { Slot } from '../plan';
import { buildBar, studioEnvironment, toScreen, type Skin } from '../scene';

/** A slot's brand bottle: its picture's id and the real bottle's height and cross-section. */
type Brand = { id: string; h: number; n: number; d: number };
type Draw = { shelves: Slot[][]; per: number; width: number; height: number; dpr: number; photos: Record<string, Brand | null> };
type Spot = { key: string; x: number; top: number; base: number; kind: Skin['kind'] };
type Out = { type: 'drawn'; spots: Spot[] } | { type: 'failed'; message: string } | { type: 'snapshot'; data: string };

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage(s: string): void };
    addPhoto(id: string, data: string): void;
    drawBar(d: Draw): void;
    snapshot(): void;
  }
}

const send = (o: Out) => window.ReactNativeWebView?.postMessage(JSON.stringify(o));
let renderer: THREE.WebGLRenderer | null = null;
let env: THREE.Texture | null = null;
let last: ReturnType<typeof buildBar> | null = null;
let drawing = 0;
const photos = new Map<string, string>();
const skins = new Map<string, Promise<Extract<Skin, { kind: 'bottle' }> | null>>();
const plates = new Map<string, Skin>();

window.addPhoto = (id, data) => {
  photos.set(id, data);
};

const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

function texture(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** The brand bottle from its see-through picture: the outline from its alpha, the picture as its skin. */
function skinFor(b: Brand): Promise<Extract<Skin, { kind: 'bottle' }> | null> {
  const key = `${b.id}:${b.h}:${b.n}:${b.d}`;
  const hit = skins.get(key);
  if (hit) return hit;
  const data = photos.get(b.id);
  if (!data) return Promise.resolve(null);
  const p = (async () => {
    const img = await decoded(data);
    const full = canvas(img.naturalWidth, img.naturalHeight);
    full.getContext('2d')!.drawImage(img, 0, 0);
    // The outline from a 320-row copy: smooth enough, and quick.
    const sh = Math.min(320, img.naturalHeight), sw = Math.max(8, Math.round((img.naturalWidth * sh) / img.naturalHeight));
    const small = canvas(sw, sh);
    const g = small.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, sw, sh);
    const cut = alphaCutout(g.getImageData(0, 0, sw, sh).data, sw, sh);
    if (!cut) return null;
    return { kind: 'bottle' as const, tex: texture(full), cut, aspect: img.naturalWidth / img.naturalHeight, h: b.h, n: b.n, d: b.d };
  })().catch(() => null);
  skins.set(key, p);
  // A picture that could not be read is tried again on the next drawing, not kept as a name plate.
  void p.then((skin) => {
    if (!skin) skins.delete(key);
  });
  return p;
}

/** The picture, decoded. WebKit now and then fails to decode a picture it reads fine a moment later, so try three times. */
function decoded(data: string): Promise<HTMLImageElement> {
  // One at a time: decoding many pictures at once is when WebKit fails.
  const next = line.then(() => decodeOne(data));
  line = next.then(noop, noop);
  return next;
}
const noop = () => undefined;
let line: Promise<unknown> = Promise.resolve();
async function decodeOne(data: string): Promise<HTMLImageElement> {
  for (let i = 0; ; i++) {
    const img = new Image();
    img.src = data;
    try {
      await img.decode();
      return img;
    } catch (e) {
      if (i >= 2) throw e;
      await new Promise((r) => setTimeout(r, 300));
    }
  }
}

/** A brass name plate with the bottle's name, for a bottle with no brand picture yet. */
function plateFor(name: string): Skin {
  const hit = plates.get(name);
  if (hit) return hit;
  const W = 512, H = 150;
  const c = canvas(W, H);
  const g = c.getContext('2d')!;
  const brass = g.createLinearGradient(0, 0, 0, H);
  brass.addColorStop(0, '#e6c886');
  brass.addColorStop(0.5, '#c9a050');
  brass.addColorStop(1, '#9c7a3a');
  g.fillStyle = brass;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(60,36,14,0.55)';
  g.lineWidth = 4;
  g.strokeRect(10, 10, W - 20, H - 20);
  g.fillStyle = '#2a1a0e';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // The name on one line if it fits, else two, as big as it can be.
  const words = name.trim().split(/\s+/);
  let lines = [words.join(' ')];
  let size = 54;
  const fits = (ls: string[], px: number) => {
    g.font = `600 ${px}px Georgia, 'Times New Roman', serif`;
    return ls.every((l) => g.measureText(l).width <= W - 60) && ls.length * px * 1.1 <= H - 34;
  };
  while (size > 30 && !fits(lines, size)) size -= 2;
  if (!fits(lines, size) && words.length > 1) {
    let best = 1, bestW = Infinity;
    for (let i = 1; i < words.length; i++) {
      g.font = `600 40px Georgia, serif`;
      const w = Math.max(g.measureText(words.slice(0, i).join(' ')).width, g.measureText(words.slice(i).join(' ')).width);
      if (w < bestW) {
        bestW = w;
        best = i;
      }
    }
    lines = [words.slice(0, best).join(' '), words.slice(best).join(' ')];
    size = 48;
    while (size > 20 && !fits(lines, size)) size -= 2;
  }
  fits(lines, size);
  lines.forEach((l, i) => g.fillText(l, W / 2, H / 2 + (i - (lines.length - 1) / 2) * size * 1.1));
  const s: Skin = { kind: 'plate', tex: texture(c) };
  plates.set(name, s);
  return s;
}

// WebKit sometimes cannot decode a brand picture on the first drawing (seen when the app has just
// opened), and the bottle is then drawn as a name plate. So the bar is drawn again a moment later,
// a few times at most, until every picture that was handed over stands as a bottle.
const MAX_AGAIN = 4;
let again = 0;

window.drawBar = (d: Draw) => draw(d, 0);

async function draw(d: Draw, tries: number) {
  const mine = ++drawing;
  clearTimeout(again);
  try {
    if (!renderer) {
      const el = document.getElementById('c') as HTMLCanvasElement;
      renderer = new THREE.WebGLRenderer({ canvas: el, antialias: true, alpha: false, preserveDrawingBuffer: true });
      renderer.setClearColor(0x1a0f0b, 1);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.0;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      try {
        env = studioEnvironment(renderer);
      } catch {
        env = null;
      }
    }
    const byKey = new Map<string, Skin>();
    await Promise.all(
      d.shelves.flat().map(async (s) => {
        const brand = d.photos[s.key];
        const skin = brand ? await skinFor(brand) : null;
        byKey.set(s.key, skin ?? plateFor(s.front.name));
      }),
    );
    if (mine !== drawing) return;
    const missed = d.shelves.flat().some((s) => {
      const brand = d.photos[s.key];
      return !!brand && photos.has(brand.id) && byKey.get(s.key)!.kind !== 'bottle';
    });
    renderer.setPixelRatio(d.dpr);
    renderer.setSize(d.width, d.height);
    last?.dispose();
    const bar = buildBar(d.shelves, d.per, byKey);
    bar.scene.environment = env;
    last = bar;
    renderer.render(bar.scene, bar.camera);
    // iOS may not show a canvas drawn only once until something repaints the page, so draw
    // again on the next two frames.
    const r = renderer;
    requestAnimationFrame(() => {
      if (last !== bar) return;
      r.render(bar.scene, bar.camera);
      requestAnimationFrame(() => last === bar && r.render(bar.scene, bar.camera));
    });
    send({
      type: 'drawn',
      spots: bar.anchors.map((a) => ({
        key: a.key,
        kind: byKey.get(a.key)!.kind,
        x: toScreen(a.base, bar.camera, d.width, d.height).x,
        top: toScreen(a.top, bar.camera, d.width, d.height).y,
        base: toScreen(a.base, bar.camera, d.width, d.height).y,
      })),
    });
    if (missed && tries < MAX_AGAIN) again = window.setTimeout(() => mine === drawing && void draw(d, tries + 1), 600 * (tries + 1));
  } catch (e) {
    send({ type: 'failed', message: String((e as Error)?.message ?? e) });
  }
}

/** Sends a picture of the bar as it is drawn now (for sharing) as a JPEG data URL. */
window.snapshot = () => {
  if (renderer && last) renderer.render(last.scene, last.camera);
  send({ type: 'snapshot', data: renderer ? renderer.domElement.toDataURL('image/jpeg', 0.9) : '' });
};
