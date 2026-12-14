/* TikTok Saves-Raeumer - Seite.
 *
 * Laeuft in www.tiktok.com (WebView der App), als angemeldeter Nutzer.
 * Die Aufrufe gehen aus der Seite heraus, deshalb haengt TikToks eigenes
 * Skript Signatur und CSRF selbst an.
 *
 * Die App ruft:
 *   prepare()    - Profil oeffnen, Favoriten-Tab waehlen, zaehlen
 *   scan()       - nur zaehlen
 *   run(limit)   - bis zu limit Saves zuruecknehmen
 *   stop()       - nach dem aktuellen Eintrag aufhoeren
 *   debug()      - Diagnose
 *
 * Meldungen an die App: JSON ueber den Handler "event".
 */
(function () {
  if (globalThis.tiktokUnsaver) return;

  var stopped = false;

  function send(type, data) {
    var payload = { type: type };
    if (data) for (var k in data) payload[k] = data[k];
    try {
      console.log('[unsaver] ' + type + ' ' + JSON.stringify(data || {}));
    } catch (e) {}
    try {
      if (globalThis.webkit && webkit.messageHandlers && webkit.messageHandlers.event) {
        webkit.messageHandlers.event.postMessage(JSON.stringify(payload));
      }
    } catch (e) {}
  }

  function sleep(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
  }

  function rehydration() {
    try {
      var el = document.querySelector('script#__UNIVERSAL_DATA_FOR_REHYDRATION__');
      return el ? JSON.parse(el.textContent) : null;
    } catch (e) {
      return null;
    }
  }

  function scope() {
    var data = rehydration();
    return (data && data.__DEFAULT_SCOPE__) || null;
  }

  function appContext() {
    var s = scope();
    return (s && s['webapp.app-context']) || null;
  }

  function profile() {
    var s = scope();
    var detail = s && s['webapp.user-detail'];
    var user = detail && detail.userInfo && detail.userInfo.user;
    if (!user || !user.secUid) return null;
    return {
      uniqueId: user.uniqueId || '',
      secUid: user.secUid,
      avatar: user.avatarThumb || user.avatarMedium || user.avatarLarger || ''
    };
  }

  function onProfile() {
    return /^\/@[^\/?#]+/.test(location.pathname || '');
  }

  function contextUser() {
    var ctx = appContext();
    return (ctx && ctx.user) || null;
  }

  function csrfToken() {
    var ctx = appContext();
    if (ctx && ctx.csrfToken) return ctx.csrfToken;
    var m = document.cookie.match(/(?:^|;\s*)tt_csrf_token=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : '';
  }

  function firstMatch(selectors, root) {
    var base = root || document;
    for (var i = 0; i < selectors.length; i++) {
      try {
        var el = base.querySelector(selectors[i]);
        if (el) return el;
      } catch (e) {}
    }
    return null;
  }

  function profileLink() {
    var el = firstMatch([
      'a[data-e2e="nav-profile"]',
      '[data-e2e="nav-profile"] a',
      'a[data-e2e="profile-icon"]',
      '[data-e2e="profile-icon"] a'
    ]);
    if (el) return el;
    var links = Array.prototype.slice.call(document.querySelectorAll('a[href^="/@"]'));
    for (var i = 0; i < links.length; i++) {
      var href = links[i].getAttribute('href') || '';
      if (/^\/@[^\/?#]+/.test(href)) return links[i];
    }
    return null;
  }

  function favoritesTab() {
    var el = firstMatch([
      '[data-e2e="favorites-tab"]',
      '[data-e2e="collect-tab"]',
      '[data-e2e="user-favorites-tab"]',
      '[data-e2e="user-tab-favorites"]'
    ]);
    if (el) return el;
    var tabs = Array.prototype.slice.call(document.querySelectorAll('[role="tab"]'));
    for (var i = 0; i < tabs.length; i++) {
      var label = (tabs[i].getAttribute('aria-label') || tabs[i].textContent || '').toLowerCase();
      if (/favou?rite|collect|gespeichert/.test(label)) return tabs[i];
    }
    return null;
  }

  async function ensureProfile() {
    var waited = 0;
    while (waited < 20000) {
      var me = profile();
      if (me) return me;
      var link = profileLink();
      var href = link ? (link.getAttribute('href') || '') : '';
      if (link && /^\/@[^\/?#]+/.test(href)) {
        link.click();
        for (var i = 0; i < 12 && waited < 20000; i++) {
          await sleep(500);
          waited += 500;
          me = profile();
          if (me) return me;
        }
        break;
      }
      await sleep(500);
      waited += 500;
    }
    var late = profile();
    if (late) return late;
    send('error', {
      stage: 'profile',
      message: 'Profil nicht gefunden',
      detail: 'Seite: ' + location.href
    });
    return null;
  }

  async function waitForGrid(ms) {
    var waited = 0;
    while (waited < ms) {
      var nodes = document.querySelectorAll(
        '[data-e2e="favorites-item"], [data-e2e="user-favorites-item-list"] a[href*="/video/"]'
      );
      if (nodes && nodes.length) return true;
      await sleep(400);
      waited += 400;
    }
    return false;
  }

  async function openFavorites() {
    var tab = favoritesTab();
    if (!tab) {
      send('tab', { ok: false, detail: location.href });
      return false;
    }
    try {
      if (tab.getAttribute('aria-selected') !== 'true') tab.click();
      for (var i = 0; i < 20; i++) {
        await sleep(300);
        if (tab.getAttribute('aria-selected') === 'true') break;
      }
      var grid = await waitForGrid(6000);
      await sleep(700);
      send('tab', { ok: true, grid: grid });
      return true;
    } catch (e) {
      send('tab', { ok: false, detail: String(e) });
      return false;
    }
  }

  function baseListParams(secUid, cursor) {
    var reg = (document.cookie.match(/store-country-code=([A-Za-z]{2})/) || [])[1] || 'US';
    var fp = (document.cookie.match(/(?:^|;\s*)s_v_web_id=([^;]+)/) || [])[1] || '';
    var p = {
      aid: '1988',
      app_language: navigator.language || 'en-US',
      app_name: 'tiktok_web',
      browser_language: navigator.language || 'en-US',
      browser_name: 'Mozilla',
      browser_online: 'true',
      browser_platform: navigator.platform || 'MacIntel',
      channel: 'tiktok_web',
      cookie_enabled: 'true',
      count: '30',
      coverFormat: '2',
      cursor: cursor || '0',
      device_platform: 'web_pc',
      focus_state: 'true',
      from_page: 'user',
      history_len: '3',
      is_fullscreen: 'false',
      is_page_visible: 'true',
      needPinnedItemIds: 'false',
      os: 'mac',
      post_item_list_request_type: '0',
      priority_region: reg.toUpperCase(),
      referer: '',
      region: reg.toUpperCase(),
      screen_height: String(window.screen ? window.screen.height : 1080),
      screen_width: String(window.screen ? window.screen.width : 1920),
      secUid: secUid,
      tz_name: 'Europe/Berlin'
    };
    if (fp) p.verifyFp = decodeURIComponent(fp);
    return new URLSearchParams(p);
  }

  function statusOf(json) {
    if (!json) return null;
    if (typeof json.status_code === 'number') return json.status_code;
    if (typeof json.statusCode === 'number') return json.statusCode;
    return null;
  }

  // TikTok antwortet bei zu schnellen Anfragen mit HTTP 200 und leerem Body.
  // Das ist keine leere Liste, sondern eine Drosselung: warten und nochmal.
  async function httpJson(url, init, tries) {
    var attempt = 0;
    var last = { failed: true, status: 0, detail: 'unbekannt' };
    while (attempt < (tries || 4)) {
      attempt++;
      var res = null;
      try {
        res = await fetch(url, init);
      } catch (e) {
        last = { failed: true, status: 0, detail: 'Netzwerk: ' + String(e) };
        await sleep(1500 * attempt);
        continue;
      }
      var text = await res.text();
      if (res.status === 429 || res.status === 401 || res.status === 403) {
        last = { failed: true, status: res.status, detail: 'HTTP ' + res.status };
        if (res.status === 429) { await sleep(4000 * attempt); continue; }
        return last;
      }
      var json = null;
      try { json = JSON.parse(text); } catch (e) {}
      if (!json) {
        last = {
          failed: true,
          status: res.status,
          detail: text.length ? ('HTTP ' + res.status + ': ' + text.slice(0, 120)) : ('leere Antwort (HTTP ' + res.status + ')')
        };
        await sleep(2500 * attempt);
        continue;
      }
      return { failed: false, status: res.status, json: json };
    }
    return last;
  }

  async function list(secUid, cursor) {
    var url = location.origin + '/api/user/collect/item_list/?' + baseListParams(secUid, cursor).toString();
    var r = await httpJson(url, { credentials: 'same-origin', headers: { accept: '*/*' } });
    if (r.failed) {
      send('warn', { stage: 'list', detail: r.detail });
      return { items: [], failed: true };
    }
    var code = statusOf(r.json);
    if (code && code !== 0) {
      send('warn', {
        stage: 'list',
        detail: 'Status ' + code + ' ' + (r.json.status_msg || r.json.statusMsg || '')
      });
      return { items: [], failed: true };
    }
    return {
      items: (r.json.itemList || r.json.item_list || r.json.aweme_list || []).filter(function (it) {
        return it && (it.id || it.aweme_id);
      }),
      cursor: r.json.cursor,
      hasMore: r.json.hasMore || r.json.has_more
    };
  }

  function itemId(item) {
    return item ? String(item.id || item.aweme_id || item.awemeId || '') : '';
  }

  async function unsave(secUid, id) {
    var q = new URLSearchParams({
      aid: '1988',
      action: '2',
      itemId: id,
      secUid: secUid
    });
    var headers = { accept: '*/*', 'content-type': 'application/x-www-form-urlencoded' };
    var token = csrfToken();
    if (token) headers['tt-csrf-token'] = token;
    var r = await httpJson(location.origin + '/api/item/collect/?' + q.toString(), {
      method: 'POST',
      credentials: 'same-origin',
      headers: headers,
      body: ''
    }, 2);
    if (r.failed) return { ok: false, detail: r.detail };
    var code = statusOf(r.json);
    return code === 0
      ? { ok: true }
      : { ok: false, detail: 'Status ' + code + ' ' + (r.json.status_msg || r.json.statusMsg || '') };
  }

  async function countAll(secUid) {
    var seen = {}, total = 0, cursor = '0', pages = 0, complete = true;

    while (pages < 200) {
      var page = await list(secUid, cursor);
      if (page.failed) {
        complete = false;
        break;
      }
      if (!page.items.length) break;
      pages++;
      var added = 0;
      for (var i = 0; i < page.items.length; i++) {
        var id = itemId(page.items[i]);
        if (id && !seen[id]) { seen[id] = true; added++; }
      }
      total += added;
      send('count', { count: total, page: pages });
      if (!page.hasMore) break;
      if (!page.cursor || page.cursor === cursor) { complete = false; break; }
      cursor = page.cursor;
      await sleep(400 + Math.random() * 500);
    }
    if (pages >= 200) complete = false;
    return { count: total, complete: complete };
  }

  async function prepare() {
    var me = await ensureProfile();
    if (!me) return { ok: false };
    send('account', { uniqueId: me.uniqueId, secUid: me.secUid, avatar: me.avatar });
    await openFavorites();
    var counted = await countAll(me.secUid);
    send('scanDone', { count: counted.count, complete: counted.complete });
    return { ok: true, count: counted.count, complete: counted.complete };
  }

  async function scan() {
    var me = profile();
    if (!me) {
      send('error', { stage: 'scan', message: 'Profilseite nicht erkannt', detail: location.href });
      return { ok: false };
    }
    send('account', { uniqueId: me.uniqueId, secUid: me.secUid, avatar: me.avatar });
    var counted = await countAll(me.secUid);
    send('scanDone', { count: counted.count, complete: counted.complete });
    return { ok: true, count: counted.count, complete: counted.complete };
  }

  async function run(limit) {
    stopped = false;
    var me = profile();
    if (!me) {
      send('error', { stage: 'run', message: 'Profilseite nicht erkannt', detail: location.href });
      return { ok: false };
    }
    var target = Math.min(Math.max(Number(limit) || 25, 1), 5000);
    var sent = 0, failed = 0, seen = {}, rounds = 0;
    send('running', { target: target });

    while (!stopped && sent < target) {
      if (++rounds > 2000) { send('error', { stage: 'run', message: 'Zu viele Durchlaeufe' }); break; }
      var page = await list(me.secUid, '0');
      if (!page.items.length) break;
      var fresh = 0;
      for (var i = 0; i < page.items.length && !stopped && sent < target; i++) {
        var id = itemId(page.items[i]);
        if (!id || seen[id]) continue;
        seen[id] = true;
        fresh++;
        var r = await unsave(me.secUid, id);
        if (r.ok) {
          sent++;
          send('progress', { removed: sent, target: target, failed: failed });
        } else {
          failed++;
          send('rejected', { removed: sent, target: target, failed: failed, detail: r.detail });
          if (failed >= 3) {
            send('error', {
              stage: 'unsave',
              message: 'TikTok lehnt das Entfernen ab',
              detail: r.detail
            });
            stopped = true;
            break;
          }
        }
        await sleep(1500 + Math.random() * 1500);
      }
      if (!fresh) break;
    }

    // TikTok meldet manchmal Erfolg, ohne dass der Save wirklich weg ist.
    // Nachzaehlen ist die einzige ehrliche Antwort.
    var after = await countAll(me.secUid);
    send('done', { sent: sent, failed: failed, after: after.count, complete: after.complete, stopped: stopped });
    return { ok: true, sent: sent, failed: failed, after: after.count };
  }

  function debug() {
    var me = profile();
    var info = {
      url: location.href,
      title: document.title,
      profile: me,
      profileLink: profileLink() ? (profileLink().getAttribute('href') || '') : null,
      favoritesTab: !!favoritesTab(),
      csrf: !!csrfToken(),
      region: (appContext() || {}).region || '',
      rehydration: !!scope(),
      cookies: document.cookie.split(';').map(function (c) { return c.split('=')[0].trim(); })
    };
    send('debug', info);
    return info;
  }

  globalThis.tiktokUnsaver = {
    prepare: prepare,
    scan: scan,
    run: run,
    stop: function () { stopped = true; send('stopping', {}); },
    debug: debug
  };
  send('ready', { url: location.href });
})();
