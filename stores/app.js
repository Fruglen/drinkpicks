// Drinkpicks for stores: the store web portal.
// Liquor stores sign in by email, prove a Texas TABC permit, see party drink lists near them, quote a
// price, and handle the orders hosts pick. Every call goes through the store-api and store-signup
// functions, the same layer a partner system can use later. No build step: plain JavaScript.
(() => {
  'use strict';

  const cfg = window.DRINKPICKS_STORES || window.DRINKPICKS;
  const sb = window.supabase.createClient(cfg.url, cfg.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit', storageKey: 'dp-stores-auth' },
  });
  const FN = cfg.url.replace(/\/$/, '') + '/functions/v1/';
  const TZ = 'America/Chicago';
  const $app = document.getElementById('app');
  const $toasts = document.getElementById('toasts');

  const S = {
    me: null, // { user, stores[], admin }
    sid: localStorage.getItem('dp-store') || null,
    unread: 0,
    newOrders: 0,
    todayCount: 0,
    parties: [],
    channel: null,
    booted: false,
  };
  const store = () => S.me?.stores.find((s) => s.id === S.sid) || null;

  // The registers stores ring sales on. Asked at sign-up so we know how orders can reach the register.
  const CHECKOUTS = [
    ['clover', 'Clover'], ['square', 'Square'], ['korona', 'KORONA POS'], ['lightspeed', 'Lightspeed'],
    ['bottle_pos', 'Bottle POS'], ['mpower', 'mPower Beverage'], ['liquor_pos', 'Liquor POS'], ['nrs', 'NRS'],
    ['pos_nation', 'POS Nation'], ['other', 'Something else'], ['none', 'No register system'],
  ];
  const HUBS = [['none', 'No'], ['cityhive', 'Yes, on City Hive'], ['bottlecapps', 'Yes, on Bottlecapps'], ['both', 'Yes, on both']];

  // ------------------------------------------------------------------ small helpers
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k in el && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
    add(el, kids);
    return el;
  }
  function add(el, kids) {
    for (const k of kids.flat(Infinity)) {
      if (k == null || k === false) continue;
      el.append(k instanceof Node ? k : document.createTextNode(String(k)));
    }
    return el;
  }
  const ICONS = {
    parties: 'M8 3h8l-1 7a3 3 0 0 1-6 0L8 3Zm4 10v6m-4 2h8',
    orders: 'M5 7h14l-1.5 12h-11L5 7Zm4 0a3 3 0 0 1 6 0',
    alerts: 'M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Zm4 4h4',
    settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-1.6 1.6 1.2-2 3.4-1.9-.7a7 7 0 0 1-1.6.9L15 20h-4l-.5-1.8a7 7 0 0 1-1.6-.9l-1.9.7-2-3.4 1.6-1.2a7 7 0 0 1 0-1.8L5 10.4l2-3.4 1.9.7a7 7 0 0 1 1.6-.9L11 5h4l.5 1.8a7 7 0 0 1 1.6.9l1.9-.7 2 3.4-1.6 1.2a7 7 0 0 1 0 1.8Z',
    team: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm-6 9a6 6 0 0 1 12 0m1-9a3 3 0 1 0 0-6m2 15a6 6 0 0 0-3-5.2',
    billing: 'M3 7h18v10H3V7Zm0 4h18M7 15h3',
    admin: 'M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3Zm-3 9 2 2 4-4',
    back: 'M15 6l-6 6 6 6',
    glass: 'M8 3h8l-1 7a3 3 0 0 1-6 0L8 3Zm4 10v6m-4 2h8',
    check: 'M5 12l5 5L20 7',
    store: 'M4 10h16l-1-5H5l-1 5Zm1 0v9h14v-9M9 19v-5h6v5',
    earnings: 'M4 20h16M7 16v-5m5 5V7m5 9v-3',
    barcode: 'M4 6v12M7 6v12M10 6v12M14 6v12M16 6v12M20 6v12',
    camera: 'M4 8h3l2-2h6l2 2h3v11H4V8Zm8 9a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z',
    print: 'M7 9V4h10v5M6 18H4v-7h16v7h-2M7 14h10v6H7v-6Z',
    minus: 'M6 12h12',
    plus: 'M12 6v12M6 12h12',
    sound: 'M5 10v4h3l5 4V6l-5 4H5Zm12-1a4 4 0 0 1 0 6',
  };
  function icon(name) {
    const NS = 'http://www.w3.org/2000/svg';
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('fill', 'none');
    s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '1.7');
    s.setAttribute('stroke-linecap', 'round');
    s.setAttribute('stroke-linejoin', 'round');
    s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', ICONS[name] || ICONS.glass);
    s.append(p);
    return s;
  }
  const money = (c) => (c == null ? '' : '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const dollars = (c) => (c == null ? '' : '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 }));
  function toCents(str) {
    const t = String(str ?? '').replace(/[$,\s]/g, '');
    if (!/^\d+(\.\d{0,2})?$/.test(t)) return null;
    const c = Math.round(parseFloat(t) * 100);
    return c >= 1 && c <= 500000 ? c : null;
  }
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
  const fmt = (iso, opts) => new Intl.DateTimeFormat('en-US', { timeZone: TZ, ...opts }).format(new Date(iso));
  const dayTime = (iso) => fmt(iso, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const dateOnly = (iso) => fmt(iso, { month: 'short', day: 'numeric', year: 'numeric' });
  function ago(iso) {
    const s = Math.max(0, (Date.now() - new Date(iso)) / 1000);
    if (s < 60) return 'Just now';
    if (s < 3600) return `${Math.floor(s / 60)} min ago`;
    if (s < 86400) return `${Math.floor(s / 3600)} hr ago`;
    return fmt(iso, { month: 'short', day: 'numeric' });
  }
  function untilText(iso) {
    const ms = new Date(iso) - Date.now();
    if (ms <= 0) return 'Closed';
    const m = Math.floor(ms / 60000);
    if (m < 60) return `Closes in ${m} min`;
    const hrs = Math.floor(m / 60);
    if (hrs < 24) return `Closes in ${hrs} hr ${m % 60} min`;
    return `Closes ${dayTime(iso)}`;
  }
  function countdown(iso) {
    const el = h('span', { class: 'countdown', 'data-until': iso });
    paintCountdown(el);
    return el;
  }
  function paintCountdown(el) {
    const iso = el.getAttribute('data-until');
    el.textContent = untilText(iso);
    el.classList.toggle('soon', new Date(iso) - Date.now() < 3600000);
  }
  setInterval(() => document.querySelectorAll('[data-until]').forEach(paintCountdown), 30000);

  // Texas package stores may sell Monday to Saturday, 10 AM to 9 PM, and are closed on New Year's Day,
  // Thanksgiving and Christmas (and the Monday after, when one falls on a Sunday). The server checks
  // the same rule; this only keeps the time picker honest.
  const partsFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' });
  function chicago(d) {
    const p = Object.fromEntries(partsFmt.formatToParts(d).map((x) => [x.type, x.value]));
    const dow = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
    return { y: +p.year, mo: +p.month, d: +p.day, hr: +p.hour, mi: +p.minute, dow };
  }
  function closedDay(y, mo, d, dow) {
    if (dow === 0) return true;
    const md = `${mo}-${d}`;
    if (md === '1-1' || md === '12-25') return true;
    if (mo === 11 && dow === 4 && d >= 22 && d <= 28) return true; // fourth Thursday
    if (dow === 1) {
      const prev = new Date(Date.UTC(y, mo - 1, d - 1));
      const pmd = `${prev.getUTCMonth() + 1}-${prev.getUTCDate()}`;
      if (pmd === '1-1' || pmd === '12-25') return true;
    }
    return false;
  }
  function storeOpen(date) {
    const c = chicago(date);
    if (closedDay(c.y, c.mo, c.d, c.dow)) return false;
    const mins = c.hr * 60 + c.mi;
    return mins >= 600 && mins <= 1260;
  }
  function readySlots(pickupBy) {
    const step = 30 * 60000;
    let t = Math.ceil((Date.now() + 31 * 60000) / step) * step;
    const end = new Date(pickupBy).getTime();
    const out = [];
    while (t <= end && out.length < 400) {
      const d = new Date(t);
      if (storeOpen(d)) out.push(d.toISOString());
      t += step;
    }
    return out;
  }

  // ------------------------------------------------------------------ calls
  async function api(fn, body) {
    const { data } = await sb.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw Object.assign(new Error('Sign in first.'), { status: 401 });
    const payload = fn === 'store-api' && S.sid && !('store_id' in body) ? { store_id: S.sid, ...body } : body;
    let res;
    try {
      res = await fetch(FN + fn, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token, apikey: cfg.anonKey },
        body: JSON.stringify(payload),
      });
    } catch {
      throw new Error('No connection. Check your internet and try again.');
    }
    let j = {};
    try {
      j = await res.json();
    } catch {
      /* empty */
    }
    if (!res.ok || j.error) {
      if (res.status === 401) setTimeout(() => sb.auth.signOut(), 0);
      throw Object.assign(new Error(j.error || 'Something went wrong. Try again.'), { status: res.status, reason: j.reason });
    }
    return j;
  }
  async function busy(btn, fn) {
    btn.setAttribute('aria-busy', 'true');
    try {
      return await fn();
    } finally {
      btn.removeAttribute('aria-busy');
    }
  }

  // ------------------------------------------------------------------ toasts and dialogs
  function toast(title, body, href) {
    const t = h('button', { class: 'toast', type: 'button' }, h('div', {}, h('b', { text: title }), body ? h('p', { text: body }) : null));
    const close = () => {
      t.classList.add('out');
      setTimeout(() => t.remove(), 260);
    };
    t.addEventListener('click', () => {
      if (href) location.hash = href;
      close();
    });
    // Three at most: the oldest goes first.
    while ($toasts.children.length >= 3) $toasts.firstElementChild.remove();
    $toasts.append(t);
    setTimeout(close, 6000);
  }
  function confirmBox({ title, body, ok, danger, input }) {
    return new Promise((resolve) => {
      const field = input ? h('textarea', { class: 'input', placeholder: input, maxlength: 200, rows: 3 }) : null;
      const done = (v) => {
        back.remove();
        document.removeEventListener('keydown', esc);
        resolve(v);
      };
      const esc = (e) => e.key === 'Escape' && done(null);
      const okBtn = h('button', { class: 'btn ' + (danger ? 'danger' : 'primary'), type: 'button', onclick: () => done({ note: field ? field.value.trim() : '' }) }, ok);
      const back = h(
        'div',
        { class: 'confirm-back', onclick: (e) => e.target === back && done(null) },
        h('div', { class: 'card confirm', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
          h('h3', { text: title }),
          body ? h('p', { class: 'muted', text: body }) : null,
          field,
          h('div', { class: 'acts' }, h('button', { class: 'btn ghost', type: 'button', onclick: () => done(null) }, 'Cancel'), okBtn)),
      );
      document.addEventListener('keydown', esc);
      document.body.append(back);
      (field || okBtn).focus();
    });
  }

  // Which register the store uses, and whether it already takes app orders elsewhere.
  function checkoutFields(s, disabled) {
    const known = s && s.checkout_system && s.checkout_system !== 'unknown';
    const sys = h('select', { class: 'input', required: true, disabled, 'aria-label': 'Checkout system' },
      h('option', { value: '', text: 'Choose one', disabled: true, selected: !known }),
      CHECKOUTS.map(([v, t]) => h('option', { value: v, text: t, selected: s?.checkout_system === v })));
    const other = h('input', { class: 'input', maxlength: 60, placeholder: 'Name of your register system', value: s?.checkout_other || '', disabled });
    const otherWrap = h('label', { class: 'field', hidden: s?.checkout_system !== 'other' }, h('span', { text: 'Which one?' }), other);
    sys.addEventListener('change', () => {
      otherWrap.hidden = sys.value !== 'other';
      if (!otherWrap.hidden) other.focus();
    });
    const hub = h('select', { class: 'input', disabled },
      HUBS.map(([v, t]) => h('option', { value: v, text: t, selected: (s?.order_hub && s.order_hub !== 'unknown' ? s.order_hub : 'none') === v })));
    const nodes = [
      h('label', { class: 'field' }, h('span', { text: 'Checkout system you ring sales on' }), sys,
        h('small', { class: 'hint', style: { display: 'block' }, text: 'Every order comes with a barcode for each bottle, so staff scan it into your register. No retyping.' })),
      otherWrap,
      h('label', { class: 'field' }, h('span', { text: 'Do you already take orders through a delivery or pickup app?' }), hub),
    ];
    const read = () => (sys.value
      ? { checkout_system: sys.value, checkout_other: sys.value === 'other' ? other.value.trim() : '', order_hub: hub.value }
      : { order_hub: hub.value });
    return { nodes, read, sys };
  }

  // ------------------------------------------------------------------ sign in
  function brand() {
    return h('div', { class: 'brand' }, h('img', { src: 'icon.png', alt: '' }), h('div', {}, h('b', { text: 'Drinkpicks' }), h('small', { text: 'For stores' })));
  }
  function solo(...kids) {
    $app.replaceChildren(h('div', { class: 'solo' }, h('div', { class: 'solo-inner page' }, brand(), kids)));
  }

  function renderSignIn(prefill) {
    const email = h('input', { class: 'input', type: 'email', name: 'email', autocomplete: 'email', required: true, placeholder: 'you@yourstore.com', value: prefill || '' });
    const err = h('p', { class: 'err', role: 'alert' });
    const btn = h('button', { class: 'btn primary lg wide', type: 'submit' }, 'Email me a sign-in code');
    const form = h('form', { novalidate: true }, h('label', { class: 'field' }, h('span', { text: 'Store email' }), email), btn, err);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.textContent = '';
      const v = email.value.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return (err.textContent = 'Enter your email address.');
      await busy(btn, async () => {
        const { error } = await sb.auth.signInWithOtp({ email: v, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname } });
        if (error) err.textContent = error.status === 429 ? 'Too many tries. Wait a minute and try again.' : 'We couldn’t send the code. Try again.';
        else renderCode(v);
      });
    });
    solo(
      h('div', { class: 'hero' },
        h('h1', { class: 'serif', text: 'Win party orders near your store.' }),
        h('p', { text: 'Hosts near you share the bottles they need for a party. You quote your price, the host picks a store, and their guests come in to buy.' })),
      form,
      h('ol', { class: 'steps' },
        h('li', {}, h('b', { text: '1' }), 'Sign in with your store email.'),
        h('li', {}, h('b', { text: '2' }), 'We check your TABC permit against the state’s records.'),
        h('li', {}, h('b', { text: '3' }), 'Quote on party lists in your area while they’re open.')),
    );
    email.focus();
  }

  function renderCode(email) {
    const code = h('input', { class: 'input code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 10, placeholder: '••••••', 'aria-label': 'Sign-in code' });
    const err = h('p', { class: 'err', role: 'alert' });
    const btn = h('button', { class: 'btn primary lg wide', type: 'submit' }, 'Sign in');
    const resend = h('button', { class: 'link', type: 'button', disabled: true }, 'Send a new code');
    let wait = 60;
    const tick = setInterval(() => {
      wait -= 1;
      resend.textContent = wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code';
      resend.disabled = wait > 0;
      if (wait <= 0) clearInterval(tick);
    }, 1000);
    resend.addEventListener('click', async () => {
      const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname } });
      err.textContent = error ? 'We couldn’t send the code. Try again in a minute.' : '';
      if (!error) toast('New code sent', email);
    });
    const form = h('form', { novalidate: true }, h('label', { class: 'field' }, h('span', { text: 'Code' }), code), btn, err);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const t = code.value.replace(/\D/g, '');
      if (t.length < 6) return (err.textContent = 'Enter the code from the email.');
      await busy(btn, async () => {
        const { error } = await sb.auth.verifyOtp({ email, token: t, type: 'email' });
        if (error) err.textContent = 'That code didn’t work. Check it, or send a new one.';
        else clearInterval(tick);
      });
    });
    code.addEventListener('input', () => {
      if (code.value.replace(/\D/g, '').length === 6) form.requestSubmit();
    });
    solo(
      h('p', { class: 'over', text: 'Check your email' }),
      h('h1', { class: 'serif', style: { fontSize: '36px', margin: '8px 0 8px' }, text: 'Enter your code' }),
      h('p', { class: 'muted', style: { margin: '0 0 24px' } }, 'We sent a code to ', h('b', { text: email }), '. You can also tap the link in that email.'),
      form,
      h('div', { style: { display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap' } },
        h('button', { class: 'link', type: 'button', onclick: () => { clearInterval(tick); renderSignIn(email); } }, 'Use another email'), resend),
    );
    code.focus();
  }

  // ------------------------------------------------------------------ sign up a store
  function renderOnboarding() {
    const permit = h('input', { class: 'input', inputmode: 'numeric', autocomplete: 'off', maxlength: 12, placeholder: 'For example 1234567', 'aria-describedby': 'permit-hint' });
    const err = h('p', { class: 'err', role: 'alert' });
    const btn = h('button', { class: 'btn primary lg wide', type: 'submit' }, 'Check my permit');
    const form = h('form', { novalidate: true },
      h('label', { class: 'field' }, h('span', { text: 'TABC permit number' }), permit,
        h('p', { class: 'hint', id: 'permit-hint', text: 'It’s on your TABC certificate. Package stores (P, Q, BQ) and wine and beer retailers (BF) with an active Texas permit can join.' })),
      btn, err);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.textContent = '';
      const id = permit.value.replace(/\D/g, '');
      if (id.length < 5) return (err.textContent = 'Enter the permit number from your TABC certificate.');
      await busy(btn, async () => {
        try {
          const r = await api('store-signup', { action: 'check', tabc_license_id: id });
          renderStoreDetails(r.permit);
        } catch (x) {
          err.textContent = x.message;
        }
      });
    });
    solo(
      h('div', { class: 'progress', 'aria-hidden': 'true' }, h('i', { class: 'on' }), h('i'), h('i')),
      h('p', { class: 'over', text: 'Step 1 of 3' }),
      h('h1', { class: 'serif', style: { fontSize: '36px', margin: '8px 0 8px' }, text: 'Your TABC permit' }),
      h('p', { class: 'muted', style: { margin: '0 0 24px' }, text: 'We check it against the Texas Alcoholic Beverage Commission’s public records, so only licensed stores can quote.' }),
      form,
      h('button', { class: 'link', type: 'button', onclick: () => sb.auth.signOut() }, 'Sign out'),
    );
    permit.focus();
  }

  function renderStoreDetails(p) {
    const name = h('input', { class: 'input', maxlength: 80, value: p.trade_name || p.owner || '', required: true });
    const phone = h('input', { class: 'input', type: 'tel', autocomplete: 'tel', maxlength: 20, placeholder: '(972) 555-0123', required: true });
    const email = h('input', { class: 'input', type: 'email', maxlength: 160, value: S.me?.user?.email || '' });
    const web = h('input', { class: 'input', type: 'url', maxlength: 200, placeholder: 'https://' });
    const miles = h('output', { text: '10 miles' });
    const radius = h('input', { type: 'range', min: 1, max: 30, step: 1, value: 10, 'aria-label': 'How far you serve, in miles' });
    radius.addEventListener('input', () => (miles.textContent = plural(+radius.value, 'mile')));
    const note = h('textarea', { class: 'input', maxlength: 200, rows: 2, placeholder: 'Ask at the register for Drinkpicks orders.' });
    const co = checkoutFields(null, false);
    const err = h('p', { class: 'err', role: 'alert' });
    const btn = h('button', { class: 'btn primary lg wide', type: 'submit' }, 'Send for review');
    co.sys.addEventListener('change', () => (err.textContent = ''));
    const form = h('form', { novalidate: true },
      h('label', { class: 'field' }, h('span', { text: 'Store name hosts see' }), name),
      h('div', { class: 'two' },
        h('label', { class: 'field' }, h('span', { text: 'Store phone' }), phone),
        h('label', { class: 'field' }, h('span', { text: 'Email for order alerts' }), email)),
      h('label', { class: 'field' }, h('span', { text: 'Website (optional)' }), web),
      co.nodes,
      h('label', { class: 'field' }, h('span', {}, 'Party lists within ', miles, ' of the store'), radius),
      h('label', { class: 'field' }, h('span', { text: 'Pickup note for guests (optional)' }), note),
      btn, err);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.textContent = '';
      if (!name.value.trim()) return (err.textContent = 'Enter the store name.');
      if (!/^\+?[0-9 ().-]{10,20}$/.test(phone.value.trim())) return (err.textContent = 'Enter the store phone number.');
      if (!co.sys.value) {
        co.sys.focus();
        return (err.textContent = 'Pick the checkout system you ring sales on.');
      }
      await busy(btn, async () => {
        try {
          await api('store-signup', {
            action: 'create', tabc_license_id: p.tabc_license_id, name: name.value.trim(), phone: phone.value.trim(),
            email: email.value.trim(), website: web.value.trim(), serve_radius_mi: +radius.value, pickup_note: note.value.trim(),
            ...co.read(),
          });
          await loadMe();
          toast('Sent for review', 'We’ll email you when your store is approved.');
        } catch (x) {
          err.textContent = x.message;
        }
      });
    });
    solo(
      h('div', { class: 'progress', 'aria-hidden': 'true' }, h('i', { class: 'on' }), h('i', { class: 'on' }), h('i')),
      h('p', { class: 'over', text: 'Step 2 of 3' }),
      h('h1', { class: 'serif', style: { fontSize: '36px', margin: '8px 0 16px' }, text: 'We found your permit' }),
      h('div', { class: 'card', style: { margin: '0 0 24px' } },
        h('div', { style: { display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'center' } },
          h('b', { text: p.trade_name || p.owner }), h('span', { class: 'pill sage' }, h('span', { class: 'dot' }), p.status || 'Active')),
        h('dl', { class: 'record' },
          h('dt', { text: 'Permit' }), h('dd', { text: `${p.license_label} (${p.license_type}) ${p.tabc_license_id}` }),
          p.owner ? [h('dt', { text: 'Owner' }), h('dd', { text: p.owner })] : null,
          h('dt', { text: 'Address' }), h('dd', { text: `${p.address}, ${p.city} ${p.zip}` }),
          p.expires ? [h('dt', { text: 'Expires' }), h('dd', { text: dateOnly(p.expires + 'T12:00:00Z') })] : null),
        h('p', { class: 'hint', text: 'Hosts see this address. It comes from TABC’s records, so it can’t be changed here.' }),
        h('button', { class: 'link', type: 'button', onclick: renderOnboarding }, 'Not your store? Check another number')),
      form,
    );
    phone.focus();
  }

  // ------------------------------------------------------------------ app shell
  const NAV = [
    ['parties', 'Party lists'],
    ['orders', 'Orders'],
    ['earnings', 'Earnings'],
    ['alerts', 'Alerts'],
    ['settings', 'Store'],
    ['team', 'Team'],
    ['billing', 'Billing'],
  ];
  function currentRoute() {
    const [r, id] = location.hash.replace(/^#\/?/, '').split('/');
    return { r: r || (store() ? 'parties' : 'admin'), id: id || null };
  }
  function badgeFor(key) {
    if (key === 'alerts') return S.unread ? String(S.unread > 99 ? '99+' : S.unread) : '';
    if (key === 'orders') return S.newOrders ? String(S.newOrders) : '';
    return '';
  }
  function navItems(tabs) {
    const items = store() ? NAV.slice() : [];
    if (S.me?.admin) items.push(['admin', 'Review']);
    if (tabs) return items.filter(([k]) => ['parties', 'orders', 'alerts', 'settings', 'admin'].includes(k)).slice(0, 5);
    return items;
  }
  function renderShell() {
    const s = store();
    const sideNav = h('nav', { class: 'nav', 'aria-label': 'Main' },
      navItems(false).map(([k, label]) => h('a', { href: '#' + k, 'data-k': k }, icon(k === 'settings' ? 'store' : k), label, h('span', { class: 'badge', 'data-badge': k }))));
    const picker = S.me.stores.length > 1
      ? h('select', { class: 'input', 'aria-label': 'Store', onchange: (e) => pickStore(e.target.value) },
        S.me.stores.map((x) => h('option', { value: x.id, selected: x.id === S.sid, text: x.name })))
      : s ? h('div', { class: 'name', text: s.name }) : null;
    const side = h('aside', { class: 'side' }, brand(), h('div', { class: 'store-pick' }, picker), sideNav,
      h('div', { class: 'foot' },
        h('p', { class: 'small', text: S.me.user.email }),
        h('button', { class: 'link', type: 'button', onclick: () => sb.auth.signOut() }, 'Sign out')));
    const tabs = h('nav', { class: 'tabs', 'aria-label': 'Main' },
      navItems(true).map(([k, label]) => h('a', { href: '#' + k, 'data-k': k }, icon(k === 'settings' ? 'store' : k), label, h('span', { class: 'badge', 'data-badge': k }))));
    const main = h('main', { class: 'main', id: 'main' });
    $app.replaceChildren(h('div', { class: 'shell' }, side, main), tabs);
    paintBadges();
    route();
  }
  function paintBadges() {
    document.querySelectorAll('[data-badge]').forEach((b) => (b.textContent = badgeFor(b.getAttribute('data-badge'))));
    document.title = (S.unread ? `(${S.unread}) ` : '') + 'Drinkpicks for stores';
  }
  function setCurrent(r) {
    const key = ['party', 'sent', 'today'].includes(r) ? 'parties' : r === 'order' ? 'orders' : r;
    document.querySelectorAll('.nav a, .tabs a').forEach((a) => (a.getAttribute('data-k') === key ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  }
  function page(...kids) {
    const main = document.getElementById('main');
    if (!main) return null;
    const p = h('div', { class: 'page' }, mobileTop(), kids);
    main.replaceChildren(p);
    window.scrollTo({ top: 0 });
    return p;
  }
  function mobileTop() {
    return h('div', { class: 'mobile-top' }, brand(), h('a', { class: 'btn ghost', href: '#team', style: { minHeight: '40px' } }, 'More'));
  }
  function head(over, title, sub, right) {
    return h('div', { class: 'head' }, h('div', {}, over ? h('p', { class: 'over', text: over }) : null, h('h1', { class: 'serif', text: title }), sub ? h('p', { text: sub }) : null), right || null);
  }
  function loading() {
    page(h('div', { class: 'skeleton', style: { height: '120px', minHeight: 0, marginBottom: '14px' } }), h('div', { class: 'skeleton' }));
  }
  function emptyState(ic, title, body, action) {
    return h('div', { class: 'card empty' }, h('div', { class: 'glass' }, icon(ic)), h('h2', { text: title }), h('p', { text: body }), action ? h('div', { style: { marginTop: '20px' } }, action) : null);
  }
  function failed(x, retry) {
    page(emptyState('alerts', 'That didn’t load', x.message || 'Try again.', h('button', { class: 'btn', type: 'button', onclick: retry }, 'Try again')));
  }

  let routeSeq = 0;
  async function route() {
    if (!S.me) return;
    const { r, id } = currentRoute();
    setCurrent(r);
    const seq = ++routeSeq;
    const fresh = () => seq === routeSeq;
    const s = store();
    if (!s && r !== 'admin') return (location.hash = '#admin');
    try {
      if (r === 'parties') await viewParties(fresh);
      else if (r === 'party') await viewParty(id, fresh);
      else if (r === 'sent') await viewSent(fresh);
      else if (r === 'today') await viewToday(fresh);
      else if (r === 'earnings') await viewEarnings(fresh);
      else if (r === 'orders' || r === 'order') await viewOrders(id, fresh);
      else if (r === 'alerts') await viewAlerts(fresh);
      else if (r === 'settings') await viewSettings(fresh);
      else if (r === 'team') await viewTeam(fresh);
      else if (r === 'billing') await viewBilling(fresh);
      else if (r === 'admin' && S.me.admin) await viewAdmin(fresh);
      else location.hash = '#parties';
    } catch (x) {
      if (fresh()) failed(x, route);
    }
  }

  // ------------------------------------------------------------------ party lists
  function statusNotice(s) {
    if (s.status === 'pending') return emptyState('check', 'Your store is in review', 'A Drinkpicks person checks every new store. We’ll email you, and party lists near you will show up here once you’re approved.');
    if (s.status === 'rejected') return emptyState('alerts', 'We couldn’t approve this store', s.review_note || 'Questions? Email info@futuremk.com.');
    if (s.status === 'paused') return emptyState('alerts', 'Your store is paused', s.review_note || 'Drinkpicks paused new party lists for your store. Questions? Email info@futuremk.com.');
    return null;
  }
  function quotePill(p) {
    const q = p.my_quote;
    if (q?.status === 'active') return h('span', { class: 'pill brass' }, 'Your quote ', money(q.subtotal_cents));
    if (q?.status === 'won') return h('span', { class: 'pill sage' }, h('span', { class: 'dot' }), 'You won');
    if (q?.status === 'lost') return h('span', { class: 'pill', text: 'Host picked another store' });
    return h('span', { class: 'pill', text: p.other_quotes ? `${plural(p.other_quotes, 'other quote')}` : 'No quotes yet' });
  }
  function thumbs(items) {
    return h('div', { class: 'thumbs', 'aria-hidden': 'true' },
      items.slice(0, 4).map((it) => h('span', { style: /^https:\/\//.test(it.image_url || '') ? { backgroundImage: `url("${encodeURI(it.image_url)}")` } : {} })));
  }
  async function viewParties(fresh) {
    const s = store();
    if (!S.parties.length) loading();
    const r = await api('store-api', { action: 'parties' });
    if (!fresh()) return;
    S.parties = r.parties || [];
    const live = h('span', { class: 'pill sage live' }, h('span', { class: 'dot' }), 'Live');
    const hdr = head(s.name, 'Party lists', `Parties within ${plural(s.serve_radius_mi, 'mile')} that want quotes. Other stores can’t see your prices.`, s.status === 'approved' ? live : null);
    const note = statusNotice(s);
    if (note) return page(hdr, note);
    if (r.located === false) return page(hdr, emptyState('store', 'We’re finding your store on the map', 'Party lists show up once your address is placed. Email info@futuremk.com if this doesn’t clear up soon.'));
    if (!s.accepting) return page(hdr, homeTabs('parties'), h('div', { class: 'notice' }, 'You’ve paused new party lists. Turn them back on in ', h('a', { href: '#settings', text: 'Store' }), '.'), list());
    return page(hdr, homeTabs('parties'), list());

    function list() {
      if (!S.parties.length) {
        return emptyState('glass', 'No open lists near you right now', 'When a host nearby asks stores for quotes, the list shows up here right away and we alert you. Lists stay open for a few hours.');
      }
      return h('div', { class: 'grid' }, S.parties.map((p) => {
        const bottles = p.items.reduce((n, i) => n + i.qty, 0);
        return h('a', { class: 'card party', href: '#party/' + p.invite_id },
          h('div', {}, h('p', { class: 'over', text: `${p.miles} mi away · ${p.guests} guests` }), h('p', { class: 'when', text: p.party_label })),
          h('div', { class: 'facts' }, h('span', { class: 'pill', text: 'Pickup by ' + p.pickup_label })),
          h('div', { class: 'bottles' }, thumbs(p.items), `${plural(p.items.length, 'drink')}, ${plural(bottles, 'bottle')}`),
          h('div', { class: 'foot' }, countdown(p.quotes_close_at), quotePill(p)));
      }));
    }
  }

  function homeTabs(active) {
    const tabs = [['parties', 'Open lists', S.parties.length], ['sent', 'Bids sent', 0], ['today', 'Pickups today', S.todayCount]];
    return h('nav', { class: 'seg', 'aria-label': 'Party lists' }, tabs.map(([k, t, n]) =>
      h('a', { href: '#' + k, 'aria-current': k === active ? 'page' : null }, t, n ? h('span', { class: 'n', text: String(n) }) : null)));
  }

  const SENT_LABEL = { active: ['Waiting for the host', 'brass'], won: ['Won', 'sage'], lost: ['Not picked', ''], withdrawn: ['Taken back', ''] };
  async function viewSent(fresh) {
    loading();
    const r = await api('store-api', { action: 'quotes' });
    if (!fresh()) return;
    const qs = r.quotes || [];
    const decided = qs.filter((q) => q.status === 'won' || q.status === 'lost');
    const won = decided.filter((q) => q.status === 'won').length;
    const hdr = head(store().name, 'Bids sent', decided.length ? `You won ${won} of ${plural(decided.length, 'party')} the hosts decided on in the last 60 days.` : 'Every quote you send, and how it ended.');
    if (!qs.length) return page(hdr, homeTabs('sent'), emptyState('glass', 'No bids yet', 'Quote on an open party list and it shows up here until the host picks a store.', h('a', { class: 'btn', href: '#parties' }, 'See open lists')));
    page(hdr, homeTabs('sent'), h('div', { class: 'card rows sent' }, qs.map((q) => {
      const [label, tone] = SENT_LABEL[q.status] || [q.status, ''];
      const href = q.status === 'won' && q.order_id ? '#order/' + q.order_id : q.status === 'active' ? '#party/' + q.invite_id : null;
      const detail = q.status === 'lost' && q.winning_cents != null
        ? `The picked quote was ${money(q.winning_cents)}. Yours was ${money(q.subtotal_cents)}.`
        : `${money(q.subtotal_cents)} for ${q.items_covered} of ${plural(q.items_total, 'drink')} · ready ${q.ready_label}`;
      return h(href ? 'a' : 'div', { class: 'r', href },
        h('div', {}, h('b', { text: `${q.party_label} · ${q.guests} guests` }), h('div', { class: 'small', text: detail })),
        h('div', { class: 'end' }, q.status === 'active' ? countdown(q.quotes_close_at) : null, h('span', { class: 'pill ' + tone, text: label })));
    })));
  }

  const chicagoDay = (iso) => fmt(iso, { year: 'numeric', month: '2-digit', day: '2-digit' });
  async function viewToday(fresh) {
    loading();
    const r = await api('store-api', { action: 'orders' });
    if (!fresh()) return;
    const today = chicagoDay(new Date().toISOString());
    const list = (r.orders || []).filter((o) => ['new', 'accepted', 'ready'].includes(o.status) && (chicagoDay(o.ready_at) === today || chicagoDay(o.pickup_by) === today));
    S.todayCount = list.length;
    const hdr = head(store().name, 'Pickups today', 'Orders that are due ready or picked up today.');
    if (!list.length) return page(hdr, homeTabs('today'), emptyState('orders', 'No pickups today', 'Orders with a ready time or pickup deadline today show up here.', h('a', { class: 'btn', href: '#orders' }, 'All orders')));
    page(hdr, homeTabs('today'), list.map((o) => orderCard(o)));
  }

  async function viewParty(id, fresh) {
    if (!S.parties.some((p) => p.invite_id === id)) loading();
    const r = await api('store-api', { action: 'parties' });
    if (!fresh()) return;
    S.parties = r.parties || [];
    const p = S.parties.find((x) => x.invite_id === id);
    const back = h('a', { class: 'back', href: '#parties' }, icon('back'), 'Party lists');
    if (!p) return page(back, emptyState('glass', 'This list isn’t open', 'The host may have picked a store, closed quotes, or canceled the party.'));

    const q = p.my_quote;
    const closedForMe = q && (q.status === 'won' || q.status === 'lost');
    const prior = Object.fromEntries((q?.lines || []).map((l) => [l.item_id, l]));
    const lines = p.items.map((it) => {
      const was = prior[it.item_id];
      const remembered = !was && it.last_price_cents;
      return {
        it,
        available: was ? was.available : true,
        price: was?.unit_price_cents ? (was.unit_price_cents / 100).toFixed(2) : remembered ? (it.last_price_cents / 100).toFixed(2) : '',
        remembered,
        swap: was?.swap_name || '',
        code: was?.barcode || it.barcode || '',
      };
    });
    const slots = readySlots(p.pickup_by);
    let readyAt = q?.ready_at && slots.includes(new Date(q.ready_at).toISOString()) ? new Date(q.ready_at).toISOString() : null;

    const big = h('p', { class: 'big serif' });
    const covered = h('span', { class: 'num' });
    const bottlesOut = h('span', { class: 'num' });
    const readyOut = h('span');
    const sendTotal = h('b');
    const err = h('p', { class: 'err', role: 'alert' });
    const sendBtn = h('button', { class: 'btn primary lg wide', type: 'button', disabled: closedForMe }, q?.status === 'active' ? 'Update quote' : 'Send quote');
    const sendBtn2 = h('button', { class: 'btn primary', type: 'button', disabled: closedForMe, onclick: () => summary.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, 'Review');
    const note = h('textarea', { class: 'input', maxlength: 200, rows: 2, placeholder: 'For example: All chilled and bagged at the front counter.', value: q?.note || '' });

    function recalc() {
      let sub = 0;
      let cov = 0;
      let btl = 0;
      for (const l of lines) {
        const c = toCents(l.price);
        if (l.available && c) {
          sub += c * l.it.qty;
          cov += 1;
          btl += l.it.qty;
        }
      }
      big.textContent = money(sub);
      sendTotal.textContent = money(sub);
      covered.textContent = `${cov} of ${lines.length}`;
      bottlesOut.textContent = String(btl);
      readyOut.textContent = readyAt ? dayTime(readyAt) : 'Pick a time';
    }

    const rows = lines.map((l) => {
      const total = h('span', { class: 'num' });
      const priceIn = h('input', { class: 'input', inputmode: 'decimal', placeholder: '0.00', value: l.price, 'aria-label': `Price per bottle for ${l.it.name}`, disabled: !l.available || closedForMe });
      const nudge = (by) => {
        const c = Math.min(500000, Math.max(1, (toCents(l.price) || 0) + by));
        priceIn.value = l.price = (c / 100).toFixed(2);
        paint();
      };
      const minus = h('button', { class: 'step', type: 'button', 'aria-label': `Lower ${l.it.name} by $1`, disabled: !l.available || closedForMe, onclick: () => nudge(-100) }, icon('minus'));
      const plus = h('button', { class: 'step', type: 'button', 'aria-label': `Raise ${l.it.name} by $1`, disabled: !l.available || closedForMe, onclick: () => nudge(100) }, icon('plus'));
      const codeIn = h('input', { class: 'input code', inputmode: 'numeric', autocomplete: 'off', maxlength: 14, placeholder: 'Scan or type the barcode', value: l.code, 'aria-label': `Barcode for ${l.it.name}`, disabled: closedForMe, 'data-code': '' });
      codeIn.addEventListener('input', () => {
        const v = codeIn.value.replace(/\D/g, '').slice(0, 14);
        if (v !== codeIn.value) codeIn.value = v;
        l.code = v;
      });
      // Handheld scanners type the digits and press Enter: move on to the next bottle.
      codeIn.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const all = [...document.querySelectorAll('[data-code]')];
        all[all.indexOf(codeIn) + 1]?.focus();
      });
      const camBtn = CAN_SCAN && !closedForMe
        ? h('button', { class: 'step', type: 'button', 'aria-label': `Scan the barcode for ${l.it.name} with the camera`, onclick: async () => {
          const v = await scanCamera();
          if (v) {
            codeIn.value = l.code = v;
            toast('Barcode saved', `${l.it.name}: ${v}`);
          }
        } }, icon('camera'))
        : null;
      const have = h('input', { type: 'checkbox', checked: l.available, disabled: closedForMe });
      const swapIn = h('input', { class: 'input', maxlength: 80, placeholder: 'For example: 1.75 L instead of 750 ml', value: l.swap, 'aria-label': `What you’d give instead of ${l.it.name}`, disabled: closedForMe });
      const swapWrap = h('div', { class: 'swap', hidden: !l.swap }, swapIn);
      const swapLink = h('button', { class: 'link', type: 'button', hidden: !!l.swap || closedForMe, style: { minHeight: '32px', padding: 0, fontSize: '14px' } }, 'Offer a different size or brand');
      const row = h('div', { class: 'line' + (l.available ? '' : ' off') },
        h('div', { class: 'img', style: /^https:\/\//.test(l.it.image_url || '') ? { backgroundImage: `url("${encodeURI(l.it.image_url)}")` } : {} }),
        h('div', { class: 'nm' }, l.it.name, h('small', { text: [l.it.category, `${plural(l.it.qty, 'bottle')} needed`, l.remembered ? 'your last price' : ''].filter(Boolean).join(' · ') })),
        h('div', { class: 'ctl' }, h('div', { class: 'stepper' }, minus, h('div', { class: 'money' }, priceIn), plus), h('label', { class: 'mini' }, have, 'In stock')),
        h('div', { class: 'total' }, swapLink, total),
        swapWrap,
        h('div', { class: 'code-row' }, icon('barcode'), codeIn, camBtn));
      const paint = () => {
        const c = toCents(l.price);
        row.classList.toggle('off', !l.available);
        priceIn.disabled = minus.disabled = plus.disabled = !l.available || closedForMe;
        total.textContent = !l.available ? 'Not in stock' : c ? `${l.it.qty} × ${money(c)} = ${money(c * l.it.qty)}` : '';
        recalc();
      };
      priceIn.addEventListener('input', () => {
        l.price = priceIn.value;
        paint();
      });
      priceIn.addEventListener('blur', () => {
        const c = toCents(priceIn.value);
        if (c) priceIn.value = l.price = (c / 100).toFixed(2);
      });
      have.addEventListener('change', () => {
        l.available = have.checked;
        paint();
        if (l.available) priceIn.focus();
      });
      swapIn.addEventListener('input', () => (l.swap = swapIn.value));
      swapLink.addEventListener('click', () => {
        swapLink.hidden = true;
        swapWrap.hidden = false;
        swapIn.focus();
      });
      paint();
      return row;
    });

    // Ready time: half-hour slots when stores may open, up to the host's pickup deadline.
    const byDay = new Map();
    for (const iso of slots) {
      const k = fmt(iso, { weekday: 'long', month: 'short', day: 'numeric' });
      if (!byDay.has(k)) byDay.set(k, []);
      byDay.get(k).push(iso);
    }
    const slotBtns = [];
    const picker = slots.length
      ? [...byDay].map(([day, list]) => [
        h('p', { class: 'daylabel', text: day }),
        h('div', { class: 'slots', role: 'group', 'aria-label': `Ready times on ${day}` }, list.map((iso) => {
          const b = h('button', { class: 'slot', type: 'button', 'aria-pressed': String(iso === readyAt), disabled: closedForMe, text: fmt(iso, { hour: 'numeric', minute: '2-digit' }) });
          b.addEventListener('click', () => {
            readyAt = iso;
            slotBtns.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
            recalc();
          });
          slotBtns.push(b);
          return b;
        })),
      ])
      : h('p', { class: 'notice rose', text: 'There’s no time left before pickup when stores may be open, so this list can’t take quotes.' });

    sendBtn.addEventListener('click', async () => {
      err.textContent = '';
      const bad = lines.find((l) => l.available && !toCents(l.price));
      if (bad) return (err.textContent = `Add a price for ${bad.it.name}, or mark it not in stock.`);
      if (!lines.some((l) => l.available)) return (err.textContent = 'Price at least one drink to send a quote.');
      const badCode = lines.find((l) => l.code && !/^\d{6,14}$/.test(l.code));
      if (badCode) return (err.textContent = `The barcode for ${badCode.it.name} should be 6 to 14 digits.`);
      if (!readyAt) return (err.textContent = 'Pick when the order will be ready.');
      await busy(sendBtn, async () => {
        try {
          const res = await api('store-api', {
            action: 'quote', invite_id: p.invite_id, ready_at: readyAt, note: note.value.trim(),
            lines: lines.map((l) => ({ item_id: l.it.item_id, available: l.available, unit_price_cents: l.available ? toCents(l.price) : null, swap_name: l.swap.trim() || null, barcode: l.code || null })),
          });
          toast(q?.status === 'active' ? 'Quote updated' : 'Quote sent', `${money(res.subtotal_cents)} for ${res.items_covered} of ${res.items_total} drinks. We’ll alert you if the host picks you.`);
          route();
        } catch (x) {
          err.textContent = x.message;
        }
      });
    });

    const withdraw = q?.status === 'active'
      ? h('button', { class: 'link', type: 'button', style: { color: 'var(--rose)' }, onclick: async () => {
        const ok = await confirmBox({ title: 'Take back your quote?', body: 'The host won’t see it anymore. You can send a new one while the list is open.', ok: 'Take it back', danger: true });
        if (!ok) return;
        try {
          await api('store-api', { action: 'withdraw', bid_id: q.bid_id });
          toast('Quote taken back');
          route();
        } catch (x) {
          err.textContent = x.message;
        }
      } }, 'Take back my quote')
      : null;

    const status = q?.status === 'won'
      ? h('div', { class: 'notice' }, 'The host picked your store. ', h('a', { href: '#orders', text: 'See the order' }), '.')
      : q?.status === 'lost'
        ? h('div', { class: 'notice', text: 'The host picked another store this time.' })
        : null;

    const summary = h('aside', { class: 'card summary', 'aria-label': 'Your quote' },
      h('p', { class: 'over', text: 'Your quote' }), big, h('p', { class: 'small', style: { margin: '0 0 12px' }, text: 'Before tax' }),
      h('div', { class: 'rowx' }, h('span', { class: 'muted', text: 'Drinks you can fill' }), covered),
      h('div', { class: 'rowx' }, h('span', { class: 'muted', text: 'Bottles' }), bottlesOut),
      h('div', { class: 'rowx' }, h('span', { class: 'muted', text: 'Ready' }), readyOut),
      h('p', { class: 'section-title', style: { margin: '18px 0 0' }, text: 'Ready for pickup' }), picker,
      h('label', { class: 'field', style: { marginTop: '16px' } }, h('span', { text: 'Note to the host (optional)' }), note),
      sendBtn, err, withdraw);

    page(
      back,
      head(`${p.miles} mi away · ${p.guests} guests`, p.party_label, `Guests pick up by ${p.pickup_label}.`, h('div', { style: { textAlign: 'right' } }, countdown(p.quotes_close_at), h('div', { style: { marginTop: '6px' } }, quotePill(p)))),
      status,
      h('div', { class: 'quote' },
        h('div', {}, h('div', { class: 'card lines', style: { padding: 0 } }, rows),
          h('p', { class: 'small', style: { margin: '12px 4px 0' }, text: 'Enter your price per bottle. Hosts compare totals before tax, so leave tax out. Barcodes are optional: when you add them, the won order shows each one for scanning at your register, and we remember them for next time.' })),
        summary),
      h('div', { class: 'sendbar' }, h('div', {}, h('span', { class: 'small', text: 'Your quote' }), sendTotal), sendBtn2),
    );
    recalc();
  }

  // ------------------------------------------------------------------ orders
  const ORDER_LABEL = {
    new: ['New order', 'amber'],
    accepted: ['Accepted', 'brass'],
    ready: ['Ready for pickup', 'sage'],
    completed: ['Picked up', ''],
    declined: ['You couldn’t fill it', 'rose'],
    canceled: ['Host canceled', 'rose'],
  };
  async function viewOrders(focusId, fresh) {
    loading();
    const r = await api('store-api', { action: 'orders' });
    if (!fresh()) return;
    const orders = r.orders || [];
    S.newOrders = orders.filter((o) => o.status === 'new').length;
    paintBadges();
    const hdr = head(store().name, 'Orders', 'Parties that picked your store. Guests come in to buy the bottles their host listed.');
    if (!orders.length) return page(hdr, emptyState('orders', 'No orders yet', 'When a host picks your quote, the order shows up here and we alert you right away.', h('a', { class: 'btn', href: '#parties' }, 'See party lists')));
    const groups = [
      ['Needs you', orders.filter((o) => o.status === 'new')],
      ['Getting ready', orders.filter((o) => o.status === 'accepted')],
      ['Ready for pickup', orders.filter((o) => o.status === 'ready')],
      ['Past 30 days', orders.filter((o) => ['completed', 'declined', 'canceled'].includes(o.status))],
    ].filter(([, list]) => list.length);
    page(hdr, groups.map(([title, list]) => [h('p', { class: 'section-title', text: title }), list.map((o) => orderCard(o, focusId))]));
    if (focusId) document.getElementById('order-' + focusId)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function orderCard(o, focusId) {
    const [label, tone] = ORDER_LABEL[o.status] || [o.status, ''];
    const acts = h('div', { class: 'acts' });
    const err = h('p', { class: 'err', role: 'alert' });
    const step = async (btn, status, noteText) => {
      err.textContent = '';
      await busy(btn, async () => {
        try {
          await api('store-api', { action: 'order', order_id: o.order_id, status, note: noteText || '' });
          toast(status === 'accepted' ? 'Order accepted' : status === 'ready' ? 'Marked ready' : status === 'completed' ? 'Marked picked up' : 'Order released', 'We let the host know.');
          route();
        } catch (x) {
          err.textContent = x.message;
        }
      });
    };
    const decline = () => {
      const b = h('button', { class: 'btn danger', type: 'button' }, 'Can’t fill it');
      b.addEventListener('click', async () => {
        const ok = await confirmBox({ title: 'Can’t fill this order?', body: 'The host gets their other quotes back and can pick another store. This can’t be undone.', ok: 'Release the order', danger: true, input: 'Tell the host why (optional)' });
        if (ok) step(b, 'declined', ok.note);
      });
      return b;
    };
    const btn = (text, status) => {
      const b = h('button', { class: 'btn primary', type: 'button' }, text);
      b.addEventListener('click', () => step(b, status));
      return b;
    };
    if (o.status === 'new') acts.append(btn('Accept order', 'accepted'), decline());
    if (o.status === 'accepted') acts.append(btn('Mark ready', 'ready'), decline());
    if (o.status === 'ready') acts.append(btn('Mark picked up', 'completed'));
    if (['new', 'accepted', 'ready'].includes(o.status)) {
      acts.append(
        h('button', { class: 'btn brass', type: 'button', onclick: () => registerView(o) }, icon('barcode'), 'Scan at register'),
        h('button', { class: 'btn ghost', type: 'button', onclick: () => printSlip(o) }, icon('print'), 'Print pick list'));
    }

    // What each guest is coming to buy, grouped by guest (first names only).
    const byGuest = new Map();
    for (const l of o.lines) {
      for (const n of l.claimed_by || []) {
        if (!byGuest.has(n)) byGuest.set(n, new Map());
        const m = byGuest.get(n);
        m.set(l.swap_name && l.available ? l.swap_name : l.name, (m.get(l.swap_name && l.available ? l.swap_name : l.name) || 0) + 1);
      }
    }
    const guests = byGuest.size
      ? h('div', { class: 'guests' }, h('p', { class: 'section-title', style: { margin: '18px 0 8px' }, text: 'Guests coming to buy' }),
        [...byGuest].map(([n, m]) => h('div', { class: 'g' }, h('b', { text: n }), h('span', { text: [...m].map(([nm, q]) => `${q} × ${nm}`).join(', ') }))))
      : null;

    return h('article', { class: 'card order' + (focusId === o.order_id ? ' flash' : ''), id: 'order-' + o.order_id },
      h('div', { class: 'top' },
        h('div', {}, h('p', { class: 'who', text: `${o.host_first_name}’s party` }), h('p', { class: 'small', style: { margin: '2px 0 0' }, text: `${o.party_label} · ${o.guests} guests` })),
        h('span', { class: 'pill ' + tone }, o.status === 'new' ? h('span', { class: 'dot' }) : null, label)),
      h('div', { class: 'facts', style: { marginTop: '12px' } },
        h('span', { class: 'pill', text: 'Ready by ' + o.ready_label }), h('span', { class: 'pill', text: 'Pickup by ' + o.pickup_label })),
      h('table', {}, h('tbody', {},
        o.lines.map((l) => h('tr', {},
          h('td', {}, `${l.qty} × ${l.name}`,
            l.swap_name && l.available ? h('small', { class: 'claim', style: { color: 'var(--brass)' }, text: 'You offered: ' + l.swap_name }) : null,
            !l.available ? h('small', { class: 'claim', style: { color: 'var(--dust)' }, text: 'Not in your quote' }) : null,
            l.available && l.barcode ? h('small', { class: 'claim upc', text: l.barcode }) : null),
          h('td', { class: 'r', text: l.available && l.unit_price_cents ? money(l.unit_price_cents * l.qty) : '' }))),
        h('tr', {}, h('td', {}, h('b', { text: 'Total before tax' })), h('td', { class: 'r' }, h('b', { text: money(o.subtotal_cents) }))))),
      guests,
      o.status_note ? h('p', { class: 'small', text: 'Note: ' + o.status_note }) : null,
      o.rating ? h('p', { class: 'small', style: { color: 'var(--champagne)' } }, '★'.repeat(o.rating.stars) + '☆'.repeat(5 - o.rating.stars), o.rating.note ? ` “${o.rating.note}”` : '') : null,
      acts.children.length ? acts : null, err);
  }

  // ------------------------------------------------------------------ at the register
  // One big barcode at a time, so staff scan each bottle into whatever register the store uses.
  function drawBarcode(svg, code) {
    const kind = code.length === 12 ? 'UPC' : code.length === 13 ? 'EAN13' : code.length === 8 ? 'EAN8' : 'CODE128';
    const opts = { width: 3, height: 150, margin: 18, fontSize: 22, background: '#ffffff', lineColor: '#000000', font: 'Inter, sans-serif' };
    let ok = true;
    try {
      window.JsBarcode(svg, code, { ...opts, format: kind, valid: (v) => (ok = v) });
      if (ok) return true;
    } catch {
      /* fall back to Code 128 below */
    }
    try {
      window.JsBarcode(svg, code, { ...opts, format: 'CODE128' });
      return true;
    } catch {
      return false;
    }
  }
  function registerView(o) {
    const items = o.lines.filter((l) => l.available);
    if (!items.length) return;
    let i = 0;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('role', 'img');
    const bars = h('div', { class: 'bars' }, svg);
    const none = h('div', { class: 'nobar', hidden: true }, h('b', { text: 'No barcode saved' }), h('span', { text: 'Ring this one up by name. Add its barcode next time you quote and we’ll remember it.' }));
    const name = h('h2', { class: 'serif' });
    const qty = h('p', { class: 'qty' });
    const price = h('p', { class: 'muted' });
    const count = h('p', { class: 'over' });
    const prev = h('button', { class: 'btn lg', type: 'button', onclick: () => go(-1) }, 'Back');
    const next = h('button', { class: 'btn primary lg', type: 'button', onclick: () => go(1) });
    const close = () => {
      document.removeEventListener('keydown', keys);
      w.remove();
    };
    const keys = (e) => {
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    const go = (d) => {
      if (i + d >= items.length) return close();
      i = Math.max(0, i + d);
      paint();
    };
    const paint = () => {
      const l = items[i];
      count.textContent = `Bottle ${i + 1} of ${items.length}`;
      name.textContent = l.swap_name || l.name;
      qty.textContent = l.qty > 1 ? `Scan ${l.qty} times` : 'Scan once';
      price.textContent = `${money(l.unit_price_cents)} each, your quoted price`;
      const ok = !!l.barcode && drawBarcode(svg, l.barcode);
      svg.setAttribute('aria-label', ok ? `Barcode ${l.barcode}` : '');
      bars.hidden = !ok;
      none.hidden = ok;
      prev.disabled = i === 0;
      next.textContent = i === items.length - 1 ? 'Done' : 'Next bottle';
    };
    const w = h('div', { class: 'reg', role: 'dialog', 'aria-modal': 'true', 'aria-label': `Scan ${o.host_first_name}’s order at the register` },
      h('div', { class: 'reg-top' }, h('div', {}, h('p', { class: 'over', text: `${o.host_first_name}’s party` }), count),
        h('button', { class: 'btn ghost', type: 'button', onclick: close }, 'Close')),
      h('div', { class: 'reg-body' }, name, qty, bars, none, price),
      h('div', { class: 'reg-foot' }, prev, next));
    document.addEventListener('keydown', keys);
    document.body.append(w);
    paint();
    next.focus();
  }
  function printSlip(o) {
    document.querySelector('.slip')?.remove();
    const items = o.lines.filter((l) => l.available);
    const slip = h('div', { class: 'slip' },
      h('h1', { text: `Drinkpicks order: ${o.host_first_name}’s party` }),
      h('p', { text: `Ready by ${o.ready_label} · Pickup by ${o.pickup_label} · ${o.guests} guests` }),
      items.map((l) => {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        const ok = !!l.barcode && drawBarcode(svg, l.barcode);
        return h('div', { class: 'slip-row' },
          h('div', {}, h('b', { text: `${l.qty} × ${l.swap_name || l.name}` }), h('div', { text: `${money(l.unit_price_cents)} each` })),
          ok ? svg : h('div', { class: 'slip-none', text: 'No barcode saved' }));
      }),
      h('p', { class: 'slip-total', text: `Total before tax: ${money(o.subtotal_cents)}` }));
    document.body.append(slip);
    document.body.classList.add('printing');
    const done = () => {
      document.body.classList.remove('printing');
      slip.remove();
      window.removeEventListener('afterprint', done);
    };
    window.addEventListener('afterprint', done);
    window.print();
  }

  // Camera scanning where the browser can read barcodes (Chrome on Android and most tablets).
  const CAN_SCAN = 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia;
  async function scanCamera() {
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    } catch {
      toast('Camera is off', 'Allow the camera for this site in your browser to scan barcodes.');
      return null;
    }
    const det = new window.BarcodeDetector({ formats: ['ean_13', 'upc_a', 'ean_8', 'upc_e', 'code_128'] });
    return new Promise((resolve) => {
      let stopped = false;
      const video = h('video', { playsinline: true, muted: true, autoplay: true });
      video.srcObject = stream;
      const done = (v) => {
        stopped = true;
        stream.getTracks().forEach((t) => t.stop());
        back.remove();
        resolve(v);
      };
      const back = h('div', { class: 'confirm-back' },
        h('div', { class: 'card confirm scan', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Scan a barcode' },
          h('h3', { text: 'Point the camera at the barcode' }), video,
          h('div', { class: 'acts' }, h('button', { class: 'btn ghost', type: 'button', onclick: () => done(null) }, 'Cancel'))));
      document.body.append(back);
      const tick = async () => {
        if (stopped) return;
        try {
          const found = (await det.detect(video)).find((x) => /^\d{6,14}$/.test(x.rawValue));
          if (found) return done(found.rawValue);
        } catch {
          /* keep looking */
        }
        setTimeout(tick, 250);
      };
      video.addEventListener('playing', tick, { once: true });
    });
  }

  // ------------------------------------------------------------------ earnings
  async function viewEarnings(fresh) {
    loading();
    const r = await api('store-api', { action: 'earnings' });
    if (!fresh()) return;
    const e = r.earnings;
    const block = (title, x) => [
      h('p', { class: 'section-title', text: title }),
      h('div', { class: 'stat' },
        h('div', { class: 'card' }, h('p', { class: 'over', text: 'Orders picked up' }), h('p', { class: 'v serif', text: String(x.orders) })),
        h('div', { class: 'card' }, h('p', { class: 'over', text: 'Sales from parties' }), h('p', { class: 'v serif', text: money(x.sales_cents) }), h('p', { class: 'small', text: 'Before tax, paid to you at pickup' })),
        h('div', { class: 'card' }, h('p', { class: 'over', text: 'Win rate' }), h('p', { class: 'v serif', text: x.quotes ? Math.round((100 * x.won) / x.quotes) + '%' : 'None yet' }),
          h('p', { class: 'small', text: x.quotes ? `Won ${x.won} of ${plural(x.quotes, 'party', 'parties')} that picked a store` : 'Shows once a host picks a store' }))),
    ];
    page(
      head(store().name, 'Earnings', 'What party orders brought your store. Guests pay you at the register; Drinkpicks takes no cut.'),
      e.week.open ? h('div', { class: 'notice' }, `${plural(e.week.open, 'order')} still open. `, h('a', { href: '#orders', text: 'See orders' })) : null,
      block('This week', e.week),
      block('This month', e.month),
    );
  }

  // ------------------------------------------------------------------ alerts
  const ALERT_ICON = { new_party: 'glass', party_changed: 'parties', party_canceled: 'alerts', bid_won: 'check', bid_lost: 'parties', order_canceled: 'alerts', store_approved: 'check', store_paused: 'alerts' };
  function alertHref(a) {
    if (a.order_id) return '#order/' + a.order_id;
    if (a.invite_id && ['new_party', 'party_changed'].includes(a.kind)) return '#party/' + a.invite_id;
    if (a.kind === 'bid_won') return '#orders';
    return '#parties';
  }
  async function viewAlerts(fresh) {
    loading();
    const r = await api('store-api', { action: 'alerts' });
    if (!fresh()) return;
    const canNotify = 'Notification' in window && Notification.permission === 'default';
    const notifyBtn = canNotify
      ? h('button', { class: 'btn', type: 'button', onclick: async (e) => {
        const res = await Notification.requestPermission();
        if (res === 'granted') toast('Desktop alerts on', 'We’ll show an alert even when this tab is in the background.');
        e.target.remove();
      } }, 'Turn on desktop alerts')
      : null;
    const hdr = head(store().name, 'Alerts', 'New party lists, picks and changes. Keep this page open during business hours to hear about lists first.', notifyBtn);
    const list = r.alerts || [];
    if (!list.length) return page(hdr, emptyState('alerts', 'Nothing yet', 'New party lists near you and orders show up here as they happen.'));
    page(hdr, h('div', { class: 'card alerts', style: { padding: 0 } }, list.map((a) =>
      h('a', { class: 'alert' + (a.read_at ? '' : ' unread'), href: alertHref(a) },
        h('span', { class: 'ic' }, icon(ALERT_ICON[a.kind] || 'alerts')),
        h('div', {}, h('b', { text: a.title }), a.body ? h('p', { text: a.body }) : null),
        h('time', { datetime: a.created_at, text: ago(a.created_at) })))));
    if (r.unread) {
      api('store-api', { action: 'alerts_read' }).catch(() => {});
      S.unread = 0;
      paintBadges();
    }
  }

  // ------------------------------------------------------------------ store settings
  function switchRow(label, sub, checked) {
    const input = h('input', { type: 'checkbox', checked, role: 'switch' });
    const row = h('label', { class: 'switch' }, h('span', {}, h('b', { text: label, style: { display: 'block', fontWeight: 600 } }), h('span', { class: 'small', text: sub })), input, h('span', { class: 'track', 'aria-hidden': 'true' }));
    return { row, input };
  }
  async function viewSettings() {
    const s = store();
    const owner = s.role === 'owner';
    const f = {
      name: h('input', { class: 'input', maxlength: 80, value: s.name, disabled: !owner }),
      phone: h('input', { class: 'input', type: 'tel', maxlength: 20, value: s.phone || '', disabled: !owner }),
      email: h('input', { class: 'input', type: 'email', maxlength: 160, value: s.email || '', disabled: !owner }),
      website: h('input', { class: 'input', type: 'url', maxlength: 200, value: s.website || '', placeholder: 'https://', disabled: !owner }),
      radius: h('input', { type: 'range', min: 1, max: 30, step: 1, value: s.serve_radius_mi, disabled: !owner, 'aria-label': 'How far you serve, in miles' }),
      pickup: h('textarea', { class: 'input', maxlength: 200, rows: 2, value: s.pickup_note || '', placeholder: 'Ask at the register for Drinkpicks orders.', disabled: !owner }),
    };
    const miles = h('output', { text: plural(s.serve_radius_mi, 'mile') });
    f.radius.addEventListener('input', () => (miles.textContent = plural(+f.radius.value, 'mile')));
    const co = checkoutFields(s, !owner);
    const acc = switchRow('Take new party lists', 'Turn off to stop seeing new lists for a while. Your orders stay.', s.accepting);
    const em = switchRow('Email me too', 'New lists near you and orders also go to the email above.', s.alert_email);
    acc.input.disabled = em.input.disabled = !owner;
    const err = h('p', { class: 'err', role: 'alert' });
    const save = h('button', { class: 'btn primary lg', type: 'submit', hidden: !owner }, 'Save changes');
    const form = h('form', { class: 'card', novalidate: true },
      !owner ? h('div', { class: 'notice', text: 'Only the store owner can change these.' }) : null,
      h('label', { class: 'field' }, h('span', { text: 'Store name hosts see' }), f.name),
      h('div', { class: 'two' }, h('label', { class: 'field' }, h('span', { text: 'Store phone' }), f.phone), h('label', { class: 'field' }, h('span', { text: 'Email for alerts' }), f.email)),
      h('label', { class: 'field' }, h('span', { text: 'Website' }), f.website),
      h('label', { class: 'field' }, h('span', {}, 'Party lists within ', miles), f.radius),
      h('label', { class: 'field' }, h('span', { text: 'Pickup note for guests' }), f.pickup),
      co.nodes,
      acc.row, em.row,
      h('div', { style: { marginTop: '16px' } }, save), err);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.textContent = '';
      await busy(save, async () => {
        try {
          await api('store-api', {
            action: 'settings', name: f.name.value.trim(), phone: f.phone.value.trim(), email: f.email.value.trim(), website: f.website.value.trim(),
            serve_radius_mi: +f.radius.value, pickup_note: f.pickup.value.trim(), accepting: acc.input.checked, alert_email: em.input.checked,
            ...co.read(),
          });
          await loadMe(true);
          toast('Saved');
        } catch (x) {
          err.textContent = x.message;
        }
      });
    });
    const label = { P: 'Package Store', Q: 'Wine Only Package Store', BQ: 'Wine and Beer Retailer’s Off-Premise', BF: 'Beer Retailer’s Off-Premise' }[s.tabc_license_type] || 'Off-premise permit';
    // Settings for this screen only (a counter tablet, say), kept on this device.
    const snd = switchRow('Alert sound', 'A chime for new party lists that repeats until someone taps the screen, and a fanfare when you win.', Sound.on);
    snd.input.addEventListener('change', () => {
      Sound.set(snd.input.checked);
      if (Sound.on) Sound.chime('list');
    });
    const wake = switchRow('Keep this screen on', 'Stops the screen from sleeping while the portal is open, so alerts are seen.', Wake.want);
    wake.input.addEventListener('change', () => Wake.set(wake.input.checked));
    const device = h('div', { class: 'card' },
      h('h3', { text: 'This screen' }),
      h('p', { class: 'small', style: { margin: '0 0 8px' }, text: 'For the tablet or computer at your counter. These stay on this device.' }),
      snd.row,
      'wakeLock' in navigator ? wake.row : null,
      h('button', { class: 'btn ghost', type: 'button', style: { marginTop: '8px' }, onclick: () => Sound.chime('win') }, icon('sound'), 'Play the win sound'));
    page(
      head(s.name, 'Store', 'What hosts and guests see about your store.'),
      form,
      device,
      h('div', { class: 'card' },
        h('h3', { text: 'TABC permit' }),
        h('dl', { class: 'record' },
          h('dt', { text: 'Permit' }), h('dd', { text: `${label} (${s.tabc_license_type}) ${s.tabc_license_id}` }),
          h('dt', { text: 'Address' }), h('dd', { text: `${s.address}, ${s.city} ${s.zip}` }),
          s.tabc_expires ? [h('dt', { text: 'Expires' }), h('dd', { text: dateOnly(s.tabc_expires + 'T12:00:00Z') })] : null),
        h('p', { class: 'hint', text: 'From TABC’s public records. To change the address, update it with TABC, then email info@futuremk.com.' })),
    );
  }

  // ------------------------------------------------------------------ team
  async function viewTeam(fresh) {
    loading();
    const r = await api('store-api', { action: 'members' });
    if (!fresh()) return;
    const owner = store().role === 'owner';
    const email = h('input', { class: 'input', type: 'email', placeholder: 'name@yourstore.com', maxlength: 160 });
    const role = h('select', { class: 'input', 'aria-label': 'Role' }, h('option', { value: 'staff', text: 'Staff: quotes and orders' }), h('option', { value: 'owner', text: 'Owner: also settings and team' }));
    const err = h('p', { class: 'err', role: 'alert' });
    const addBtn = h('button', { class: 'btn primary', type: 'submit' }, 'Add');
    const form = h('form', { class: 'card', novalidate: true },
      h('h3', { text: 'Add someone' }),
      h('p', { class: 'small', style: { margin: '0 0 14px' }, text: 'They sign in here with that email and join your store. No email is sent from Drinkpicks, so let them know.' }),
      h('div', { class: 'two' }, h('label', { class: 'field' }, h('span', { text: 'Email' }), email), h('label', { class: 'field' }, h('span', { text: 'Role' }), role)),
      addBtn, err);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.textContent = '';
      await busy(addBtn, async () => {
        try {
          await api('store-api', { action: 'member_add', email: email.value.trim(), role: role.value });
          toast('Added', `${email.value.trim()} can sign in now.`);
          route();
        } catch (x) {
          err.textContent = x.message;
        }
      });
    });
    const remove = (body, label) => owner
      ? h('button', { class: 'btn danger', type: 'button', style: { minHeight: '36px' }, onclick: async (e) => {
        const ok = await confirmBox({ title: `Remove ${label}?`, body: 'They won’t be able to sign in for this store.', ok: 'Remove', danger: true });
        if (!ok) return;
        await busy(e.target, () => api('store-api', { action: 'member_remove', ...body })).then(route, (x) => toast('Couldn’t remove', x.message));
      } }, 'Remove')
      : null;
    page(
      head(store().name, 'Team', 'Everyone who can sign in for your store.'),
      h('div', { class: 'card rows' },
        r.members.map((m) => h('div', { class: 'r' }, h('div', {}, h('b', { text: m.email }), m.you ? h('span', { class: 'small', text: ' (you)' }) : null),
          h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center' } }, h('span', { class: 'pill ' + (m.role === 'owner' ? 'brass' : ''), text: m.role === 'owner' ? 'Owner' : 'Staff' }), m.you ? null : remove({ user_id: m.user_id }, m.email)))),
        r.invited.map((m) => h('div', { class: 'r' }, h('div', {}, h('b', { text: m.email }), h('span', { class: 'small', text: ' hasn’t signed in yet' })),
          h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center' } }, h('span', { class: 'pill', text: m.role === 'owner' ? 'Owner' : 'Staff' }), remove({ email: m.email }, m.email))))),
      owner ? form : null,
      h('div', { class: 'card rows', style: { marginTop: '14px' } },
        h('div', { class: 'r' }, h('div', {}, h('b', { text: 'Signed in as' }), h('div', { class: 'small', text: S.me.user.email })),
          h('button', { class: 'btn', type: 'button', onclick: () => sb.auth.signOut() }, 'Sign out')),
        h('div', { class: 'r' }, h('a', { href: '#earnings', text: 'Earnings' }), h('a', { href: '#billing', text: 'Billing' }), h('a', { href: 'mailto:info@futuremk.com', text: 'Help: info@futuremk.com' }))),
    );
  }

  // ------------------------------------------------------------------ billing
  async function viewBilling(fresh) {
    loading();
    const r = await api('store-api', { action: 'billing' });
    if (!fresh()) return;
    const b = r.billing;
    const tierText = { founding: 'Founding store rate', standard: 'Standard rate', waived: 'No monthly fee' }[b.fee_tier];
    const trial = b.trial_ends_at && new Date(b.trial_ends_at) > new Date();
    const cards = [];
    if (b.mode !== 'per_order') cards.push(h('div', { class: 'card' }, h('p', { class: 'over', text: 'Monthly listing' }), h('p', { class: 'v serif', text: dollars(b.monthly_cents) }), h('p', { class: 'small', text: tierText })));
    if (b.per_order_cents) cards.push(h('div', { class: 'card' }, h('p', { class: 'over', text: 'Per picked-up order' }), h('p', { class: 'v serif', text: dollars(b.per_order_cents) }), h('p', { class: 'small', text: 'Only when guests pick up' })));
    cards.push(h('div', { class: 'card' }, h('p', { class: 'over', text: trial ? 'Free until' : 'Owed' }), h('p', { class: 'v serif', text: trial ? fmt(b.trial_ends_at, { month: 'short', day: 'numeric' }) : money(b.due_cents) }),
      h('p', { class: 'small', text: trial ? 'No fees during your free months' : 'Recorded, not charged here' })));
    const KIND = { monthly: 'Monthly listing', per_order: 'Picked-up order' };
    page(
      head(store().name, 'Billing', 'Drinkpicks never sells alcohol and never takes a cut of your sales. You pay a flat fee to be listed.'),
      h('div', { class: 'stat' }, cards),
      h('p', { class: 'section-title', text: 'Recent fees' }),
      b.recent.length
        ? h('div', { class: 'card rows' }, b.recent.map((f) => h('div', { class: 'r' },
          h('div', {}, h('b', { text: KIND[f.kind] || f.kind }), h('div', { class: 'small', text: f.kind === 'monthly' ? fmt(f.period_start + 'T12:00:00Z', { month: 'long', year: 'numeric' }) : dateOnly(f.created_at) })),
          h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center' } }, h('span', { class: 'pill ' + (f.status === 'paid' ? 'sage' : f.status === 'due' ? 'amber' : ''), text: f.status[0].toUpperCase() + f.status.slice(1) }), h('b', { class: 'num', text: money(f.amount_cents) })))))
        : h('div', { class: 'card' }, h('p', { class: 'muted', style: { margin: 0 }, text: 'No fees yet.' })),
      h('p', { class: 'small', style: { marginTop: '16px' }, text: 'The portal doesn’t take card payments yet. Questions about fees: info@futuremk.com.' }),
    );
  }

  // ------------------------------------------------------------------ Drinkpicks admin: review stores, set fees
  async function viewAdmin(fresh) {
    loading();
    const [list, fees] = await Promise.all([api('store-api', { action: 'admin_stores', store_id: undefined }), api('store-api', { action: 'admin_fee_config', store_id: undefined })]);
    if (!fresh()) return;
    const order = { pending: 0, approved: 1, paused: 2, rejected: 3 };
    const stores = (list.stores || []).sort((a, b) => order[a.status] - order[b.status] || (a.created_at < b.created_at ? 1 : -1));
    const label = { P: 'Package Store', Q: 'Wine Only Package Store', BQ: 'Wine and Beer Retailer’s Off-Premise', BF: 'Beer Retailer’s Off-Premise' };

    const card = (s) => {
      const err = h('p', { class: 'err', role: 'alert' });
      const tier = h('select', { class: 'input', 'aria-label': 'Fee tier', style: { width: 'auto' } },
        ['founding', 'standard', 'waived'].map((t) => h('option', { value: t, selected: s.fee_tier === t, text: { founding: 'Founding rate', standard: 'Standard rate', waived: 'No fee' }[t] })));
      const act = (what, needsNote) => {
        const b = h('button', { class: 'btn ' + (what === 'approve' ? 'primary' : what === 'fee_tier' ? '' : 'danger'), type: 'button' },
          { approve: 'Approve', reject: 'Reject', pause: 'Pause', fee_tier: 'Save tier' }[what]);
        b.addEventListener('click', async () => {
          let noteText = '';
          if (needsNote) {
            const ok = await confirmBox({ title: `${what === 'reject' ? 'Reject' : 'Pause'} ${s.name}?`, body: 'The store gets an email with your note.', ok: what === 'reject' ? 'Reject' : 'Pause', danger: true, input: 'Note to the store' });
            if (!ok) return;
            noteText = ok.note;
          }
          err.textContent = '';
          await busy(b, async () => {
            try {
              await api('store-api', { action: 'admin_review', store_id: s.id, do: what, note: noteText, fee_tier: tier.value });
              toast('Saved', s.name);
              route();
            } catch (x) {
              err.textContent = x.message;
            }
          });
        });
        return b;
      };
      const [tone] = { pending: ['amber'], approved: ['sage'], paused: ['rose'], rejected: ['rose'] }[s.status];
      return h('article', { class: 'card' },
        h('div', { class: 'top', style: { display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' } },
          h('div', {}, h('h3', { text: s.name }), h('p', { class: 'small', style: { margin: 0 }, text: `Signed up ${dateOnly(s.created_at)}` })),
          h('span', { class: 'pill ' + tone, text: s.status[0].toUpperCase() + s.status.slice(1) })),
        h('dl', { class: 'record' },
          h('dt', { text: 'TABC' }), h('dd', { text: `${label[s.tabc_license_type] || s.tabc_license_type} (${s.tabc_license_type}) ${s.tabc_license_id}` }),
          h('dt', { text: 'Record' }), h('dd', { text: [s.tabc_trade_name, s.tabc_owner, s.tabc_status, s.tabc_expires ? 'expires ' + dateOnly(s.tabc_expires + 'T12:00:00Z') : ''].filter(Boolean).join(' · ') }),
          h('dt', { text: 'Checked' }), h('dd', { text: dateOnly(s.tabc_checked_at) }),
          h('dt', { text: 'Address' }), h('dd', { text: `${s.address}, ${s.city} ${s.zip}` }),
          h('dt', { text: 'Contact' }), h('dd', {}, s.phone, ' · ', h('a', { href: 'mailto:' + s.email, text: s.email })),
          s.review_note ? [h('dt', { text: 'Note' }), h('dd', { text: s.review_note })] : null),
        h('div', { class: 'acts', style: { display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '16px', alignItems: 'center' } },
          tier,
          s.status !== 'approved' ? act('approve') : act('fee_tier'),
          s.status === 'approved' ? act('pause', true) : null,
          s.status === 'pending' ? act('reject', true) : null),
        err);
    };

    const c = fees.config;
    const fe = {
      mode: h('select', { class: 'input' },
        [['monthly', 'Monthly listing fee'], ['per_order', 'Fee per picked-up order'], ['monthly_and_per_order', 'Both'], ['percent', 'Percent of sales (needs a lawyer’s okay)']]
          .map(([v, t]) => h('option', { value: v, selected: c.mode === v, disabled: v === 'percent' && !c.percent_allowed, text: t }))),
      monthly: h('input', { class: 'input', inputmode: 'decimal', value: (c.monthly_cents / 100).toFixed(2) }),
      founding: h('input', { class: 'input', inputmode: 'decimal', value: (c.founding_monthly_cents / 100).toFixed(2) }),
      perOrder: h('input', { class: 'input', inputmode: 'decimal', value: (c.per_order_cents / 100).toFixed(2) }),
      trial: h('input', { class: 'input', inputmode: 'numeric', value: String(c.trial_days) }),
    };
    const ferr = h('p', { class: 'err', role: 'alert' });
    const fsave = h('button', { class: 'btn primary', type: 'submit' }, 'Save fees');
    const cents = (v) => {
      const t = String(v).replace(/[$,\s]/g, '');
      return /^\d+(\.\d{0,2})?$/.test(t) ? Math.round(parseFloat(t) * 100) : NaN;
    };
    const feeForm = h('form', { class: 'card', novalidate: true },
      h('h3', { text: 'Store fees' }),
      h('p', { class: 'small', style: { margin: '0 0 14px' }, text: 'Changes apply to fees recorded from now on. A percentage of sales stays off until a lawyer says it’s allowed.' }),
      h('label', { class: 'field' }, h('span', { text: 'How stores pay' }), fe.mode),
      h('div', { class: 'two' },
        h('label', { class: 'field' }, h('span', { text: 'Monthly, standard ($)' }), fe.monthly),
        h('label', { class: 'field' }, h('span', { text: 'Monthly, founding stores ($)' }), fe.founding),
        h('label', { class: 'field' }, h('span', { text: 'Per picked-up order ($)' }), fe.perOrder),
        h('label', { class: 'field' }, h('span', { text: 'Free days for new stores' }), fe.trial)),
      fsave, ferr);
    feeForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      ferr.textContent = '';
      const set = { mode: fe.mode.value, monthly_cents: cents(fe.monthly.value), founding_monthly_cents: cents(fe.founding.value), per_order_cents: cents(fe.perOrder.value), trial_days: parseInt(fe.trial.value, 10) };
      if (Object.values(set).some((v) => Number.isNaN(v))) return (ferr.textContent = 'Enter amounts like 49.00.');
      await busy(fsave, async () => {
        try {
          await api('store-api', { action: 'admin_fee_config', set, store_id: undefined });
          toast('Fees saved');
        } catch (x) {
          ferr.textContent = x.message;
        }
      });
    });

    const pending = stores.filter((s) => s.status === 'pending').length;
    page(
      head('Drinkpicks', 'Review stores', pending ? `${plural(pending, 'store')} waiting. Check that the TABC record matches the store before you approve.` : 'No stores waiting.'),
      stores.length ? stores.map(card) : emptyState('store', 'No stores yet', 'Stores show up here when they sign up.'),
      h('p', { class: 'section-title', text: 'Fees' }),
      feeForm,
    );
  }

  // ------------------------------------------------------------------ sound, screen and connection
  // Browsers only play sound after someone touches the page, so the first tap unlocks it.
  const Sound = {
    ctx: null,
    on: localStorage.getItem('dp-sound') !== 'off',
    pending: false,
    timer: null,
    set(on) {
      this.on = on;
      localStorage.setItem('dp-sound', on ? 'on' : 'off');
      if (!on) this.handled();
    },
    unlock() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!this.ctx) this.ctx = new AC();
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    },
    chime(kind) {
      if (!this.on) return;
      const ctx = this.unlock();
      if (!ctx) return;
      const notes = kind === 'win' ? [523.25, 659.25, 783.99, 1046.5] : [880, 1318.51];
      const gap = kind === 'win' ? 0.13 : 0.2;
      const t0 = ctx.currentTime + 0.02;
      notes.forEach((f, n) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        const t = t0 + n * gap;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.32, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
        o.connect(g).connect(ctx.destination);
        o.start(t);
        o.stop(t + 1);
      });
    },
    // Keep chiming every 20 seconds until someone at the store taps the screen.
    nag(kind, text) {
      this.chime(kind);
      this.pending = true;
      $nag.querySelector('span').textContent = text;
      $nag.hidden = false;
      if (!this.timer) this.timer = setInterval(() => this.chime('list'), 20000);
    },
    handled() {
      this.pending = false;
      $nag.hidden = true;
      clearInterval(this.timer);
      this.timer = null;
    },
  };
  const $nag = h('button', { class: 'nagbar', type: 'button', hidden: true }, icon('sound'), h('span'), h('b', { text: 'Tap to quiet' }));
  const $offline = h('div', { class: 'offline', role: 'status', hidden: true }, 'You’re offline. New lists and orders will show up when the connection is back.');
  document.body.append($nag, $offline);
  document.addEventListener('pointerdown', () => {
    Sound.unlock();
    if (Sound.pending) Sound.handled();
  }, true);
  document.addEventListener('keydown', () => Sound.pending && Sound.handled(), true);

  const Wake = {
    want: localStorage.getItem('dp-wake') === 'on',
    lock: null,
    set(on) {
      this.want = on;
      localStorage.setItem('dp-wake', on ? 'on' : 'off');
      this.apply();
    },
    async apply() {
      if (!('wakeLock' in navigator)) return;
      try {
        if (this.want && !this.lock && document.visibilityState === 'visible') {
          this.lock = await navigator.wakeLock.request('screen');
          this.lock.addEventListener('release', () => (this.lock = null));
        } else if (!this.want && this.lock) {
          await this.lock.release();
          this.lock = null;
        }
      } catch {
        /* the browser said no, for example on low battery */
      }
    },
  };
  document.addEventListener('visibilitychange', () => {
    Wake.apply();
    // Back on screen after a while: catch up on anything missed.
    if (document.visibilityState === 'visible' && S.me && store()) {
      refreshCounts();
      const { r } = currentRoute();
      if (['parties', 'sent', 'today', 'orders'].includes(r)) route();
    }
  });
  // Catch-up: a tablet on shaky Wi-Fi can miss a live alert, so check quietly once a minute while on screen.
  setInterval(async () => {
    if (document.visibilityState !== 'visible' || !S.me || !navigator.onLine) return;
    const s = store();
    if (s && s.status === 'pending') {
      try {
        const me = await api('store-api', { action: 'me', store_id: undefined });
        if (me.stores.find((x) => x.id === s.id)?.status !== 'pending') loadMe(true);
      } catch {}
    } else if (s) refreshCounts();
  }, 60000);
  const setOffline = (off) => ($offline.hidden = !off);
  window.addEventListener('offline', () => setOffline(true));
  window.addEventListener('online', () => {
    setOffline(false);
    if (S.me && store()) {
      subscribe();
      refreshCounts();
      route();
    }
  });

  // You won: full screen, can't be missed.
  function showWin(a) {
    document.querySelector('.win')?.remove();
    Sound.nag('win', 'You won a party order');
    const href = a.order_id ? '#order/' + a.order_id : '#orders';
    const close = () => {
      Sound.handled();
      w.classList.add('out');
      setTimeout(() => w.remove(), 280);
    };
    const w = h('div', { class: 'win', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'win-t', 'aria-describedby': 'win-b' },
      h('div', { class: 'win-in' },
        h('div', { class: 'win-check' }, icon('check')),
        h('p', { class: 'over', text: 'Order won' }),
        h('h2', { class: 'serif', id: 'win-t', text: a.title }),
        h('p', { id: 'win-b', text: a.body || '' }),
        h('div', { class: 'acts' },
          h('a', { class: 'btn lg', href, onclick: close }, 'See the order'),
          h('button', { class: 'btn ghost lg', type: 'button', onclick: close }, 'Later'))));
    document.body.append(w);
    w.querySelector('a').focus();
  }

  // ------------------------------------------------------------------ live alerts
  function subscribe() {
    if (S.channel) sb.removeChannel(S.channel);
    S.channel = null;
    const s = store();
    if (!s) return;
    S.channel = sb
      .channel('store-alerts-' + s.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'store_alerts', filter: 'store_id=eq.' + s.id }, (msg) => onAlert(msg.new))
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setOffline(!navigator.onLine);
          // Anything that happened while the connection was down shows up now.
          if (S.subscribedOnce) {
            refreshCounts();
            const st = store();
            if (st && st.status === 'pending') loadMe(true);
          }
          S.subscribedOnce = true;
        }
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setOffline(true);
      });
  }
  function onAlert(a) {
    const { r } = currentRoute();
    if (r === 'alerts') route();
    else S.unread += 1;
    if (a.kind === 'bid_won') S.newOrders += 1;
    paintBadges();
    const href = alertHref(a);
    if (a.kind === 'bid_won') showWin(a);
    else toast(a.title, a.body, href);
    if (a.kind === 'new_party') Sound.nag('list', 'New party list near you');
    else if (a.kind !== 'bid_won') Sound.chime('list');
    if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
      const n = new Notification(a.title, { body: a.body || '', icon: 'icon.png', tag: a.id });
      n.onclick = () => {
        window.focus();
        location.hash = href;
        n.close();
      };
    }
    if (a.kind === 'store_approved' || a.kind === 'store_paused') loadMe(true);
    else if (['parties', 'sent', 'today', 'orders'].includes(r) || (r === 'party' && a.invite_id === currentRoute().id && a.kind !== 'new_party')) route();
  }

  // ------------------------------------------------------------------ boot
  function pickStore(id) {
    S.sid = id;
    localStorage.setItem('dp-store', id);
    S.parties = [];
    subscribe();
    refreshCounts();
    renderShell();
  }
  async function refreshCounts() {
    if (!store()) return;
    try {
      const [a, o] = await Promise.all([api('store-api', { action: 'alerts' }), api('store-api', { action: 'orders' })]);
      S.unread = a.unread || 0;
      S.newOrders = (o.orders || []).filter((x) => x.status === 'new').length;
      const today = chicagoDay(new Date().toISOString());
      S.todayCount = (o.orders || []).filter((x) => ['new', 'accepted', 'ready'].includes(x.status) && (chicagoDay(x.ready_at) === today || chicagoDay(x.pickup_by) === today)).length;
      paintBadges();
    } catch {
      /* counts are a nicety */
    }
  }
  async function loadMe(keepView) {
    S.me = await api('store-api', { action: 'me', store_id: undefined });
    if (!S.me.stores.some((s) => s.id === S.sid)) S.sid = S.me.stores[0]?.id || null;
    if (S.sid) localStorage.setItem('dp-store', S.sid);
    if (!S.me.stores.length && !S.me.admin) return renderOnboarding();
    if (keepView && document.getElementById('main')) {
      renderShell();
      return;
    }
    subscribe();
    refreshCounts();
    Wake.apply();
    renderShell();
  }
  async function start() {
    try {
      await loadMe();
    } catch (x) {
      if (x.status === 401) return;
      solo(emptyState('alerts', 'We couldn’t reach Drinkpicks', x.message, h('button', { class: 'btn', type: 'button', onclick: start }, 'Try again')));
    }
  }

  window.addEventListener('hashchange', () => S.me && document.getElementById('main') && route());
  sb.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT' || !session) {
      if (S.channel) sb.removeChannel(S.channel);
      Object.assign(S, { me: null, channel: null, parties: [], unread: 0, newOrders: 0 });
      renderSignIn();
      return;
    }
    if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
      if (S.booted && S.me) return;
      S.booted = true;
      // Leave the auth callback before calling out, as supabase-js asks.
      setTimeout(start, 0);
    }
  });
})();
