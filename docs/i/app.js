// Guest invite page. Guests see the invite and answer without the app or a login.
// Talks only to the invite-public, rsvp-submit and registry-claim edge functions.
// The drink registry: a guest claims a bottle, picks it up at a store and brings it. Drinkpicks does not sell drinks or alcohol.
// All text from the server is set with textContent (never innerHTML).
(function () {
  'use strict';
  var cfg = window.DRINKPICKS || {};
  var APP_ID = '6843288485';
  var params = new URLSearchParams(location.search);
  var token = (params.get('t') || '').toLowerCase();
  // A personal link from the host (?g=…) says who this guest is, so they don't have to type their name.
  var claimParam = /^[0-9a-f-]{36}$/.test(params.get('claim') || '') ? params.get('claim') : null;
  var personal = /^[A-Za-z0-9_-]{20,40}$/.test(params.get('g') || '') ? params.get('g') : null;
  var $ = function (id) { return document.getElementById(id); };
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };

  // One random key per browser, shared with the party page. It stops double votes.
  function randomKey() {
    var a = new Uint8Array(30);
    crypto.getRandomValues(a);
    var abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    return Array.from(a, function (b) { return abc[b & 63]; }).join('');
  }
  var key = store.get('dp_key');
  if (!key || !/^[A-Za-z0-9_-]{16,64}$/.test(key)) { key = randomKey(); store.set('dp_key', key); }
  var editKey = 'dp_inv_' + token;
  var editToken = function () { return store.get(editKey) || undefined; };
  if (personal) store.set('dp_g_' + token, personal);
  personal = personal || store.get('dp_g_' + token);

  function call(name, body) {
    return fetch(cfg.url + '/functions/v1/' + name, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey, Authorization: 'Bearer ' + cfg.anonKey },
      body: JSON.stringify(body),
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { var e = new Error(j.error || 'Something went wrong. Try again.'); e.status = r.status; throw e; }
        return j;
      });
    });
  }
  function who(extra) {
    var body = { token: token, voter_key: key, edit_token: editToken(), personal: personal || undefined, email_jwt: emailJwt() };
    for (var k in extra) body[k] = extra[k];
    return body;
  }
  // Who this guest is, for links into the app, so the app answers as the same guest and not a new one.
  function handoff() {
    var q = '', e = editToken();
    if (e) q += '&e=' + encodeURIComponent(e);
    if (personal) q += '&g=' + encodeURIComponent(personal);
    return q;
  }
  function appLinkFor(claimId) {
    var q = (claimId ? '&claim=' + encodeURIComponent(claimId) : '') + handoff();
    return 'drinkpicks://invite/' + encodeURIComponent(token) + (q ? '?' + q.slice(1) : '');
  }
  function act(action, extra) { extra = extra || {}; extra.action = action; return call('rsvp-submit', who(extra)); }
  function reg(action, extra) { extra = extra || {}; extra.action = action; return call('registry-claim', who(extra)); }

  function message(title, body) {
    $('msg-title').textContent = title;
    $('msg-body').textContent = body || '';
    $('msg').hidden = false;
    $('page').hidden = true;
  }

  // ------------------------------------------------------------ dates
  function fmtWhen(inv) {
    var tz = inv.time_zone || undefined;
    var opt = function (o) { if (tz) o.timeZone = tz; return o; };
    var day = new Date(inv.starts_at).toLocaleDateString('en-US', opt({ weekday: 'long', month: 'long', day: 'numeric' }));
    if (inv.all_day) return day + ' · All day';
    var t = function (iso) { return new Date(iso).toLocaleTimeString('en-US', opt({ hour: 'numeric', minute: '2-digit' })); };
    var out = day + ' · ' + t(inv.starts_at) + (inv.ends_at ? ' to ' + t(inv.ends_at) : '');
    // Say the time zone when it is not the guest's own.
    var mine = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && mine && tz !== mine) out += ' ' + new Date(inv.starts_at).toLocaleTimeString('en-US', opt({ timeZoneName: 'short' })).split(' ').pop();
    return out;
  }
  var weekday = function (iso) { return new Date(iso).toLocaleDateString('en-US', { weekday: 'long' }); };

  // ------------------------------------------------------------ state
  var data = null;
  var choice = { answer: 'going', plus: 0, kids: 0, bring: 'none', drinks: [] };
  var pendingClaim = null;

  // Confirm guest email (when the host turns it on): a 6-digit code from Supabase Auth.
  var emailJwt = function () { try { return sessionStorage.getItem('dp_ev_' + token) || undefined; } catch (e) { return undefined; } };
  function auth(path, body) {
    return fetch(cfg.url + '/auth/v1/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.msg || j.error_description || 'That did not work. Try again.'); return j; }); });
  }
  function showVerify(inv) {
    $('msg').hidden = true; $('page').hidden = true; $('verify').hidden = false;
    $('verify-title').textContent = inv.title;
    $('verify-why').textContent = (inv.host_name || 'The host') + ' asks guests to confirm their email first.';
  }
  function sendCode() {
    var email = $('verify-email').value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { $('verify-err').textContent = 'Check your email address.'; return; }
    $('verify-err').textContent = '';
    auth('otp', { email: email, create_user: true }).then(function () {
      $('verify-email-form').hidden = true; $('verify-code-form').hidden = false;
      $('verify-code-label').textContent = 'Enter the code sent to ' + email;
      $('verify-code').focus();
    }).catch(function (e) { $('verify-err').textContent = e.message; });
  }
  $('verify-email-form').onsubmit = function (e) { e.preventDefault(); sendCode(); };
  $('verify-again').onclick = sendCode;
  $('verify-code-form').onsubmit = function (e) {
    e.preventDefault();
    var code = $('verify-code').value.replace(/\D/g, '');
    if (code.length !== 6) { $('verify-err').textContent = 'The code has 6 numbers.'; return; }
    auth('verify', { type: 'email', email: $('verify-email').value.trim(), token: code }).then(function (j) {
      try { sessionStorage.setItem('dp_ev_' + token, j.access_token); } catch (err) {}
      $('verify').hidden = true;
      return load();
    }).catch(function (err) { $('verify-err').textContent = err.message; });
  };

  function load() {
    return call('invite-public', who({})).then(function (d) {
      if (d.need_email) { showVerify(d.invite); return; }
      data = d;
      render();
    });
  }

  var LABEL = { going: 'Going', maybe: 'Maybe', cant: 'Not going', invited: 'Invited' };
  var COLORS = { wine: ['#6B1A26', '#2A1216'], brass: ['#8A6B3A', '#2A1E12'], sage: ['#46604A', '#16201A'], night: ['#26304A', '#10131D'], rose: ['#7A3B4E', '#24121A'], ink: ['#3A2A2E', '#140D0F'] };
  var closed = function () { var i = data.invite; return i.status === 'canceled' || i.replies_paused; };

  function render() {
    var inv = data.invite;
    document.title = inv.title + ' · Drinkpicks';
    $('msg').hidden = true;
    $('page').hidden = false;

    // Canceled or paused: say so at the top. A canceled title is struck through.
    var banner = inv.status === 'canceled' ? 'This party was canceled.' : inv.replies_paused ? (inv.host_name || 'The host') + ' paused replies for now.' : '';
    $('status-banner').textContent = banner;
    $('status-banner').hidden = !banner;
    $('title').classList.toggle('canceled', inv.status === 'canceled');

    // Cover: a photo, the host's bar, a color or emoji. The host can describe it for screen readers.
    var cover = $('cover'), img = $('cover-img'), emo = $('cover-emoji');
    var kind = inv.cover_kind === 'upload' && !inv.cover_url ? 'classic' : inv.cover_kind;
    cover.classList.toggle('classic', kind === 'classic' || kind === 'color' || kind === 'emoji');
    var col = COLORS[inv.cover_value] || null;
    cover.style.background = kind === 'color' && col ? 'radial-gradient(120% 80% at 50% 0%,' + col[0] + ' 0%,' + col[1] + ' 70%,#140D0F 100%)' : '';
    var src = kind === 'upload' ? inv.cover_url : kind === 'bar' ? 'cover-bar.jpg' : kind === 'party' ? 'cover-party.jpg' : null;
    if (src) { img.src = src; img.hidden = false; img.alt = inv.cover_alt || ''; } else { img.removeAttribute('src'); img.hidden = true; }
    emo.hidden = kind !== 'emoji';
    emo.textContent = kind === 'emoji' ? Array(40).join((inv.cover_value || '🥂') + ' ') : '';
    if (inv.cover_alt) { cover.setAttribute('role', 'img'); cover.setAttribute('aria-label', inv.cover_alt); } else { cover.removeAttribute('role'); cover.removeAttribute('aria-label'); }
    $('title').className = 'serif title-' + (inv.title_style || 'classic') + (inv.status === 'canceled' ? ' canceled' : '');
    $('host-line').textContent = inv.host_name ? inv.host_name + ' invited you' : "You're invited";
    $('title').textContent = inv.title;
    $('when').textContent = fmtWhen(inv);
    $('where').textContent = [inv.place_label, inv.place_name].filter(Boolean).join(' · ');
    var f = inv.forecast;
    $('forecast').hidden = !f;
    $('forecast').textContent = f ? f.temp + '°' + (f.unit || 'F') + ' · ' + f.short : '';

    renderPeople();
    $('desc').hidden = !inv.description;
    $('desc').textContent = inv.description || '';
    $('addr-hint').hidden = !(inv.has_address && !inv.address);

    renderDone();
    renderUpdates();
    renderDrinks();
    renderChipIn();
    renderActivities();
    renderPolls();
    renderMusic();
    renderAlbum();
    renderLinks();

    var appStore = 'https://apps.apple.com/app/apple-store/id' + APP_ID + '?ct=invite';
    var appLink = appLinkFor(null);
    $('get-app').href = appStore; $('get-app-2').href = appStore;
    $('open-app').href = appLink; $('open-app-2').href = appLink;

    var mine = data.me && data.me.answer;
    $('answer-bar').hidden = closed();
    document.querySelectorAll('.ans').forEach(function (b) {
      b.classList.toggle('on', b.dataset.a === mine);
      b.setAttribute('aria-pressed', String(b.dataset.a === mine));
    });
  }

  function renderPeople() {
    var c = data.counts, g = data.guests || [];
    var faces = $('faces');
    faces.textContent = '';
    var going = g.filter(function (x) { return x.answer === 'going'; });
    faces.hidden = !going.length;
    going.slice(0, 6).forEach(function (x) { faces.appendChild(face(x)); });
    var names = going.slice(0, 2).map(function (x) { return x.name; });
    var parts = [];
    if (c.going) parts.push(names.length ? names.join(', ') + (c.going > names.length ? ' and ' + (c.going - names.length) + ' more' : '') + ' going' : c.going + ' going');
    if (c.maybe) parts.push(c.maybe + ' maybe');
    $('counts').textContent = parts.length ? parts.join(' · ') : 'Be the first to answer.';
    $('guests-open').hidden = !g.length;
    var list = $('guest-list');
    list.textContent = '';
    g.forEach(function (x) {
      var row = el('div', 'item');
      row.appendChild(face(x));
      var name = el('div', 'name', x.name + (x.plus ? ' +' + x.plus : ''));
      name.appendChild(el('small', '', LABEL[x.answer] + (x.note ? ' · “' + x.note + '”' : '')));
      row.appendChild(name);
      list.appendChild(row);
    });
  }
  function face(x) {
    var f = el('span', 'face', x.avatar ? '' : x.ini);
    if (x.avatar) { var i = el('img'); i.src = x.avatar; i.alt = ''; f.appendChild(i); }
    return f;
  }
  $('guests-open').onclick = function () {
    var l = $('guest-list');
    l.hidden = !l.hidden;
    this.textContent = l.hidden ? "See who's coming" : 'Hide the guest list';
  };

  function renderDone() {
    var me = data.me, inv = data.invite;
    var answered = me && me.answer !== 'invited';
    $('done').hidden = !answered;
    $('changed').hidden = !(me && me.host_changed_at);
    $('changed').textContent = me && me.host_changed_at ? (inv.host_name || 'The host') + ' updated your answer to ' + LABEL[me.answer] + (me.plus_ones ? ' with ' + me.plus_ones + ' extra' : '') + '.' : '';
    $('leave').hidden = !me;
    if (!answered) return;
    var host = inv.host_name || 'The host';
    var t, b;
    if (me.approval === 'pending') { t = 'Waiting for ' + host; b = host + ' approves each guest. You will see the address once you are in.'; }
    else if (me.approval === 'denied') { t = 'Not this time'; b = host + ' can’t take more guests on this one.'; }
    else {
      t = { going: 'See you ' + weekday(inv.starts_at), maybe: 'Got it, maybe', cant: 'Thanks for answering' }[me.answer];
      var extra = (me.plus_ones ? ' with ' + me.plus_ones + (me.plus_ones === 1 ? ' guest' : ' guests') : '') + (me.kids ? (me.plus_ones ? ' and ' : ' with ') + me.kids + (me.kids === 1 ? ' kid' : ' kids') : '');
      b = { going: host + ' knows you’re coming' + extra + '.', maybe: 'Change it to Going or Not going when you know.', cant: host + ' will miss you.' }[me.answer];
    }
    $('done-over').textContent = 'Your answer · ' + LABEL[me.answer];
    $('done-title').textContent = t;
    $('done-body').textContent = b;
    var mf = $('me-face');
    mf.textContent = '';
    mf.appendChild(face({ ini: ((me.display_name || me.name || '?')[0] || '?').toUpperCase(), avatar: me.avatar }));
    $('addr-box').hidden = !inv.address;
    if (inv.address) {
      $('addr').textContent = inv.address;
      $('directions').href = 'https://maps.apple.com/?q=' + encodeURIComponent(inv.address);
      renderMap(inv.map, inv.address);
    }
    $('change').hidden = closed() || me.approval === 'denied';
    $('invite-others').hidden = !me.can_invite_others || closed();
    $('display-name').value = me.display_name || '';
    $('avatar-remove').hidden = !me.avatar;
  }

  // A small map from OpenStreetMap tiles, centered on the party. Tapping it opens Apple Maps.
  function renderMap(m, address) {
    var a = $('map');
    a.hidden = !m;
    if (!m) return;
    a.href = 'https://maps.apple.com/?q=' + encodeURIComponent(address) + '&ll=' + m.lat + ',' + m.lon;
    var z = 15, n = Math.pow(2, z);
    var x = (m.lon + 180) / 360 * n;
    var r = m.lat * Math.PI / 180;
    var y = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n;
    var tx = Math.floor(x), ty = Math.floor(y);
    var box = $('map-tiles');
    box.textContent = '';
    for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
      var t = el('img');
      t.alt = ''; t.loading = 'lazy'; t.referrerPolicy = 'origin';
      t.src = 'https://tile.openstreetmap.org/' + z + '/' + (tx + dx) + '/' + (ty + dy) + '.png';
      t.style.left = ((dx + 1) * 256 - (x - tx) * 256) + 'px';
      t.style.top = ((dy + 1) * 256 - (y - ty) * 256) + 'px';
      box.appendChild(t);
    }
  }

  $('invite-others').onclick = function () {
    var link = location.origin + location.pathname + '?t=' + token;
    if (navigator.share) navigator.share({ title: data.invite.title, url: link }).catch(function () {});
    else navigator.clipboard.writeText(link).then(function () { toast('Link copied'); });
  };
  $('profile-open').onclick = function () { $('profile').hidden = !$('profile').hidden; };
  $('profile-save').onclick = function () {
    act('profile', { display_name: $('display-name').value.trim() }).then(function () { $('profile').hidden = true; toast('Saved'); return load(); }).catch(showError);
  };
  $('avatar-remove').onclick = function () { act('profile', { avatar: 'remove' }).then(load).catch(showError); };
  $('avatar-file').onchange = function (e) {
    var f = (e.target.files || [])[0];
    e.target.value = '';
    if (!f) return;
    toJpeg(f, 600).then(function (blob) {
      return act('profile', { avatar: 'start' }).then(function (u) {
        return fetch(u.upload_url, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: blob }).then(function (r) {
          if (!r.ok) throw new Error('The photo did not upload. Try again.');
          return act('profile', { avatar: 'done', path: u.path });
        });
      });
    }).then(load).catch(showError);
  };

  function renderUpdates() {
    var list = $('update-list');
    list.textContent = '';
    var notes = data.notes || [];
    $('updates').hidden = !notes.length;
    notes.forEach(function (m) {
      var d = el('div', 'update');
      d.appendChild(el('span', '', m.body));
      d.appendChild(el('span', 'small', (m.author_name ? m.author_name + ' · ' : '') + new Date(m.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })));
      list.appendChild(d);
    });
  }

  // ------------------------------------------------------------ drink registry (21+ only, never blocks answering)

  // The store the host picked: where guests buy the bottles they claimed, at the store's own prices.
  function renderStore(st, r) {
    $('buy-at').hidden = !st;
    if (!st) return;
    var STATE = { new: 'The host picked this store for the party.', accepted: 'The store is setting the party bottles aside.', ready: 'The party bottles are ready at the store.', completed: 'The party bottles were picked up.' };
    var tz = data.invite.time_zone || undefined;
    var by = '';
    if (st.pickup_by && st.status !== 'completed') {
      try { by = ' Buy by ' + new Date(st.pickup_by).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: tz }) + '.'; }
      catch (e) { by = ' Buy by ' + new Date(st.pickup_by).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + '.'; }
    }
    $('buy-name').textContent = st.name;
    $('buy-state').textContent = (STATE[st.status] || STATE['new']) + by;
    var box = $('buy-mine');
    box.textContent = '';
    var total = 0;
    r.items.filter(function (d) { return d.mine > 0; }).forEach(function (d) {
      var c = st.prices && st.prices[d.id] != null ? Number(st.prices[d.id]) : null;
      if (c != null) total += c * d.mine;
      var row = el('div', 'item');
      row.appendChild(el('div', 'name', d.mine + ' × ' + d.name));
      row.appendChild(el('span', 'price', c != null ? '$' + ((c * d.mine) / 100).toFixed(2) : 'Not in their quote'));
      box.appendChild(row);
    });
    if (box.childNodes.length) box.appendChild(el('p', 'small', (total ? 'Your bottles: $' + (total / 100).toFixed(2) + ' before tax. ' : '') + 'Store prices. You pay the store at the register.'));
    var place = [st.address, st.city, st.zip].filter(Boolean).join(', ');
    $('buy-place').textContent = place + (st.pickup_note ? '. ' + st.pickup_note : '');
    $('buy-dir').hidden = !place;
    $('buy-dir').href = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(st.name + ', ' + place);
    $('buy-call').hidden = !st.phone;
    if (st.phone) $('buy-call').href = 'tel:' + String(st.phone).replace(/[^\d+]/g, '');
  }

  function renderDrinks() {
    var r = data.registry;
    var has = !!r && (r.items.length > 0 || r.suggestions.length > 0);
    $('drinks-sec').hidden = !has;
    if (!has) { $('need-bar').hidden = true; return; }
    var age = store.get('dp_age21');
    $('age').hidden = age === '1' || age === '0';
    $('under').hidden = age !== '0';
    $('registry').hidden = age !== '1';
    if (age !== '1') { $('need-bar').hidden = true; return; }
    var inv = data.invite, host = inv.host_name || 'The host';
    var pct = r.total ? Math.round((r.covered / r.total) * 100) : 0;
    $('reg-fill').style.width = pct + '%';
    $('reg-bar').setAttribute('aria-valuenow', String(pct));
    $('reg-bar').setAttribute('aria-valuemin', '0');
    $('reg-bar').setAttribute('aria-valuemax', '100');
    $('reg-count').textContent = r.covered + ' of ' + r.total + ' bottles covered';
    var home = r.items.reduce(function (n, i) { return n + Math.min(i.need, i.host_has); }, 0);
    var st = data.store;
    $('reg-hint').textContent = (st ? 'Claim a bottle, then buy it at ' + st.name + ' and bring it.' : 'Claim a bottle, then pick it up at a store near you and bring it.') + (home ? ' ' + host + ' already has ' + home + ' at home.' : '');
    $('reg-foot').textContent = (st ? 'Claim a bottle, buy it at ' + st.name + ' and bring it.' : 'Claim a bottle, pick it up at a store near you and bring it.') + ' Drinkpicks does not sell drinks or alcohol.';
    renderStore(st, r);
    var box = $('drinks');
    box.textContent = '';
    r.items.forEach(function (d) {
      var row = el('div', 'item reg' + (d.mine ? ' mine' : ''));
      if (d.image_url) { var im = el('img', 'thumb'); im.src = d.image_url; im.alt = ''; im.loading = 'lazy'; row.appendChild(im); }
      var name = el('div', 'name', d.name);
      var note = d.mine ? 'You claimed ' + d.mine + '. Buy it before the party.'
        : d.open ? 'Need ' + d.need + (d.host_has ? ' · ' + host + ' has ' + d.host_has : '') + (d.claimed ? ' · ' + d.claimed + ' claimed' : '') + ' · ' + d.open + ' open'
        : 'All covered';
      name.appendChild(el('small', '', note + (d.claimers.length ? ' · ' + d.claimers.join(', ') : '')));
      row.appendChild(name);
      var v = el('button', 'vote', (d.voted ? '♥ ' : '♡ ') + d.votes);
      v.type = 'button';
      v.setAttribute('aria-pressed', String(d.voted));
      v.setAttribute('aria-label', (d.voted ? 'Take back your vote for ' : 'Vote for ') + d.name + '. ' + d.votes + (d.votes === 1 ? ' vote.' : ' votes.'));
      v.onclick = function () { busy(v, reg('vote', { item_id: d.id, on: !d.voted })); };
      row.appendChild(v);
      if (!closed()) {
        var c = el('button', 'claim' + (d.mine ? ' on' : ''), d.open ? (d.mine ? 'Claim 1 more' : 'Claim') : d.mine ? 'Claimed' : 'Covered');
        c.type = 'button';
        c.disabled = !d.open;
        c.setAttribute('aria-label', d.open ? 'Claim one ' + d.name : d.name + ' is covered');
        c.onclick = function () { claim(d); };
        row.appendChild(c);
      }
      if (d.mine) {
        var buy = el('div', 'buy');
        if (!closed()) {
          var g = el('button', 'link', 'Give 1 back');
          g.type = 'button';
          g.onclick = function () { busy(g, reg('unclaim', { item_id: d.id })); };
          buy.appendChild(g);
        }
        row.appendChild(buy);
      }
      box.appendChild(row);
    });
    var ideas = $('ideas');
    ideas.textContent = '';
    ideas.hidden = !r.suggestions.length;
    $('ideas-title').hidden = !r.suggestions.length;
    r.suggestions.forEach(function (sg) {
      var row = el('div', 'item');
      var name = el('div', 'name', sg.name);
      if (sg.by) name.appendChild(el('small', '', 'From ' + sg.by));
      row.appendChild(name);
      var v = el('button', 'vote', (sg.voted ? '♥ ' : '♡ ') + sg.votes);
      v.type = 'button';
      v.setAttribute('aria-pressed', String(sg.voted));
      v.setAttribute('aria-label', (sg.voted ? 'Take back your vote for ' : 'Vote for ') + sg.name);
      v.onclick = function () { busy(v, reg('vote', { item_id: sg.id, on: !sg.voted })); };
      row.appendChild(v);
      ideas.appendChild(row);
    });
    $('suggest-form').hidden = closed();
    renderNeedBar();
  }
  function applyRegistry(res) { if (res && res.registry) { data.registry = res.registry; renderDrinks(); } }
  function busy(btn, p) { btn.disabled = true; return p.then(applyRegistry).catch(showError).then(function () { btn.disabled = false; }); }
  // Claims finish in the app: the guest gets Drinkpicks, and the link carries the bottle (?claim=…).
  // Answering and voting stay here in the browser.
  function claimLink(id) { return location.origin + location.pathname + '?t=' + token + '&claim=' + id + handoff(); }
  function claim(d) {
    var host = data.invite.host_name || 'the host';
    $('claim-over').textContent = d.name;
    $('claim-body').textContent = 'Claim your ' + d.name + ' in the free Drinkpicks app. It holds the bottle for you, and ' + host + ' sees it right away. Then pick it up at a store near you.';
    $('claim-get').href = 'https://apps.apple.com/app/apple-store/id' + APP_ID + '?ct=claim';
    $('claim-open').href = appLinkFor(d.id);
    // A fresh install can't read the link it came from, so keep it on the clipboard: the app offers to paste it.
    $('claim-get').onclick = function () { try { navigator.clipboard.writeText(claimLink(d.id)); } catch (e) {} };
    lastFocus = document.activeElement;
    $('claim-sheet').hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(function () { $('claim-get').focus(); }, 50);
  }
  function closeClaim() { $('claim-sheet').hidden = true; document.body.style.overflow = ''; if (lastFocus) lastFocus.focus(); }
  $('claim-later').onclick = closeClaim;
  $('claim-sheet').onclick = function (e) { if (e.target === $('claim-sheet')) closeClaim(); };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('claim-sheet').hidden) closeClaim(); });
  $('need-bar').onclick = function () {
    var r = data.registry, d = r && r.items.filter(function (i) { return i.open > 0; })[0];
    if (d) claim(d);
  };
  function renderNeedBar() {
    var r = data.registry;
    var open = r && store.get('dp_age21') === '1' && !closed() ? r.items.reduce(function (n, i) { return n + i.open; }, 0) : 0;
    $('need-bar').hidden = !open;
    $('need-text').textContent = open + (open === 1 ? ' bottle still needed' : ' bottles still needed') + ' · ';
  }
  $('suggest-form').onsubmit = function (e) {
    e.preventDefault();
    var v = $('idea').value.trim();
    if (v.length < 2) return;
    if (/[$€£]\s?\d|\b\d{1,3}\s?%\s?off\b|\b(on sale|discounts?|promo(tion)?s?|bogo|order now|shop now)\b/i.test(v)) { toast("Suggestions can't show prices, sales or store deals."); return; }
    reg('suggest', { name: v, name_from: store.get('dp_name') || '' }).then(function (res) { $('idea').value = ''; applyRegistry(res); toast('Added. ' + (data.invite.host_name || 'The host') + ' will see it.'); }).catch(showError);
  };
  $('age-yes').onclick = function () { store.set('dp_age21', '1'); renderDrinks(); };
  $('age-no').onclick = function () { store.set('dp_age21', '0'); renderDrinks(); };

  // ------------------------------------------------------------ chip in (extras only, paid in the guest's own app)
  function payUrl(app, handle, amount, note) {
    var h = encodeURIComponent(String(handle).replace(/^[@$]/, ''));
    var amt = (Math.round(amount * 100) / 100).toFixed(2);
    if (app === 'venmo') return 'https://venmo.com/' + h + '?txn=pay&amount=' + amt + '&note=' + encodeURIComponent(note);
    if (app === 'cashapp') return 'https://cash.app/$' + h + '/' + amt;
    return null;
  }
  function renderChipIn() {
    var items = data.invite.chip_in || [];
    $('chip-sec').hidden = !items.length;
    var box = $('chips');
    box.textContent = '';
    items.forEach(function (x) {
      var row = el('div', 'item');
      var name = el('div', 'name', x.label);
      name.appendChild(el('small', '', '$' + Number(x.amount).toFixed(2) + ' total'));
      row.appendChild(name);
      var url = payUrl(x.app, x.handle, x.amount, x.label);
      if (url) {
        var a = el('a', 'pay', x.app === 'venmo' ? 'Venmo' : 'Cash App');
        a.href = url; a.target = '_blank'; a.rel = 'noopener';
        a.setAttribute('aria-label', 'Chip in for ' + x.label + ' with ' + a.textContent);
        row.appendChild(a);
      } else {
        row.appendChild(el('span', 'small', 'Zelle: ' + x.handle));
      }
      box.appendChild(row);
    });
    // The host's own pay links, for extras like ice, cups and food. Never drinks.
    var links = (data.invite.chip_in_links || []).filter(function (l) { return l && l.handle; });
    var lb = $('chip-links');
    lb.textContent = '';
    links.forEach(function (l) {
      var h = String(l.handle).replace(/^[@$]/, '');
      if (l.app === 'zelle') { lb.appendChild(el('span', 'small', 'Zelle: ' + l.handle)); return; }
      var a = el('a', 'btn ghost', l.app === 'venmo' ? 'Venmo' : 'Cash App');
      a.href = l.app === 'venmo' ? 'https://venmo.com/' + encodeURIComponent(h) : 'https://cash.app/$' + encodeURIComponent(h);
      a.target = '_blank'; a.rel = 'noopener';
      a.setAttribute('aria-label', 'Chip in for extras with ' + a.textContent);
      lb.appendChild(a);
    });
    if (links.length) $('chip-sec').hidden = false;
  }

  // ------------------------------------------------------------ activities and polls
  function renderActivities() {
    var box = $('acts');
    box.textContent = '';
    $('acts-sec').hidden = !data.activities.length;
    data.activities.forEach(function (a) {
      var b = el('button', '', a.label);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(a.mine));
      if (a.votes) b.appendChild(el('span', 'n', String(a.votes)));
      b.disabled = closed();
      b.onclick = function () { act('vote_activity', { activity_id: a.mine ? null : a.id }).then(load).catch(showError); };
      box.appendChild(b);
    });
  }
  function renderPolls() {
    var box = $('polls');
    box.textContent = '';
    data.polls.forEach(function (p) {
      var sec = el('section', 'poll');
      sec.appendChild(el('h2', '', p.question));
      var sub = [p.multiple ? 'Pick as many as you like.' : 'Pick one.'];
      if (p.closed) sub = ['This poll is closed.'];
      else if (p.closes_at) sub.push('Closes ' + new Date(p.closes_at).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + '.');
      if (!p.counts) sub.push('Only the host sees the results.');
      sec.appendChild(el('p', 'small', sub.join(' ')));
      var total = p.counts ? p.counts.reduce(function (n, x) { return n + x; }, 0) : 0;
      p.options.forEach(function (o, i) {
        var b = el('button', 'opt');
        b.type = 'button';
        var on = p.mine.indexOf(i) >= 0;
        b.setAttribute(p.multiple ? 'aria-checked' : 'aria-pressed', String(on));
        if (p.multiple) b.setAttribute('role', 'checkbox');
        b.disabled = p.closed || closed();
        var fill = el('span', 'fill');
        fill.style.width = (p.counts && total ? Math.round((p.counts[i] / total) * 100) : 0) + '%';
        b.appendChild(fill);
        b.appendChild(el('span', '', (on ? '✓ ' : '') + o));
        if (p.counts) b.appendChild(el('span', 'small', String(p.counts[i])));
        b.onclick = function () {
          var body = p.multiple ? { poll_id: p.id, option: i, on: !on } : { poll_id: p.id, option: on ? null : i };
          act('vote_poll', body).then(load).catch(showError);
        };
        sec.appendChild(b);
      });
      box.appendChild(sec);
    });
  }

  function renderMusic() {
    var p = data.invite.playlist;
    $('music-sec').hidden = !p;
    if (!p || !/^https:\/\/music\.apple\.com\//.test(p.url)) { $('music-sec').hidden = true; return; }
    $('music').href = p.url;
    $('music-title').textContent = p.title + (p.collab ? ' · you can add songs' : '');
  }

  function renderLinks() {
    var box = $('links');
    box.textContent = '';
    var good = data.links.filter(function (l) { return /^https:\/\//.test(l.url); });
    $('links-sec').hidden = !good.length;
    good.forEach(function (l) {
      var a = el('a', 'card linkcard');
      a.href = l.url; a.target = '_blank'; a.rel = 'noopener nofollow';
      a.appendChild(el('span', 'ic', '↗'));
      var t = el('span');
      t.appendChild(el('strong', '', l.label || 'Link'));
      t.appendChild(el('br'));
      t.appendChild(el('span', 'small', l.url.replace(/^https:\/\//, '').slice(0, 48)));
      a.appendChild(t);
      box.appendChild(a);
    });
  }

  // ------------------------------------------------------------ shared album
  function renderAlbum() {
    var al = data.invite.album;
    $('album-sec').hidden = !al;
    if (!al) return;
    var note = !al.open
      ? 'The album opens 2 hours before the party. Guests who said Going can add photos.'
      : !al.can_add ? (al.can_ask ? (al.asked ? 'You asked to join the album. The host will let you in.' : 'The host chooses who can see the album.') : 'Answer Going to see and add photos.') : al.photos.length ? '' : 'No photos yet. Add the first one.';
    $('album-note').textContent = note;
    $('album-note').hidden = !note;
    $('album-add').hidden = !al.can_add;
    $('album-ask').hidden = !(al.can_ask && !al.asked);
    var grid = $('album');
    grid.textContent = '';
    al.photos.forEach(function (p) {
      var i = el('img');
      i.src = p.url; i.loading = 'lazy'; i.alt = 'Photo from ' + (p.by || 'a guest');
      grid.appendChild(i);
    });
  }
  $('album-ask').onclick = function () { act('album_request', {}).then(function () { toast('Asked. The host will let you in.'); return load(); }).catch(showError); };
  function toJpeg(file, maxSide) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var im = new Image();
      im.onload = function () {
        var max = maxSide || 1600, s = Math.min(1, max / Math.max(im.width, im.height));
        var cv = document.createElement('canvas');
        cv.width = Math.round(im.width * s); cv.height = Math.round(im.height * s);
        cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        cv.toBlob(function (b) { b ? resolve(b) : reject(new Error('Could not read that photo.')); }, 'image/jpeg', 0.82);
      };
      im.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Could not read that photo.')); };
      im.src = url;
    });
  }
  $('album-file').onchange = function (e) {
    var files = Array.from(e.target.files || []).slice(0, 10);
    e.target.value = '';
    if (!files.length) return;
    var label = $('album-add');
    label.firstChild.textContent = 'Adding…';
    files.reduce(function (p, f) {
      return p.then(function () {
        return toJpeg(f).then(function (blob) {
          return act('photo_url', {}).then(function (u) {
            return fetch(u.upload_url, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: blob }).then(function (r) {
              if (!r.ok) throw new Error('The photo did not upload. Try again.');
              return act('photo_done', { path: u.path });
            });
          });
        });
      });
    }, Promise.resolve()).then(load).catch(showError).then(function () { label.firstChild.textContent = 'Add photos'; });
  };

  // ------------------------------------------------------------ add to calendar
  $('calendar').onclick = function () {
    var inv = data.invite;
    var stamp = function (iso) { return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); };
    var esc = function (s) { return String(s || '').replace(/[\\;,]/g, function (m) { return '\\' + m; }).replace(/\r?\n/g, '\\n'); };
    var end = inv.ends_at || new Date(Date.parse(inv.starts_at) + (inv.all_day ? 24 : 3) * 3600000).toISOString();
    var ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Drinkpicks//Invite//EN', 'BEGIN:VEVENT',
      'UID:' + token + '@drinkpicks', 'DTSTAMP:' + stamp(new Date().toISOString()), 'DTSTART:' + stamp(inv.starts_at), 'DTEND:' + stamp(end),
      'SUMMARY:' + esc(inv.title), 'LOCATION:' + esc(inv.address || inv.place_name), 'URL:' + location.href,
      'DESCRIPTION:' + esc(inv.description), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    var a = el('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    a.download = 'invite.ics';
    document.body.appendChild(a); a.click(); a.remove();
  };

  // ------------------------------------------------------------ answer sheet
  var lastFocus = null;
  function stepper(id, n, max) {
    $(id).textContent = String(n);
    $(id + '-minus').disabled = n <= 0;
    $(id + '-plus').disabled = n >= max;
  }
  function setAnswer(a) {
    choice.answer = a;
    document.querySelectorAll('#seg button').forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.a === a)); });
    $('more').hidden = a === 'cant';
    var max = data ? data.invite.extra_guests_max || 0 : 0;
    var plus = max > 0 && a !== 'cant';
    $('plus-row').hidden = !plus;
    if (!plus) choice.plus = 0;
    $('plus-label').textContent = max === 1 ? 'Bringing a guest?' : 'Bringing guests? Up to ' + max + '.';
    stepper('plus', choice.plus, max);
    var kids = data && data.invite.ask_kids && a !== 'cant';
    $('kids-row').hidden = !kids;
    if (!kids) choice.kids = 0;
    stepper('kids', choice.kids, 20);
  }
  function setBring(b) {
    choice.bring = b;
    document.querySelectorAll('#bring button').forEach(function (x) { x.setAttribute('aria-checked', String(x.dataset.b === b)); });
  }
  function setDrinks(list) {
    choice.drinks = list.slice();
    document.querySelectorAll('#drinks button').forEach(function (x) { x.setAttribute('aria-pressed', String(choice.drinks.indexOf(x.dataset.d) >= 0)); });
  }
  function openSheet(a, hint) {
    if (closed()) { showError(new Error($('status-banner').textContent)); return; }
    var me = data.me;
    lastFocus = document.activeElement;
    $('name').value = (me && me.name) || store.get('dp_name') || '';
    $('note').value = (me && me.note) || '';
    $('email').value = (me && me.email) || '';
    choice.plus = (me && me.plus_ones) || 0;
    choice.kids = (me && me.kids) || 0;
    setBring((me && me.bringing !== 'bottle' && me.bringing) || 'none');
    setDrinks((me && me.drinks) || []);
    setAnswer(a);
    $('err').textContent = hint || '';
    var answered = me && me.answer !== 'invited';
    $('sheet-title').textContent = answered ? 'Change your answer' : 'Your answer';
    $('sheet').hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(function () { ($('name').value ? $('send') : $('name')).focus(); }, 50);
  }
  function closeSheet() {
    $('sheet').hidden = true;
    document.body.style.overflow = '';
    if (lastFocus) lastFocus.focus();
  }
  document.querySelectorAll('.ans').forEach(function (b) { b.onclick = function () { openSheet(b.dataset.a); }; });
  document.querySelectorAll('#seg button').forEach(function (b) { b.onclick = function () { setAnswer(b.dataset.a); }; });
  document.querySelectorAll('#bring button').forEach(function (b) { b.onclick = function () { setBring(b.dataset.b); }; });
  document.querySelectorAll('#drinks button').forEach(function (b) {
    b.onclick = function () {
      var d = b.dataset.d;
      var i = choice.drinks.indexOf(d);
      if (i >= 0) choice.drinks.splice(i, 1); else choice.drinks.push(d);
      setDrinks(choice.drinks);
    };
  });
  $('plus-minus').onclick = function () { choice.plus = Math.max(0, choice.plus - 1); setAnswer(choice.answer); };
  $('plus-plus').onclick = function () { choice.plus = Math.min(data.invite.extra_guests_max, choice.plus + 1); setAnswer(choice.answer); };
  $('kids-minus').onclick = function () { choice.kids = Math.max(0, choice.kids - 1); setAnswer(choice.answer); };
  $('kids-plus').onclick = function () { choice.kids = Math.min(20, choice.kids + 1); setAnswer(choice.answer); };
  $('change').onclick = function () { openSheet(data.me.answer); };
  $('cancel').onclick = function () { pendingClaim = null; closeSheet(); };
  $('sheet').onclick = function (e) { if (e.target === $('sheet')) { pendingClaim = null; closeSheet(); } };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('sheet').hidden) closeSheet(); });
  $('leave').onclick = function () {
    if (!confirm('Leave this invite? Your answer, claimed bottles and votes are removed.')) return;
    act('leave', {}).then(function () {
      try { localStorage.removeItem(editKey); localStorage.removeItem('dp_g_' + token); } catch (e) {}
      personal = null;
      closeSheet();
      toast('You left the invite.');
      return load();
    }).catch(function (err) { $('err').textContent = err.message; });
  };

  $('form').onsubmit = function (e) {
    e.preventDefault();
    var name = $('name').value.trim();
    if (!name) { $('err').textContent = 'Add your name so the host knows who you are.'; $('name').focus(); return; }
    var btn = $('send');
    btn.disabled = true;
    btn.textContent = 'Sending…';
    var cant = choice.answer === 'cant';
    act('answer', {
      name: name,
      answer: choice.answer,
      plus_ones: cant ? 0 : choice.plus,
      kids: cant ? 0 : choice.kids,
      bringing: cant ? 'none' : choice.bring,
      drinks: cant ? [] : choice.drinks,
      note: $('note').value.trim(),
      email: $('email').value.trim(),
    }).then(function (r) {
      if (r.edit_token) store.set(editKey, r.edit_token);
      store.set('dp_name', name);
      closeSheet();
      pendingClaim = null;
      return load().then(function () { $('done').focus(); $('done').scrollIntoView({ block: 'center' }); });
    }).catch(function (err) {
      $('err').textContent = err.message;
    }).then(function () {
      btn.disabled = false;
      btn.textContent = 'Send my answer';
    });
  };

  function toast(text) {
    var t = el('div', 'card toast', text);
    t.setAttribute('role', 'status');
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 3000);
  }
  function showError(err) {
    var t = el('div', 'card');
    t.setAttribute('role', 'alert');
    t.textContent = err.message;
    t.style.cssText = 'position:fixed;left:16px;right:16px;bottom:calc(84px + env(safe-area-inset-bottom));z-index:25;max-width:520px;margin:0 auto';
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 4000);
  }

  // ------------------------------------------------------------ report
  var reportReason = null;
  function closeReport() { $('report-sheet').hidden = true; document.body.style.overflow = ''; if (lastFocus) lastFocus.focus(); }
  $('report-open').onclick = function () {
    lastFocus = document.activeElement;
    reportReason = null;
    document.querySelectorAll('#report-reasons button').forEach(function (b) { b.setAttribute('aria-checked', 'false'); });
    $('report-note').value = '';
    $('report-err').textContent = '';
    $('report-sheet').hidden = false;
    document.body.style.overflow = 'hidden';
  };
  document.querySelectorAll('#report-reasons button').forEach(function (b) {
    b.onclick = function () {
      reportReason = b.dataset.r;
      document.querySelectorAll('#report-reasons button').forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); });
    };
  });
  $('report-cancel').onclick = closeReport;
  $('report-sheet').onclick = function (e) { if (e.target === $('report-sheet')) closeReport(); };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('report-sheet').hidden) closeReport(); });
  $('report-form').onsubmit = function (e) {
    e.preventDefault();
    if (!reportReason) { $('report-err').textContent = 'Pick what is wrong.'; return; }
    var btn = $('report-send');
    btn.disabled = true;
    act('report', { reason: reportReason, note: $('report-note').value.trim() }).then(function () {
      closeReport();
      toast('Thanks. We will look at it.');
    }).catch(function (err) {
      $('report-err').textContent = err.message;
    }).then(function () { btn.disabled = false; });
  };

  // ------------------------------------------------------------ start
  if (!/^[0-9a-f]{32}$/.test(token)) {
    message('This link is not complete', 'Ask the host to send the invite link again.');
  } else if (!cfg.url || !cfg.anonKey) {
    message('Something went wrong', 'Try again in a little while.');
  } else {
    load().then(function () {
      var d = claimParam && data && data.registry && data.registry.items.filter(function (i) { return i.id === claimParam; })[0];
      if (d && store.get('dp_age21') === '1') claim(d);
    }).catch(function (err) {
      if (err.status === 404) message('This invite is closed', 'The link is off or wrong. Ask the host for a new one.');
      else message('Could not open the invite', err.message || 'Check your connection and try again.');
    });
  }
})();
