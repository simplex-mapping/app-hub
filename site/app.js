/* Simplex App Hub: folders of links read from data/apps.json, page transitions, optional sign-in */
(() => {
  'use strict';

  const CFG = Object.assign(
    { googleClientId: '', allowedDomain: 'simplex3d.com', sessionDays: 7, requireSignIn: true },
    window.APP_HUB_CONFIG || {}
  );
  const SESSION_KEY = 'simplex-app-hub.session';
  const ICONS_DIR = 'simplex-brand/elements/mischka/';
  const HEBREW = /[֐-׿]/;
  const params = new URLSearchParams(location.search);
  const isLocal = ['localhost', '127.0.0.1', ''].includes(location.hostname);
  const reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  const motionOK = () => !reduceMQ.matches;

  const $ = (sel) => document.querySelector(sel);
  let DATA = null;
  let APPS = [];      // [{ app, path: [folder, ...] }]
  let FOLDERS = [];   // [{ folder, chain: [folder, ...] }]
  let session = null;
  let shownChain = null;

  /* ---------- storage (may be unavailable) ---------- */
  const store = {
    get() { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch { return null; } },
    set(v) { try { localStorage.setItem(SESSION_KEY, JSON.stringify(v)); } catch { /* ignore */ } },
    clear() { try { localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ } },
  };

  /* ---------- small DOM helper ---------- */
  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of children.flat()) {
      if (c === null || c === undefined || c === false) continue;
      el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return el;
  }
  const svg = (markup) => {
    const t = document.createElement('template');
    t.innerHTML = markup.trim();
    return t.content.firstChild;
  };
  const enClass = (text) => (HEBREW.test(text || '') ? '' : 'is-en');

  /* ---------- sign-in (used when requireSignIn is true) ---------- */
  function emailAllowed(email) {
    return typeof email === 'string' && email.toLowerCase().endsWith('@' + CFG.allowedDomain.toLowerCase());
  }

  function decodeJwt(token) {
    const part = token.split('.')[1];
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function showGate(message) {
    $('#hub').hidden = true;
    $('#gate').hidden = false;
    document.title = 'כניסה · Simplex App Hub';
    if (message) showGateError(message);
  }

  function showGateError(message) {
    const el = $('#gate-error');
    el.textContent = message;
    el.hidden = false;
  }

  function onCredential(response) {
    let p;
    try { p = decodeJwt(response.credential); } catch { return showGateError('הכניסה נכשלה. נסו שוב.'); }
    const now = Date.now() / 1000;
    const issuerOk = p.iss === 'https://accounts.google.com' || p.iss === 'accounts.google.com';
    if (!issuerOk || p.aud !== CFG.googleClientId || !p.exp || p.exp < now - 60) {
      return showGateError('הכניסה נכשלה. נסו שוב.');
    }
    if (p.hd !== CFG.allowedDomain || !emailAllowed(p.email) || p.email_verified === false) {
      if (window.google?.accounts?.id) google.accounts.id.disableAutoSelect();
      return showGateError(`החשבון ${p.email} אינו חשבון של ${CFG.allowedDomain}. היכנסו עם חשבון העבודה שלכם.`);
    }
    session = { email: p.email, givenName: p.given_name || '', expires: Date.now() + CFG.sessionDays * 864e5 };
    store.set(session);
    enterHub();
  }

  function loadGoogle() {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => {
      google.accounts.id.initialize({
        client_id: CFG.googleClientId,
        callback: onCredential,
        hd: CFG.allowedDomain,
        auto_select: true,
        cancel_on_tap_outside: false,
        use_fedcm_for_prompt: true,
      });
      google.accounts.id.renderButton($('#gate-button'), {
        theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with', locale: 'he', width: 280,
      });
      google.accounts.id.prompt();
    };
    s.onerror = () => showGateError('לא ניתן לטעון את הכניסה של Google. בדקו את החיבור לאינטרנט ורעננו את הדף.');
    document.head.append(s);
  }

  function signOut() {
    store.clear();
    session = null;
    if (window.google?.accounts?.id) google.accounts.id.disableAutoSelect();
    location.hash = '';
    location.reload();
  }

  /* ---------- data ---------- */
  async function loadData() {
    const res = await fetch('data/apps.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    DATA = await res.json();
    APPS = [];
    FOLDERS = [];
    (DATA.general || []).forEach((app) => APPS.push({ app, path: [] }));
    const walk = (folders, chain) => folders.forEach((f) => {
      const c = chain.concat(f);
      FOLDERS.push({ folder: f, chain: c });
      (f.apps || []).forEach((app) => APPS.push({ app, path: c }));
      walk(f.folders || [], c);
    });
    walk(DATA.folders || [], []);
  }

  const countApps = (f) => (f.apps || []).length + (f.folders || []).reduce((n, s) => n + countApps(s), 0);
  const appsLabel = (n) => (n === 0 ? 'עדיין אין אפליקציות' : n === 1 ? 'אפליקציה אחת' : `${n} אפליקציות`);
  const pathKey = (chain) => chain.map((f) => f.id).join('/');
  const folderHref = (chain) => '#/' + chain.map((f) => encodeURIComponent(f.id)).join('/');

  function resolve() {
    const ids = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
    const chain = [];
    let list = DATA.folders || [];
    for (const id of ids) {
      const f = list.find((x) => x.id === id);
      if (!f) break;
      chain.push(f);
      list = f.folders || [];
    }
    return chain;
  }

  /* ---------- icons ---------- */
  const EXT_ICON = '<svg class="app__ext" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>';
  const CHEVRON = '<svg class="folder__arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>';
  const CRUMB_SEP = '<svg class="crumbs__sep" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>';

  function hostOf(url) {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
  }

  function monogram(app) {
    if (app.short) return app.short;
    let name = (app.name || '?').trim();
    const rest = name.replace(/^simplex\s+/i, '');
    if (rest) name = rest;
    const ch = Array.from(name)[0] || '?';
    return HEBREW.test(ch) ? ch : ch.toUpperCase();
  }

  /* App icon, from the "icon" field, else the platform's logo, else the first letter:
     "simplex"        -> Simplex logo (our own sites)
     "icon-..."       -> Simplex brand icon from simplex-brand/elements/mischka (our own tools)
     "example.com"    -> that site's logo
     "https://..."    -> any image */
  const PLATFORM_SITES = {
    monday: 'monday.com',
    odoo: 'odoo.com',
    mailchimp: 'mailchimp.com',
    posthog: 'posthog.com',
    priority: 'priority-software.com',
    wordpress: 'wordpress.org',
    woocommerce: 'woocommerce.com',
    base44: 'base44.com',
    slack: 'slack.com',
  };
  const siteLogo = (site) => `https://www.google.com/s2/favicons?domain=${encodeURIComponent(site)}&sz=128`;

  function iconFor(app) {
    const icon = (app.icon || '').trim();
    if (icon === 'simplex') return { kind: 'simplex', src: 'simplex-brand/logos/symbol-white.svg' };
    if (/^icon-[a-z-]+$/.test(icon)) return { kind: 'brand', src: ICONS_DIR + icon + '.png' };
    if (/^https?:\/\//.test(icon) || /\.(png|svg|jpe?g|webp|ico)$/i.test(icon)) return { kind: 'logo', src: icon };
    if (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(icon)) return { kind: 'logo', src: siteLogo(icon) };
    const site = PLATFORM_SITES[(app.platform || '').trim().toLowerCase()];
    return site ? { kind: 'logo', src: siteLogo(site) } : null;
  }

  function appTile(app) {
    const letter = monogram(app);
    const letterTile = () => h('span', { class: `app__tile app__tile--letter ${enClass(letter)}`, 'aria-hidden': 'true' }, letter);
    const icon = iconFor(app);
    if (!icon) return letterTile();
    const img = h('img', { src: icon.src, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' });
    const tile = h('span', { class: `app__tile app__tile--${icon.kind}`, 'aria-hidden': 'true' }, img);
    img.addEventListener('error', () => tile.replaceWith(letterTile()), { once: true });
    return tile;
  }

  /* Survey-target corners shown on hover */
  const reticle = () => ['tl', 'tr', 'bl', 'br'].map((c) => h('span', { class: `rt rt--${c}`, 'aria-hidden': 'true' }));

  /* ---------- cards ---------- */
  function appCard(app, path) {
    const desc = app.description || hostOf(app.url);
    const where = path ? (path.length ? path.map((f) => f.name).join(' / ') : 'כללי') : null;
    // No platform tag when the name already says it (e.g. "Odoo")
    const platform = app.platform && !app.name.toLowerCase().includes(app.platform.toLowerCase()) ? app.platform : null;
    const meta = h('span', { class: 'app__meta' },
      svg(EXT_ICON),
      platform ? h('span', { class: 'app__platform' }, platform) : null);
    const descEl = h('span', { class: `app__desc ${enClass(desc)}`, dir: 'auto' }, desc);
    const whereEl = where ? h('span', { class: 'app__path' }, where) : null;

    // "logo": the app's full logo replaces the small square and the name
    if (app.logo) {
      const logo = h('span', { class: 'app__logo' }, h('img', { src: app.logo, alt: app.name }));
      logo.querySelector('img').addEventListener('error', () => {
        logo.replaceWith(h('span', { class: `app__name ${enClass(app.name)}`, dir: 'auto' }, app.name));
      }, { once: true });
      return h('a', { class: 'app app--logo', href: app.url, target: '_blank', rel: 'noopener noreferrer', title: app.url },
        reticle(),
        h('span', { class: 'app__body' }, logo, descEl, whereEl),
        meta);
    }

    return h('a', { class: 'app', href: app.url, target: '_blank', rel: 'noopener noreferrer', title: app.url },
      reticle(),
      appTile(app),
      h('span', { class: 'app__body' },
        h('span', { class: `app__name ${enClass(app.name)}`, dir: 'auto' }, app.name),
        descEl,
        whereEl),
      meta);
  }

  function folderCard(folder, chain) {
    const subs = folder.folders || [];
    return h('a', { class: 'folder', href: folderHref(chain), 'data-path': pathKey(chain) },
      reticle(),
      svg(CHEVRON),
      folder.icon ? h('img', { class: 'folder__icon', src: ICONS_DIR + folder.icon + '.png', alt: '' }) : null,
      h('span', { class: `folder__name ${enClass(folder.name)}` }, folder.name),
      h('span', { class: 'folder__count' }, appsLabel(countApps(folder))),
      subs.length ? h('span', { class: 'folder__subs' },
        subs.map((s) => h('span', { class: `chip ${enClass(s.name)}` }, s.name))) : null);
  }

  function section(title, count, grid) {
    return h('section', { class: 'section' },
      h('h2', { class: 'section__title' }, title,
        count !== null ? h('span', { class: 'section__count' }, count) : null),
      grid);
  }

  /* ---------- header band ---------- */
  function paintBand(chain) {
    const band = $('#band');
    band.classList.toggle('band--compact', chain.length > 0);

    const nav = $('#crumbs');
    nav.replaceChildren();
    nav.hidden = !chain.length;
    if (chain.length) {
      const items = [{ name: 'ראשי', href: '#/' }].concat(chain.map((f, i) => ({ name: f.name, href: folderHref(chain.slice(0, i + 1)) })));
      items.forEach((it, i) => {
        if (i) nav.append(svg(CRUMB_SEP));
        nav.append(i === items.length - 1
          ? h('span', { class: `crumbs__current ${enClass(it.name)}`, 'aria-current': 'page' }, it.name)
          : h('a', { href: it.href, class: enClass(it.name) }, it.name));
      });
    }

    const title = $('#band-title');
    if (!chain.length) {
      document.title = 'Simplex App Hub';
      title.replaceChildren(
        h('h1', { class: 'band__headline' }, 'לאן טסים היום?'),
        h('p', { class: 'band__sub' }, 'כל האפליקציות של Simplex במקום אחד'));
    } else {
      const folder = chain[chain.length - 1];
      document.title = `${folder.name} · Simplex App Hub`;
      title.replaceChildren(h('div', { class: 'band__folder' },
        folder.icon ? h('span', { class: 'band__icon' }, h('img', { src: ICONS_DIR + folder.icon + '.png', alt: '' })) : null,
        h('div', {},
          h('h1', { class: `band__headline band__headline--folder ${enClass(folder.name)}` }, folder.name),
          h('p', { class: 'band__sub' }, appsLabel(countApps(folder))))));
    }
    window.dispatchEvent(new Event('apphub:view'));
  }

  /* ---------- content views ---------- */
  function renderHome() {
    const general = DATA.general || [];
    const folders = DATA.folders || [];
    return [
      general.length ? section('כללי', general.length,
        h('div', { class: 'grid grid--apps' }, general.map((a) => appCard(a)))) : null,
      folders.length ? section('מחלקות', folders.length,
        h('div', { class: 'grid grid--folders' }, folders.map((f) => folderCard(f, [f])))) : null,
    ];
  }

  function renderFolder(chain) {
    const folder = chain[chain.length - 1];
    const subs = folder.folders || [];
    const apps = folder.apps || [];
    const out = [];
    if (subs.length) {
      out.push(section('תיקיות', subs.length,
        h('div', { class: 'grid grid--folders' }, subs.map((s) => folderCard(s, chain.concat(s))))));
    }
    if (apps.length) {
      out.push(section('אפליקציות', apps.length,
        h('div', { class: 'grid grid--apps' }, apps.map((a) => appCard(a)))));
    }
    if (!subs.length && !apps.length) {
      out.push(h('div', { class: 'empty' },
        h('div', { class: 'cube-stage', 'aria-hidden': 'true' },
          h('div', { class: 'cube' }, [1, 2, 3, 4, 5, 6].map((n) => h('span', { class: `cube__face cube__face--${n}` })))),
        h('p', { class: 'empty__text' }, DATA.emptyMessage)));
    }
    return out;
  }

  function renderSearch(query) {
    const q = query.trim().toLowerCase();
    const hit = (...fields) => fields.some((s) => (s || '').toLowerCase().includes(q));
    const folders = FOLDERS.filter(({ folder }) => hit(folder.name, folder.id));
    const apps = APPS.filter(({ app, path }) =>
      hit(app.name, app.description, app.platform, hostOf(app.url), ...path.map((f) => f.name)));
    if (!folders.length && !apps.length) {
      return [h('p', { class: 'note' }, `לא נמצאו אפליקציות עבור "${query.trim()}".`)];
    }
    return [
      folders.length ? section('מחלקות', folders.length,
        h('div', { class: 'grid grid--folders' }, folders.map(({ folder, chain }) => folderCard(folder, chain)))) : null,
      apps.length ? section('אפליקציות', apps.length,
        h('div', { class: 'grid grid--apps' }, apps.map(({ app, path }) => appCard(app, path)))) : null,
    ];
  }

  function paintContent(chain) {
    const query = $('#search').value;
    const view = $('#view');
    view.replaceChildren(...(query.trim() ? renderSearch(query) : chain.length ? renderFolder(chain) : renderHome())
      .filter(Boolean));
  }

  function paintAll(chain) {
    paintBand(chain);
    paintContent(chain);
    shownChain = chain;
  }

  /* ---------- motion ---------- */
  // One scan line passes over the content and reveals the cards as it goes (first load only)
  function scanReveal() {
    if (!motionOK()) return;
    const view = $('#view');
    const top = view.getBoundingClientRect().top;
    const height = Math.max(1, view.offsetHeight);
    const duration = 1100;
    const items = view.querySelectorAll('.section__title, .app, .folder, .empty');
    items.forEach((el) => {
      const y = el.getBoundingClientRect().top - top;
      el.style.setProperty('--scan-delay', Math.round(180 + (y / height) * duration * 0.9) + 'ms');
      el.classList.add('scan-in');
    });
    const line = h('div', { class: 'scanline', 'aria-hidden': 'true' });
    line.style.setProperty('--scan-h', height + 'px');
    line.style.setProperty('--scan-dur', duration + 'ms');
    view.append(line);
    setTimeout(() => {
      line.remove();
      items.forEach((el) => el.classList.remove('scan-in'));
    }, duration + 900);
  }

  // Shared elements for the folder transition: card icon/name <-> header icon/name
  function tagShared(root, key) {
    let icon, name;
    if (key !== null) {
      const card = root.querySelector(`.folder[data-path="${CSS.escape(key)}"]`);
      if (!card) return;
      icon = card.querySelector('.folder__icon');
      name = card.querySelector('.folder__name');
    } else {
      icon = root.querySelector('.band__icon');
      name = root.querySelector('.band__headline--folder');
    }
    if (icon) icon.style.viewTransitionName = 'vt-folder-icon';
    if (name) name.style.viewTransitionName = 'vt-folder-name';
  }
  function untagShared() {
    document.querySelectorAll('.folder__icon, .folder__name, .band__icon, .band__headline')
      .forEach((el) => { el.style.viewTransitionName = ''; });
  }

  function navigate() {
    if (!DATA) return;
    $('#search').value = '';
    const next = resolve();
    const prev = shownChain || [];
    if (pathKey(next) === pathKey(prev)) { paintAll(next); return; }
    if (!document.startViewTransition || !motionOK()) {
      paintAll(next);
      window.scrollTo(0, 0);
      return;
    }
    const forward = next.length > prev.length;
    document.documentElement.dataset.nav = forward ? 'forward' : 'back';
    // forward: card (old page) -> header (new page); back: header (old page) -> card (new page)
    untagShared();
    tagShared(document, forward ? pathKey(next) : null);
    const vt = document.startViewTransition(() => {
      untagShared();
      paintAll(next);
      window.scrollTo(0, 0);
      tagShared(document, forward ? null : pathKey(prev));
    });
    vt.finished.finally(() => {
      untagShared();
      delete document.documentElement.dataset.nav;
    });
  }

  /* ---------- start ---------- */
  async function enterHub() {
    $('#gate').hidden = true;
    $('#hub').hidden = false;
    $('#user-email').textContent = session.email || '';
    $('#sign-out').hidden = !session.email;
    $('#dev-banner').hidden = !session.dev;
    try {
      await loadData();
      paintAll(resolve());
      scanReveal();
    } catch (err) {
      $('#view').replaceChildren(h('p', { class: 'note' }, 'לא ניתן לטעון את רשימת האפליקציות. רעננו את הדף.'));
      console.error('apps.json:', err);
    }
  }

  $('#sign-out').addEventListener('click', signOut);
  window.addEventListener('hashchange', navigate);
  $('#search').addEventListener('input', () => {
    if (!DATA) return;
    paintContent(resolve());
    const view = $('#view');
    view.classList.remove('is-filtering');
    void view.offsetWidth;  // restart the short fade
    view.classList.add('is-filtering');
  });
  $('#search').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.target.value = ''; paintContent(resolve()); }
  });
  document.addEventListener('keydown', (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
    if (e.key === '/' && !typing && !$('#hub').hidden) {
      e.preventDefault();
      $('#search').focus();
    }
  });

  (function boot() {
    if (CFG.requireSignIn === false) {
      // The server in front of the page signs people in (or sign-in is off for now).
      session = {};
      return enterHub();
    }
    const saved = store.get();
    if (saved && saved.expires > Date.now() && emailAllowed(saved.email)) {
      session = saved;
      return enterHub();
    }
    store.clear();
    if (!CFG.googleClientId) {
      // On this computer only (localhost), open without Google so the page can be previewed.
      if (isLocal && !params.has('login')) {
        session = { dev: true };
        return enterHub();
      }
      return showGate('הכניסה עדיין לא הוגדרה: יש להזין Google Client ID בקובץ config.js.');
    }
    showGate();
    loadGoogle();
  })();
})();
