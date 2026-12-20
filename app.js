/* Countdown to Columbia: everything runs in the browser and is saved on the phone. Nothing is sent anywhere. */
(function () {
  'use strict';

  // ---------- Storage ----------
  const KEY = 'columbia-countdown-v1';
  const APP_ID = 'columbia-countdown';
  const ls = {
    get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* no storage */ } }
  };

  // Preview modes, for whoever is setting the app up. Hidden unless this phone has opened the link with ?preview=1
  // (?preview=0 hides them again). 'real' is her data. 'first' (as on first open) and 'full' (filled in with sample data)
  // are throwaway copies kept under their own keys, made fresh each time they're switched on, so her data is never touched.
  const PREVIEW_KEY = KEY + '-preview', MODE_KEY = KEY + '-mode';
  try {
    const u = new URL(location.href), p = u.searchParams.get('preview');
    if (p !== null) {
      ls.set(PREVIEW_KEY, p === '0' ? null : '1');
      if (p === '0') ls.set(MODE_KEY, null);
      u.searchParams.delete('preview');
      history.replaceState(null, '', u.pathname + u.search + u.hash);
    }
  } catch (e) { /* ignore */ }
  let previewOn = ls.get(PREVIEW_KEY) === '1';
  const APP_VERSION = 'Version 3';
  let mode = previewOn ? ls.get(MODE_KEY) || 'real' : 'real';
  if (!['real', 'first', 'full'].includes(mode)) mode = 'real';
  const storeKey = mode === 'real' ? KEY : KEY + '-' + mode;
  const photoDBName = mode === 'real' ? 'columbia-photos' : 'columbia-photos-' + mode;
  const MODE_NAMES = { real: 'Her real data', first: 'First open', full: 'Fully filled in' };

  // Known date: international students move into university halls on 29 Aug 2027.
  const HALLS_DATE = '2027-08-29';
  const EXAMPLES = {
    admin: [
      ['Accept offer and pay deposit', ''],
      ['Student visa appointment', ''],
      ['Book flights', ''],
      ['Open a US bank account', '']
    ],
    take: ['Passport and visa papers', 'Rowing kit and spikes', 'UK to US plug adapters', 'Photos from home'],
    buy: ['Large suitcase', 'Bedding (twin XL)', 'US phone plan']
  };

  function emptyData() {
    return { version: 1, name: '', startedAt: iso(today()), dates: { classes: '', move: HALLS_DATE, training: '' }, hallsSeeded: true, admin: [], take: [], buy: [], sessions: [], goals: [], lastBackup: null };
  }
  function withExamples(d) {
    const t = Date.now();
    d.admin = EXAMPLES.admin.map(([text, due], i) => ({ id: uid(), text, due, done: false, example: true, created: t + i }));
    d.take = EXAMPLES.take.map((text, i) => ({ id: uid(), text, done: false, example: true, created: t + i }));
    d.buy = EXAMPLES.buy.map((text, i) => ({ id: uid(), text, done: false, example: true, created: t + i }));
    return d;
  }

  let data;
  function load() {
    try {
      const raw = localStorage.getItem(storeKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        const d = Object.assign(emptyData(), parsed, { hallsSeeded: !!parsed.hallsSeeded });
        d.dates = Object.assign({ classes: '', move: '', training: '' }, d.dates);
        if (!d.hallsSeeded) { if (!d.dates.move) d.dates.move = HALLS_DATE; d.hallsSeeded = true; }
        ['admin', 'take', 'buy', 'sessions', 'goals'].forEach((k) => { if (!Array.isArray(d[k])) d[k] = []; });
        return d;
      }
    } catch (e) { /* start fresh */ }
    const fresh = mode === 'full' ? sampleFull() : withExamples(emptyData());
    // Preview copies borrow her name from the real data so they look like hers.
    if (mode !== 'real') { try { fresh.name = (JSON.parse(localStorage.getItem(KEY) || '{}').name) || ''; } catch (e) { /* ignore */ } }
    return fresh;
  }

  // ---------- Sample data for the "Fully filled in" preview ----------
  function sampleFull() {
    const t = today(), d = (n) => iso(addDays(t, n));
    let classes = new Date(t.getFullYear(), 8, 8);
    if (classes <= t) classes = new Date(t.getFullYear() + 1, 8, 8);
    const x = emptyData(), now = Date.now();
    x.startedAt = d(-10);
    x.dates = { classes: iso(classes), move: iso(new Date(classes.getFullYear(), 7, 29)), training: iso(addDays(classes, -6)) };
    x.lastBackup = new Date(now - 3 * 86400000).toISOString();
    const items = (list) => list.map(([text, done, extra], i) => Object.assign({ id: uid(), text, done: !!done, created: now + i }, extra || {}));
    x.admin = items([
      ['Accept offer and pay deposit', true, { due: '', doneAt: d(-8) }],
      ['Medical and immunisation forms', true, { due: '', doneAt: d(-3) }],
      ['Student visa appointment', false, { due: d(10) }],
      ['Send final school grades', false, { due: d(45) }],
      ['Housing form', false, { due: d(70) }],
      ['Book flights to New York', false, { due: '' }],
      ['Open a US bank account', false, { due: '' }],
      ['Sort out a US phone plan', false, { due: '' }]
    ]);
    x.take = items([
      ['Passport and visa papers', false, { note: 'Hand luggage' }], ['Acceptance letter (printed)', true, { note: 'Hand luggage' }],
      ['Rowing kit and spikes', false], ['Heart rate strap', true], ['Club blade for the wall', true], ['Photos from home', false],
      ['UK to US plug adapters', true], ['Winter coat', false], ['Laptop and chargers', false], ['Favourite hoodie', false]
    ]);
    x.buy = items([
      ['Large suitcase', true, { note: 'For the flight out' }], ['US phone plan', true], ['Bedding (twin XL)', false, { note: 'Buy when I land' }],
      ['Desk lamp', false, { note: 'Buy when I land' }], ['Waterproof watch', false], ['Shower caddy', false], ['Winter boots', false]
    ]);
    const week = [['Erg 3 × 20 min steady', 'Rate 20'], ['Weights: legs and core', '45 min'], ['Erg 8 × 500m', '2 min rest'], ['Run 40 min easy', 'Zone 2'], ['Weights: upper body', '45 min'], ['Erg 2 × 6k', 'Rate 24'], ['Rest day', '']];
    const mon = mondayOf(t);
    for (let w = -2; w <= 2; w++) week.forEach(([title, detail], i) => {
      const day = addDays(mon, w * 7 + i);
      x.sessions.push({ id: uid(), date: iso(day), title, detail, done: day < t && !(w === -1 && i === 3), created: now + w * 10 + i });
    });
    const res = (list) => list.map(([ago, value]) => ({ id: uid(), date: d(-ago), value }));
    x.goals = [
      { id: uid(), name: '2k erg', kind: 'time', better: 'lower', unit: '', start: 451, target: 435, created: d(-75), results: res([[70, 451], [45, 447.2], [20, 444.8], [5, 442.1]]) },
      { id: uid(), name: 'Back squat (1 rep max)', kind: 'number', better: 'higher', unit: 'kg', start: 70, target: 80, created: d(-75), results: res([[60, 70], [30, 72.5], [6, 75]]) },
      { id: uid(), name: '5k run', kind: 'time', better: 'lower', unit: '', start: 1390, target: 1290, created: d(-60), results: res([[50, 1390], [12, 1361]]) },
      { id: uid(), name: '6k erg', kind: 'time', better: 'lower', unit: '', start: null, target: 1410, created: d(-20), results: [] }
    ];
    x.photosSeeded = false;
    return x;
  }
  // Simple drawn stand-ins for photos, so the gallery looks full in the preview.
  function samplePhotoSrc(i) {
    const c = document.createElement('canvas'); c.width = 900; c.height = 1200;
    const g = c.getContext('2d');
    const bgs = ['#B9D9EB', '#DCEAF3', '#9CC7DF', '#C9E0EE', '#AFD3E7', '#D3E6F1'];
    g.fillStyle = bgs[i % bgs.length]; g.fillRect(0, 0, 900, 1200);
    g.fillStyle = '#0F2A4A';
    let x = 0, k = i * 7;
    while (x < 900) { const w = 60 + ((k * 37) % 90), h = 220 + ((k * 53) % 380); g.fillRect(x, 1200 - h, w - 8, h); x += w; k++; }
    g.fillStyle = '#FFFFFF'; g.font = '700 84px Inter, sans-serif'; g.textAlign = 'center';
    g.fillText('Sample photo', 450, 420); g.fillText(String(i + 1), 450, 520);
    return c.toDataURL('image/jpeg', 0.8);
  }
  function setMode(m) {
    ls.set(MODE_KEY, m === 'real' ? null : m);
    if (m !== 'real') { ls.set(KEY + '-' + m, null); try { indexedDB.deleteDatabase('columbia-photos-' + m); } catch (e) { /* ignore */ } }
    location.hash = '#/';
    location.reload();
  }
  function save() {
    try { localStorage.setItem(storeKey, JSON.stringify(data)); }
    catch (e) { toast('Could not save. Is the phone out of storage?'); }
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // Photos are too big for normal storage, so they live in the browser's database (IndexedDB), still on the phone.
  const photoDB = (() => {
    let dbp = null;
    const open = () => dbp || (dbp = new Promise((res, rej) => {
      const r = indexedDB.open(photoDBName, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }));
    const tx = (mode, fn) => open().then((db) => new Promise((res, rej) => {
      const t = db.transaction('photos', mode), st = t.objectStore('photos');
      const out = fn(st);
      t.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
      t.onerror = () => rej(t.error);
    }));
    return {
      all: () => tx('readonly', (s) => s.getAll()).then((l) => (l || []).sort((a, b) => a.added - b.added)),
      put: (p) => tx('readwrite', (s) => s.put(p)),
      del: (id) => tx('readwrite', (s) => s.delete(id)),
      clear: () => tx('readwrite', (s) => s.clear())
    };
  })();
  let photos = [];
  const refreshPhotos = () => photoDB.all().then((l) => { photos = l; render(); }).catch(() => { photos = []; });

  // ---------- Dates ----------
  const pad = (n) => String(n).padStart(2, '0');
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  const parseISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  function today() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  const mondayOf = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return addDays(x, -((x.getDay() + 6) % 7)); };
  const daysBetween = (a, b) => Math.round((b - a) / 86400000);
  const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const shortDate = (d) => d.getDate() + ' ' + MON[d.getMonth()];
  const fullDate = (d) => DOW[(d.getDay() + 6) % 7] + ' ' + d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear();

  // ---------- Helpers ----------
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  const $ = (sel, root) => (root || document).querySelector(sel);
  const app = $('#app');
  const sheet = $('#sheet');
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const CHECK = '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const PLUS = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
  const GEAR = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>';
  const BAG = '<svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#1D4F91" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>';
  const SHOP = '<svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#1D4F91" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 8h14l-1 12H6L5 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>';

  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
  }
  const bar = (frac) => '<div class="bar"><span style="width:' + Math.round(Math.max(0, Math.min(1, frac)) * 100) + '%"></span></div>';
  const check = (on, action, id, label, extra) => '<button class="check" type="button" role="checkbox" aria-checked="' + (on ? 'true' : 'false') + '" aria-label="' + esc(label) + '" data-action="' + action + '" data-id="' + id + '"' + (extra || '') + '><span class="box">' + (on ? CHECK : '') + '</span></button>';
  const exTag = (x) => (x.example ? '<span class="tag">EXAMPLE</span>' : '');

  // ---------- Countdowns ----------
  const COUNTDOWNS = {
    classes: { label: 'First day of classes', short: 'Classes', phrase: 'the first day of classes' },
    move: { label: 'Move into halls', short: 'Move', phrase: 'move-in day' },
    training: { label: 'First training', short: 'Training', phrase: 'first training' }
  };
  function cd(key) {
    const v = data.dates[key];
    if (!v) return null;
    const d = parseISO(v), t = today();
    return { date: d, days: daysBetween(t, d) };
  }
  function daysText(n) {
    if (n === 0) return 'Today!';
    if (n < 0) return plural(-n, 'day') + ' ago';
    return '';
  }
  // The date that fitness goals aim for: move day, else first training, else first class.
  function goalDeadline() {
    const k = ['move', 'training', 'classes'].find((x) => data.dates[x]);
    return k ? { key: k, date: parseISO(data.dates[k]) } : null;
  }

  // ---------- Routing ----------
  let weekOffset = 0;
  let packTab = 'take';
  function route() {
    const h = location.hash.replace(/^#\/?/, '');
    return ['admin', 'packing', 'training', 'goals', 'photos'].includes(h) ? h : 'home';
  }
  function render() {
    const r = route();
    const html = { home: renderHome, admin: renderAdmin, packing: renderPacking, training: renderTraining, goals: renderGoals, photos: renderPhotos }[r]();
    app.innerHTML = html;
    document.body.dataset.page = r;
    const add = $('#addbar');
    add.hidden = !(r === 'admin' || r === 'packing');
    if (!add.hidden) {
      const inp = $('#add-text');
      inp.placeholder = r === 'admin' ? 'Add a task…' : packTab === 'take' ? 'Add something to take…' : 'Add something to buy…';
      $('#add-label').textContent = r === 'admin' ? 'New admin task' : packTab === 'take' ? 'New thing to take' : 'New thing to buy';
    }
  }
  window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

  // ---------- Home ----------
  function renderHome() {
    return (mode !== 'real' ? '<div class="preview-bar"><span><b>Preview:</b> ' + MODE_NAMES[mode] + '. Her data isn’t touched.</span><button type="button" data-action="mode-real">Back to real</button></div>' : '') +
      '<header class="top"><div><p class="eyebrow">Countdown to</p><h1 class="title-xl">Columbia</h1><p class="sub">' + (data.name ? esc(data.name) + ' · ' : '') + 'New York</p></div>' +
      '<button class="icon-btn" type="button" data-action="settings" aria-label="Settings and backup">' + GEAR + '</button></header>' +
      heroCard() +
      '<div class="grid2">' + miniCard('move') + miniCard('training') + '</div>' +
      adminPreview() +
      '<div class="grid2">' + listTile('take', BAG, 'To take', 'packed') + listTile('buy', SHOP, 'To buy', 'bought') + '</div>' +
      trainingPreview() + goalsPreview() + photosPreview() +
      '<div class="foot"><p>' + backupText() + '</p><button class="btn small" type="button" data-action="backup">Back up</button></div>';
  }

  function heroCard() {
    const c = cd('classes');
    if (!c) {
      return '<button class="hero" type="button" data-action="edit-date" data-id="classes"><div class="hero-row"><p class="hero-label">First day of classes</p></div>' +
        '<div class="big-num"><span class="n">TBC</span></div><p style="font-size:15px">Tap to add the date once you know it.</p></button>';
    }
    const start = parseISO(data.startedAt || iso(today()));
    const total = Math.max(1, daysBetween(start, c.date));
    const gone = Math.max(0, daysBetween(start, today()));
    const frac = c.days <= 0 ? 1 : gone / total;
    const w = Math.floor(c.days / 7), d = c.days % 7;
    const num = c.days > 0 ? '<span class="n">' + c.days + '</span><span class="u">' + (c.days === 1 ? 'day' : 'days') + ' to go</span>' : '<span class="n" style="font-size:64px">' + esc(daysText(c.days)) + '</span>';
    return '<button class="hero" type="button" data-action="edit-date" data-id="classes"><div class="hero-row"><p class="hero-label">First day of classes</p></div>' +
      '<div class="big-num">' + num + '</div>' +
      '<p style="font-size:15px">' + fullDate(c.date) + (c.days > 6 ? ' · ' + plural(w, 'week') + (d ? ', ' + plural(d, 'day') : '') : '') + '</p>' +
      bar(frac) + '<p class="small">' + (Math.round(frac * 100) ? Math.round(frac * 100) + '% of the way there' : 'The countdown starts here') + '</p></button>';
  }

  function miniCard(key) {
    const c = cd(key), lbl = COUNTDOWNS[key].label;
    if (!c) return '<button class="card mini" type="button" data-action="edit-date" data-id="' + key + '"><span class="lbl">' + lbl + '</span><span class="val">TBC</span><span class="act">+ Add date</span></button>';
    const val = c.days > 0 ? c.days + '<small>' + (c.days === 1 ? 'day' : 'days') + '</small>' : '<span style="font-size:28px">' + esc(daysText(c.days)) + '</span>';
    return '<button class="card mini" type="button" data-action="edit-date" data-id="' + key + '"><span class="lbl">' + lbl + '</span><span class="val">' + val + '</span><span class="when">' + fullDate(c.date) + '</span></button>';
  }

  function adminPreview() {
    const all = data.admin, done = all.filter((x) => x.done).length;
    const open = sortAdmin(all.filter((x) => !x.done)).slice(0, 3);
    const body = all.length ? (open.length ? '<div class="card list">' + open.map((x) => adminRow(x)).join('') + '</div>' : '<div class="card pad"><p class="empty" style="padding:0">All done. Nice.</p></div>')
      : '<div class="card pad"><p class="empty" style="padding:0">Nothing yet. <a href="#/admin">Add a task</a></p></div>';
    return '<section class="section"><div class="section-head"><h2 class="title-m">Admin to-do</h2><a href="#/admin">' + (all.length ? done + ' of ' + all.length + ' done' : 'Open') + '</a></div>' + body + '</section>';
  }

  function listTile(key, icon, name, word) {
    const l = data[key], done = l.filter((x) => x.done).length;
    return '<a class="card tile" href="#/packing" data-action="pack-tab" data-id="' + key + '">' + icon + '<span class="name">' + name + '</span><span class="meta">' + (l.length ? done + ' of ' + l.length + ' ' + word : 'Nothing yet') + '</span></a>';
  }

  function trainingPreview() {
    const mon = mondayOf(today()), t = iso(today());
    const dots = DOW.map((dn, i) => {
      const ds = iso(addDays(mon, i)), ss = sessionsOn(ds);
      const allDone = ss.length && ss.every((s) => s.done);
      const cls = !ss.length ? 'none' : allDone ? 'done' : ds === t ? 'today' : 'todo';
      return '<div><span>' + dn.charAt(0) + '</span><span class="dot ' + cls + '">' + (!ss.length ? '–' : allDone ? CHECK : '') + '</span></div>';
    }).join('');
    const todays = sessionsOn(t);
    const line = !data.sessions.length ? 'No plan yet. Tap to add one.' : todays.length ? todays.map((s) => esc(s.title)).join(' · ') : 'Nothing planned';
    return '<section class="section"><div class="section-head"><h2 class="title-m">Summer training</h2><a href="#/training">This week</a></div>' +
      '<a class="week-strip" href="#/training"><div class="dots">' + dots + '</div><p class="today-line"><b>Today · </b>' + line + '</p></a></section>';
  }

  function goalsPreview() {
    const gs = data.goals.slice(0, 3);
    const body = gs.length ? '<div class="card pad" style="display:flex;flex-direction:column;gap:14px">' + gs.map((g) => {
      const s = goalStats(g);
      return '<div style="display:flex;flex-direction:column;gap:6px"><div class="goal-row"><span style="font-weight:600">' + esc(g.name) + '</span><span>' + (s.now != null ? fmtVal(g, s.now) + ' → ' : '') + '<b>' + fmtVal(g, g.target) + '</b></span></div>' + bar(s.frac) + '</div>';
    }).join('') + '</div>' : '<div class="card pad"><p class="empty" style="padding:0">No goals yet. <a href="#/goals">Set one</a></p></div>';
    const dl = goalDeadline();
    return '<section class="section"><div class="section-head"><h2 class="title-m">' + (dl && dl.key === 'move' ? 'Goals for move day' : 'Fitness goals') + '</h2><a href="#/goals">All goals</a></div>' + body + '</section>';
  }

  const photosTitle = () => (data.name ? esc(data.name) : 'You') + ' in Columbia';
  function photosPreview() {
    const ps = photos.slice(-3).reverse();
    const cells = [0, 1, 2].map((i) => ps[i] ? '<button class="ph" type="button" data-action="view-photo" data-id="' + ps[i].id + '"><img src="' + ps[i].src + '" alt=""></button>' : '<span class="ph blank"></span>').join('');
    return '<section class="section"><div class="section-head"><h2 class="title-m">' + photosTitle() + '</h2><a href="#/photos">' + (photos.length ? plural(photos.length, 'photo') : 'Open') + '</a></div>' +
      '<div class="photo-strip">' + cells + '</div>' + (photos.length ? '' : '<p class="hint">Photos coming soon</p>') + '</section>';
  }

  function backupText() {
    if (!data.lastBackup) return 'Not backed up yet';
    const n = daysBetween(parseISO(data.lastBackup.slice(0, 10)), today());
    return 'Last backed up ' + (n <= 0 ? 'today' : n === 1 ? 'yesterday' : n + ' days ago');
  }

  // ---------- Admin ----------
  function sortAdmin(list) {
    return list.slice().sort((a, b) => (a.due && b.due ? a.due.localeCompare(b.due) : a.due ? -1 : b.due ? 1 : (a.created || 0) - (b.created || 0)));
  }
  function adminRow(x) {
    let meta = '', urgent = false;
    if (x.done) meta = x.doneAt ? 'Done ' + shortDate(parseISO(x.doneAt)) : 'Done';
    else if (x.due) {
      const n = daysBetween(today(), parseISO(x.due));
      urgent = n <= 14;
      meta = n < 0 ? 'Overdue · was ' + shortDate(parseISO(x.due)) : n === 0 ? 'Due today' : 'By ' + shortDate(parseISO(x.due)) + (n <= 14 ? ' · ' + plural(n, 'day') + ' left' : '');
    }
    return '<div class="item' + (x.done ? ' done' : '') + '">' + check(x.done, 'toggle-admin', x.id, x.text) +
      '<button class="item-body" type="button" data-action="edit-admin" data-id="' + x.id + '"><span class="t">' + esc(x.text) + exTag(x) + '</span>' + (meta ? '<span class="m' + (urgent ? ' urgent' : '') + '">' + meta + '</span>' : '') + '</button></div>';
  }
  function renderAdmin() {
    const open = sortAdmin(data.admin.filter((x) => !x.done));
    const done = data.admin.filter((x) => x.done).sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || ''));
    const n = data.admin.length;
    const ex = data.admin.some((x) => x.example);
    return '<a class="back" href="#/">‹ Home</a><div><h1 class="title-l">Admin to-do</h1><p class="sub">' + (n ? done.length + ' of ' + n + ' done · ' : '') + 'tap a task to edit or add a date</p></div>' +
      (n ? '<div class="card list">' + open.map(adminRow).join('') + (done.length ? '<p class="done-head">Done (' + done.length + ')</p>' + done.map(adminRow).join('') : '') + '</div>' : '<p class="empty">Nothing here yet. Add visas, forms, bookings: anything with a deadline.</p>') +
      (ex ? '<p class="hint">Items marked Example are just to show how it works. <button class="link-btn" type="button" data-action="clear-examples" data-id="admin">Remove examples</button></p>' : '');
  }

  function adminForm(x) {
    openSheet('<form id="admin-form" novalidate><h2>Edit task</h2>' +
      '<div class="field"><label for="af-text">Task</label><input id="af-text" name="text" required value="' + esc(x.text) + '"></div>' +
      '<div class="field"><label for="af-due">Do by (optional)</label><input id="af-due" name="due" type="date" value="' + esc(x.due || '') + '"></div>' +
      '<p class="hint">Tasks with a date go to the top and turn red two weeks before.</p>' +
      '<div class="btn-row"><button class="btn" type="button" data-action="close-sheet">Cancel</button><button class="btn primary" type="submit">Save</button></div>' +
      '<button class="btn danger" type="button" data-action="delete-item" data-list="admin" data-id="' + x.id + '">Delete task</button></form>', (root) => {
      const f = $('#admin-form', root);
      f.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const text = f.text.value.trim(); if (!text) return;
        Object.assign(x, { text, due: f.due.value || '', example: false });
        save(); closeSheet(); render(); toast('Saved');
      });
    });
  }

  // ---------- Packing (take & buy) ----------
  function packRow(list, x) {
    return '<div class="item' + (x.done ? ' done' : '') + '">' + check(x.done, 'toggle-pack', x.id, x.text, ' data-list="' + list + '"') +
      '<button class="item-body" type="button" data-action="edit-pack" data-list="' + list + '" data-id="' + x.id + '"><span class="t">' + esc(x.text) + exTag(x) + '</span>' + (x.note ? '<span class="m">' + esc(x.note) + '</span>' : '') + '</button></div>';
  }
  function renderPacking() {
    const l = data[packTab];
    const open = l.filter((x) => !x.done).sort((a, b) => (a.created || 0) - (b.created || 0));
    const done = l.filter((x) => x.done);
    const word = packTab === 'take' ? 'Packed' : 'Bought';
    const count = (k) => data[k].filter((x) => x.done).length + '/' + data[k].length;
    const ex = l.some((x) => x.example);
    return '<a class="back" href="#/">‹ Home</a><h1 class="title-l">Packing</h1>' +
      '<div class="tabs" role="tablist"><button role="tab" type="button" aria-selected="' + (packTab === 'take') + '" data-action="pack-tab" data-id="take">To take · ' + count('take') + '</button>' +
      '<button role="tab" type="button" aria-selected="' + (packTab === 'buy') + '" data-action="pack-tab" data-id="buy">To buy · ' + count('buy') + '</button></div>' +
      (l.length ? '<div class="card list">' + open.map((x) => packRow(packTab, x)).join('') + (done.length ? '<p class="done-head">' + word + ' (' + done.length + ')</p>' + done.map((x) => packRow(packTab, x)).join('') : '') + '</div>'
        : '<p class="empty">' + (packTab === 'take' ? 'Add the things coming with you from home.' : 'Add the things you still need to get.') + '</p>') +
      (ex ? '<p class="hint">Items marked Example are just to show how it works. <button class="link-btn" type="button" data-action="clear-examples" data-id="' + packTab + '">Remove examples</button></p>' : '');
  }
  function packForm(list, x) {
    openSheet('<form id="pack-form" novalidate><h2>Edit item</h2>' +
      '<div class="field"><label for="pf-text">Item</label><input id="pf-text" name="text" required value="' + esc(x.text) + '"></div>' +
      '<div class="field"><label for="pf-note">Note (optional)</label><input id="pf-note" name="note" placeholder="' + (list === 'take' ? 'e.g. hand luggage' : 'e.g. buy when I land') + '" value="' + esc(x.note || '') + '"></div>' +
      '<div class="field"><label for="pf-list">List</label><select id="pf-list" name="list"><option value="take"' + (list === 'take' ? ' selected' : '') + '>To take</option><option value="buy"' + (list === 'buy' ? ' selected' : '') + '>To buy</option></select></div>' +
      '<div class="btn-row"><button class="btn" type="button" data-action="close-sheet">Cancel</button><button class="btn primary" type="submit">Save</button></div>' +
      '<button class="btn danger" type="button" data-action="delete-item" data-list="' + list + '" data-id="' + x.id + '">Delete item</button></form>', (root) => {
      const f = $('#pack-form', root);
      f.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const text = f.text.value.trim(); if (!text) return;
        Object.assign(x, { text, note: f.note.value.trim(), example: false });
        if (f.list.value !== list) { data[list] = data[list].filter((y) => y !== x); data[f.list.value].push(x); }
        save(); closeSheet(); render(); toast('Saved');
      });
    });
  }

  // Add bar (admin and packing)
  $('#addbar').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const inp = $('#add-text'), text = inp.value.trim();
    if (!text) { inp.focus(); return; }
    const r = route(), item = { id: uid(), text, done: false, created: Date.now() };
    if (r === 'admin') { item.due = ''; data.admin.push(item); }
    else data[packTab].push(item);
    inp.value = '';
    save(); render(); $('#add-text').focus();
  });

  // ---------- Training ----------
  function sessionsOn(ds) { return data.sessions.filter((s) => s.date === ds).sort((a, b) => (a.created || 0) - (b.created || 0)); }
  function renderTraining() {
    const mon = addDays(mondayOf(today()), weekOffset * 7), t = iso(today());
    const weekS = data.sessions.filter((s) => s.date >= iso(mon) && s.date <= iso(addDays(mon, 6)));
    const done = weekS.filter((s) => s.done).length;
    const label = weekOffset === 0 ? 'This week' : weekOffset === 1 ? 'Next week' : weekOffset === -1 ? 'Last week' : shortDate(mon) + ' – ' + shortDate(addDays(mon, 6));
    const days = DOW.map((dn, i) => {
      const d = addDays(mon, i), ds = iso(d), ss = sessionsOn(ds);
      return '<div class="day' + (ds === t ? ' is-today' : '') + '"><span class="dn">' + dn.toUpperCase() + '<small>' + d.getDate() + '</small></span><div class="sessions">' +
        ss.map((s) => '<div class="sess"><button class="item-body" type="button" data-action="edit-session" data-id="' + s.id + '"><span class="t"' + (s.done ? ' style="color:var(--muted)"' : '') + '>' + esc(s.title) + '</span>' + (s.detail ? '<span class="m">' + esc(s.detail) + '</span>' : '') + '</button>' + check(s.done, 'toggle-session', s.id, s.title) + '</div>').join('') +
        '<button class="add-day" type="button" data-action="add-session" data-id="' + ds + '">' + (ss.length ? '+ Add' : '+ Add session') + '</button></div></div>';
    }).join('');
    const dl = goalDeadline();
    const sub = dl ? plural(Math.max(0, Math.ceil(daysBetween(today(), dl.date) / 7)), 'week') + ' until ' + COUNTDOWNS[dl.key].phrase : 'Her own plan, week by week';
    return '<a class="back" href="#/">‹ Home</a><div><h1 class="title-l">Summer training</h1><p class="sub">' + sub + '</p></div>' +
      '<div class="card weeknav"><button class="nb" type="button" data-action="week-prev" aria-label="Previous week">‹</button>' +
      '<button class="wk" type="button" data-action="week-now">' + label + (weekS.length ? ' · ' + done + ' of ' + weekS.length + ' done' : '') + '</button>' +
      '<button class="nb" type="button" data-action="week-next" aria-label="Next week">›</button></div>' +
      '<div class="card" style="padding:0 16px">' + days + '</div>' +
      '<div class="plan-in"><p style="font-size:14px;font-weight:600">Get a plan in</p><div class="btns">' +
      '<button class="primary" type="button" data-action="import-plan">Paste text</button>' +
      '<button type="button" data-action="add-session" data-id="' + iso(weekOffset === 0 ? today() : mon) + '">Build my own</button>' +
      '<button type="button" data-action="copy-week">Copy a week</button></div></div>';
  }

  function sessionForm(s, presetDate) {
    const isNew = !s;
    s = s || { date: presetDate || iso(today()), title: '', detail: '', done: false };
    openSheet('<form id="session-form" novalidate><h2>' + (isNew ? 'Add session' : 'Edit session') + '</h2>' +
      '<div class="field"><label for="sf-date">Date</label><input id="sf-date" name="date" type="date" required value="' + esc(s.date) + '"></div>' +
      '<div class="field"><label for="sf-title">Session</label><input id="sf-title" name="title" required placeholder="e.g. Erg 3 × 20 min steady" value="' + esc(s.title) + '"></div>' +
      '<div class="field"><label for="sf-detail">Details (optional)</label><input id="sf-detail" name="detail" placeholder="e.g. rate 20, 2:05/500m" value="' + esc(s.detail) + '"></div>' +
      (isNew ? '<div class="field"><label for="sf-repeat">Repeat weekly</label><select id="sf-repeat" name="repeat"><option value="0">Just this once</option>' + [2, 4, 6, 8, 10, 12].map((n) => '<option value="' + (n - 1) + '">For ' + n + ' weeks</option>').join('') + '</select></div>' : '') +
      '<p class="error" id="sf-error" hidden></p>' +
      '<div class="btn-row"><button class="btn" type="button" data-action="close-sheet">Cancel</button><button class="btn primary" type="submit">Save</button></div>' +
      (isNew ? '' : '<button class="btn danger" type="button" data-action="delete-session" data-id="' + s.id + '">Delete session</button>') + '</form>', (root) => {
      const f = $('#session-form', root);
      f.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const title = f.title.value.trim(), date = f.date.value;
        if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { const e = $('#sf-error', root); e.textContent = !title ? 'Add what the session is.' : 'Pick a date.'; e.hidden = false; return; }
        const rec = { date, title, detail: f.detail.value.trim() };
        if (isNew) {
          const reps = Number(f.repeat.value) || 0;
          for (let i = 0; i <= reps; i++) data.sessions.push(Object.assign({ id: uid(), done: false, created: Date.now() + i }, rec, { date: iso(addDays(parseISO(date), i * 7)) }));
        } else Object.assign(s, rec);
        save(); closeSheet(); render(); toast(isNew ? 'Session added' : 'Session saved');
      });
    });
  }

  function copyWeekForm() {
    const mon = addDays(mondayOf(today()), weekOffset * 7);
    const src = data.sessions.filter((s) => s.date >= iso(mon) && s.date <= iso(addDays(mon, 6)));
    if (!src.length) { toast('This week is empty. Add sessions first, then copy it.'); return; }
    openSheet('<form id="copy-form" novalidate><h2>Copy this week</h2>' +
      '<p class="hint">Copies the ' + plural(src.length, 'session') + ' from the week of ' + shortDate(mon) + ' into the weeks after it, unticked.</p>' +
      '<div class="field"><label for="cf-n">How many weeks after</label><select id="cf-n" name="n">' + [1, 2, 3, 4, 6, 8, 10, 12].map((n) => '<option value="' + n + '">' + plural(n, 'week') + '</option>').join('') + '</select></div>' +
      '<div class="btn-row"><button class="btn" type="button" data-action="close-sheet">Cancel</button><button class="btn primary" type="submit">Copy</button></div></form>', (root) => {
      const f = $('#copy-form', root);
      f.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const n = Number(f.n.value) || 1;
        for (let w = 1; w <= n; w++) src.forEach((s, i) => data.sessions.push({ id: uid(), date: iso(addDays(parseISO(s.date), w * 7)), title: s.title, detail: s.detail || '', done: false, created: Date.now() + w * 100 + i }));
        save(); closeSheet(); render(); toast('Copied into ' + plural(n, 'week'));
      });
    });
  }

  // ---------- Paste a plan ----------
  // Reads a plan pasted from a message, email or note line by line, on the phone. Nothing is sent anywhere.
  const DAY_RE = /^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?\b/i;
  const MONTHS = MON.map((m) => m.toLowerCase());
  let importDraft = null;
  function findWeekStart(line) {
    let m = line.match(/(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3})[a-z]*\.?(?:\s+(\d{4}))?/i), d = null;
    if (m && MONTHS.includes(m[2].toLowerCase())) d = [Number(m[1]), MONTHS.indexOf(m[2].toLowerCase()), m[3] ? Number(m[3]) : null];
    if (!d && (m = line.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))) d = [Number(m[1]), Number(m[2]) - 1, m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : null];
    if (!d || d[1] < 0 || d[1] > 11 || d[0] < 1 || d[0] > 31) return null;
    let year = d[2];
    if (!year) { const t = today(), y = t.getFullYear(); year = [y - 1, y, y + 1].reduce((b, c) => (Math.abs(new Date(c, d[1], d[0]) - t) < Math.abs(new Date(b, d[1], d[0]) - t) ? c : b), y); }
    return mondayOf(new Date(year, d[1], d[0]));
  }
  function tidy(s) {
    return s.replace(/(\d)\s*[x×]\s*(\d)/gi, '$1 × $2').replace(/\s*,\s*/g, ', ').replace(/\s{2,}/g, ' ').replace(/^[\s,;:–-]+|[\s,;:–-]+$/g, '');
  }
  function parsePlan(text) {
    const lines = text.split(/\r?\n/).map((l) => l.replace(/^[\s•*·>-]+/, '').replace(/\t+/g, ' ').trim()).filter(Boolean);
    let weekStart = null, day = null;
    const items = [], unread = [];
    lines.forEach((line) => {
      const dm = line.match(DAY_RE);
      if (!dm) {
        if (!weekStart && findWeekStart(line)) { weekStart = findWeekStart(line); return; }
        // A line with no day is only a session if it looks like training, so "Thanks, coach" isn't added.
        if (day === null || !/\d|\b(erg|row|water|outing|run|bike|swim|weights?|gym|lift|core|stretch|yoga|rest|steady|pieces?)\b/i.test(line)) { unread.push(line); return; }
      } else {
        day = DOW.findIndex((d) => d.toLowerCase() === dm[1].toLowerCase());
        line = line.slice(dm[0].length);
        const dd = line.match(/^\s*(\d{1,2}(?:st|nd|rd|th)?\s+[a-z]{3,9}\.?|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)/i);
        if (dd) { if (!weekStart && findWeekStart(dd[1])) weekStart = findWeekStart(dd[1]); line = line.slice(dd[0].length); }
        line = line.replace(/^[\s:–—-]+/, '');
      }
      // "am: erg; pm: weights" → two sessions on the same day
      line.split(/;|\s+(?=\b(?:am|pm)\b\s*[:–-])/i).map((p) => p.replace(/^\s*(am|pm)\s*[:–-]?\s*/i, '').trim()).filter(Boolean).forEach((part) => {
        let title = part, detail = '';
        const plus = part.match(/\s(?:\+|\(|-\s)\s*(.+?)\)?$/);
        if (plus) { detail = plus[1].trim(); title = part.slice(0, plus.index); }
        title = tidy(title);
        if (/^(off|rest|day off|rest day)$/i.test(title)) title = 'Rest day';
        if (!title) return;
        title = title.charAt(0).toUpperCase() + title.slice(1);
        items.push({ day, title, detail: tidy(detail), keep: true });
      });
    });
    return { weekStart, items, unread };
  }
  function defaultWeekStart() { const t = today(), mon = mondayOf(t); return (t.getDay() + 6) % 7 === 0 ? mon : addDays(mon, 7); }
  function importForm() {
    openSheet('<form id="import-form" novalidate><h2>Paste a plan</h2>' +
      '<p class="hint">Paste it from a message, email or note. One day per line works best, like “Tue – 2x6k steady”. Nothing leaves the phone.</p>' +
      '<div class="field"><label for="if-text">The plan</label><textarea id="if-text" name="text" rows="9" placeholder="Week of 7 Jun&#10;Mon – erg 3x20 min steady&#10;Tue – weights: legs and core&#10;Wed – erg 8x500m (2 min rest)&#10;Sun – rest">' + esc(importDraft ? importDraft.text : '') + '</textarea></div>' +
      '<p class="hint">Got it as a photo? On iPhone, press and hold the words in the photo, tap Copy, then paste here.</p>' +
      '<p class="error" id="if-error" hidden></p>' +
      '<div class="btn-row"><button class="btn" type="button" data-action="close-sheet">Cancel</button><button class="btn primary" type="submit">Read the plan</button></div></form>', (root) => {
      const f = $('#import-form', root);
      f.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const t = f.text.value.trim(), r = parsePlan(t);
        if (!r.items.length) { const e = $('#if-error', root); e.textContent = t ? 'Couldn’t find any days. Start each line with the day, like “Mon – 60 min steady”.' : 'Paste the plan first.'; e.hidden = false; return; }
        importDraft = { text: t, weekStart: r.weekStart || defaultWeekStart(), weekFound: !!r.weekStart, items: r.items, unread: r.unread };
        importReview();
      });
    });
  }
  function importReview() {
    const d = importDraft, kept = d.items.filter((x) => x.keep).length;
    const rows = d.items.map((x, i) => '<label class="imp-row' + (x.keep ? '' : ' off') + '"><input type="checkbox" data-imp="' + i + '"' + (x.keep ? ' checked' : '') + '>' +
      '<span class="d">' + DOW[x.day] + ' ' + addDays(d.weekStart, x.day).getDate() + '</span><span style="display:flex;flex-direction:column;gap:2px"><span class="t">' + esc(x.title) + '</span>' + (x.detail ? '<span class="hint">' + esc(x.detail) + '</span>' : '') + '</span></label>').join('');
    openSheet('<div class="sheet-body"><h2>' + plural(d.items.length, 'session') + ' found</h2>' +
      '<div class="field"><label for="ir-week">Week starting (Monday)' + (d.weekFound ? ', from the plan' : '') + '</label><input id="ir-week" type="date" value="' + iso(d.weekStart) + '"></div>' +
      '<p class="hint">Untick anything you don’t want. You can edit any session after adding it.</p>' +
      '<div class="imp-list">' + rows + '</div>' +
      (d.unread.length ? '<div class="imp-unread"><p class="flabel">Lines it couldn’t place (not added)</p>' + d.unread.map((u) => '<div>' + esc(u) + '</div>').join('') + '</div>' : '') +
      '<div class="btn-row"><button class="btn" type="button" data-action="import-back">Back</button><button class="btn primary" type="button" data-action="import-add"' + (kept ? '' : ' disabled') + '>Add ' + kept + '</button></div></div>', (root) => {
      root.querySelectorAll('[data-imp]').forEach((cb) => cb.addEventListener('change', () => { d.items[Number(cb.dataset.imp)].keep = cb.checked; importReview(); }));
      $('#ir-week', root).addEventListener('change', (ev) => { if (/^\d{4}-\d{2}-\d{2}$/.test(ev.target.value)) { d.weekStart = mondayOf(parseISO(ev.target.value)); d.weekFound = false; importReview(); } });
    });
  }
  function importAdd() {
    const d = importDraft; if (!d) return;
    const add = d.items.filter((x) => x.keep).map((x, i) => ({ id: uid(), date: iso(addDays(d.weekStart, x.day)), title: x.title, detail: x.detail, done: false, created: Date.now() + i }));
    data.sessions = data.sessions.concat(add);
    weekOffset = Math.round((d.weekStart - mondayOf(today())) / (7 * 86400000));
    importDraft = null; save(); closeSheet(); render();
    toast(plural(add.length, 'session') + ' added');
  }

  // ---------- Goals ----------
  // Time goals ("7:18.4") are stored in seconds; others are plain numbers with a unit.
  function parseTime(str) {
    const s = String(str || '').trim().replace(',', '.');
    if (!s) return NaN;
    const parts = s.split(':');
    if (parts.length > 3 || parts.some((p) => p === '' || isNaN(Number(p)))) return NaN;
    return parts.reduce((acc, p) => acc * 60 + Number(p), 0);
  }
  function fmtTime(sec) {
    if (!isFinite(sec)) return '–';
    const tenths = Math.round(sec * 10), h = Math.floor(tenths / 36000), m = Math.floor((tenths % 36000) / 600), s = (tenths % 600) / 10;
    const ss = s.toFixed(1).padStart(4, '0');
    return h ? h + ':' + pad(m) + ':' + ss.split('.')[0] : m + ':' + ss.replace(/\.0$/, '');
  }
  const parseVal = (g, v) => (g.kind === 'time' ? parseTime(v) : parseFloat(String(v).replace(',', '.')));
  const fmtVal = (g, v) => (v == null || !isFinite(v) ? '–' : g.kind === 'time' ? fmtTime(v) : (Math.round(v * 10) / 10) + (g.unit ? ' ' + g.unit : ''));
  function goalStats(g) {
    const rs = (g.results || []).slice().sort((a, b) => a.date.localeCompare(b.date));
    const start = isFinite(g.start) ? g.start : rs.length ? rs[0].value : null;
    const now = rs.length ? rs[rs.length - 1].value : null;
    let frac = 0;
    if (start != null && now != null && start !== g.target) frac = (start - now) / (start - g.target);
    frac = Math.max(0, Math.min(1, frac));
    const hit = now != null && (g.better === 'lower' ? now <= g.target : now >= g.target);
    let status = ['plain', 'NOT TESTED YET'];
    if (hit) status = ['good', 'GOAL HIT'];
    else if (now != null) {
      const dl = goalDeadline();
      if (dl) {
        const from = parseISO(g.created || data.startedAt), total = Math.max(1, daysBetween(from, dl.date));
        const expected = Math.max(0, Math.min(1, daysBetween(from, today()) / total));
        status = frac + 0.05 >= expected ? ['good', 'ON TRACK'] : ['warn', 'PUSH ON'];
      } else status = ['plain', Math.round(frac * 100) + '% THERE'];
    }
    return { rs, start, now, frac: hit ? 1 : frac, status };
  }
  function spark(g, rs) {
    if (rs.length < 2) return '';
    const vals = rs.map((r) => r.value).concat([g.target]);
    const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
    // Better values are drawn higher up, so the line climbs as she improves.
    const y = (v) => { const k = (v - lo) / span; return 6 + 44 * (g.better === 'lower' ? k : 1 - k); };
    const pts = rs.map((r, i) => (10 + (300 * i) / (rs.length - 1)).toFixed(1) + ',' + y(r.value).toFixed(1));
    const last = pts[pts.length - 1].split(',');
    return '<svg class="spark" viewBox="0 0 320 56" preserveAspectRatio="none" role="img" aria-label="Results over time, ' + rs.length + ' tests"><line x1="0" y1="' + y(g.target).toFixed(1) + '" x2="320" y2="' + y(g.target).toFixed(1) + '" stroke="#1D4F91" stroke-dasharray="4 4" stroke-width="1"/>' +
      '<polyline points="' + pts.join(' ') + '" fill="none" stroke="#0F2A4A" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/><circle cx="' + last[0] + '" cy="' + last[1] + '" r="4" fill="#0F2A4A"/></svg>';
  }
  function renderGoals() {
    const dl = goalDeadline();
    const sub = dl ? 'Aiming for ' + COUNTDOWNS[dl.key].phrase + ' · ' + fullDate(dl.date) : 'Add a move date to see if you’re on track';
    const cards = data.goals.map((g) => {
      const s = goalStats(g);
      return '<div class="card goal"><div class="goal-head"><h3>' + esc(g.name) + '</h3><span class="pill ' + s.status[0] + '">' + s.status[1] + '</span></div>' +
        '<div class="trio"><div><p>Start</p><p>' + fmtVal(g, s.start) + '</p></div><div><p>Now</p><p>' + fmtVal(g, s.now) + '</p></div><div><p>Target</p><p class="tgt">' + fmtVal(g, g.target) + '</p></div></div>' +
        (s.rs.length >= 2 ? spark(g, s.rs) : bar(s.frac)) +
        '<div class="btn-row"><button class="btn small primary" type="button" data-action="log-result" data-id="' + g.id + '">Log a result</button><button class="btn small" type="button" data-action="edit-goal" data-id="' + g.id + '">Edit</button></div></div>';
    }).join('');
    return '<a class="back" href="#/">‹ Home</a><div><h1 class="title-l">' + (dl && dl.key === 'move' ? 'Goals for move day' : 'Fitness goals') + '</h1><p class="sub">' + sub + '</p></div>' +
      (cards || '<p class="empty">Set a target for move day, like a 2k time or a lift, then log results as you go.</p>') +
      '<button class="btn primary" type="button" data-action="add-goal">+ New goal</button>';
  }
  const GOAL_PRESETS = [
    { name: '2k erg', kind: 'time', better: 'lower', unit: '' },
    { name: '5k erg', kind: 'time', better: 'lower', unit: '' },
    { name: 'Back squat (1 rep max)', kind: 'number', better: 'higher', unit: 'kg' },
    { name: '5k run', kind: 'time', better: 'lower', unit: '' }
  ];
  function goalForm(g) {
    const isNew = !g;
    g = g || { name: '', kind: 'time', better: 'lower', unit: '', start: NaN, target: NaN, results: [] };
    const v = (x) => (isFinite(x) ? (g.kind === 'time' ? fmtTime(x) : x) : '');
    openSheet('<form id="goal-form" novalidate><h2>' + (isNew ? 'New goal' : 'Edit goal') + '</h2>' +
      (isNew ? '<div style="display:flex;gap:8px;flex-wrap:wrap">' + GOAL_PRESETS.map((p, i) => '<button class="chip" type="button" data-preset="' + i + '">' + esc(p.name) + '</button>').join('') + '</div>' : '') +
      '<div class="field"><label for="gf-name">Goal</label><input id="gf-name" name="name" required placeholder="e.g. 2k erg" value="' + esc(g.name) + '"></div>' +
      '<div class="field-row"><div class="field"><label for="gf-kind">Measured as</label><select id="gf-kind" name="kind"><option value="time"' + (g.kind === 'time' ? ' selected' : '') + '>A time</option><option value="number"' + (g.kind === 'number' ? ' selected' : '') + '>A number</option></select></div>' +
      '<div class="field"><label for="gf-better">Better is</label><select id="gf-better" name="better"><option value="lower"' + (g.better === 'lower' ? ' selected' : '') + '>Lower</option><option value="higher"' + (g.better === 'higher' ? ' selected' : '') + '>Higher</option></select></div></div>' +
      '<div class="field" id="gf-unit-wrap"><label for="gf-unit">Unit</label><input id="gf-unit" name="unit" placeholder="e.g. kg, reps, m" value="' + esc(g.unit) + '"></div>' +
      '<div class="field-row"><div class="field"><label for="gf-start">Where I am now</label><input id="gf-start" name="start" inputmode="decimal" placeholder="7:24.0" value="' + esc(v(g.start)) + '"></div>' +
      '<div class="field"><label for="gf-target">Target</label><input id="gf-target" name="target" inputmode="decimal" required placeholder="7:10" value="' + esc(v(g.target)) + '"></div></div>' +
      '<p class="hint" id="gf-hint"></p><p class="error" id="gf-error" hidden></p>' +
      '<div class="btn-row"><button class="btn" type="button" data-action="close-sheet">Cancel</button><button class="btn primary" type="submit">Save</button></div>' +
      (isNew ? '' : '<button class="btn danger" type="button" data-action="delete-goal" data-id="' + g.id + '">Delete goal</button>') + '</form>', (root) => {
      const f = $('#goal-form', root);
      const sync = () => {
        const time = f.kind.value === 'time';
        $('#gf-unit-wrap', root).hidden = time;
        f.start.placeholder = time ? '7:24.0' : '67.5'; f.target.placeholder = time ? '7:10' : '80';
        $('#gf-hint', root).textContent = time ? 'Times as minutes:seconds, like 7:18.4.' : '';
      };
      f.kind.addEventListener('change', sync); sync();
      root.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => {
        const p = GOAL_PRESETS[Number(b.dataset.preset)];
        f.name.value = p.name; f.kind.value = p.kind; f.better.value = p.better; f.unit.value = p.unit; sync(); f.start.focus();
      }));
      f.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const tmp = { kind: f.kind.value };
        const name = f.name.value.trim(), target = parseVal(tmp, f.target.value), start = f.start.value.trim() ? parseVal(tmp, f.start.value) : NaN;
        const err = $('#gf-error', root);
        if (!name) { err.textContent = 'Give the goal a name.'; err.hidden = false; return; }
        if (!isFinite(target)) { err.textContent = tmp.kind === 'time' ? 'Enter the target as a time, like 7:10.' : 'Enter the target as a number.'; err.hidden = false; return; }
        if (f.start.value.trim() && !isFinite(start)) { err.textContent = 'Check the “now” value.'; err.hidden = false; return; }
        const rec = { name, kind: f.kind.value, better: f.better.value, unit: f.kind.value === 'time' ? '' : f.unit.value.trim(), target, start: isFinite(start) ? start : null };
        if (isNew) data.goals.push(Object.assign({ id: uid(), created: iso(today()), results: [] }, rec));
        else Object.assign(g, rec);
        save(); closeSheet(); render(); toast('Goal saved');
      });
    });
  }
  function resultForm(g) {
    const s = goalStats(g);
    const list = s.rs.slice().reverse().map((r) => '<div class="goal-row" style="padding:8px 0;border-bottom:1px solid var(--line-soft)"><span>' + shortDate(parseISO(r.date)) + '</span><span><b>' + fmtVal(g, r.value) + '</b> <button class="link-btn" type="button" data-action="delete-result" data-id="' + g.id + '" data-k="' + r.id + '">Remove</button></span></div>').join('');
    openSheet('<form id="result-form" novalidate><h2>' + esc(g.name) + '</h2>' +
      '<div class="field-row"><div class="field"><label for="rf-val">Result</label><input id="rf-val" name="val" inputmode="decimal" required placeholder="' + (g.kind === 'time' ? '7:18.4' : '70') + '"></div>' +
      '<div class="field"><label for="rf-date">Date</label><input id="rf-date" name="date" type="date" value="' + iso(today()) + '"></div></div>' +
      '<p class="error" id="rf-error" hidden></p>' +
      '<div class="btn-row"><button class="btn" type="button" data-action="close-sheet">Close</button><button class="btn primary" type="submit">Log it</button></div>' +
      (list ? '<div><p class="flabel">Past results</p>' + list + '</div>' : '') + '</form>', (root) => {
      const f = $('#result-form', root);
      f.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const val = parseVal(g, f.val.value);
        if (!isFinite(val)) { const e = $('#rf-error', root); e.textContent = g.kind === 'time' ? 'Enter a time, like 7:18.4.' : 'Enter a number.'; e.hidden = false; return; }
        g.results = g.results || [];
        g.results.push({ id: uid(), date: f.date.value || iso(today()), value: val });
        const hit = g.better === 'lower' ? val <= g.target : val >= g.target;
        save(); closeSheet(); render(); toast(hit ? 'Goal hit! Brilliant.' : 'Result logged');
      });
    });
  }

  // ---------- Photos ----------
  function renderPhotos() {
    const ps = photos.slice().reverse();
    const grid = ps.map((p, i) => '<button class="ph' + (i === 0 ? ' first' : '') + '" type="button" data-action="view-photo" data-id="' + p.id + '"><img src="' + p.src + '" alt="Photo ' + (ps.length - i) + '" loading="lazy"></button>').join('');
    return '<a class="back" href="#/">‹ Home</a><div><h1 class="title-l">' + photosTitle() + '</h1><p class="sub">' + (photos.length ? plural(photos.length, 'photo') + ' · tap one to see it big' : 'Photos coming soon') + '</p></div>' +
      (grid ? '<div class="photo-grid">' + grid + '</div>' : '<div class="photo-strip"><span class="ph blank"></span><span class="ph blank"></span><span class="ph blank"></span></div>') +
      '<button class="btn" type="button" data-action="add-photos">+ Add photos</button>' +
      '<p class="hint">Photos are kept on this phone only and included in backups.</p>';
  }
  // Shrinks a photo to at most 1600px on its long side so lots of them fit on the phone.
  function shrink(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        res(c.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('bad image')); };
      img.src = url;
    });
  }
  const photoInput = $('#photo-input');
  photoInput.addEventListener('change', async () => {
    const files = Array.from(photoInput.files || []); photoInput.value = '';
    if (!files.length) return;
    toast('Adding ' + plural(files.length, 'photo') + '…');
    let n = 0;
    for (const f of files) {
      try { await photoDB.put({ id: uid(), src: await shrink(f), added: Date.now() + n }); n++; } catch (e) { /* skip files that aren't images */ }
    }
    await refreshPhotos();
    toast(n ? plural(n, 'photo') + ' added' : 'Couldn’t read those files');
  });

  const viewer = $('#viewer');
  let viewIdx = 0;
  function showPhoto(id) {
    const list = photos.slice().reverse();
    viewIdx = Math.max(0, list.findIndex((p) => p.id === id));
    drawViewer();
    if (!viewer.open) viewer.showModal();
  }
  function drawViewer() {
    const list = photos.slice().reverse(), p = list[viewIdx];
    if (!p) { if (viewer.open) viewer.close(); return; }
    viewer.innerHTML = '<div class="stage"><img src="' + p.src + '" alt="Photo ' + (viewIdx + 1) + ' of ' + list.length + '"></div>' +
      '<div class="vbar top"><button class="vbtn" type="button" data-action="close-viewer">Close</button><span style="font-size:14px">' + (viewIdx + 1) + ' / ' + list.length + '</span><button class="vbtn" type="button" data-action="delete-photo" data-id="' + p.id + '">Delete</button></div>' +
      (list.length > 1 ? '<div class="vbar bottom"><button class="vbtn" type="button" data-action="photo-prev" aria-label="Previous photo">‹</button><button class="vbtn" type="button" data-action="photo-next" aria-label="Next photo">›</button></div>' : '');
  }
  let touchX = null;
  viewer.addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; }, { passive: true });
  viewer.addEventListener('touchend', (e) => {
    if (touchX == null) return;
    const dx = e.changedTouches[0].clientX - touchX; touchX = null;
    if (Math.abs(dx) > 50) { const n = photos.length; viewIdx = (viewIdx + (dx < 0 ? 1 : -1) + n) % n; drawViewer(); }
  });

  // ---------- Sheets ----------
  function openSheet(html, onReady) {
    sheet.innerHTML = html;
    if (!sheet.open) sheet.showModal();
    if (onReady) onReady(sheet);
  }
  function closeSheet() { if (sheet.open) sheet.close(); }
  sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });

  function dateForm(key) {
    const c = COUNTDOWNS[key];
    openSheet('<form id="date-form" novalidate><h2>' + c.label + '</h2>' +
      '<div class="field"><label for="df-date">Date</label><input id="df-date" name="date" type="date" value="' + esc(data.dates[key] || '') + '"></div>' +
      '<p class="hint">Leave it as TBC until you know. You can change it any time.</p>' +
      '<div class="btn-row"><button class="btn" type="button" data-action="close-sheet">Cancel</button><button class="btn primary" type="submit">Save</button></div>' +
      (data.dates[key] ? '<button class="btn danger" type="button" data-action="clear-date" data-id="' + key + '">Set back to TBC</button>' : '') + '</form>', (root) => {
      const f = $('#date-form', root);
      f.addEventListener('submit', (ev) => {
        ev.preventDefault();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date.value)) { closeSheet(); return; }
        data.dates[key] = f.date.value; save(); closeSheet(); render(); toast('Date saved');
      });
    });
  }

  function settingsSheet() {
    openSheet('<form id="settings-form" novalidate><h2>Settings</h2>' +
      '<div class="field"><label for="st-name">Name</label><input id="st-name" name="name" autocomplete="given-name" placeholder="Shown on the home page and photos" value="' + esc(data.name) + '"></div>' +
      '<button class="btn primary" type="submit">Save name</button>' +
      '<p class="flabel" style="margin-top:6px">Backup</p>' +
      '<p class="hint">Everything is saved on this phone only. Back up now and then and save the file to Files or iCloud Drive, so nothing is lost if the phone is.</p>' +
      '<div class="btn-row"><button class="btn" type="button" data-action="backup">Back up</button><button class="btn" type="button" data-action="restore">Restore or import</button></div>' +
      '<button class="btn" type="button" data-action="share-photos"' + (photos.length ? '' : ' disabled') + '>Share photos only</button>' +
      '<p class="hint">“Restore or import” also takes a photos file someone has shared with you, and adds them to the gallery.</p>' +
      (previewOn ? '<p class="flabel" style="margin-top:6px">Preview (only shows on this phone)</p>' +
        '<p class="hint">See the app as she will on first open, or fully filled in with sample data. Her real data is kept separately and not touched.</p>' +
        '<div class="chips">' + ['real', 'first', 'full'].map((m) => '<button class="chip' + (mode === m ? ' on' : '') + '" type="button" data-action="mode-' + m + '" aria-pressed="' + (mode === m) + '">' + MODE_NAMES[m] + '</button>').join('') + '</div>' +
        '<p class="hint">Christmas welcome slides when the app opens. Once means until she taps through them.</p>' +
        '<div class="chips">' + [['off', 'Off'], ['once', 'Once'], ['always', 'Every open']].map(([v, l]) => '<button class="chip' + (welcomeSetting() === v ? ' on' : '') + '" type="button" data-action="welcome-' + v + '" aria-pressed="' + (welcomeSetting() === v) + '">' + l + '</button>').join('') +
        '<button class="chip" type="button" data-action="welcome-show">Show it now</button></div>' : '') +
      '<p class="flabel" style="margin-top:6px">Start again</p>' +
      '<button class="btn danger" type="button" data-action="erase-all">Erase everything on this phone</button>' +
      '<button class="btn" type="button" data-action="close-sheet">Done</button>' +
      '<button class="version" type="button" data-action="version-tap">' + APP_VERSION + '</button></form>', (root) => {
      const f = $('#settings-form', root);
      f.addEventListener('submit', (ev) => { ev.preventDefault(); data.name = f.name.value.trim(); save(); closeSheet(); render(); toast('Saved'); });
    });
  }

  // ---------- Christmas welcome carousel ----------
  // Full-screen slides shown when the app opens. The setting lives outside her data (not in backups or preview modes):
  // 'off', 'once' (until she taps through, the default) or 'always' (every open, for testing).
  const WELCOME_KEY = KEY + '-welcome', WELCOME_SEEN_KEY = KEY + '-welcome-seen';
  const welcomeSetting = () => { const v = ls.get(WELCOME_KEY); return ['off', 'once', 'always'].includes(v) ? v : 'once'; };
  function setWelcome(v) { ls.set(WELCOME_KEY, v); if (v === 'once') ls.set(WELCOME_SEEN_KEY, null); }
  function shouldShowWelcome() {
    const v = welcomeSetting();
    return v === 'always' || (v === 'once' && !ls.get(WELCOME_SEEN_KEY));
  }

  const LIGHTS = (() => {
    const cols = ['#E0323E', '#FFC857', '#B9D9EB', '#FFFFFF', '#7CC4A4'];
    let s = '<svg class="wl-lights" viewBox="0 0 390 44" preserveAspectRatio="none" aria-hidden="true"><path d="M-5 6 Q48 34 97 10 T195 10 T292 10 T395 6" fill="none" stroke="#3A5A80" stroke-width="1.5"/>';
    for (let i = 0; i < 14; i++) {
      const x = 10 + i * 27.5, tt = (x % 97.5) / 97.5, y = 8 + Math.sin(tt * Math.PI) * (i < 4 ? 16 : 12);
      s += '<ellipse class="bulb b' + (i % 3) + '" cx="' + x.toFixed(1) + '" cy="' + (y + 7).toFixed(1) + '" rx="3.6" ry="5.4" fill="' + cols[i % cols.length] + '"/>';
    }
    return s + '</svg>';
  })();

  // Small scenes for each slide, in the app's colours.
  const SKY = '#B9D9EB', GOLD = '#FFC857', RED = '#E0323E', INK = '#071526', DEEP = '#16365C';
  const skyline = (y, fill) => {
    let s = '', x = 0, k = 3;
    while (x < 300) { const w = 14 + ((k * 37) % 22), h = 18 + ((k * 53) % 46); s += '<rect x="' + x + '" y="' + (y - h) + '" width="' + (w - 3) + '" height="' + h + '" fill="' + fill + '"/>'; x += w; k++; }
    return s;
  };
  const WL_ART = {
    city: '<svg viewBox="0 0 300 170" aria-hidden="true">' +
      '<circle cx="238" cy="40" r="18" fill="#EAF2FA" opacity="0.92"/><circle cx="247" cy="34" r="16" fill="#0F2A4A"/>' +
      '<g fill="' + GOLD + '"><path d="M58 28l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/><circle cx="116" cy="20" r="1.6"/><circle cx="176" cy="50" r="1.3"/><circle cx="28" cy="66" r="1.3"/><circle cx="280" cy="84" r="1.4"/></g>' +
      skyline(150, DEEP) +
      '<rect x="132" y="70" width="16" height="80" fill="' + DEEP + '"/><path d="M132 70 l8-22 l8 22z" fill="' + DEEP + '"/><line x1="140" y1="48" x2="140" y2="34" stroke="' + DEEP + '" stroke-width="2"/>' +
      '<g fill="' + GOLD + '" opacity="0.8"><rect x="136" y="82" width="3" height="4"/><rect x="141" y="94" width="3" height="4"/><rect x="136" y="108" width="3" height="4"/><rect x="20" y="118" width="3" height="4"/><rect x="262" y="112" width="3" height="4"/><rect x="200" y="126" width="3" height="4"/></g>' +
      '<rect x="0" y="150" width="300" height="20" fill="#EAF2FA"/>' +
      '<rect x="196" y="128" width="40" height="28" rx="3" fill="' + RED + '"/><path d="M216 128 v28 M196 140 h40" stroke="' + GOLD + '" stroke-width="5"/>' +
      '<path d="M216 128 q-14-12-18-2 q4 6 18 2z M216 128 q14-12 18-2 q-4 6-18 2z" fill="' + GOLD + '"/></svg>',
    countdown: '<svg viewBox="0 0 300 170" aria-hidden="true">' +
      '<rect x="80" y="20" width="140" height="132" rx="16" fill="#EAF2FA"/><rect x="80" y="20" width="140" height="34" rx="16" fill="' + RED + '"/><rect x="80" y="40" width="140" height="14" fill="' + RED + '"/>' +
      '<rect x="110" y="10" width="8" height="22" rx="4" fill="' + SKY + '"/><rect x="182" y="10" width="8" height="22" rx="4" fill="' + SKY + '"/>' +
      '<text x="150" y="44" text-anchor="middle" font-family="Inter, sans-serif" font-weight="700" font-size="12" letter-spacing="2" fill="#fff">DAYS TO GO</text>' +
      '<text x="150" y="122" text-anchor="middle" font-family="DM Serif Display, Georgia, serif" font-size="64" fill="#0F2A4A">' + '{{days}}' + '</text>' +
      '<path d="M236 60l3 8 8 3-8 3-3 8-3-8-8-3 8-3z M58 104l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="' + GOLD + '"/></svg>',
    lists: '<svg viewBox="0 0 300 170" aria-hidden="true">' +
      '<rect x="44" y="18" width="120" height="140" rx="14" fill="#EAF2FA"/>' +
      [44, 78, 112].map((y, i) => '<rect x="60" y="' + y + '" width="18" height="18" rx="5" fill="' + (i < 2 ? '#1D4F91' : '#fff') + '" stroke="#1D4F91" stroke-width="2"/>' + (i < 2 ? '<path d="M64 ' + (y + 9) + 'l4 4 7-8" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>' : '') + '<rect x="88" y="' + (y + 5) + '" width="' + [56, 44, 60][i] + '" height="8" rx="4" fill="' + SKY + '"/>').join('') +
      '<rect x="176" y="62" width="86" height="96" rx="12" fill="' + SKY + '"/><rect x="204" y="46" width="30" height="20" rx="6" fill="none" stroke="' + SKY + '" stroke-width="6"/>' +
      '<rect x="176" y="96" width="86" height="8" fill="#9CC7DF"/><circle cx="192" cy="160" r="5" fill="' + DEEP + '"/><circle cx="246" cy="160" r="5" fill="' + DEEP + '"/>' +
      '<path d="M219 62 v96" stroke="' + RED + '" stroke-width="6"/></svg>',
    train: '<svg viewBox="0 0 300 170" aria-hidden="true">' +
      '<rect x="58" y="22" width="184" height="124" rx="14" fill="#12233A" stroke="#2A4566"/>' +
      '<text x="150" y="54" text-anchor="middle" font-family="Inter, sans-serif" font-weight="600" font-size="11" letter-spacing="2" fill="#8FA6BF">2K GOAL</text>' +
      '<text x="150" y="94" text-anchor="middle" font-family="DM Serif Display, Georgia, serif" font-size="40" fill="#EAF2FA">On track</text>' +
      '<path d="M76 130 L104 124 L132 126 L160 118 L188 114 L222 106" fill="none" stroke="' + SKY + '" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle cx="222" cy="106" r="4.5" fill="' + GOLD + '"/>' +
      '<path d="M206 8 h40 v30 h-40z" fill="' + RED + '"/><path d="M226 8 v30 M206 22 h40" stroke="' + GOLD + '" stroke-width="5"/>' +
      '<path d="M226 8 q-14-12-18-2 q4 6 18 2z M226 8 q14-12 18-2 q-4 6-18 2z" fill="' + GOLD + '"/></svg>',
    safe: '<svg viewBox="0 0 300 170" aria-hidden="true">' +
      '<rect x="108" y="14" width="84" height="150" rx="16" fill="#12233A" stroke="#2A4566" stroke-width="2"/>' +
      '<rect x="136" y="22" width="28" height="5" rx="2.5" fill="#2A4566"/>' +
      '<rect x="120" y="38" width="60" height="44" rx="6" fill="' + SKY + '"/><path d="M120 82 v-12 h8 v-10 h7 v14 h6 v-20 h8 v18 h7 v-8 h10 v18z" fill="' + DEEP + '"/><circle cx="168" cy="50" r="5" fill="#fff"/>' +
      '<rect x="120" y="90" width="28" height="28" rx="5" fill="#2A4566"/><rect x="152" y="90" width="28" height="28" rx="5" fill="#2A4566"/><rect x="120" y="122" width="28" height="28" rx="5" fill="#2A4566"/><rect x="152" y="122" width="28" height="28" rx="5" fill="#2A4566"/>' +
      '<path d="M206 70 l18 -8 l18 8 v16 q0 18-18 26 q-18-8-18-26z" fill="' + SKY + '"/><path d="M215 86 l6 6 l12-12" fill="none" stroke="#0F2A4A" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };

  function welcomeSlides() {
    const nm = data.name ? ', ' + esc(data.name) : '';
    return [
      { art: 'city', kicker: 'A present for you', title: 'Merry Christmas' + nm, body: 'Here’s your own countdown to Columbia. Everything for the big move, in one place. Have a quick look round.' },
      { art: 'countdown', kicker: 'Countdowns', title: 'Every day closer', body: 'Days to go until you move into halls, classes start and your first training. Add the dates still to come as you find them out.' },
      { art: 'train', kicker: 'Arrive ready', title: 'Summer training', body: 'Plan your weeks, tick off sessions, and set goals for move-in day to see if you’re on track.' },
      { art: 'safe', kicker: 'All yours', title: 'Kept on your phone', body: 'Your lists and photos stay on this phone, nowhere else. Tap Back up now and then to keep a copy safe.' },
      { art: 'lists', kicker: 'Last thing', title: 'Get organised', body: 'Tick off the admin, and keep track of what to take and what to buy. Then all that’s left is New York.' }
    ];
  }

  function showWelcome() {
    if (document.getElementById('welcome')) return;
    const slides = welcomeSlides();
    // The calendar on the countdown slide shows the nearest date she has: halls move-in, else first class.
    const c = [cd('move'), cd('classes'), cd('training')].filter((x) => x && x.days > 0).sort((a, b) => a.days - b.days)[0];
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    let snow = '';
    if (!reduce) {
      for (let i = 0; i < 42; i++) {
        const size = (2 + Math.random() * 4).toFixed(1);
        snow += '<i style="left:' + (Math.random() * 100).toFixed(1) + '%;width:' + size + 'px;height:' + size + 'px;opacity:' + (0.35 + Math.random() * 0.55).toFixed(2) +
          ';animation-duration:' + (7 + Math.random() * 9).toFixed(1) + 's,' + (3 + Math.random() * 3).toFixed(1) + 's;animation-delay:-' + (Math.random() * 14).toFixed(1) + 's,-' + (Math.random() * 3).toFixed(1) + 's"></i>';
      }
    }
    const el = document.createElement('div');
    el.id = 'welcome'; el.className = 'welcome';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Welcome');
    el.innerHTML = '<div class="wl-snow" aria-hidden="true">' + snow + '</div>' + LIGHTS +
      '<button type="button" class="wl-skip" data-wl="done">Skip</button>' +
      '<div class="wl-track">' + slides.map((s, i) =>
        '<section class="wl-slide" aria-roledescription="slide" aria-label="' + (i + 1) + ' of ' + slides.length + '">' +
        '<div class="wl-art">' + WL_ART[s.art].replace('{{days}}', c && c.days > 0 ? c.days : 'TBC') + '</div>' +
        '<div class="wl-text"><p class="wl-kicker">' + s.kicker + '</p><h2>' + s.title + '</h2><p>' + s.body + '</p></div></section>').join('') + '</div>' +
      '<div class="wl-foot"><div class="wl-dots">' + slides.map((_, i) => '<button type="button" class="wl-dot" data-wl="go" data-i="' + i + '" aria-label="Slide ' + (i + 1) + '"></button>').join('') + '</div>' +
      '<button type="button" class="btn primary wl-next" data-wl="next">Next</button></div>';
    document.body.appendChild(el);
    document.body.classList.add('wl-open');

    const track = el.querySelector('.wl-track'), dots = el.querySelectorAll('.wl-dot'), next = el.querySelector('.wl-next');
    const idx = () => Math.round(track.scrollLeft / track.clientWidth);
    const go = (i) => track.scrollTo({ left: i * track.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
    const sync = () => {
      const i = idx(), last = i >= slides.length - 1;
      dots.forEach((d, k) => { d.classList.toggle('on', k === i); d.setAttribute('aria-current', k === i ? 'step' : 'false'); });
      next.textContent = last ? 'Let’s go' : 'Next';
      next.dataset.wl = last ? 'done' : 'next';
      el.querySelector('.wl-skip').style.visibility = last ? 'hidden' : 'visible';
    };
    track.addEventListener('scroll', () => requestAnimationFrame(sync), { passive: true });
    el.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-wl]');
      if (!b) return;
      ev.stopPropagation();
      if (b.dataset.wl === 'next') go(idx() + 1);
      else if (b.dataset.wl === 'go') go(Number(b.dataset.i));
      else if (b.dataset.wl === 'done') closeWelcome();
    });
    el.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowRight') go(Math.min(idx() + 1, slides.length - 1));
      else if (ev.key === 'ArrowLeft') go(Math.max(idx() - 1, 0));
      else if (ev.key === 'Escape') closeWelcome();
    });
    sync();
    next.focus({ preventScroll: true });
  }
  function closeWelcome() {
    const el = document.getElementById('welcome');
    if (!el) return;
    ls.set(WELCOME_SEEN_KEY, '1');
    el.classList.add('closing');
    document.body.classList.remove('wl-open');
    setTimeout(() => el.remove(), 380);
  }

  // ---------- Backup & restore ----------
  async function shareFile(payload, fname, title) {
    const blob = new Blob([payload], { type: 'application/json' });
    try {
      const file = new File([blob], fname, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title }); return true; }
    } catch (err) { if (err && err.name === 'AbortError') return false; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = fname;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return true;
  }
  async function backup() {
    const all = await photoDB.all().catch(() => []);
    const payload = JSON.stringify({ app: APP_ID, kind: 'backup', version: 1, exportedAt: new Date().toISOString(), data, photos: all });
    if (!(await shareFile(payload, 'columbia-backup-' + iso(today()) + '.json', 'Columbia backup'))) return;
    data.lastBackup = new Date().toISOString(); save(); closeSheet(); render(); toast('Backup made');
  }
  async function sharePhotos() {
    const all = await photoDB.all().catch(() => []);
    if (!all.length) { toast('No photos yet'); return; }
    const payload = JSON.stringify({ app: APP_ID, kind: 'photos', version: 1, photos: all });
    if (await shareFile(payload, 'columbia-photos.json', 'Photos')) toast('Photos file made');
  }
  async function addPhotos(list) {
    const have = new Set(photos.map((p) => p.id));
    let n = 0;
    for (const p of list) {
      if (!p || typeof p.src !== 'string' || !/^data:image\/(jpeg|png|webp|gif);base64,/.test(p.src)) continue;
      if (have.has(p.id)) continue;
      await photoDB.put({ id: typeof p.id === 'string' ? p.id : uid(), src: p.src, added: Number(p.added) || Date.now() + n });
      n++;
    }
    return n;
  }
  async function importFile(file) {
    let parsed;
    try { parsed = JSON.parse(await file.text()); } catch (e) { toast('That file isn’t from this app'); return; }
    if (!parsed || parsed.app !== APP_ID) { toast('That file isn’t from this app'); return; }
    if (parsed.kind === 'photos') {
      const n = await addPhotos(Array.isArray(parsed.photos) ? parsed.photos : []);
      await refreshPhotos(); closeSheet(); location.hash = '#/photos';
      toast(n ? plural(n, 'photo') + ' added' : 'Those photos are already here');
      return;
    }
    const d = parsed.data;
    if (!d || !Array.isArray(d.admin) || !Array.isArray(d.sessions)) { toast('That backup looks damaged'); return; }
    if (!confirm('Replace what’s on this phone with the backup from ' + (parsed.exportedAt ? shortDate(new Date(parsed.exportedAt)) : 'that file') + '?')) return;
    data = Object.assign(emptyData(), d);
    data.dates = Object.assign({ classes: '', move: '', training: '' }, d.dates);
    save();
    if (Array.isArray(parsed.photos)) { await photoDB.clear().catch(() => {}); await addPhotos(parsed.photos); }
    await refreshPhotos(); closeSheet(); render(); toast('Backup restored');
  }
  const restoreInput = $('#restore-input');
  restoreInput.addEventListener('change', () => { const f = restoreInput.files && restoreInput.files[0]; restoreInput.value = ''; if (f) importFile(f); });

  // ---------- Actions ----------
  let versionTaps = 0, lastTap = 0;
  const findIn = (list, id) => data[list].find((x) => x.id === id);
  document.addEventListener('click', async (ev) => {
    const el = ev.target.closest('[data-action]');
    if (!el) return;
    const a = el.dataset.action, id = el.dataset.id;
    switch (a) {
      case 'close-sheet': closeSheet(); break;
      case 'settings': settingsSheet(); break;
      case 'edit-date': dateForm(id); break;
      case 'clear-date': data.dates[id] = ''; save(); closeSheet(); render(); toast('Back to TBC'); break;
      case 'toggle-admin': {
        const x = findIn('admin', id); if (!x) break;
        x.done = !x.done; x.doneAt = x.done ? iso(today()) : ''; save(); render(); if (x.done) toast('Ticked off');
        break;
      }
      case 'edit-admin': { const x = findIn('admin', id); if (x) adminForm(x); break; }
      case 'pack-tab': packTab = id === 'buy' ? 'buy' : 'take'; if (route() === 'packing') render(); break;
      case 'toggle-pack': { const x = findIn(el.dataset.list, id); if (x) { x.done = !x.done; save(); render(); } break; }
      case 'edit-pack': { const x = findIn(el.dataset.list, id); if (x) packForm(el.dataset.list, x); break; }
      case 'delete-item': {
        const list = el.dataset.list;
        if (confirm('Delete this?')) { data[list] = data[list].filter((x) => x.id !== id); save(); closeSheet(); render(); toast('Deleted'); }
        break;
      }
      case 'clear-examples': data[id] = data[id].filter((x) => !x.example); save(); render(); toast('Examples removed'); break;
      case 'week-prev': weekOffset -= 1; render(); break;
      case 'week-next': weekOffset += 1; render(); break;
      case 'week-now': weekOffset = 0; render(); break;
      case 'toggle-session': { const s = data.sessions.find((x) => x.id === id); if (s) { s.done = !s.done; save(); render(); if (s.done) toast('Nice work'); } break; }
      case 'add-session': sessionForm(null, id); break;
      case 'edit-session': { const s = data.sessions.find((x) => x.id === id); if (s) sessionForm(s); break; }
      case 'delete-session':
        if (confirm('Delete this session?')) { data.sessions = data.sessions.filter((x) => x.id !== id); save(); closeSheet(); render(); toast('Deleted'); }
        break;
      case 'copy-week': copyWeekForm(); break;
      case 'import-plan': importDraft = null; importForm(); break;
      case 'import-back': importForm(); break;
      case 'import-add': importAdd(); break;
      case 'add-goal': goalForm(null); break;
      case 'edit-goal': { const g = data.goals.find((x) => x.id === id); if (g) goalForm(g); break; }
      case 'delete-goal':
        if (confirm('Delete this goal and its results?')) { data.goals = data.goals.filter((x) => x.id !== id); save(); closeSheet(); render(); toast('Deleted'); }
        break;
      case 'log-result': { const g = data.goals.find((x) => x.id === id); if (g) resultForm(g); break; }
      case 'delete-result': {
        const g = data.goals.find((x) => x.id === id);
        if (g) { g.results = g.results.filter((r) => r.id !== el.dataset.k); save(); render(); resultForm(g); }
        break;
      }
      case 'add-photos': photoInput.click(); break;
      case 'view-photo': showPhoto(id); break;
      case 'close-viewer': viewer.close(); break;
      case 'photo-prev': viewIdx = (viewIdx - 1 + photos.length) % photos.length; drawViewer(); break;
      case 'photo-next': viewIdx = (viewIdx + 1) % photos.length; drawViewer(); break;
      case 'delete-photo':
        if (confirm('Delete this photo from the phone?')) { await photoDB.del(id); await refreshPhotos(); viewIdx = Math.min(viewIdx, photos.length - 1); drawViewer(); toast('Photo deleted'); }
        break;
      case 'mode-real': case 'mode-first': case 'mode-full': if (a.slice(5) !== mode || a === 'mode-first' || a === 'mode-full') setMode(a.slice(5)); else closeSheet(); break;
      case 'welcome-off': case 'welcome-once': case 'welcome-always': {
        const v = a.slice(8); setWelcome(v); settingsSheet();
        toast(v === 'off' ? 'Welcome slides off' : v === 'once' ? 'Welcome slides will show next open' : 'Welcome slides show every open');
        break;
      }
      case 'welcome-show': closeSheet(); showWelcome(); break;
      case 'version-tap': {
        // Five quick taps on the version number turn the Preview section on or off (works in the home screen app too).
        const now = Date.now();
        versionTaps = now - lastTap < 1500 ? versionTaps + 1 : 1; lastTap = now;
        if (versionTaps >= 5) {
          versionTaps = 0;
          previewOn = !previewOn; ls.set(PREVIEW_KEY, previewOn ? '1' : null);
          if (!previewOn && mode !== 'real') { setMode('real'); break; }
          settingsSheet(); toast(previewOn ? 'Preview section on' : 'Preview section off');
        }
        break;
      }
      case 'backup': backup(); break;
      case 'restore': restoreInput.click(); break;
      case 'share-photos': sharePhotos(); break;
      case 'erase-all':
        if (confirm('Erase all lists, dates, training, goals and photos on this phone? This can’t be undone unless you have a backup.')) {
          data = emptyData(); save(); await photoDB.clear().catch(() => {}); await refreshPhotos(); closeSheet(); location.hash = '#/'; render(); toast('Everything erased');
        }
        break;
    }
  });

  // Re-draw when the app comes back to the front, so "today" and the countdowns stay right.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

  // ---------- Start ----------
  data = load();
  // A link like …/?name=Sam sets the name if none is saved yet, so it doesn't have to live in the code.
  try {
    const u = new URL(location.href), n = u.searchParams.get('name');
    if (n) {
      // Left in the address on purpose: a home screen icon added from this page keeps it, and the
      // home screen app has its own storage on iPhone, so it picks the name up again on first open.
      if (!data.name) data.name = n.trim().slice(0, 40);
    }
  } catch (e) { /* ignore */ }
  save();
  render();
  refreshPhotos().then(async () => {
    if (mode === 'full' && !data.photosSeeded) {
      for (let i = 0; i < 6; i++) await photoDB.put({ id: uid(), src: samplePhotoSrc(i), added: Date.now() + i }).catch(() => {});
      data.photosSeeded = true; save(); refreshPhotos();
    }
  });
  if (shouldShowWelcome()) showWelcome();

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
