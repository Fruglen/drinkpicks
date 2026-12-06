// The 3D bar: lathe-built bottles with real proportions, glass, liquid to the real level and a
// curved label, standing on walnut shelves with brass edges in front of a backlit onyx wall.
// Plain three.js with no browser or React Native parts, so the same code draws on the phone
// (expo-gl) and in a desktop browser preview. Units are about metres; y is up.
import * as THREE from 'three';
import type { Look, Shape } from './looks';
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

function rAt(p: [number, number][], y: number) {
  for (let i = 1; i < p.length; i++)
    if (p[i][0] >= y) {
      const t = (y - p[i - 1][0]) / (p[i][0] - p[i - 1][0] || 1);
      return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t;
    }
  return p[p.length - 1][1];
}

function ringPoint(shape: Prof, r: number, a: number): [number, number] {
  const c = Math.cos(a), s = Math.sin(a), e = 2 / shape.n;
  return [Math.sign(c) * Math.abs(c) ** e * r, Math.sign(s) * Math.abs(s) ** e * r * shape.d];
}

/** The bottle body (or the liquid inside it, when scale < 1 and the top is cut at yTop). */
function bodyGeometry(shape: Prof, scale = 1, yTop = Infinity) {
  const prof = shape.prof.filter((p) => p[0] <= yTop + 1e-6).map((p) => [...p] as [number, number]);
  if (yTop < shape.h) prof.push([yTop, rAt(shape.prof, yTop)]);
  const seg = 48, rows = prof.length, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i <= seg; i++) {
      const [x, z] = ringPoint(shape, prof[j][1] * scale, (i / seg) * Math.PI * 2);
      pos.push(x, prof[j][0], z);
      uv.push(i / seg, prof[j][0] / shape.h);
    }
  for (let j = 0; j < rows - 1; j++)
    for (let i = 0; i < seg; i++) {
      const a = j * (seg + 1) + i, b = a + seg + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const fan = (j: number, flip: boolean) => {
    const c = pos.length / 3;
    pos.push(0, prof[j][0], 0);
    uv.push(0.5, 0.5);
    for (let i = 0; i < seg; i++) {
      const a = j * (seg + 1) + i;
      if (flip) idx.push(c, a + 1, a);
      else idx.push(c, a, a + 1);
    }
  };
  fan(0, true);
  fan(rows - 1, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** The label: a patch curved round the front of the body. */
function labelGeometry(shape: Prof) {
  const [y0, y1] = shape.label, spread = shape.spread, seg = 28, rows = 10, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= rows; j++) {
    const y = y0 + ((y1 - y0) * j) / rows, r = rAt(shape.prof, y) * 1.012;
    const pts: [number, number][] = [];
    for (let i = 0; i <= seg; i++) pts.push(ringPoint(shape, r, Math.PI / 2 - spread + (2 * spread * i) / seg));
    // u by distance round the bottle, not by angle: flat faces would squeeze the print otherwise.
    const dist = [0];
    for (let i = 1; i <= seg; i++) dist.push(dist[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    for (let i = 0; i <= seg; i++) {
      pos.push(pts[i][0], y, pts[i][1]);
      uv.push(1 - dist[i] / dist[seg], j / rows);
    }
  }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < seg; i++) {
      const a = j * (seg + 1) + i, b = a + seg + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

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

export type BarScene = { scene: THREE.Scene; camera: THREE.PerspectiveCamera; anchors: Anchor[]; aspect: number; dispose: () => void };


/** decodeLabels: label pictures arrive as plain sRGB bytes (the phone), so the shader turns them linear. */
export function buildBar(shelves: Slot[][], per: number, labels: Map<string, THREE.Texture>, opts: { decodeLabels?: boolean } = {}): BarScene {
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

  const geoCache = new Map<string, THREE.BufferGeometry>();
  const geo = (k: string, make: () => THREE.BufferGeometry) => {
    let g = geoCache.get(k);
    if (!g) geoCache.set(k, (g = keep(make())));
    return g;
  };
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
      const shape = SHAPES[slot.look.shape] ?? SHAPES.vodka;
      const tex = labels.get(slot.key) ?? null;
      const front = makeBottle(slot.look, shape, slot.level, tex, geo, mat, !!opts.decodeLabels);
      front.position.set(x, y, 0.03);
      front.rotation.y = (j - (row.length - 1) / 2) * -0.05;
      scene.add(front);
      const sh = new THREE.Mesh(shadowGeo, shadowMat);
      sh.rotation.x = -Math.PI / 2;
      sh.position.set(x, y + 0.0008, 0.03);
      scene.add(sh);
      // Copies behind: up to 2 more of the same bottle, or 3 more from the pack.
      const spots = slot.pack ? [[-0.052, -0.085], [0, -0.1], [0.052, -0.085]] : [[0.04, -0.075], [-0.04, -0.13]];
      for (let c = 0; c < slot.behind && c < spots.length; c++) {
        const b = makeBottle(slot.look, shape, 1, tex, geo, mat, !!opts.decodeLabels);
        b.position.set(x + spots[c][0], y, 0.03 + spots[c][1]);
        b.rotation.y = front.rotation.y + (c % 2 ? 0.25 : -0.2);
        scene.add(b);
      }
      const top = shape.h + 0.03;
      anchors.push({
        key: slot.key,
        base: new THREE.Vector3(x, y, 0.03 + shape.prof[0][1]),
        top: new THREE.Vector3(x, y + top, 0.03),
        label: new THREE.Vector3(x, y + (shape.label[0] + shape.label[1]) / 2, 0.03 + rAt(shape.prof, shape.label[1]) * shape.d),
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

function glassMaterial(look: Look) {
  const opaque = !!look.opaque;
  // Clear glass scatters almost no light itself: it tints what is behind it and reflects.
  const m = new THREE.MeshPhysicalMaterial({
    color: opaque ? look.glass : new THREE.Color(look.glass).multiplyScalar(look.frosted ? 0.45 : 0.14),
    roughness: look.frosted ? 0.5 : 0.05,
    metalness: 0,
    transparent: true,
    opacity: opaque ? 0.96 : look.frosted ? 0.5 : new THREE.Color(look.glass).getHSL({ h: 0, s: 0, l: 0 }).l < 0.5 ? 0.55 : 0.08,
    clearcoat: opaque ? 1 : 0.35,
    clearcoatRoughness: look.frosted ? 0.3 : 0.03,
    envMapIntensity: opaque ? 1.6 : 0.9,
    side: opaque ? THREE.FrontSide : THREE.DoubleSide,
    depthWrite: opaque,
  });
  // Real glass turns bright and solid at its edges (Fresnel), and its reflections stay bright
  // however clear the glass is. So the shader keeps the reflections out of the transparency.
  m.premultipliedAlpha = true;
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <opaque_fragment>',
        `vec3 glassSpec = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
        #ifdef USE_CLEARCOAT
          glassSpec += (clearcoatSpecularDirect + clearcoatSpecularIndirect) * material.clearcoat;
        #endif
        float fres = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.6);
        float glassA = mix(diffuseColor.a, 0.88, fres);
        vec3 glassBody = max(outgoingLight - glassSpec, vec3(0.0));
        gl_FragColor = vec4(glassBody * glassA + glassSpec + vec3(1.0, 0.8, 0.58) * fres * ${opaque ? '0.12' : '0.16'}, glassA);`,
      )
      .replace('#include <premultiplied_alpha_fragment>', '');
  };
  m.customProgramCacheKey = () => (opaque ? 'glass-o' : 'glass-c');
  return m;
}

type Cache<T> = (k: string, make: () => T) => T;

function makeBottle(look: Look, shape: Prof, level: number, labelTex: THREE.Texture | null, geo: Cache<THREE.BufferGeometry>, mat: Cache<THREE.Material>, decode: boolean) {
  const grp = new THREE.Group();
  const can = shape.cap === 'can';
  const body = new THREE.Mesh(
    geo(`body:${look.shape}`, () => bodyGeometry(shape)),
    can
      ? mat(`can:${look.glass}`, () => new THREE.MeshStandardMaterial({ color: look.glass, metalness: 0.85, roughness: 0.28 }))
      : mat(`glass:${look.glass}:${look.opaque ? 1 : 0}:${look.frosted ? 1 : 0}`, () => glassMaterial(look)),
  );
  body.renderOrder = 3;
  grp.add(body);
  // Liquid to the real level. Only clear glass shows it; dark glass shows a percentage instead.
  if (!look.opaque && !can && level > 0.01) {
    const yTop = 0.008 + Math.min(1, level) * (shape.full * shape.h - 0.008);
    const step = Math.round(yTop * 400) / 400;
    const liquid = new THREE.Mesh(
      geo(`liq:${look.shape}:${step}`, () => bodyGeometry(shape, 0.92, step)),
      mat(`liq:${look.liquid}`, () => {
        const c = new THREE.Color(look.liquid ?? 0xf3f0e6);
        const hsl = c.getHSL({ h: 0, s: 0, l: 0 });
        const clear = hsl.s < 0.25 && hsl.l > 0.7;
        // Clear spirits barely show (a faint line at the top); whiskey and liqueurs glow against the backlight.
        return new THREE.MeshPhysicalMaterial({ color: clear ? c.clone().multiplyScalar(0.3) : c, emissive: c.clone().multiplyScalar(clear ? 0.02 : 0.4), roughness: 0.05, transparent: true, opacity: clear ? 0.14 : 0.82, envMapIntensity: clear ? 0.6 : 0.7, depthWrite: false });
      }),
    );
    liquid.position.y = 0.003;
    liquid.renderOrder = 1;
    grp.add(liquid);
  }
  const [bg] = look.label;
  const clearLabel = bg.length === 9 && bg.endsWith('00');
  if (labelTex || !clearLabel) {
    const lab = new THREE.Mesh(
      geo(`label:${look.shape}`, () => labelGeometry(shape)),
      labelTex
        ? mat(`labeltex:${labelTex.uuid}`, () => labelMaterial(labelTex, decode))
        : mat(`label:${bg}`, () => new THREE.MeshStandardMaterial({ color: new THREE.Color(bg.slice(0, 7)), roughness: 0.6 })),
    );
    lab.renderOrder = 4;
    grp.add(lab);
  }
  // Closure.
  const top = shape.prof[shape.prof.length - 1];
  const kind = shape.cap;
  const capH = kind === 'cork' ? 0.032 : kind === 'foil' ? 0.075 : kind === 'can' ? 0.002 : kind === 'crown' ? 0.008 : 0.026;
  const capR = kind === 'cork' ? top[1] * 1.85 : kind === 'can' ? top[1] * 0.98 : top[1] * 1.12;
  const capMat = mat(`cap:${look.cap}:${kind}`, () =>
    new THREE.MeshStandardMaterial({ color: look.cap, roughness: kind === 'cork' ? 0.55 : 0.28, metalness: kind === 'foil' || kind === 'crown' || kind === 'can' ? 0.75 : 0.25 }),
  );
  const cap = new THREE.Mesh(geo(`cap:${look.shape}`, () => new THREE.CylinderGeometry(kind === 'foil' ? capR * 0.92 : capR, capR, capH, 32)), capMat);
  cap.position.y = top[0] + capH / 2 - (kind === 'foil' ? 0.065 : 0.001);
  grp.add(cap);
  return grp;
}

function labelMaterial(map: THREE.Texture, decode: boolean) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.55, metalness: 0.05, transparent: true, alphaTest: 0.04, side: THREE.DoubleSide });
  if (decode) {
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb = pow(diffuseColor.rgb, vec3(2.2));');
    };
    m.customProgramCacheKey = () => 'label-srgb';
  }
  return m;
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
