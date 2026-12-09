// The 3D bar: every bottle is built from its real photo (the outline found in the photo is the
// bottle's shape, the photo is its skin, so the real label shows), standing on walnut shelves with
// brass edges in front of a backlit onyx wall. Nothing is drawn: a photo that cannot be cut out
// stands as a photo card, and a bottle with no photo yet shows an "Add a photo" card.
// Plain three.js with no browser or React Native parts, so the same code draws on the phone
// (expo-gl) and in a desktop browser preview. Units are about metres; y is up.
import * as THREE from 'three';
import type { Cutout } from './cutout';
import type { Shape } from './looks';
import { SHELF_GAP, SLOT_W, type Slot } from './plan';

type Prof = { n: number; d: number; h: number; full: number; prof: [number, number][]; cap: 'screw' | 'cork' | 'foil' | 'crown' | 'can'; label: [number, number]; spread: number };

// Profiles are [height, radius] from the base up. n: cross-section (2 round, higher is squarer).
// d: depth against width (flat flasks are under 1). full: liquid height when full, as part of h.
export const SHAPES: Record<Shape, Prof> = {
  vodka: { n: 2, d: 1, h: 0.3, full: 0.66, prof: [[0, 0.04], [0.005, 0.043], [0.17, 0.043], [0.2, 0.038], [0.225, 0.022], [0.235, 0.016], [0.29, 0.015], [0.3, 0.016]], cap: 'screw', label: [0.045, 0.16], spread: 1.2 },
  square: { n: 7, d: 1, h: 0.27, full: 0.64, prof: [[0, 0.036], [0.004, 0.039], [0.165, 0.039], [0.2, 0.032], [0.215, 0.018], [0.225, 0.014], [0.26, 0.013], [0.27, 0.014]], cap: 'screw', label: [0.05, 0.15], spread: 0.78 },
  tequila: { n: 3.2, d: 0.82, h: 0.33, full: 0.64, prof: [[0, 0.036], [0.006, 0.04], [0.2, 0.04], [0.235, 0.034], [0.255, 0.018], [0.27, 0.014], [0.315, 0.013], [0.33, 0.017]], cap: 'cork', label: [0.06, 0.15], spread: 1.0 },
  cognac: { n: 2, d: 0.72, h: 0.26, full: 0.66, prof: [[0, 0.03], [0.008, 0.042], [0.06, 0.05], [0.12, 0.048], [0.17, 0.036], [0.2, 0.022], [0.215, 0.014], [0.25, 0.013], [0.26, 0.016]], cap: 'cork', label: [0.04, 0.12], spread: 1.0 },
  wine: { n: 2, d: 1, h: 0.3, full: 0.7, prof: [[0, 0.036], [0.004, 0.038], [0.18, 0.038], [0.205, 0.034], [0.225, 0.016], [0.235, 0.0135], [0.295, 0.0135], [0.3, 0.015]], cap: 'foil', label: [0.05, 0.14], spread: 1.1 },
  bubbly: { n: 2, d: 1, h: 0.31, full: 0.6, prof: [[0, 0.04], [0.005, 0.044], [0.15, 0.044], [0.19, 0.036], [0.23, 0.02], [0.25, 0.016], [0.29, 0.017], [0.31, 0.018]], cap: 'foil', label: [0.06, 0.13], spread: 1.1 },
  beer: { n: 2, d: 1, h: 0.23, full: 0.62, prof: [[0, 0.029], [0.004, 0.031], [0.11, 0.031], [0.14, 0.026], [0.17, 0.014], [0.215, 0.0125], [0.23, 0.0135]], cap: 'crown', label: [0.035, 0.1], spread: 1.1 },
  tall: { n: 2, d: 1, h: 0.345, full: 0.68, prof: [[0, 0.034], [0.005, 0.037], [0.21, 0.037], [0.25, 0.031], [0.28, 0.018], [0.29, 0.015], [0.335, 0.014], [0.345, 0.016]], cap: 'screw', label: [0.065, 0.18], spread: 1.1 },
  flask: { n: 3, d: 0.6, h: 0.28, full: 0.66, prof: [[0, 0.04], [0.005, 0.045], [0.17, 0.045], [0.205, 0.036], [0.225, 0.017], [0.235, 0.014], [0.27, 0.0135], [0.28, 0.016]], cap: 'cork', label: [0.05, 0.15], spread: 0.95 },
  squat: { n: 2.4, d: 0.95, h: 0.25, full: 0.66, prof: [[0, 0.044], [0.005, 0.047], [0.15, 0.047], [0.175, 0.04], [0.19, 0.02], [0.2, 0.016], [0.24, 0.015], [0.25, 0.017]], cap: 'screw', label: [0.04, 0.13], spread: 1.05 },
  liqueur: { n: 2, d: 0.9, h: 0.27, full: 0.64, prof: [[0, 0.04], [0.005, 0.043], [0.13, 0.044], [0.17, 0.04], [0.2, 0.022], [0.21, 0.016], [0.26, 0.015], [0.27, 0.017]], cap: 'screw', label: [0.04, 0.13], spread: 1.15 },
  can: { n: 2, d: 1, h: 0.123, full: 0.95, prof: [[0, 0.025], [0.006, 0.0305], [0.112, 0.0305], [0.12, 0.027], [0.123, 0.027]], cap: 'can', label: [0.008, 0.11], spread: Math.PI },
};

