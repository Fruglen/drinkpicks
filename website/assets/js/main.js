/* Drinkpicks site: interactions. No dependencies. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* Nav: glass on scroll, mobile menu */
  const nav = $('#nav');
  const onScroll = () => nav && nav.classList.toggle('scrolled', scrollY > 20);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  const menuBtn = $('#menu-btn');
  const links = $('#nav-links');
  if (menuBtn && links) {
    const set = (open) => { links.classList.toggle('open', open); menuBtn.setAttribute('aria-expanded', String(open)); };
    menuBtn.addEventListener('click', () => set(!links.classList.contains('open')));
    links.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
  }

  /* Split headings into words for the rise-in effect */
  $$('[data-split]').forEach((el) => {
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.append(part); return; }
            const w = document.createElement('span'); w.className = 'w';
            const inner = document.createElement('span'); inner.textContent = part; inner.style.setProperty('--i', i++);
            w.append(inner); frag.append(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) walk(n);
      });
    };
    el.setAttribute('aria-label', el.textContent.trim());
    walk(el);
  });

  /* Reveal on scroll */
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  $$('.reveal, .reveal-3d, .split').forEach((el) => io.observe(el));

  /* Count-up numbers */
  const fmt = new Intl.NumberFormat('en-US');
  const counter = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      counter.unobserve(e.target);
      const el = e.target; const to = +el.dataset.count; const suf = el.dataset.suffix || '';
      if (reduce || to === 0) { el.textContent = fmt.format(to) + suf; return; }
      const t0 = performance.now(); const dur = 1600;
      const tick = (t) => {
        const p = Math.min(1, (t - t0) / dur); const eased = 1 - Math.pow(1 - p, 4);
        el.textContent = fmt.format(Math.round(to * eased)) + (p === 1 ? suf : '');
        if (p < 1) requestAnimationFrame(tick);
      };
      el.textContent = '0'; requestAnimationFrame(tick);
    });
  }, { threshold: 0.6 });
  $$('[data-count]').forEach((el) => counter.observe(el));

  /* 3D tilt for cards, plus pointer glare */
  if (finePointer && !reduce) {
    $$('[data-tilt]').forEach((el) => {
      const max = +(el.dataset.tiltMax || 9);
      let raf = 0;
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5; const y = (e.clientY - r.top) / r.height - 0.5;
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => { el.style.transform = `perspective(1000px) rotateX(${-y * max}deg) rotateY(${x * max}deg) translateZ(0)`; });
      });
      el.addEventListener('pointerleave', () => { cancelAnimationFrame(raf); el.style.transition = 'transform .6s cubic-bezier(.16,1,.3,1)'; el.style.transform = ''; setTimeout(() => (el.style.transition = ''), 600); });
    });
    $$('.feature').forEach((el) => {
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width; const y = (e.clientY - r.top) / r.height;
        el.style.setProperty('--px', `${x * 100}%`); el.style.setProperty('--py', `${y * 100}%`);
        el.style.transform = `perspective(900px) rotateX(${(0.5 - y) * 6}deg) rotateY(${(x - 0.5) * 6}deg)`;
      });
      el.addEventListener('pointerleave', () => { el.style.transform = ''; });
    });
    $$('.btn').forEach((b) => b.addEventListener('pointermove', (e) => {
      const r = b.getBoundingClientRect(); b.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`);
    }));
  }

  /* Phones: follow the pointer and cycle screens */
  $$('[data-stage]').forEach((stage) => {
    const phone = $('[data-phone]', stage);
    const imgs = $$('.screen img', phone);
    const dots = $('.screen-dots', stage);
    const baseY = parseFloat(getComputedStyle(phone).getPropertyValue('--ry')) || -14;
    if (finePointer && !reduce) {
      stage.addEventListener('pointermove', (e) => {
        const r = stage.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5; const y = (e.clientY - r.top) / r.height - 0.5;
        phone.style.setProperty('--ry', `${baseY * 0.4 + x * 22}deg`); phone.style.setProperty('--rx', `${-y * 14}deg`);
      });
      stage.addEventListener('pointerleave', () => { phone.style.setProperty('--ry', `${baseY}deg`); phone.style.setProperty('--rx', '4deg'); });
    }
    if (imgs.length < 2 || !dots) return;
    let cur = 0; let timer = 0;
    const show = (n) => {
      cur = (n + imgs.length) % imgs.length;
      imgs.forEach((im, i) => im.classList.toggle('on', i === cur));
      $$('button', dots).forEach((d, i) => d.setAttribute('aria-pressed', String(i === cur)));
    };
    imgs.forEach((im, i) => {
      const b = document.createElement('button'); b.type = 'button';
      b.setAttribute('aria-label', im.alt); b.setAttribute('aria-pressed', String(i === 0));
      b.addEventListener('click', () => { show(i); restart(); });
      dots.append(b);
    });
    const restart = () => { clearInterval(timer); if (!reduce) timer = setInterval(() => show(cur + 1), 3800); };
    new IntersectionObserver(([e]) => (e.isIntersecting ? restart() : clearInterval(timer))).observe(stage);
  });

  /* "Coming soon" toast for store buttons */
  const toast = $('#toast'); let toastT = 0;
  $$('[data-soon]').forEach((b) => b.addEventListener('click', () => {
    if (!toast) return;
    toast.classList.add('show'); clearTimeout(toastT);
    toastT = setTimeout(() => toast.classList.remove('show'), 3200);
  }));

  /* Feature pop-up */
  const modal = $('#feature-modal');
  if (modal) {
    const feats = $$('[data-feature]');
    let idx = 0;
    const fill = (i) => {
      idx = (i + feats.length) % feats.length;
      const f = feats[idx];
      const section = f.closest('section');
      $('#fm-over', modal).textContent = $('.overline', section)?.textContent.replace(/^\d+\s*·\s*/, '') || '';
      $('#fm-title', modal).textContent = $('h3', f).textContent;
      $('#fm-desc', modal).textContent = $('p', f).textContent;
      $('#fm-list', modal).innerHTML = $('.detail ul', f)?.innerHTML || '';
      const img = $('#fm-img', modal);
      img.src = `/assets/img/${f.dataset.shot || 's-bar'}.webp`;
      img.alt = `${$('h3', f).textContent} screen`;
    };
    feats.forEach((f, i) => f.addEventListener('click', () => { fill(i); modal.showModal(); }));
    $$('[data-step]', modal).forEach((b) => b.addEventListener('click', () => fill(idx + +b.dataset.step)));
    $('[data-close]', modal).addEventListener('click', () => modal.close());
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.close(); });
    modal.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') fill(idx + 1);
      if (e.key === 'ArrowLeft') fill(idx - 1);
    });
  }

  /* 21+ age check (home page only). Mirrors the app's birth-date check. Stays in this browser. */
  const gate = $('#age-gate');
  const KEY = 'dp-age-ok';
  let stored = null;
  try { stored = localStorage.getItem(KEY); } catch (_) { /* private mode */ }
  const isBot = /bot|crawl|spider|lighthouse|preview/i.test(navigator.userAgent);
  if (gate && stored !== '1' && !isBot) {
    gate.addEventListener('cancel', (e) => e.preventDefault()); // can't be dismissed with Esc
    gate.showModal();
    const form = $('#age-form', gate); const err = $('#age-err', gate);
    const inputs = $$('input', form);
    inputs.forEach((inp, i) => inp.addEventListener('input', () => {
      inp.value = inp.value.replace(/\D/g, '');
      if (inp.value.length === +inp.maxLength && inputs[i + 1]) inputs[i + 1].focus();
    }));
    setTimeout(() => inputs[0].focus(), 50);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const m = +form.m.value; const d = +form.d.value; const y = +form.y.value;
      const now = new Date();
      const dob = new Date(y, m - 1, d);
      const valid = y > 1900 && y <= now.getFullYear() && m >= 1 && m <= 12 && dob.getMonth() === m - 1 && dob.getDate() === d && dob <= now;
      if (!valid) { err.textContent = 'Please enter a real date, like 07 / 04 / 1990.'; return; }
      let age = now.getFullYear() - y;
      if (now.getMonth() < m - 1 || (now.getMonth() === m - 1 && now.getDate() < d)) age--;
      if (age >= 21) {
        try { localStorage.setItem(KEY, '1'); } catch (_) {}
        gate.close();
      } else {
        $('.age', gate).classList.add('denied');
      }
    });
  }

  /* Legal pages: highlight the section in view */
  const toc = $('.toc');
  if (toc) {
    const map = new Map($$('a', toc).map((a) => [a.getAttribute('href').slice(1), a]));
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        map.forEach((a) => a.classList.remove('on'));
        map.get(e.target.id)?.classList.add('on');
      });
    }, { rootMargin: '-20% 0px -70% 0px' });
    map.forEach((_, id) => { const h = document.getElementById(id); if (h) spy.observe(h); });
  }
})();
