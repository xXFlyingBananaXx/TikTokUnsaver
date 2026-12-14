/* TikTok Saves-Raeumer - Prototyp.
 * Laeuft in der Seite www.tiktok.com (Konsole oder WebView der App).
 * Holt die Favoriten und nimmt sie einzeln zurueck. Die Signatur haengt
 * TikToks eigenes Skript an, weil die Aufrufe aus der Seite kommen.
 *
 * tiktokUnsaver.scan()   - Konto + Anzahl Saves
 * tiktokUnsaver.run(25)  - bis zu 25 Saves entfernen
 * tiktokUnsaver.stop()   - anhalten
 * tiktokUnsaver.debug()  - Diagnose
 */
(function () {
  if (globalThis.tiktokUnsaver) return;

  var stopped = false;
  var csrfToken = null;

  // TikTok haengt an eigene /api/-Aufrufe einen CSRF-Header (x-secsdk-csrf-token).
  // Wir merken ihn uns von den Aufrufen der Seite und schicken ihn mit.
  (function () {
    var orig = globalThis.fetch;
    if (typeof orig !== 'function') return;
    globalThis.fetch = function (input, init) {
      try {
        var src = (init && init.headers) || (input && input.headers) || null;
        if (src) {
          var t = new Headers(src).get('x-secsdk-csrf-token');
          if (t) csrfToken = t;
        }
      } catch (e) {}
      return orig.apply(this, arguments);
    };
  })();

  function log() {
    var line = Array.prototype.map.call(arguments, function (a) {
      return typeof a === 'string' ? a : JSON.stringify(a);
    }).join(' ');
    try { console.log('[unsaver] ' + line); } catch (e) {}
    try {
      if (globalThis.webkit && webkit.messageHandlers && webkit.messageHandlers.log) {
        webkit.messageHandlers.log.postMessage(line);
      }
    } catch (e) {}
  }

  function sleep(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
  }

  function region() {
    var m = document.cookie.match(/store-country-code=([A-Za-z]{2})/);
    return m ? m[1].toUpperCase() : 'US';
  }

  function params(extra) {
    var reg = region();
    var p = {
      aid: '1988',
      app_name: 'tiktok_web',
      app_language: navigator.language || 'en-US',
      browser_language: navigator.language || 'en-US',
      browser_name: 'Mozilla',
      browser_online: 'true',
      browser_platform: navigator.platform || 'MacIntel',
      channel: 'tiktok_web',
      cookie_enabled: 'true',
      device_platform: 'web_pc',
      focus_state: 'true',
      from_page: 'user',
      history_len: '3',
      is_fullscreen: 'false',
      is_page_visible: 'true',
      os: 'mac',
      priority_region: reg,
      referer: '',
      region: reg,
      screen_height: String(window.screen ? window.screen.height : 1080),
      screen_width: String(window.screen ? window.screen.width : 1920),
      tz_name: 'Europe/Berlin'
    };
    for (var k in extra || {}) p[k] = extra[k];
    return new URLSearchParams(p).toString();
  }

  function whoami() {
    try {
      var el = document.querySelector('script#__UNIVERSAL_DATA_FOR_REHYDRATION__');
      var data = JSON.parse(el.textContent);
      var user = data.__DEFAULT_SCOPE__['webapp.user-detail'].userInfo.user;
      return { secUid: user.secUid, uniqueId: user.uniqueId };
    } catch (e) {
      return null;
    }
  }

  function mustBeSelf() {
    var me = whoami();
    if (!me) {
      log('Kein eigenes Konto erkannt. Bitte im WebView dein Profil - Favoriten oeffnen und neu laden.');
    }
    return me;
  }

  async function list(secUid, cursor) {
    var url = location.origin + '/api/user/collect/item_list/?' + params({ secUid: secUid, count: '30', cursor: cursor || '0' });
    var res = await fetch(url, { credentials: 'include' });
    var text = await res.text();
    var json = null;
    try { json = JSON.parse(text); } catch (e) {}
    if (!json) {
      log('Liste: HTTP ' + res.status + ' ' + text.slice(0, 100));
      return { items: [] };
    }
    var code = json.status_code !== undefined ? json.status_code : json.statusCode;
    if (code && code !== 0) log('Liste abgelehnt: ' + code + ' ' + (json.status_msg || json.statusMsg || ''));
    return { items: json.itemList || json.item_list || json.aweme_list || [], cursor: json.cursor, hasMore: json.hasMore || json.has_more };
  }

  async function unsave(secUid, id) {
    var url = location.origin + '/api/item/collect/?' + params({ action: '0', itemId: id, secUid: secUid });
    var headers = { 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8' };
    if (csrfToken) headers['x-secsdk-csrf-token'] = csrfToken;
    var res = await fetch(url, {
      method: 'POST',
      credentials: 'include',
      headers: headers
    });
    var text = await res.text();
    var json = null;
    try { json = JSON.parse(text); } catch (e) {}
    if (!json) return { ok: false, detail: 'HTTP ' + res.status + ' ' + text.slice(0, 80) };
    var code = json.status_code !== undefined ? json.status_code : json.statusCode;
    return code === 0 ? { ok: true } : { ok: false, detail: 'status ' + code + ' ' + (json.status_msg || json.statusMsg || '') };
  }

  function itemId(item) {
    return item ? (item.id || item.aweme_id || item.awemeId || null) : null;
  }

  async function scan() {
    var me = mustBeSelf();
    if (!me) return { ok: false };
    log('Konto: @' + (me.uniqueId || '?'));
    var total = 0, cursor = '0', pages = 0;
    while (pages < 60) {
      var page = await list(me.secUid, cursor);
      pages++;
      total += page.items.length;
      if (page.items[0] && pages === 1) log('Beispiel: ' + itemId(page.items[0]));
      if (!page.hasMore || !page.cursor) break;
      cursor = page.cursor;
    }
    log('Saves gesamt: ' + total);
    return { ok: true, secUid: me.secUid, count: total };
  }

  async function run(limit) {
    stopped = false;
    var me = mustBeSelf();
    if (!me) return { ok: false, removed: 0 };
    var target = Math.min(Math.max(Number(limit) || 25, 1), 200);
    var removed = 0, failed = 0, seen = {}, rounds = 0;
    log('Start: hoechstens ' + target + ' Saves.');

    while (!stopped && removed < target) {
      if (++rounds > 400) { log('Zu viele Durchlaeufe - Stop.'); break; }
      var page = await list(me.secUid, '0');
      if (!page.items.length) { log('Liste ist leer.'); break; }
      var fresh = 0;
      for (var i = 0; i < page.items.length && !stopped && removed < target; i++) {
        var id = itemId(page.items[i]);
        if (!id || seen[id]) continue;
        seen[id] = true;
        fresh++;
        var r = await unsave(me.secUid, id);
        if (r.ok) {
          removed++;
          log('entfernt ' + removed + '/' + target + '  ' + id);
        } else {
          failed++;
          log('abgelehnt ' + id + ' - ' + r.detail);
          if (failed >= 3) { log('Drei Fehlversuche - Stop.'); stopped = true; break; }
        }
        await sleep(1400 + Math.random() * 1200);
      }
      if (!fresh) { log('Keine neuen Eintraege - fertig.'); break; }
    }
    log('Fertig: ' + removed + ' entfernt, ' + failed + ' abgelehnt.');
    return { ok: true, removed: removed, failed: failed, stopped: stopped };
  }

  function debug() {
    var info = {
      url: location.href,
      self: whoami(),
      csrf: !!csrfToken,
      rehydration: !!document.querySelector('script#__UNIVERSAL_DATA_FOR_REHYDRATION__'),
      cookies: document.cookie.split(';').map(function (c) { return c.split('=')[0].trim(); })
    };
    log('debug ' + JSON.stringify(info));
    return info;
  }

  globalThis.tiktokUnsaver = {
    scan: scan,
    run: run,
    stop: function () { stopped = true; log('Stop angefordert.'); },
    debug: debug
  };
  log('bereit');
})();
