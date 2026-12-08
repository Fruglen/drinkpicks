// Drinkpicks hero: a lit walnut back bar with glass bottles that pour to their levels.
// Bundled with esbuild into /assets/js/hero3d.js.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, LatheGeometry, CylinderGeometry, BoxGeometry,
  PlaneGeometry, CircleGeometry, MeshPhysicalMaterial, MeshStandardMaterial, MeshBasicMaterial, Vector2,
  Vector3, Plane, Color, CanvasTexture, SRGBColorSpace, ACESFilmicToneMapping, PMREMGenerator,
  PointLight, SpotLight, AmbientLight, AdditiveBlending, DoubleSide, BufferGeometry, Float32BufferAttribute,
  Points, PointsMaterial, MathUtils, RepeatWrapping,
} from 'three';

const host = document.getElementById('hero-canvas');
const hero = host && host.closest('.hero');

function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (_) { return false; }
}

if (host && webglOK()) {
  start().catch((e) => console.warn('3D hero off:', e));
}

async function start() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const narrow = matchMedia('(max-width: 900px)');
  const lite = /[?&]lite/.test(location.search) || narrow.matches || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;

  try { await Promise.race([document.fonts.load('60px "DM Serif Display"'), new Promise((r) => setTimeout(r, 1200))]); } catch (_) {}

  const renderer = new WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, lite ? 1.25 : 1.75));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;
  renderer.localClippingEnabled = true;
  renderer.setClearColor(0x140d0f, 1);
  host.prepend(renderer.domElement);
  renderer.domElement.setAttribute('aria-hidden', 'true');

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  // A dark studio with a few warm strip lights: long, clean highlights on the glass instead of a milky wash.
  const studio = new Scene();
  studio.background = new Color(0x0c0708);
  const stripLight = (w, h, color, k, x, y, z) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(k), side: DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); studio.add(m);
  };
  stripLight(0.7, 8, 0xffe3c4, 5, -4.2, 0.5, 3.2);
  stripLight(0.45, 8, 0xffd7a8, 3.5, 4.4, 0.5, 2.6);
  stripLight(5, 2.2, 0xfff1e0, 2.2, 0, 6, 1.5);
  stripLight(10, 6, 0x6b1a26, 0.9, 0, 0, -6);
  scene.environment = pmrem.fromScene(studio, 0.02).texture;
  scene.environmentIntensity = 1;

  const camera = new PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 1.75, 11);

  /* ---- Back wall with the app's oxblood wall light ---- */
  const wallTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#140D0F'; g.fillRect(0, 0, w, h);
  });
  const wall = new Mesh(new PlaneGeometry(60, 34), new MeshBasicMaterial({ map: wallTex, toneMapped: false }));
  wall.position.set(0, 1.5, -3.2);
  scene.add(wall);

  /* ---- Lights ---- */
  scene.add(new AmbientLight(0xffe9d6, 0.25));
  const key = new SpotLight(0xffdcb0, 60, 30, Math.PI / 5, 0.7, 1.4);
  key.position.set(0.5, 7.5, 5); key.target.position.set(0, 1, 0);
  scene.add(key, key.target);
  const rim = new PointLight(0xc23a4d, 30, 14, 1.6); rim.position.set(-2.5, 2.4, -1.6); scene.add(rim);
  const rim2 = new PointLight(0xc5a26b, 16, 12, 1.8); rim2.position.set(3.2, 3, -1.2); scene.add(rim2);
  const led = new PointLight(0xffc98a, 10, 4, 2); led.position.set(0, -0.35, 1.1); scene.add(led);

  /* ---- Shelf: walnut, brass edge, LED strip ---- */
  const bar = new Group(); scene.add(bar);
  const walnut = canvasTex(1024, 128, (g, w, h) => {
    const lg = g.createLinearGradient(0, 0, 0, h); lg.addColorStop(0, '#55202A'); lg.addColorStop(1, '#2A1216');
    g.fillStyle = lg; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      g.strokeStyle = `rgba(${Math.random() < 0.5 ? '20,8,10' : '120,60,50'},${0.08 + Math.random() * 0.12})`;
      g.lineWidth = 0.6 + Math.random() * 1.6; g.beginPath();
      const y = Math.random() * h; g.moveTo(0, y);
      for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * 0.01 + i) * 3 + (Math.random() - 0.5) * 2);
      g.stroke();
    }
  });
  walnut.wrapS = RepeatWrapping;
  const shelfW = 8.4;
  const shelf = new Mesh(new BoxGeometry(shelfW, 0.2, 1.5), new MeshStandardMaterial({ map: walnut, roughness: 0.5, metalness: 0.05, envMapIntensity: 0.3 }));
  shelf.position.set(0, -0.1, 0.1); bar.add(shelf);
  const brass = new MeshStandardMaterial({ color: 0xc5a26b, metalness: 1, roughness: 0.26, envMapIntensity: 1.2 });
  const edge = new Mesh(new BoxGeometry(shelfW + 0.02, 0.07, 0.05), brass); edge.position.set(0, 0, 0.86); bar.add(edge);
  const strip = new Mesh(new BoxGeometry(shelfW - 0.2, 0.03, 0.03), new MeshBasicMaterial({ color: 0xffd9a0, toneMapped: false }));
  strip.position.set(0, -0.215, 0.78); bar.add(strip);
  const glowTex = canvasTex(256, 128, (g, w, h) => {
    g.save(); g.scale(1, h / w * 2);
    const rg = g.createRadialGradient(w / 2, 0, 0, w / 2, 0, w / 2);
    rg.addColorStop(0, 'rgba(255,200,130,0.42)'); rg.addColorStop(0.5, 'rgba(255,190,120,0.12)'); rg.addColorStop(1, 'rgba(255,190,120,0)');
    g.fillStyle = rg; g.fillRect(0, 0, w, w / 2); g.restore();
  });
  const glow = new Mesh(new PlaneGeometry(shelfW + 1, 1.6), new MeshBasicMaterial({ map: glowTex, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
  glow.position.set(0, -1.0, 0.9); bar.add(glow);
  // soft top highlight on the shelf (the app's shelfHighlight)
  const hiTex = canvasTex(256, 16, (g, w, h) => { const lg = g.createLinearGradient(0, 0, w, 0); lg.addColorStop(0, 'rgba(243,234,223,0)'); lg.addColorStop(0.5, 'rgba(243,234,223,0.22)'); lg.addColorStop(1, 'rgba(243,234,223,0)'); g.fillStyle = lg; g.fillRect(0, 0, w, h); });
  const hi = new Mesh(new PlaneGeometry(shelfW, 1.2), new MeshBasicMaterial({ map: hiTex, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.6 }));
  hi.rotation.x = -Math.PI / 2; hi.position.set(0, 0.002, 0.1); bar.add(hi);

  // the app's oxblood wall light, kept tight behind the bottles
  const haloTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#140D0F'; g.fillRect(0, 0, w, h);
    let rg = g.createRadialGradient(w * 0.5, h * 0.55, 0, w * 0.5, h * 0.55, w * 0.5);
    rg.addColorStop(0, 'rgba(140,42,54,0.70)'); rg.addColorStop(0.45, 'rgba(107,26,38,0.30)'); rg.addColorStop(1, 'rgba(20,13,15,0)');
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
    rg = g.createRadialGradient(w * 0.5, h * 0.28, 0, w * 0.5, h * 0.28, w * 0.22);
    rg.addColorStop(0, 'rgba(226,205,164,0.16)'); rg.addColorStop(1, 'rgba(226,205,164,0)');
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
  });
  const halo = new Mesh(new PlaneGeometry(13, 9), new MeshBasicMaterial({ map: haloTex, toneMapped: false }));
  halo.position.set(0, 1.6, -2.4); bar.add(halo);

  /* ---- Bottles ---- */
  const KINDS = [
    { name: 'Maison Rouge', sub: 'Bordeaux', label: 'cream', glass: 0x1d3326, liquid: 0x4a0b16, level: 0.7, cap: 'foil-red',
      profile: [[0, 0], [0.36, 0], [0.385, 0.04], [0.39, 0.12], [0.39, 1.85], [0.36, 2.05], [0.25, 2.25], [0.145, 2.38], [0.135, 2.6], [0.135, 2.95], [0.155, 2.97], [0.155, 3.05], [0, 3.05]] },
    { name: 'Oak & Ember', sub: 'Straight Bourbon', label: 'black', glass: 0xf6efe6, liquid: 0xb3621c, level: 0.55, cap: 'cork',
      profile: [[0, 0], [0.5, 0], [0.53, 0.05], [0.54, 0.15], [0.54, 1.45], [0.5, 1.62], [0.3, 1.76], [0.17, 1.86], [0.16, 2.22], [0.18, 2.24], [0, 2.26]] },
    { name: 'Belle Étoile', sub: 'Champagne Brut', label: 'black', glass: 0x22331f, liquid: 0xe3c779, level: 0.85, cap: 'foil-gold',
      profile: [[0, 0], [0.4, 0], [0.42, 0.06], [0.42, 1.6], [0.38, 1.85], [0.26, 2.15], [0.17, 2.45], [0.155, 2.85], [0.17, 2.9], [0, 2.9]] },
    { name: 'Juniper No. 7', sub: 'London Dry Gin', label: 'cream', glass: 0xe3f0f2, liquid: 0xdfeeea, level: 0.4, cap: 'brass', clear: true,
      profile: [[0, 0], [0.42, 0], [0.45, 0.06], [0.45, 1.75], [0.4, 1.95], [0.22, 2.1], [0.15, 2.2], [0.15, 2.55], [0, 2.55]] },
    { name: 'Casa Lumbre', sub: 'Tequila Reposado', label: 'cream', glass: 0xf7f1e8, liquid: 0xe7bf6a, level: 0.75, cap: 'wood',
      profile: [[0, 0], [0.48, 0], [0.5, 0.1], [0.48, 1.2], [0.42, 1.4], [0.2, 1.55], [0.15, 1.65], [0.15, 1.95], [0, 1.95]] },
    { name: 'Black Harbor', sub: 'Aged Rum', label: 'black', glass: 0xf1e6d9, liquid: 0x6d2f10, level: 0.25, cap: 'black',
      profile: [[0, 0], [0.4, 0], [0.43, 0.05], [0.43, 1.5], [0.4, 1.75], [0.2, 1.95], [0.14, 2.05], [0.14, 2.45], [0, 2.45]] },
  ];

  const bottles = [];
  const spacing = 1.28;
  KINDS.forEach((k, i) => {
    const b = buildBottle(k, lite);
    b.group.position.x = (i - (KINDS.length - 1) / 2) * spacing;
    b.group.position.z = (i % 2 ? -0.18 : 0.12);
    b.group.rotation.y = (i - 2.5) * -0.06;
    b.baseX = b.group.position.x;
    b.delay = i * 0.11;
    bar.add(b.group);
    bottles.push(b);
  });

  /* ---- Floating dust in the light ---- */
  const dustN = lite ? 50 : 140;
  const dustPos = new Float32Array(dustN * 3);
  for (let i = 0; i < dustN; i++) { dustPos[i * 3] = (Math.random() - 0.5) * 9; dustPos[i * 3 + 1] = Math.random() * 4.5; dustPos[i * 3 + 2] = (Math.random() - 0.3) * 3; }
  const dustGeo = new BufferGeometry(); dustGeo.setAttribute('position', new Float32BufferAttribute(dustPos, 3));
  const dotTex = canvasTex(32, 32, (g) => { const rg = g.createRadialGradient(16, 16, 0, 16, 16, 16); rg.addColorStop(0, 'rgba(255,230,190,1)'); rg.addColorStop(1, 'rgba(255,230,190,0)'); g.fillStyle = rg; g.fillRect(0, 0, 32, 32); });
  const dust = new Points(dustGeo, new PointsMaterial({ size: 0.05, map: dotTex, transparent: true, opacity: 0.55, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
  bar.add(dust);

  /* ---- Layout: bar on the right on wide screens, centered on phones ---- */
  let W = 1, H = 1;
  function layout() {
    const r = host.getBoundingClientRect();
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    const dist = camera.position.z;
    const visH = 2 * Math.tan(MathUtils.degToRad(camera.fov / 2)) * dist;
    const visW = visH * camera.aspect;
    const wide = camera.aspect > 1.15;
    const want = wide ? visW * 0.46 : visW * 0.84;
    const s = Math.min(wide ? 1.2 : 0.95, want / (shelfW + 0.4));
    bar.scale.setScalar(s);
    bar.userData.baseX = wide ? visW * 0.27 : 0;
    bar.userData.baseY = wide ? 0.05 : 1.1;
    bar.position.set(bar.userData.baseX, bar.userData.baseY, 0);
    camera.lookAt(bar.userData.baseX * 0.35, 1.15, 0);
  }
  layout();
  new ResizeObserver(layout).observe(host);

  /* ---- Input ---- */
  const pointer = new Vector2(); const target = new Vector2();
  addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; target.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1); }, { passive: true });
  if (!narrow.matches && window.DeviceOrientationEvent) {
    // no permission prompts: only use orientation if the browser already provides it
  }

  /* ---- Loop ---- */
  let visible = true; let running = false; let t0 = performance.now(); let raf = 0;
  const v = new Vector3();
  function frame(now) {
    const t = reduce ? 99 : (now - t0) / 1000;
    pointer.lerp(target, 0.05);
    const heroH = hero ? hero.offsetHeight : innerHeight;
    const sp = MathUtils.clamp(scrollY / heroH, 0, 1);

    bar.rotation.y = pointer.x * 0.22 + sp * 0.5;
    bar.rotation.x = pointer.y * 0.05;
    bar.position.y = bar.userData.baseY + sp * 1.2 + (reduce ? 0 : Math.sin(t * 0.6) * 0.03);
    camera.position.x = pointer.x * 0.35;
    camera.position.y = 1.75 - pointer.y * 0.2;

    for (const b of bottles) {
      const lt = Math.max(0, t - 0.25 - b.delay);
      const drop = easeOutBack(Math.min(1, lt / 0.9));
      b.group.position.y = (1 - drop) * 2.6;
      b.group.scale.setScalar(0.92 + 0.08 * Math.min(1, lt / 0.9));
      const pour = easeInOut(MathUtils.clamp((t - 1.1 - b.delay * 1.4) / 1.8, 0, 1));
      const lvl = b.level * pour;
      b.setLevel(lvl, t);
      // keep liquid level in world space while the bar turns
      b.group.localToWorld(v.set(0, b.base + lvl * b.fillH, 0));
      b.plane.constant = v.y;
    }
    const p = dust.geometry.attributes.position;
    if (!reduce) {
      for (let i = 0; i < dustN; i++) { let y = p.getY(i) + 0.0025; if (y > 4.5) y = 0; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t * 0.5 + i) * 0.0008); }
      p.needsUpdate = true;
    }
    glow.material.opacity = 0.85 + Math.sin(t * 1.3) * 0.08;
    renderer.render(scene, camera);
    if (!host.classList.contains('live')) host.classList.add('live');
    if (running && !reduce) raf = requestAnimationFrame(frame);
  }
  function play() { if (running || !visible || document.hidden) return; running = true; raf = requestAnimationFrame(frame); }
  function pause() { running = false; cancelAnimationFrame(raf); }
  if (reduce) { requestAnimationFrame(frame); new ResizeObserver(() => requestAnimationFrame(frame)).observe(host); addEventListener('scroll', () => requestAnimationFrame(frame), { passive: true }); return; }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? play() : pause(); }).observe(host);
  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : play()));
  play();

  /* ---------- helpers ---------- */
  function buildBottle(k, liteMode) {
    const group = new Group();
    const pts = k.profile.map(([r, y]) => new Vector2(r, y));
    const glassGeo = new LatheGeometry(pts, liteMode ? 32 : 56);
    // Glass: tinted bottles keep their colour; flint glass stays nearly invisible so the liquid reads.
    // One look on every device (no transmission pass), so phones and desktops match.
    const tinted = new Color(k.glass).getHSL({ h: 0, s: 0, l: 0 }).l < 0.35;
    const glassMat = new MeshPhysicalMaterial({
      color: tinted ? k.glass : 0x3b3335, metalness: 0, roughness: 0.05,
      transparent: true, opacity: tinted ? 0.62 : (k.clear ? 0.18 : 0.22),
      clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.3, specularIntensity: 1, depthWrite: false,
    });
    const glass = new Mesh(glassGeo, glassMat);
    glass.renderOrder = 2;
    group.add(glass);

    // liquid: same shape, a touch smaller, clipped to its level
    const height = k.profile[k.profile.length - 1][1];
    const base = 0.07;
    const inner = k.profile.map(([r, y]) => new Vector2(Math.max(0, r * 0.88 - 0.01), Math.max(base, y * 0.985)));
    const plane = new Plane(new Vector3(0, -1, 0), 0);
    const liquidMat = new MeshStandardMaterial({
      color: k.liquid, roughness: 0.18, metalness: 0, emissive: new Color(k.liquid).multiplyScalar(0.22),
      clippingPlanes: [plane], side: DoubleSide, transparent: !!k.clear, opacity: k.clear ? 0.35 : 1,
    });
    const liquid = new Mesh(new LatheGeometry(inner, liteMode ? 28 : 48), liquidMat);
    liquid.renderOrder = 1;
    group.add(liquid);
    // liquid surface
    const surf = new Mesh(new CircleGeometry(1, 40), new MeshStandardMaterial({ color: new Color(k.liquid).lerp(new Color(0xffffff), 0.18), roughness: 0.1, metalness: 0, transparent: !!k.clear, opacity: k.clear ? 0.4 : 1, emissive: new Color(k.liquid).multiplyScalar(0.3) }));
    surf.rotation.x = -Math.PI / 2; surf.renderOrder = 1;
    group.add(surf);

    // the shoulder-to-neck point: liquid fill height is up to the shoulder
    const shoulder = k.profile.reduce((acc, [r, y], i, arr) => (i > 0 && r < arr[1][0] * 0.75 && acc === null ? arr[i - 1][1] : acc), null) || height * 0.7;
    const fillH = shoulder - base;

    // label
    const rLabel = radiusAt(k.profile, base + fillH * 0.45) + 0.004;
    const labelH = Math.min(0.9, fillH * 0.42);
    const tex = labelTexture(k);
    const label = new Mesh(new CylinderGeometry(rLabel, rLabel, labelH, 40, 1, true, -1.15, 2.3), new MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0, transparent: true }));
    label.position.y = base + fillH * 0.45; label.renderOrder = 3;
    group.add(label);

    // cap
    const top = height;
    const neckR = radiusAt(k.profile, top - 0.05);
    let capMat; let capH = 0.32; let capR = neckR + 0.02;
    if (k.cap === 'cork') { capMat = new MeshStandardMaterial({ color: 0x2a1a12, roughness: 0.5, metalness: 0.2 }); capH = 0.3; capR = neckR + 0.08; }
    else if (k.cap === 'wood') { capMat = new MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.6 }); capH = 0.42; capR = neckR + 0.1; }
    else if (k.cap === 'foil-gold') { capMat = new MeshStandardMaterial({ color: 0xc9a45c, metalness: 1, roughness: 0.3 }); capH = 0.62; }
    else if (k.cap === 'foil-red') { capMat = new MeshStandardMaterial({ color: 0x6b1a26, metalness: 0.7, roughness: 0.35 }); capH = 0.42; }
    else if (k.cap === 'black') { capMat = new MeshStandardMaterial({ color: 0x0d0809, metalness: 0.3, roughness: 0.3 }); capH = 0.3; capR = neckR + 0.04; }
    else { capMat = brass; capH = 0.28; capR = neckR + 0.03; }
    const cap = new Mesh(new CylinderGeometry(capR, capR, capH, 32), capMat);
    cap.position.y = top - capH / 2 + (k.cap === 'cork' || k.cap === 'wood' ? capH * 0.55 : 0.02);
    group.add(cap);
    if (k.cap === 'cork' || k.cap === 'wood') {
      const band = new Mesh(new CylinderGeometry(capR + 0.005, capR + 0.005, 0.05, 32), brass);
      band.position.y = cap.position.y - capH / 2 + 0.03; group.add(band);
    }

    // contact shadow
    const shTex = canvasTex(64, 64, (g) => { const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, 'rgba(0,0,0,0.65)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(0, 0, 64, 64); });
    const shadow = new Mesh(new PlaneGeometry(1.5, 1.5), new MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.004; group.add(shadow);

    return {
      group, plane, base, fillH, level: k.level,
      setLevel(l, t) {
        const y = base + l * fillH;
        const r = Math.max(0.001, radiusAt(inner.map((p) => [p.x, p.y]), y));
        surf.visible = l > 0.01;
        surf.position.y = y + (reduce ? 0 : Math.sin(t * 2 + group.position.x) * 0.003);
        surf.scale.setScalar(r);
      },
    };
  }

  function radiusAt(profile, y) {
    for (let i = 1; i < profile.length; i++) {
      const [r0, y0] = profile[i - 1]; const [r1, y1] = profile[i];
      if (y >= y0 && y <= y1 && y1 > y0) return r0 + ((y - y0) / (y1 - y0)) * (r1 - r0);
    }
    return profile[profile.length - 2][0];
  }

  function labelTexture(k) {
    return canvasTex(512, 300, (g, w, h) => {
      const dark = k.label === 'black';
      g.fillStyle = dark ? '#140D0F' : '#F3EADF'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#C5A26B'; g.lineWidth = 4; g.strokeRect(18, 18, w - 36, h - 36);
      g.lineWidth = 1.5; g.strokeRect(28, 28, w - 56, h - 56);
      g.fillStyle = dark ? '#E2CDA4' : '#4A1A22';
      g.textAlign = 'center';
      g.font = '400 58px "DM Serif Display", Georgia, serif';
      fitText(g, k.name, w / 2, h * 0.52, w - 90, 58);
      g.font = '600 22px Inter, Arial, sans-serif';
      g.fillStyle = dark ? '#C5A26B' : '#8C2A36';
      g.fillText(k.sub.toUpperCase().split('').join(String.fromCharCode(8202)), w / 2, h * 0.74);
      g.fillStyle = '#C5A26B'; g.beginPath(); g.arc(w / 2, h * 0.24, 9, 0, Math.PI * 2); g.fill();
    });
  }
  function fitText(g, text, x, y, maxW, size) {
    let s = size; while (g.measureText(text).width > maxW && s > 20) { s -= 2; g.font = `400 ${s}px "DM Serif Display", Georgia, serif`; }
    g.fillText(text, x, y);
  }
}

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function easeOutBack(x) { const c1 = 1.4; const c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }
function easeInOut(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
