// Runs inside the bar's WebView (iOS draws WebGL there through Metal). The app hands over each
// bottle's real photo once (addPhoto), then the shelves (drawBar). This finds each bottle in its
// photo, builds it in 3D, draws the bar and sends back where each bottle stands, so the app can
// put a button on it.
// Bundled into ../web-bundle.ts by tools/build-bar3d.mjs. Not imported by the app directly.
import * as THREE from 'three';
import { findBottle } from '../cutout';
import type { Slot } from '../plan';
import { buildBar, studioEnvironment, toScreen, type Skin } from '../scene';

type Draw = { shelves: Slot[][]; per: number; width: number; height: number; dpr: number; photos: Record<string, string | null> };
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
const skins = new Map<string, Promise<Skin | null>>();
const emptyCards = new Map<string, Skin>();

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

/** The bottle in its photo: built in 3D when it can be cut out cleanly, else shown as the photo itself. */
function skinFor(id: string): Promise<Skin | null> {
  const hit = skins.get(id);
  if (hit) return hit;
  const data = photos.get(id);
  if (!data) return Promise.resolve(null);
  const p = (async (): Promise<Skin | null> => {
    const img = new Image();
    img.src = data;
    await img.decode();
    const full = canvas(img.naturalWidth, img.naturalHeight);
    full.getContext('2d')!.drawImage(img, 0, 0);
    const sh = 256, sw = Math.max(16, Math.round((img.naturalWidth * sh) / img.naturalHeight));
    const small = canvas(sw, sh);
    const g = small.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, sw, sh);
    const cut = findBottle(g.getImageData(0, 0, sw, sh).data, sw, sh);
    const aspect = img.naturalWidth / img.naturalHeight;
    if (cut) {
      // Clear the background inside the outline too (between a neck and a shoulder, say), with a soft edge.
      const m = canvas(sw, sh);
      const mg = m.getContext('2d')!;
      const md = mg.createImageData(sw, sh);
      for (let i = 0; i < cut.mask.length; i++) md.data[i * 4 + 3] = cut.mask[i] ? 255 : 0;
      mg.putImageData(md, 0, 0);
      const fg = full.getContext('2d')!;
      fg.globalCompositeOperation = 'destination-in';
      fg.imageSmoothingEnabled = true;
      fg.drawImage(m, 0, 0, full.width, full.height);
      fg.globalCompositeOperation = 'source-over';
    }
    return cut ? { kind: 'bottle', tex: texture(full), cut, aspect } : { kind: 'card', tex: texture(full), aspect };
  })().catch(() => null);
  skins.set(id, p);
  return p;
}

/** For a bottle with no photo yet: its name and "Add a photo", on a dark card. */
function emptyCard(name: string): Skin {
  const hit = emptyCards.get(name);
  if (hit) return hit;
  const c = canvas(320, 400);
  const g = c.getContext('2d')!;
  g.fillStyle = '#1c1210';
  g.fillRect(0, 0, 320, 400);
  g.strokeStyle = '#c9a050';
  g.lineWidth = 4;
  g.setLineDash([14, 10]);
  g.strokeRect(14, 14, 292, 372);
  g.fillStyle = '#f1e3c4';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '600 40px Georgia, serif';
  const lines: string[] = [];
  let line = '';
  for (const w of name.split(/\s+/)) {
    const t = line ? `${line} ${w}` : w;
    if (g.measureText(t).width > 260 && line) {
      lines.push(line);
      line = w;
    } else line = t;
  }
  if (line) lines.push(line);
  const shown = lines.slice(0, 4);
  shown.forEach((l, i) => g.fillText(l, 160, 170 - ((shown.length - 1) * 48) / 2 + i * 48));
  g.fillStyle = '#c9a050';
  g.font = '600 26px -apple-system, Helvetica, sans-serif';
  g.fillText('Add a photo', 160, 330);
  const s: Skin = { kind: 'empty', tex: texture(c) };
  emptyCards.set(name, s);
  return s;
}

window.drawBar = async (d: Draw) => {
  const mine = ++drawing;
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
        const id = d.photos[s.key];
        const skin = id ? await skinFor(id) : null;
        byKey.set(s.key, skin ?? emptyCard(s.front.name));
      }),
    );
    if (mine !== drawing) return;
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
  } catch (e) {
    send({ type: 'failed', message: String((e as Error)?.message ?? e) });
  }
};

/** Sends a picture of the bar as it is drawn now (for sharing) as a JPEG data URL. */
window.snapshot = () => {
  if (renderer && last) renderer.render(last.scene, last.camera);
  send({ type: 'snapshot', data: renderer ? renderer.domElement.toDataURL('image/jpeg', 0.9) : '' });
};