const SHELF_DEPTH = 0.22;
const WALL_Z = -0.15;

/** A small square texture made in code (no canvas on the phone). */
function dataTexture(w: number, h: number, px: (x: number, y: number) => [number, number, number, number], srgb = true) {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = px(x / (w - 1), y / (h - 1)), o = (y * w + x) * 4;
      data[o] = v[0]; data[o + 1] = v[1]; data[o + 2] = v[2]; data[o + 3] = v[3];
    }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// Smooth value noise for the onyx stone.
function noise2(x: number, y: number) {
  const h = (i: number, j: number) => {
    const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return h(xi, yi) * (1 - u) * (1 - v) + h(xi + 1, yi) * u * (1 - v) + h(xi, yi + 1) * (1 - u) * v + h(xi + 1, yi + 1) * u * v;
}
const fbm = (x: number, y: number) => noise2(x, y) * 0.5 + noise2(x * 2.1, y * 2.1) * 0.25 + noise2(x * 4.3, y * 4.3) * 0.125 + noise2(x * 8.7, y * 8.7) * 0.0625;

/** Backlit onyx: warm honey stone with soft darker veins, brightest behind each shelf. */
function onyxTexture() {
  return dataTexture(128, 256, (u, v) => {
    const warp = fbm(u * 3, v * 5) * 2.2;
    const vein = Math.abs(Math.sin((u * 2.2 + v * 3.3 + warp) * 3.1));
    const band = 0.55 + 0.45 * Math.pow(vein, 0.35);
    const k = (0.3 + 0.62 * fbm(u * 6 + 3, v * 9)) * band;
    return [Math.min(255, 255 * k), Math.min(255, 150 * k + 40 * k * k), Math.min(255, 55 * k * k), 255];
  });
}

const radial = (inner: number, color: [number, number, number]) =>
  dataTexture(64, 64, (u, v) => {
    const d = Math.min(1, Math.hypot(u - 0.5, v - 0.5) * 2);
    const a = d < inner ? 1 : Math.max(0, 1 - (d - inner) / (1 - inner));
    return [color[0], color[1], color[2], Math.round(255 * a * a)];
  });

export type Anchor = { key: string; base: THREE.Vector3; top: THREE.Vector3; label: THREE.Vector3 };

/** What a bottle on the shelf is made from. `aspect` is the photo's width over its height. */
export type Skin =
  | { kind: 'bottle'; tex: THREE.Texture; cut: Cutout; aspect: number }
  | { kind: 'card'; tex: THREE.Texture; aspect: number }
  | { kind: 'empty'; tex: THREE.Texture };

export type BarScene = { scene: THREE.Scene; camera: THREE.PerspectiveCamera; anchors: Anchor[]; aspect: number; dispose: () => void };


export function buildBar(shelves: Slot[][], per: number, skins: Map<string, Skin>): BarScene {
  const scene = new THREE.Scene();
  const owned: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (owned.push(x), x);
  const n = shelves.length;
  const width = per * SLOT_W + 0.08;
  const height = n * SHELF_GAP + 0.05;
  const aspect = width / height;

  // Camera: a slight wide-angle look from eye level, framing every shelf.
  const fov = 22;
  const camera = new THREE.PerspectiveCamera(fov, aspect, 0.05, 20);
  const fitH = height / 2 / Math.tan((fov * Math.PI) / 360);
  const cy = (n - 1) * SHELF_GAP - height / 2 + SHELF_GAP - 0.02;
  camera.position.set(0, cy + 0.02, fitH + 0.06);
  camera.lookAt(0, cy, 0);

  scene.add(new THREE.HemisphereLight(0xffe6c8, 0x1a0c08, 0.5));
  const key = new THREE.DirectionalLight(0xfff0dc, 1.6);
  key.position.set(-0.8, 1.6, 1.6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffb070, 1.3);
  rim.position.set(0.9, 0.5, -1.2);
  scene.add(rim);

  // Wall: backlit onyx between dark walnut pillars. One stone panel per shelf, so joins hide behind the planks.
  const onyx = keep(onyxTexture());
  const wallH = height + 0.3;
  const panelGeo = keep(new THREE.PlaneGeometry(width + 0.4, SHELF_GAP));
  for (let i = -1; i <= n; i++) {
    const t = keep(onyx.clone());
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    t.repeat.set(1, 0.5);
    t.offset.set(0, (i * 0.37) % 1);
    t.needsUpdate = true;
    const panel = new THREE.Mesh(panelGeo, keep(new THREE.MeshBasicMaterial({ map: t, color: 0x9a7458 })));
    panel.position.set(0, i * SHELF_GAP + SHELF_GAP / 2 - 0.015, WALL_Z);
    scene.add(panel);
  }
  const glowTex = keep(radial(0.0, [255, 196, 120]));
  const walnut = keep(new THREE.MeshStandardMaterial({ color: 0x2a1710, roughness: 0.42, metalness: 0.05 }));
  const brass = keep(new THREE.MeshStandardMaterial({ color: 0xc9a050, roughness: 0.22, metalness: 1 }));
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(keep(new THREE.BoxGeometry(0.06, wallH, 0.1)), walnut);
    pillar.position.set(side * (width / 2 + 0.01), cy, WALL_Z + 0.03);
    scene.add(pillar);
    const pin = new THREE.Mesh(keep(new THREE.BoxGeometry(0.004, wallH, 0.004)), brass);
    pin.position.set(side * (width / 2 - 0.021), cy, WALL_Z + 0.082);
    scene.add(pin);
  }

  const shadowTex = keep(radial(0.25, [0, 0, 0]));
  const shadowMat = keep(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.85 }));
  const shadowGeo = keep(new THREE.PlaneGeometry(0.12, 0.08));
  const plankGeo = keep(new THREE.BoxGeometry(width + 0.02, 0.03, SHELF_DEPTH));
  const noseGeo = keep(new THREE.BoxGeometry(width + 0.02, 0.008, 0.006));
  const ledMat = keep(new THREE.MeshBasicMaterial({ color: 0xffc070 }));
  const ledGeo = keep(new THREE.BoxGeometry(width, 0.003, 0.004));
  const glowGeo = keep(new THREE.PlaneGeometry(width * 1.1, SHELF_GAP * 0.9));
  const glowMat = keep(new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));

  const matCache = new Map<string, THREE.Material>();
  const mat = (k: string, make: () => THREE.Material) => {
    let m = matCache.get(k);
    if (!m) matCache.set(k, (m = keep(make())));
    return m;
  };

  const anchors: Anchor[] = [];
  shelves.forEach((row, i) => {
    const y = (n - 1 - i) * SHELF_GAP;
    const plank = new THREE.Mesh(plankGeo, walnut);
    plank.position.set(0, y - 0.015, 0);
    scene.add(plank);
    const nose = new THREE.Mesh(noseGeo, brass);
    nose.position.set(0, y - 0.006, SHELF_DEPTH / 2 + 0.003);
    scene.add(nose);
    const led = new THREE.Mesh(ledGeo, ledMat);
    led.position.set(0, y - 0.032, SHELF_DEPTH / 2 - 0.02);
    scene.add(led);
    // Warm wash on the stone above each shelf; the top shelf glows brightest.
    const glow = new THREE.Mesh(glowGeo, i === 0 ? glowMat : mat('glow2', () => Object.assign(glowMat.clone(), { opacity: 0.4 })));
    glow.position.set(0, y + SHELF_GAP * 0.38, WALL_Z + 0.005);
    scene.add(glow);

    const x0 = -((row.length - 1) * SLOT_W) / 2;
    row.forEach((slot, j) => {
      const x = x0 + j * SLOT_W;
      const skin = skins.get(slot.key);
      if (!skin) return;
      const make = () => makeItem(slot, skin, mat, keep);
      const front = make();
      front.group.position.set(x, y, 0.03);
      front.group.rotation.y = skin.kind === 'bottle' ? (j - (row.length - 1) / 2) * -0.05 : 0;
      scene.add(front.group);
      const sh = new THREE.Mesh(shadowGeo, shadowMat);
      sh.rotation.x = -Math.PI / 2;
      sh.scale.setScalar(Math.max(0.6, Math.min(1.4, (front.r * 2) / 0.09)));
      sh.position.set(x, y + 0.0008, 0.03);
      scene.add(sh);
      // Copies behind: up to 2 more of the same bottle, or 3 more from the pack.
      if (skin.kind !== 'empty') {
        const spots = slot.pack ? [[-0.052, -0.085], [0, -0.1], [0.052, -0.085]] : [[0.04, -0.075], [-0.04, -0.13]];
        for (let c = 0; c < slot.behind && c < spots.length; c++) {
          const b = make();
          b.group.position.set(x + spots[c][0], y, 0.03 + spots[c][1]);
          b.group.rotation.y = skin.kind === 'bottle' ? front.group.rotation.y + (c % 2 ? 0.25 : -0.2) : 0;
          scene.add(b.group);
        }
      }
      anchors.push({
        key: slot.key,
        base: new THREE.Vector3(x, y, 0.03 + front.r),
        top: new THREE.Vector3(x, y + front.h + 0.01, 0.03),
        label: new THREE.Vector3(x, y + front.h * 0.45, 0.03 + front.r),
      });
    });
  });

  return {
    scene,
    camera,
    anchors,
    aspect,
    dispose: () => owned.forEach((o) => o.dispose()),
  };
}

