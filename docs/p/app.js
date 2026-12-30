// Party link page. Guests see the party name and how to get Drinkpicks. The drink list, votes and
// stars are only in the app (Glen, December 10: guests need the app, so sharing brings downloads).
// All text from the server is set with textContent (never innerHTML).
(function () {
  'use strict';
  var cfg = window.DRINKPICKS || {};
  var app = window.DRINKPICKS_APP || {};
  var token = (new URLSearchParams(location.search).get('t') || '').toLowerCase();
  var $ = function (id) { return document.getElementById(id); };
  var show = function (id) { ['age', 'under', 'msg', 'party'].forEach(function (s) { $(s).hidden = s !== id; }); };
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };
  function randomKey(len) {
    var a = new Uint8Array(len);
    crypto.getRandomValues(a);
    var abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    return Array.from(a, function (b) { return abc[b & 63]; }).join('');
  }
  // One random key per browser, shared with the invite page. Used only for reports.
  var key = store.get('dp_key');
  if (!key || !/^[A-Za-z0-9_-]{16,64}$/.test(key)) { key = randomKey(30); store.set('dp_key', key); }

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

  function kindName(p) {
    if (p.kind_label) return p.kind_label;
    var k = String(p.kind || '').replace(/_/g, ' ');
    return k ? k.charAt(0).toUpperCase() + k.slice(1) : 'Party';
  }

  var appLink = 'drinkpicks://p/' + encodeURIComponent(token);
  var pageLink = location.origin + location.pathname + '?t=' + encodeURIComponent(token);

  function render(p) {
    // Only the party's name and who hosts it. The drink list stays in the app.
    document.title = p.title + ' · Drinkpicks';
    $('title').textContent = p.title;
    var bits = [kindName(p)];
    if (p.party_date) bits.push(new Date(p.party_date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }));
    if (p.host_name) bits.push('Hosted by ' + p.host_name);
    $('sub').textContent = bits.join(' · ');

    var get = $('get-app');
    if (app.live && app.appStoreUrl) {
      get.href = app.appStoreUrl;
      get.textContent = 'Get Drinkpicks';
      $('get-line').textContent = 'Get Drinkpicks for iPhone. It is free.';
    } else {
      get.href = app.websiteUrl || '../';
      get.textContent = 'See Drinkpicks';
      $('get-line').textContent = 'Drinkpicks is coming soon to the App Store.';
    }
    // A fresh install can't see this link. Copy it, so the app's Paste button can open the party.
    get.onclick = function () { try { navigator.clipboard.writeText(pageLink); } catch (e) {} };
    $('open-app').href = appLink;
    show('party');
  }

  function logJoin() {
    // One anonymous count per browser per link. The id is random, made for this page only.
    if (store.get('dp_joined_' + token)) return;
    store.set('dp_joined_' + token, '1');
    rpc('log_events', { events: [{ install_id: 'web_' + key.slice(0, 30), session_id: randomKey(12), name: 'guest_joined', screen: 'web/party', os: 'web', app_version: 'web' }] }).catch(function () {});
  }

  function load() {
    rpc('get_shared_party', { token: token, viewer_key: key })
      .then(function (p) {
        if (!p) return message('This link does not work', 'The host may have stopped sharing it. Ask them for a new link.');
        render(p); logJoin();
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
