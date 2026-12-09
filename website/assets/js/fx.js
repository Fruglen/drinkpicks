/* Drinkpicks hero effects: slides, before/after, scan lens, drifting cards, depth wall. No dependencies. */
(() => {
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const onScreen = (el, cb) => new IntersectionObserver((e) => cb(e[0].isIntersecting)).observe(el);

  /* Old one-page anchors now live on their own pages */
  if (location.pathname === '/' && /^#(bar|parties|restock)$/.test(location.hash)) location.replace('/' + location.hash.slice(1));

  /* 1. Slides: autoplay, arrows, dots, swipe, keys */
  $$('[data-slides]').forEach((root) => {
    const slides = $$('.slide', root);
    const dots = $$('[data-dot]', root);
    const label = root.querySelector('[data-slide-label]');
    const DUR = +(root.dataset.slides || 7600);
    let i = 0, timer = 0, vis = true, hold = false;
    const show = (n) => {
      i = (n + slides.length) % slides.length;
      slides.forEach((s, k) => { const on = k === i; s.classList.toggle('on', on); s.setAttribute('aria-hidden', String(!on)); });
      dots.forEach((d, k) => { d.classList.toggle('on', k === i); d.setAttribute('aria-current', String(k === i)); });
      if (label) label.textContent = slides[i].dataset.label || '';
      root.style.setProperty('--dur', DUR + 'ms');
      root.classList.remove('run'); void root.offsetWidth; root.classList.add('run');
      slides[i].dispatchEvent(new CustomEvent('slide:on'));
      plan();
    };
    const plan = () => { clearTimeout(timer); if (!reduce && vis && !hold && !document.hidden) timer = setTimeout(() => show(i + 1), DUR); };
    root.querySelector('[data-prev]')?.addEventListener('click', () => show(i - 1));
    root.querySelector('[data-next]')?.addEventListener('click', () => show(i + 1));
    dots.forEach((d, k) => d.addEventListener('click', () => show(k)));
    root.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') show(i + 1); if (e.key === 'ArrowLeft') show(i - 1); });
    // pause while someone is using a slide (dragging the before/after)
    root.addEventListener('pointerdown', (e) => { if (e.target.closest('[data-compare]')) { hold = true; clearTimeout(timer); root.classList.add('held'); } });
    let x0 = null;
    root.addEventListener('touchstart', (e) => { x0 = e.target.closest('[data-compare]') ? null : e.touches[0].clientX; }, { passive: true });
    root.addEventListener('touchend', (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) show(i + (dx < 0 ? 1 : -1)); x0 = null; });
    onScreen(root, (v) => { vis = v; plan(); });
    document.addEventListener('visibilitychange', plan);
    if (reduce) root.classList.add('still');
    show(0);
  });

  /* 2. Before / after: drag the line to see the AI scan */
  $$('[data-compare]').forEach((el) => {
    const range = el.querySelector('input[type=range]');
    const set = (v) => el.style.setProperty('--pos', v + '%');
    range.addEventListener('input', () => set(range.value));
    const slide = el.closest('.slide');
    const sweep = () => {
      if (reduce) { set(55); range.value = 55; return; }
      const t0 = performance.now();
      const step = (t) => { const p = Math.min(1, (t - t0) / 2600); const e = 1 - Math.pow(1 - p, 3); const v = 92 - 52 * e; set(v); range.value = v; if (p < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    };
    if (slide) slide.addEventListener('slide:on', sweep); else onScreen(el, (v) => v && sweep());
    set(range.value);
  });

  /* 3. Scan lens: the bottle under your cursor gets read */
  $$('[data-lens]').forEach((el) => {
    let tx = 0.62, ty = 0.42, x = tx, y = ty, raf = 0, auto = !fine, t0 = performance.now();
    const read = el.querySelector('[data-lens-read]');
    const loop = (t) => {
      if (auto && !reduce) { const s = (t - t0) / 1000; tx = 0.62 + Math.sin(s * 0.55) * 0.16; ty = 0.46 + Math.sin(s * 0.9) * 0.24; }
      x += (tx - x) * 0.12; y += (ty - y) * 0.12;
      el.style.setProperty('--lx', (x * 100).toFixed(2) + '%');
      el.style.setProperty('--ly', (y * 100).toFixed(2) + '%');
      if (read) { const lvl = y > 0.38 ? 'Liquid line found' : 'Reading the label'; if (read.textContent !== lvl) read.textContent = lvl; }
      raf = requestAnimationFrame(loop);
    };
    if (fine) {
      el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); tx = (e.clientX - r.left) / r.width; ty = (e.clientY - r.top) / r.height; auto = false; el.classList.add('aim'); });
      el.addEventListener('pointerleave', () => { auto = true; t0 = performance.now(); el.classList.remove('aim'); });
    }
    if (reduce) { el.style.setProperty('--lx', '62%'); el.style.setProperty('--ly', '46%'); return; }
    onScreen(el, (v) => { cancelAnimationFrame(raf); if (v) raf = requestAnimationFrame(loop); });
  });

  /* 4 + 5. Drifting cards and depth wall: pointer and scroll parallax */
  $$('[data-parallax]').forEach((root) => {
    const items = $$('[data-z]', root).map((el) => ({ el, z: +el.dataset.z }));
    let mx = 0, my = 0, cx = 0, cy = 0, raf = 0, vis = true;
    if (reduce) return;
    if (fine) root.addEventListener('pointermove', (e) => { const r = root.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width - 0.5; my = (e.clientY - r.top) / r.height - 0.5; });
    const loop = () => {
      cx += (mx - cx) * 0.07; cy += (my - cy) * 0.07;
      const r = root.getBoundingClientRect(); const sc = Math.max(-1, Math.min(1, -r.top / Math.max(1, r.height)));
      items.forEach(({ el, z }) => el.style.setProperty('--pt', `translate3d(${(-cx * z * 60).toFixed(1)}px, ${(-cy * z * 40 - sc * z * 220).toFixed(1)}px, 0)`));
      raf = vis ? requestAnimationFrame(loop) : 0;
    };
    onScreen(root, (v) => { vis = v; if (v && !raf) raf = requestAnimationFrame(loop); });
  });
})();
