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
    if (!s) return null;
    var detail = s['webapp.user-detail'];
    var user = detail && detail.userInfo && detail.userInfo.user;
    if (!user) {
      var ctx = s['webapp.app-context'];
      user = ctx && ctx.user;
    }
    if (!user || !user.secUid) return null;
    return {
      uniqueId: user.uniqueId || '',
      secUid: user.secUid,
      avatar: user.avatarThumb || user.avatarMedium || user.avatarLarger || ''
    };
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
    var me = profile();
    if (me) return me;
    var link = profileLink();
    if (!link) {
      send('error', { stage: 'profile', message: 'Profil-Link nicht gefunden', detail: location.href });
      return null;
    }
    var href = link.getAttribute('href') || '';
    if (!/^\/@[^\/?#]+/.test(href)) {
      send('error', { stage: 'profile', message: 'Nicht eingeloggt?', detail: href });
      return null;
    }
    link.click();
    for (var i = 0; i < 20; i++) {
      await sleep(500);
      me = profile();
      if (me) return me;
    }
    send('error', { stage: 'profile', message: 'Profilseite hat nicht geladen', detail: location.href });
    return null;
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
      await sleep(1200);
      send('tab', { ok: true });
      return true;
    } catch (e) {
      send('tab', { ok: false, detail: String(e) });
      return false;
    }
  }

  function baseListParams(secUid, cursor) {
    var reg = (document.cookie.match(/store-country-code=([A-Za-z]{2})/) || [])[1] || 'US';
    return new URLSearchParams({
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
    });
  }

  function statusOf(json) {
    if (!json) return null;
    if (typeof json.status_code === 'number') return json.status_code;
    if (typeof json.statusCode === 'number') return json.statusCode;
    return null;
  }

  async function list(secUid, cursor) {
    var url = location.origin + '/api/user/collect/item_list/?' + baseListParams(secUid, cursor).toString();
    var res = await fetch(url, { credentials: 'same-origin', headers: { accept: '*/*' } });
    var text = await res.text();
    var json = null;
    try { json = JSON.parse(text); } catch (e) {}
    if (!json) {
      send('error', { stage: 'list', message: 'HTTP ' + res.status, detail: text.slice(0, 300) });
      return { items: [] };
    }
    var code = statusOf(json);
    if (code && code !== 0) {
      send('error', {
        stage: 'list',
        message: 'TikTok lehnt die Liste ab (Status ' + code + ')',
        detail: (json.status_msg || json.statusMsg || '')
      });
    }
    return {
      items: (json.itemList || json.item_list || json.aweme_list || []).filter(function (it) { return it && (it.id || it.aweme_id); }),
      cursor: json.cursor,
      hasMore: json.hasMore || json.has_more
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
    var res = await fetch(location.origin + '/api/item/collect/?' + q.toString(), {
      method: 'POST',
      credentials: 'same-origin',
      headers: headers,
      body: ''
    });
    var text = await res.text();
    var json = null;
    try { json = JSON.parse(text); } catch (e) {}
    if (!json) return { ok: false, detail: 'HTTP ' + res.status + ': ' + text.slice(0, 200) };
    var code = statusOf(json);
    return code === 0
      ? { ok: true }
      : { ok: false, detail: 'Status ' + code + ' ' + (json.status_msg || json.statusMsg || '') };
  }

  async function countAll(secUid) {
    var total = 0, cursor = '0', seen = {}, pages = 0;
    while (pages < 60) {
      var page = await list(secUid, cursor);
      if (!page.items.length && pages === 0) break;
      pages++;
      total += page.items.length;
      send('count', { count: total, page: pages });
      if (!page.hasMore || !page.cursor || seen[page.cursor]) break;
      seen[page.cursor] = true;
      cursor = page.cursor;
    }
    return total;
  }

  async function prepare() {
    var me = await ensureProfile();
    if (!me) return { ok: false };
    send('account', { uniqueId: me.uniqueId, secUid: me.secUid, avatar: me.avatar });
    await openFavorites();
    var total = await countAll(me.secUid);
    send('scanDone', { count: total });
    return { ok: true, count: total };
  }

  async function scan() {
    var me = profile();
    if (!me) {
      send('error', { stage: 'scan', message: 'Profilseite nicht erkannt', detail: location.href });
      return { ok: false };
    }
    send('account', { uniqueId: me.uniqueId, secUid: me.secUid, avatar: me.avatar });
    var total = await countAll(me.secUid);
    send('scanDone', { count: total });
    return { ok: true, count: total };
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
    send('done', { sent: sent, failed: failed, after: after, stopped: stopped });
    return { ok: true, sent: sent, failed: failed, after: after };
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
