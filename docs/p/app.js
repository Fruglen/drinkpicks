// Party link page. Guests see the drink list, vote and rate without the app.
// All text from the server is set with textContent (never innerHTML).
(function () {
  'use strict';
  var cfg = window.DRINKPICKS || {};
  var token = new URLSearchParams(location.search).get('t') || '';
  var $ = function (id) { return document.getElementById(id); };
  var show = function (id) { ['age', 'under', 'msg', 'party'].forEach(function (s) { $(s).hidden = s !== id; }); };
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };
  function randomKey(len) {
    var a = new Uint8Array(len);
    crypto.getRandomValues(a);
    return Array.from(a, function (b) { return ('0' + (b & 63).toString(36)).slice(-1); }).join('') + Array.from(a.slice(0, 8), function (b) { return b.toString(16); }).join('');
  }
  var key = store.get('dp_key');
  if (!key || !/^[A-Za-z0-9_-]{16,64}$/.test(key)) { key = randomKey(24).slice(0, 40); store.set('dp_key', key); }

  function rpc(name, body) {
    return fetch(cfg.url + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey, Authorization: 'Bearer ' + cfg.anonKey },
      body: JSON.stringify(body),
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.status === 204 ? null : r.json();
    });
  }
  function message(title, body) { $('msg-title').textContent = title; $('msg-body').textContent = body; show('msg'); }

  var data = null;
  function kindName(p) {
    if (p.kind_label) return p.kind_label;
    var k = String(p.kind || '').replace(/_/g, ' ');
    return k ? k.charAt(0).toUpperCase() + k.slice(1) : 'Party';
  }
  function isPast(p) {
    if (!p.party_date) return false;
    return new Date(p.party_date).getTime() < Date.now() - 3 * 3600 * 1000;
  }
  function render() {
    var p = data;
    document.title = p.title + ' · Drinkpicks';
    $('title').textContent = p.title;
    var bits = [kindName(p)];
    if (p.party_date) bits.push(new Date(p.party_date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }));
    if (p.guest_count) bits.push(p.guest_count + ' guests');
    if (p.host_name) bits.push('Hosted by ' + p.host_name);
    $('sub').textContent = bits.join(' · ');
    var past = isPast(p);
    $('hint').textContent = past ? 'Tap the stars to rate what you drank.' : 'Vote for the drinks you want. The host sees the votes.';
    var box = $('items');
    box.textContent = '';
    if (!p.items.length) { var e = document.createElement('p'); e.className = 'muted'; e.textContent = 'No drinks on the list yet.'; box.appendChild(e); }
    p.items.forEach(function (it) {
      var row = document.createElement('div'); row.className = 'item';
      var name = document.createElement('div'); name.className = 'name';
      var n = document.createElement('div'); n.textContent = it.name;
      var s = document.createElement('div'); s.className = 'small';
      s.textContent = (it.qty ? it.qty + ' ' + (it.unit || (it.qty === 1 ? 'bottle' : 'bottles')) : '') + (it.covered ? ' · Covered' : '') + (it.stars ? ' · ' + it.stars + '★' : '');
      name.appendChild(n); name.appendChild(s); row.appendChild(name);
      if (past) {
        var stars = document.createElement('div'); stars.className = 'stars';
        stars.setAttribute('role', 'group'); stars.setAttribute('aria-label', 'Rate ' + it.name);
        for (var i = 1; i <= 5; i++) (function (v) {
          var b = document.createElement('button'); b.type = 'button'; b.textContent = '★';
          b.setAttribute('aria-label', v + ' star' + (v > 1 ? 's' : '') + ' for ' + it.name);
          if (it.my_stars && v <= it.my_stars) b.className = 'on';
          b.onclick = function () { rpc('rate_shared_item', { token: token, item: it.id, rater_key: key, stars: v }).then(function (avg) { it.my_stars = v; it.stars = avg; render(); }).catch(failed); };
          stars.appendChild(b);
        })(i);
        row.appendChild(stars);
      } else {
        var b = document.createElement('button'); b.type = 'button';
        b.className = 'btn vote' + (it.my_vote ? ' on' : ' ghost');
        b.textContent = (it.my_vote ? 'Voted ' : 'Vote ') + (it.votes || 0);
        b.setAttribute('aria-pressed', it.my_vote ? 'true' : 'false');
        b.setAttribute('aria-label', (it.my_vote ? 'Remove vote for ' : 'Vote for ') + it.name + ', ' + (it.votes || 0) + ' votes');
        b.onclick = function () {
          b.disabled = true;
          rpc('vote_shared_item', { token: token, item: it.id, voter_key: key, up: !it.my_vote }).then(function (count) { it.my_vote = !it.my_vote; it.votes = count; render(); }).catch(failed);
        };
        row.appendChild(b);
      }
      box.appendChild(row);
    });
    show('party');
  }
  function failed() { alert('That did not work. Check your connection and try again.'); load(); }

  function logJoin() {
    // One anonymous count per browser per link. The id is random, made for this page only.
    if (store.get('dp_joined_' + token)) return;
    store.set('dp_joined_' + token, '1');
    rpc('log_events', { events: [{ install_id: 'web_' + key.slice(0, 30), session_id: randomKey(12).slice(0, 16), name: 'guest_joined', screen: 'web/party', os: 'web', app_version: 'web' }] }).catch(function () {});
  }

  function load() {
    rpc('get_shared_party', { token: token, viewer_key: key })
      .then(function (p) {
        if (!p) return message('This link does not work', 'The host may have stopped sharing it. Ask them for a new link.');
        data = p; render(); logJoin();
      })
      .catch(function () { message('Could not load the party', 'Check your connection and reload the page.'); });
  }

  // Report
  $('report-open').onclick = function () { $('report').hidden = !$('report').hidden; };
  $('reason').onchange = function () { $('report-send').disabled = !$('reason').value; };
  $('report-send').onclick = function () {
    $('report-send').disabled = true;
    rpc('report_shared_party', { token: token, reporter_key: key, reason: $('reason').value, note: $('note').value.slice(0, 500) || null })
      .then(function () { $('report').hidden = true; alert('Thanks. We will look at it within 24 hours.'); })
      .catch(function () { $('report-send').disabled = false; alert('Could not send. Try again.'); });
  };

  // Start
  if (!/^[a-f0-9]{24}$/.test(token) || !cfg.url) { message('This link does not work', 'Check that you opened the whole link.'); return; }
  if (store.get('dp_21') === 'yes') { load(); return; }
  show('age');
  $('age-yes').onclick = function () { store.set('dp_21', 'yes'); load(); };
  $('age-no').onclick = function () { show('under'); };
})();
