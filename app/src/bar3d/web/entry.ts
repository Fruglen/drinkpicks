// Runs inside the bar's WebView (iOS draws WebGL there through Metal). The app sends the shelves;
// this draws them once and sends back where each bottle stands, so the app can put a button on it.
// Bundled into ../web-bundle.ts by tools/build-bar3d.mjs. Not imported by the app directly.
import * as THREE from 'three';
import type { Slot } from '../plan';
import { buildBar, studioEnvironment, toScreen } from '../scene';

type Draw = { shelves: Slot[][]; per: number; width: number; height: number; dpr: number };
type Out = { type: 'drawn'; spots: { key: string; x: number; top: number; base: number }[] } | { type: 'failed'; message: string };

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage(s: string): void };
    drawBar(d: Draw): void;
  }
}

const send = (o: Out) => window.ReactNativeWebView?.postMessage(JSON.stringify(o));
let renderer: THREE.WebGLRenderer | null = null;
let env: THREE.Texture | null = null;
let last: ReturnType<typeof buildBar> | null = null;
const labelCache = new Map<string, THREE.Texture>();

/** The printed label: brand big in a serif, the rest small, framed in the brand's accent colour. */
function labelTexture(s: Slot) {
  const key = `${s.key}|${s.look.label.join(',')}`;
  const hit = labelCache.get(key);
  if (hit) return hit;
  const [bg, ink, acc] = s.look.label, [big, small] = s.words;
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  const clear = bg.length === 9 && bg.endsWith('00');
  if (!clear) {
    g.fillStyle = bg.slice(0, 7);
    g.fillRect(0, 0, 512, 512);
    g.strokeStyle = acc;
    g.lineWidth = 8;
    g.strokeRect(26, 26, 460, 460);
    g.lineWidth = 2;
    g.strokeRect(42, 42, 428, 428);
  }
  g.fillStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let fs = 120;
  g.font = `italic 700 ${fs}px Georgia, serif`;
  while (g.measureText(big).width > 420 && fs > 40) g.font = `italic 700 ${(fs -= 6)}px Georgia, serif`;
  g.fillText(big, 256, small ? 220 : 256);
  if (small) {
    let f2 = 46;
    g.font = `600 ${f2}px Georgia, serif`;
    while (g.measureText(small).width > 420 && f2 > 20) g.font = `600 ${(f2 -= 3)}px Georgia, serif`;
    g.fillStyle = clear ? ink : acc;
    g.fillText(small, 256, 330);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  labelCache.set(key, t);
  return t;
}

window.drawBar = (d: Draw) => {
  try {
    if (!renderer) {
      const canvas = document.getElementById('c') as HTMLCanvasElement;
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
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
    renderer.setPixelRatio(d.dpr);
    renderer.setSize(d.width, d.height);
    const labels = new Map<string, THREE.Texture>();
    for (const row of d.shelves) for (const s of row) labels.set(s.key, labelTexture(s));
    last?.dispose();
    const bar = buildBar(d.shelves, d.per, labels);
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
      spots: bar.anchors.map((a) => ({ key: a.key, x: toScreen(a.base, bar.camera, d.width, d.height).x, top: toScreen(a.top, bar.camera, d.width, d.height).y, base: toScreen(a.base, bar.camera, d.width, d.height).y })),
    });
  } catch (e) {
    send({ type: 'failed', message: String((e as Error)?.message ?? e) });
  }
};