/** How tall the real bottle is (about metres): its brand look's height, else a usual size for its kind. */
function realHeight(slot: Slot, aspect: number) {
  const known = slot.look.match.length ? SHAPES[slot.look.shape]?.h : undefined;
  if (known) return known;
  const c = slot.front.category;
  const canLike = aspect < 2.3;
  if (['Beer', 'Cider', 'Seltzer', 'Non-alcoholic', 'Mixer'].includes(c)) return canLike ? 0.123 : 0.23;
  if (c === 'Wine' || c === 'Champagne' || c === 'Sparkling') return 0.3;
  return 0.29;
}

/** The bottle's body: rings up the real outline, the photo wrapped on so the front shows it as it is. */
function photoBottleGeometry(cut: Cutout, imgAspect: number, H: number, n: number, d: number) {
  const rows = cut.rows, vBase = rows[0].v, vTop = rows[rows.length - 1].v, span = vBase - vTop || 1;
  // A row's half width in the photo, as part of the bottle's height in the photo.
  const radius = (hw: number) => ((hw * imgAspect) / span) * H;
  const seg = 48, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const e = 2 / n;
  for (const r of rows) {
    const y = ((vBase - r.v) / span) * H, rad = radius(r.hw);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
      const fx = Math.sign(c) * Math.abs(c) ** e, fz = Math.sign(sn) * Math.abs(sn) ** e;
      pos.push(fx * rad, y, fz * rad * d);
      // Seen from the front, each point shows the photo pixel straight behind it.
      uv.push(r.c + fx * r.hw, 1 - r.v);
    }
  }
  const cols = seg + 1;
  for (let j = 0; j < rows.length - 1; j++)
    for (let i = 0; i < seg; i++) {
      const a = j * cols + i, b = a + cols;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const cap = (j: number, flip: boolean) => {
    const c = pos.length / 3, r = rows[j];
    pos.push(0, ((vBase - r.v) / span) * H, 0);
    uv.push(r.c, 1 - r.v);
    for (let i = 0; i < seg; i++) {
      const a = j * cols + i;
      if (flip) idx.push(c, a + 1, a);
      else idx.push(c, a, a + 1);
    }
  };
  cap(0, true);
  cap(rows.length - 1, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  let maxR = 0;
  for (const r of rows) maxR = Math.max(maxR, radius(r.hw));
  return { g, maxR };
}

type Cache<T> = (k: string, make: () => T) => T;

/** Glossy like glass and printed paper, but the photo's own colours and light stay as they are. */
function skinMaterial(tex: THREE.Texture, gloss: boolean) {
  return new THREE.MeshPhysicalMaterial({
    map: tex,
    emissive: 0xffffff,
    emissiveMap: tex,
    emissiveIntensity: 0.5,
    roughness: gloss ? 0.3 : 0.6,
    metalness: 0,
    clearcoat: gloss ? 1 : 0.2,
    clearcoatRoughness: 0.1,
    envMapIntensity: gloss ? 0.45 : 0.2,
    // Photo background cleared to see-through: drop it, keep the bottle.
    alphaTest: gloss ? 0.5 : 0,
  });
}

function makeItem(slot: Slot, skin: Skin, mat: Cache<THREE.Material>, keep: <T extends { dispose(): void }>(x: T) => T): { group: THREE.Group; h: number; r: number } {
  const group = new THREE.Group();
  if (skin.kind === 'bottle') {
    let H = realHeight(slot, skin.cut.aspect);
    const shape = slot.look.match.length ? SHAPES[slot.look.shape] : undefined;
    const n = shape?.n ?? 2, d = shape?.d ?? 1;
    let built = photoBottleGeometry(skin.cut, skin.aspect, H, n, d);
    // Never wider than its spot on the shelf.
    const maxR = SLOT_W * 0.46;
    if (built.maxR > maxR) {
      built.g.dispose();
      H *= maxR / built.maxR;
      built = photoBottleGeometry(skin.cut, skin.aspect, H, n, d);
    }
    const body = new THREE.Mesh(keep(built.g), mat(`skin:${skin.tex.uuid}`, () => skinMaterial(skin.tex, true)));
    group.add(body);
    return { group, h: H, r: Math.min(maxR, built.maxR) * d };
  }
  // A card standing on the shelf: the real photo, or "Add a photo".
  const H = skin.kind === 'card' ? 0.24 : 0.2;
  const W = skin.kind === 'card' ? Math.min(SLOT_W * 0.9, H * skin.aspect) : SLOT_W * 0.8;
  const card = new THREE.Mesh(keep(new THREE.BoxGeometry(W, H, 0.006)), [
    mat('card-edge', () => new THREE.MeshStandardMaterial({ color: 0x2a1710, roughness: 0.5 })),
    mat('card-edge', () => new THREE.MeshStandardMaterial({ color: 0x2a1710, roughness: 0.5 })),
    mat('card-edge', () => new THREE.MeshStandardMaterial({ color: 0x2a1710, roughness: 0.5 })),
    mat('card-edge', () => new THREE.MeshStandardMaterial({ color: 0x2a1710, roughness: 0.5 })),
    mat(`skin:${skin.tex.uuid}`, () => skinMaterial(skin.tex, false)),
    mat('card-edge', () => new THREE.MeshStandardMaterial({ color: 0x2a1710, roughness: 0.5 })),
  ]);
  card.position.y = H / 2;
  card.rotation.x = -0.06;
  group.add(card);
  return { group, h: H, r: 0.01 };
}

/** Studio reflections for the glass: a dark room with two tall softboxes and a warm top light. */
export function studioEnvironment(renderer: THREE.WebGLRenderer) {
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0x0b0706);
  const strip = (x: number, z: number, w: number, h: number, c: number, k: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, 0, z);
    m.lookAt(0, 0, 0);
    studio.add(m);
  };
  strip(-1.6, 1.2, 0.35, 4, 0xfff1dd, 6);
  strip(1.7, 0.9, 0.25, 4, 0xffd2a0, 4);
  strip(0, -2, 3, 1.2, 0xffa860, 2.2);
  strip(0, 2.5, 1.2, 1.2, 0xffe9cc, 1.5);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(studio, 0.02).texture;
  pmrem.dispose();
  studio.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  });
  return tex;
}

/** Screen spot (points from the view's top left) of a point in the bar. */
export function toScreen(p: THREE.Vector3, camera: THREE.Camera, w: number, h: number) {
  const v = p.clone().project(camera);
  return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h };
}
