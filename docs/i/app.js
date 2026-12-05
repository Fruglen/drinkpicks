// Guest invite page. Guests see the invite and answer without the app or a login.
// Talks only to the invite-public and rsvp-submit edge functions.
// All text from the server is set with textContent (never innerHTML).
(function () {
  'use strict';
  var cfg = window.DRINKPICKS || {};
  var APP_ID = '6843288485';
  var token = (new URLSearchParams(location.search).get('t') || '').toLowerCase();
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
  function act(action, extra) {
    var body = { token: token, voter_key: key, action: action, edit_token: editToken() };
    for (var k in extra) body[k] = extra[k];
    return call('rsvp-submit', body);
  }

  function message(title, body) {
    $('msg-title').textContent = title;
    $('msg-body').textContent = body || '';
    $('msg').hidden = false;
    $('page').hidden = true;
  }

  // ------------------------------------------------------------ dates
  function fmtWhen(iso) {
    var d = new Date(iso);
    return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) + ' · ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  var weekday = function (iso) { return new Date(iso).toLocaleDateString('en-US', { weekday: 'long' }); };

  // ------------------------------------------------------------ state
  var data = null;
  var choice = { answer: 'going', plus: 0, bring: 'none' };

  function load() {
    return call('invite-public', { token: token, voter_key: key, edit_token: editToken() }).then(function (d) {
      data = d;
      render();
    });
  }

  function render() {
    var inv = data.invite;
    document.title = inv.title + ' · Drinkpicks';
    $('msg').hidden = true;
    $('page').hidden = false;

    // Cover
    var cover = $('cover'), img = $('cover-img');
    cover.classList.toggle('classic', inv.cover_kind === 'classic' || (inv.cover_kind === 'upload' && !inv.cover_url));
    var src = inv.cover_kind === 'upload' ? inv.cover_url : inv.cover_kind === 'bar' ? 'cover-bar.jpg' : inv.cover_kind === 'party' ? 'cover-party.jpg' : null;
    if (src) { img.src = src; img.hidden = false; } else { img.removeAttribute('src'); img.hidden = true; }
    $('host-line').textContent = inv.host_name ? inv.host_name + ' invited you' : "You're invited";
    $('title').textContent = inv.title;
    $('when').textContent = fmtWhen(inv.starts_at);
    $('where').textContent = inv.place_name;

    // Who's going
    var faces = $('faces');
    faces.textContent = '';
    faces.hidden = !data.faces.length;
    data.faces.slice(0, 6).forEach(function (f) { faces.appendChild(el('span', 'face', f.ini)); });
    var c = data.counts;
    var names = data.faces.slice(0, 2).map(function (f) { return f.name; });
    $('counts').textContent = c.going || c.maybe
      ? (names.length ? names.join(', ') + (c.going > names.length ? ' and ' + (c.going - names.length) + ' more' : '') + ' going' : c.going + ' going') + (c.maybe ? ' · ' + c.maybe + ' maybe' : '')
      : 'Be the first to answer.';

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
    var appLink = 'drinkpicks://invite/' + encodeURIComponent(token);
    $('get-app').href = appStore; $('get-app-2').href = appStore;
    $('open-app').href = appLink; $('open-app-2').href = appLink;

    var mine = data.me && data.me.answer;
    document.querySelectorAll('.ans').forEach(function (b) {
      b.classList.toggle('on', b.dataset.a === mine);
      b.setAttribute('aria-pressed', String(b.dataset.a === mine));
    });
  }

  function renderDone() {
    var me = data.me, inv = data.invite;
    $('done').hidden = !me;
    if (!me) return;
    var t = { going: 'See you ' + weekday(inv.starts_at), maybe: 'Got it, maybe', cant: 'Thanks for answering' }[me.answer];
    var b = {
      going: (inv.host_name || 'The host') + ' knows you’re coming' + (me.plus_ones ? ' with a plus-one' : '') + '.',
      maybe: 'Change it to Going or Can’t go when you know.',
      cant: (inv.host_name || 'The host') + ' will miss you.',
    }[me.answer];
    $('done-title').textContent = t;
    $('done-body').textContent = b;
    $('addr-box').hidden = !inv.address;
    if (inv.address) {
      $('addr').textContent = inv.address;
      $('directions').href = 'https://maps.apple.com/?q=' + encodeURIComponent(inv.address);
    }
  }

  function renderUpdates() {
    var list = $('update-list');
    list.textContent = '';
    $('updates').hidden = !data.messages.length;
    data.messages.forEach(function (m) {
      var d = el('div', 'update');
      d.appendChild(el('span', '', m.body));
      d.appendChild(el('span', 'small', new Date(m.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })));
      list.appendChild(d);
    });
  }

  // ------------------------------------------------------------ drinks (21+ only, never blocks answering)
  function renderDrinks() {
    var has = data.drinks.length > 0;
    $('drinks-sec').hidden = !has;
    if (!has) return;
    var age = store.get('dp_age21');
    $('age').hidden = age === '1' || age === '0';
    $('under').hidden = age !== '0';
    $('drinks').hidden = age !== '1';
    $('drinks-hint').hidden = age !== '1';
    if (age !== '1') return;
    var box = $('drinks');
    box.textContent = '';
    data.drinks.forEach(function (d) {
      var row = el('div', 'item');
      var name = el('div', 'name', d.name);
      var sub = [d.qty > 1 ? d.qty + (d.unit ? ' ' + d.unit : '') : '', d.category || ''].filter(Boolean).join(' · ');
      if (sub) name.appendChild(el('small', '', sub));
      row.appendChild(name);
      if (d.covered) row.appendChild(el('span', 'tag', 'Covered'));
      var v = el('button', 'vote', (d.voted ? '♥ ' : '♡ ') + d.votes);
      v.type = 'button';
      v.setAttribute('aria-pressed', String(d.voted));
      v.setAttribute('aria-label', (d.voted ? 'Take back your vote for ' : 'Vote for ') + d.name + '. ' + d.votes + (d.votes === 1 ? ' vote.' : ' votes.'));
      v.onclick = function () {
        v.disabled = true;
        act('vote_drink', { item_id: d.id, on: !d.voted }).then(load).catch(showError).then(function () { v.disabled = false; });
      };
      row.appendChild(v);
      box.appendChild(row);
    });
  }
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
      var total = p.counts.reduce(function (n, x) { return n + x; }, 0);
      p.options.forEach(function (o, i) {
        var b = el('button', 'opt');
        b.type = 'button';
        var on = p.mine === i;
        b.setAttribute('aria-pressed', String(on));
        var fill = el('span', 'fill');
        fill.style.width = (total ? Math.round((p.counts[i] / total) * 100) : 0) + '%';
        b.appendChild(fill);
        b.appendChild(el('span', '', (on ? '✓ ' : '') + o));
        b.appendChild(el('span', 'small', String(p.counts[i])));
        b.onclick = function () { act('vote_poll', { poll_id: p.id, option: on ? null : i }).then(load).catch(showError); };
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
    $('music-title').textContent = p.title;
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
      : !al.can_add ? 'Answer Going to see and add photos.' : al.photos.length ? '' : 'No photos yet. Add the first one.';
    $('album-note').textContent = note;
    $('album-note').hidden = !note;
    $('album-add').hidden = !al.can_add;
    var grid = $('album');
    grid.textContent = '';
    al.photos.forEach(function (p) {
      var i = el('img');
      i.src = p.url; i.loading = 'lazy'; i.alt = 'Photo from ' + (p.by || 'a guest');
      grid.appendChild(i);
    });
  }
  function toJpeg(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var im = new Image();
      im.onload = function () {
        var max = 1600, s = Math.min(1, max / Math.max(im.width, im.height));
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
    var end = inv.ends_at || new Date(Date.parse(inv.starts_at) + 3 * 3600000).toISOString();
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
  function setAnswer(a) {
    choice.answer = a;
    document.querySelectorAll('#seg button').forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.a === a)); });
    $('more').hidden = a === 'cant';
    var plus = data && data.invite.plus_ones > 0 && a !== 'cant';
    $('plus-row').hidden = !plus;
    if (!plus) choice.plus = 0;
    $('plus').textContent = String(choice.plus);
    $('plus-minus').disabled = choice.plus <= 0;
    $('plus-plus').disabled = !data || choice.plus >= data.invite.plus_ones;
  }
  function setBring(b) {
    choice.bring = b;
    document.querySelectorAll('#bring button').forEach(function (x) { x.setAttribute('aria-checked', String(x.dataset.b === b)); });
  }
  function openSheet(a) {
    var me = data.me;
    lastFocus = document.activeElement;
    $('name').value = (me && me.name) || store.get('dp_name') || '';
    $('suggest').value = (me && me.suggestion) || '';
    choice.plus = (me && me.plus_ones) || 0;
    setBring((me && me.bringing) || 'none');
    setAnswer(a);
    $('err').textContent = '';
    $('sheet-title').textContent = me ? 'Change your answer' : 'Your answer';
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
  $('plus-minus').onclick = function () { choice.plus = Math.max(0, choice.plus - 1); setAnswer(choice.answer); };
  $('plus-plus').onclick = function () { choice.plus = Math.min(data.invite.plus_ones, choice.plus + 1); setAnswer(choice.answer); };
  $('change').onclick = function () { openSheet(data.me.answer); };
  $('cancel').onclick = closeSheet;
  $('sheet').onclick = function (e) { if (e.target === $('sheet')) closeSheet(); };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('sheet').hidden) closeSheet(); });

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
      bringing: cant ? 'none' : choice.bring,
      suggestion: cant ? '' : $('suggest').value.trim(),
      note: $('note').value.trim(),
    }).then(function (r) {
      if (r.edit_token) store.set(editKey, r.edit_token);
      store.set('dp_name', name);
      closeSheet();
      return load().then(function () { $('done').focus(); $('done').scrollIntoView({ block: 'center' }); });
    }).catch(function (err) {
      $('err').textContent = err.message;
    }).then(function () {
      btn.disabled = false;
      btn.textContent = 'Send my answer';
    });
  };

  function showError(err) {
    var t = el('div', 'card');
    t.setAttribute('role', 'alert');
    t.textContent = err.message;
    t.style.cssText = 'position:fixed;left:16px;right:16px;bottom:calc(84px + env(safe-area-inset-bottom));z-index:25;max-width:520px;margin:0 auto';
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 4000);
  }

  // ------------------------------------------------------------ start
  if (!/^[0-9a-f]{32}$/.test(token)) {
    message('This link is not complete', 'Ask the host to send the invite link again.');
  } else if (!cfg.url || !cfg.anonKey) {
    message('Something went wrong', 'Try again in a little while.');
  } else {
    load().catch(function (err) {
      if (err.status === 404) message('This invite is closed', 'The link is off or wrong. Ask the host for a new one.');
      else message('Could not open the invite', err.message || 'Check your connection and try again.');
    });
  }
})();
