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
  const APP_VERSION = 'Version 11';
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
    buy: [['Large suitcase', 'uk'], ['Bedding (twin XL)', 'us'], ['US phone plan', 'us']]
  };

  function emptyData() {
    return { version: 1, name: '', startedAt: iso(today()), dates: { classes: '', move: HALLS_DATE, training: '' }, hallsSeeded: true, admin: [], take: [], buy: [], sessions: [], goals: [], rowLog: [], quiz: {}, bucket: [], places: [], bucketNo: [], bucketV2: true, adminV2: true, lastBackup: null };
  }
  function withExamples(d) {
    const t = Date.now();
    d.take = EXAMPLES.take.map((text, i) => ({ id: uid(), text, done: false, example: true, created: t + i }));
    d.buy = EXAMPLES.buy.map(([text, where], i) => ({ id: uid(), text, where, done: false, example: true, created: t + i }));
    return d;
  }

  // Buy list is split into "in the UK before I go" and "in the US". Older items get a best guess from their words; she can move them.
  const US_WORDS = /\b(when i land|in the us|in the usa|in america|in new york|in nyc|on campus|target|bed bath|cvs|walgreens)\b/i;
  function fixBuyWhere(d) {
    if (!Array.isArray(d.buy)) d.buy = [];
    d.buy.forEach((x) => { if (x.where !== 'uk' && x.where !== 'us') x.where = US_WORDS.test((x.text || '') + ' ' + (x.note || '')) ? 'us' : 'uk'; });
  }
  const WHERE_NAMES = { uk: 'In the UK before I go', us: 'In the US' };
  let data;
  function load() {
    try {
      const raw = localStorage.getItem(storeKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        const d = Object.assign(emptyData(), parsed, { hallsSeeded: !!parsed.hallsSeeded, bucketV2: !!parsed.bucketV2, adminV2: !!parsed.adminV2 });
        d.dates = Object.assign({ classes: '', move: '', training: '' }, d.dates);
        if (!d.hallsSeeded) { if (!d.dates.move) d.dates.move = HALLS_DATE; d.hallsSeeded = true; }
        ['admin', 'take', 'buy', 'sessions', 'goals', 'rowLog', 'bucket', 'places'].forEach((k) => { if (!Array.isArray(d[k])) d[k] = []; });
        if (!d.quiz || typeof d.quiz !== 'object' || Array.isArray(d.quiz)) d.quiz = {};
        if (!Array.isArray(d.bucketNo)) d.bucketNo = [];
        migrateLists(d);
        fixBuyWhere(d);
        return d;
      }
    } catch (e) { /* start fresh */ }
    const fresh = mode === 'full' ? sampleFull() : withExamples(emptyData());
    // Preview copies borrow her name from the real data so they look like hers.
    if (mode !== 'real') { try { fresh.name = (JSON.parse(localStorage.getItem(KEY) || '{}').name) || ''; } catch (e) { /* ignore */ } }
    return fresh;
  }

  // 24 Dec: the bucket list now starts empty (suggestions instead) and admin has no examples.
  // Phones that already have the old starter items lose the untouched ones.
  const OLD_BUCKET = ['Bagel at Absolute Bagels', 'A slice at Joe’s Pizza', 'Cheesecake at Junior’s', 'Pastrami at Katz’s Delicatessen', 'Soul food at Sylvia’s in Harlem', 'A hot pretzel from a street cart',
    'Statue of Liberty and Ellis Island', 'Top of the Rock at sunset', 'The Met', 'The whispering gallery at Grand Central', 'Times Square at night', 'The Staten Island Ferry',
    'Walk across the Brooklyn Bridge', 'See a Broadway show', 'Ice skating at Rockefeller Center', 'Walk the High Line', 'A Yankees game in the Bronx', 'The Thanksgiving Day Parade',
    'Run the Central Park loop', 'Run around the Reservoir in Central Park', 'Run the Hudson River Greenway', 'Run across the Brooklyn Bridge at sunrise', 'Cheer on the NYC Marathon', 'First outing on the Harlem River'];
  function migrateLists(d) {
    if (!d.bucketV2) { d.bucket = d.bucket.filter((b) => b.done || b.photoId || !OLD_BUCKET.includes(b.text)); d.bucketV2 = true; }
    if (!d.adminV2) { d.admin = d.admin.filter((x) => !x.example); d.adminV2 = true; }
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
      ['Large suitcase', true, { note: 'For the flight out', where: 'uk' }], ['US phone plan', true, { where: 'us' }], ['Bedding (twin XL)', false, { where: 'us' }],
      ['Desk lamp', false, { where: 'us' }], ['Waterproof watch', false, { where: 'uk' }], ['Shower caddy', false, { where: 'us' }], ['Winter boots', false, { where: 'us' }],
      ['Travel pillow', false, { where: 'uk' }], ['Favourite UK snacks', false, { where: 'uk' }]
    ]);
    const week = [['Erg 3 × 20 min steady', 'Rate 20', 15400], ['Weights: legs and core', '45 min'], ['Erg 8 × 500m', '2 min rest'], ['Run 40 min easy', 'Zone 2'], ['Weights: upper body', '45 min'], ['Erg 2 × 6k', 'Rate 24'], ['Rest day', '']];
    const mon = mondayOf(t);
    for (let w = -2; w <= 2; w++) week.forEach(([title, detail, metres], i) => {
      const day = addDays(mon, w * 7 + i);
      x.sessions.push({ id: uid(), date: iso(day), title, detail, metres: metres || null, done: day < t && !(w === -1 && i === 3), created: now + w * 10 + i });
    });
    const res = (list) => list.map(([ago, value]) => ({ id: uid(), date: d(-ago), value }));
    x.quiz = {};
    for (let i = 1; i <= 5; i++) { const day = addDays(t, -i), qz = quizFor(day); if (qz) x.quiz[iso(day)] = { q: qz.i, pick: i === 3 ? (qz.q[2] + 1) % 3 : qz.q[2] }; }
    x.bucket = SUGGESTIONS.slice(0, 14).map((sg, i) => ({ id: uid(), cat: sg[0], text: sg[1], note: sg[2], lat: sg[3], lng: sg[4], sug: sg[1], done: i < 3, doneAt: i < 3 ? d(-(i + 2) * 5) : null, created: now + i }));
    x.bucketNo = [SUGGESTIONS[14][1]];
    x.rowLog = [
      { id: uid(), date: d(-40), metres: 210000, note: 'November training' },
      { id: uid(), date: d(-12), metres: 140000, note: 'Water outings' },
      { id: uid(), date: d(-3), metres: 16000, note: 'Long row on the Thames' }
    ];
    x.goals = [
      { id: uid(), name: '2k erg', kind: 'time', better: 'lower', unit: '', start: 451, target: 435, created: d(-75), results: res([[70, 451], [45, 447.2], [20, 444.8], [5, 442.1]]) },
      { id: uid(), name: 'Back squat (1 rep max)', kind: 'number', better: 'higher', unit: 'kg', start: 70, target: 80, created: d(-75), results: res([[60, 70], [30, 72.5], [6, 75]]) },
      { id: uid(), name: '5k run', kind: 'time', better: 'lower', unit: '', start: 1390, target: 1290, created: d(-60), results: res([[50, 1390], [12, 1361]]) },
      { id: uid(), name: '6k erg', kind: 'time', better: 'lower', unit: '', start: null, target: 1410, created: d(-20), results: [] }
    ];
    return x;
  }
  // Photos of her in Columbia that come with the app (files in the photos folder). Last in the list shows first.
  const BUILT_IN_PHOTOS = ['row2', 'nyc4b', 'nyc3b', 'nyc4a', 'nyc3a', 'nyc2b', 'nyc1b', 'nyc1a', 'nyc2a', 'row1'];
  const builtInId = (n) => 'built-in-' + n;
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
  let packTab = 'take', buyWhere = 'uk';
  function route() {
    const h = location.hash.replace(/^#\/?/, '');
    return ['admin', 'packing', 'training', 'goals', 'photos', 'row', 'bucket', 'map'].includes(h) ? h : 'home';
  }
  function render() {
    const r = route();
    const html = { home: renderHome, admin: renderAdmin, packing: renderPacking, training: renderTraining, goals: renderGoals, photos: renderPhotos, row: renderRow, bucket: renderBucket, map: renderMap }[r]();
    if (nyMap && r !== 'map') { nyMap.closePopup(); nyMap.stop(); nyMap.off(); nyMap.remove(); nyMap = null; }
    app.innerHTML = html;
    document.body.dataset.page = r;
    if (r === 'map') initMap();
    const add = $('#addbar');
    add.hidden = !(r === 'admin' || r === 'packing' || r === 'bucket');
    if (!add.hidden) {
      const inp = $('#add-text');
      inp.placeholder = r === 'bucket' ? 'Add your own…' : r === 'admin' ? 'Add a task…' : packTab === 'take' ? 'Add something to take…' : buyWhere === 'us' ? 'Add something to buy in the US…' : 'Add something to buy before you go…';
      $('#add-label').textContent = r === 'bucket' ? 'New bucket list idea' : r === 'admin' ? 'New admin task' : packTab === 'take' ? 'New thing to take' : buyWhere === 'us' ? 'New thing to buy in the US' : 'New thing to buy in the UK';
    }
  }
  window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

  // ---------- Home ----------
  function renderHome() {
    return (mode !== 'real' ? '<div class="preview-bar"><span><b>Preview:</b> ' + MODE_NAMES[mode] + '. Her data isn’t touched.</span><button type="button" data-action="mode-real">Back to real</button></div>' : '') +
      homeHeader() + quizCard() + bucketPreview() + nycNow() +
      adminPreview() +
      '<div class="grid2">' + listTile('take', BAG, 'To take', 'packed') + listTile('buy', SHOP, 'To buy', 'bought') + '</div>' +
      trainingPreview() + rowPreview() + goalsPreview() + photosPreview() +
      '<div class="foot"><p>' + backupText() + '</p><button class="btn small" type="button" data-action="backup">Back up</button></div>';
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
  function buyGroup(where) {
    const l = data.buy.filter((x) => x.where === where);
    const open = l.filter((x) => !x.done).sort((a, b) => (a.created || 0) - (b.created || 0));
    const done = l.filter((x) => x.done);
    return '<div class="buy-head"><h2 class="title-s">' + (where === 'uk' ? '🇬🇧 ' : '🇺🇸 ') + WHERE_NAMES[where] + '</h2><span class="m">' + done.length + '/' + l.length + '</span></div>' +
      (l.length ? '<div class="card list">' + open.map((x) => packRow('buy', x)).join('') + (done.length ? '<p class="done-head">Bought (' + done.length + ')</p>' + done.map((x) => packRow('buy', x)).join('') : '') + '</div>'
        : '<p class="empty">' + (where === 'uk' ? 'Things to get at home before you fly.' : 'Things to get once you’re in New York.') + '</p>');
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
      (packTab === 'buy' ? '<div class="chips buy-where" role="group" aria-label="Add new items to">' + ['uk', 'us'].map((w) => '<button class="chip' + (buyWhere === w ? ' on' : '') + '" type="button" data-action="buy-where" data-id="' + w + '" aria-pressed="' + (buyWhere === w) + '">Add to: ' + (w === 'uk' ? '🇬🇧 UK' : '🇺🇸 US') + '</button>').join('') + '</div>' + buyGroup('uk') + buyGroup('us') :
      l.length ? '<div class="card list">' + open.map((x) => packRow(packTab, x)).join('') + (done.length ? '<p class="done-head">' + word + ' (' + done.length + ')</p>' + done.map((x) => packRow(packTab, x)).join('') : '') + '</div>'
        : '<p class="empty">' + (packTab === 'take' ? 'Add the things coming with you from home.' : 'Add the things you still need to get.') + '</p>') +
      (ex ? '<p class="hint">Items marked Example are just to show how it works. <button class="link-btn" type="button" data-action="clear-examples" data-id="' + packTab + '">Remove examples</button></p>' : '');
  }
  function packForm(list, x) {
    openSheet('<form id="pack-form" novalidate><h2>Edit item</h2>' +
      '<div class="field"><label for="pf-text">Item</label><input id="pf-text" name="text" required value="' + esc(x.text) + '"></div>' +
      '<div class="field"><label for="pf-note">Note (optional)</label><input id="pf-note" name="note" placeholder="' + (list === 'take' ? 'e.g. hand luggage' : 'e.g. buy when I land') + '" value="' + esc(x.note || '') + '"></div>' +
      '<div class="field"><label for="pf-list">List</label><select id="pf-list" name="list"><option value="take"' + (list === 'take' ? ' selected' : '') + '>To take</option><option value="buy-uk"' + (list === 'buy' && x.where !== 'us' ? ' selected' : '') + '>To buy in the UK before I go</option><option value="buy-us"' + (list === 'buy' && x.where === 'us' ? ' selected' : '') + '>To buy in the US</option></select></div>' +
      '<div class="btn-row"><button class="btn" type="button" data-action="close-sheet">Cancel</button><button class="btn primary" type="submit">Save</button></div>' +
      '<button class="btn danger" type="button" data-action="delete-item" data-list="' + list + '" data-id="' + x.id + '">Delete item</button></form>', (root) => {
      const f = $('#pack-form', root);
      f.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const text = f.text.value.trim(); if (!text) return;
        Object.assign(x, { text, note: f.note.value.trim(), example: false });
        const to = f.list.value === 'take' ? 'take' : 'buy';
        if (to === 'buy') x.where = f.list.value === 'buy-us' ? 'us' : 'uk'; else delete x.where;
        if (to !== list) { data[list] = data[list].filter((y) => y !== x); data[to].push(x); }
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
    else if (r === 'bucket') { item.cat = bucketFilter !== 'all' ? bucketFilter : 'do'; item.note = ''; data.bucket.push(item); toast('Added to ' + catName(item.cat) + '. Tap it to change the type.'); }
    else { if (packTab === 'buy') item.where = buyWhere; data[packTab].push(item); }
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
      '<div class="field"><label for="sf-metres">Metres rowed (optional)</label><input id="sf-metres" name="metres" inputmode="numeric" placeholder="' + (guessMetres(s.title + ' ' + s.detail) ? 'Worked out: ' + guessMetres(s.title + ' ' + s.detail) : 'e.g. 15000') + '" value="' + (s.metres != null ? esc(s.metres) : '') + '"></div>' +
      '<p class="hint">Counts towards Row to New York once the session is ticked off.</p>' +
      (isNew ? '<div class="field"><label for="sf-repeat">Repeat weekly</label><select id="sf-repeat" name="repeat"><option value="0">Just this once</option>' + [2, 4, 6, 8, 10, 12].map((n) => '<option value="' + (n - 1) + '">For ' + n + ' weeks</option>').join('') + '</select></div>' : '') +
      '<p class="error" id="sf-error" hidden></p>' +
      '<div class="btn-row"><button class="btn" type="button" data-action="close-sheet">Cancel</button><button class="btn primary" type="submit">Save</button></div>' +
      (isNew ? '' : '<button class="btn danger" type="button" data-action="delete-session" data-id="' + s.id + '">Delete session</button>') + '</form>', (root) => {
      const f = $('#session-form', root);
      f.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const title = f.title.value.trim(), date = f.date.value;
        if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { const e = $('#sf-error', root); e.textContent = !title ? 'Add what the session is.' : 'Pick a date.'; e.hidden = false; return; }
        const mt = String(f.metres.value).replace(/[,\s]/g, '');
        const rec = { date, title, detail: f.detail.value.trim(), metres: /^\d+$/.test(mt) ? Number(mt) : null };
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

  // ---------- Row to New York ----------
  // Ticked-off sessions with metres, plus any extra metres she logs, move a boat from Reading to New York.
  const ROUTE = (window.ATLANTIC && window.ATLANTIC.route) || [[0, 0, 0], [1, 0, 6064]];
  const ROUTE_KM = ROUTE[ROUTE.length - 1][2];
  const PLACES = [[0, 'Reading'], [12, 'Henley'], [22, 'Marlow'], [37, 'Windsor'], [75, 'London'], [140, 'the Thames Estuary'], [218, 'Dover'],
    [421, 'the Isle of Wight'], [710, 'the Lizard in Cornwall'], [990, 'the south of Ireland'], [3030, 'the middle of the Atlantic'],
    [4310, 'Newfoundland'], [5000, 'Nova Scotia'], [5700, 'Nantucket'], [ROUTE_KM, 'New York']];
  // Reads metres from a session name: "Erg 8 × 500m" → 4000, "2 × 6k" → 12000. Pace and split mentions don't count.
  function guessMetres(text) {
    const t = String(text || '').toLowerCase().replace(/(\d),(\d{3})/g, '$1$2').replace(/\/\s*\d+\s*m\b/g, ' ');
    if (/\b(run|jog|bike|cycle|swim|weights?|gym|lift|core|yoga)\b/.test(t) && !/\b(erg|row|rowing|water|outing|scull|paddle)\b/.test(t)) return 0;
    let m = 0;
    t.replace(/(?:(\d+)\s*[x×]\s*)?(\d+(?:\.\d+)?)\s*(km|k|m)\b(?!\s*(?:pace|split|\/))/g, (all, reps, n, u) => {
      const one = parseFloat(n) * (u === 'm' ? 1 : 1000);
      if (u === 'm' && one < 100) return all;
      m += one * (reps ? Number(reps) : 1);
      return all;
    });
    return Math.round(m);
  }
  const sessionMetres = (s) => (s.metres != null && s.metres !== '' ? Number(s.metres) || 0 : guessMetres(s.title + ' ' + (s.detail || '')));
  function rowTotals() {
    const entries = data.sessions.filter((s) => s.done).map((s) => ({ date: s.date, m: sessionMetres(s) }))
      .concat(data.rowLog.map((r) => ({ date: r.date, m: Number(r.metres) || 0 }))).filter((e) => e.m > 0);
    const metres = entries.reduce((a, e) => a + e.m, 0);
    const km = metres / 1000, frac = Math.min(1, km / ROUTE_KM);
    // Pace from the last 4 weeks, to say where she'd be by move-in day.
    const since = iso(addDays(today(), -28));
    const recent = entries.filter((e) => e.date >= since && e.date <= iso(today())).reduce((a, e) => a + e.m, 0);
    return { metres, km, frac, perDay: recent / 28 / 1000 };
  }
  const placeAt = (km) => { let p = PLACES[0]; PLACES.forEach((x) => { if (km >= x[0]) p = x; }); return p; };
  const nextPlace = (km) => PLACES.find((x) => x[0] > km);
  const UK_KM = 700;
  function routePoint(route, km) {
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1], b = route[i];
      if (km <= b[2]) { const f = (km - a[2]) / Math.max(0.001, b[2] - a[2]); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, i]; }
    }
    const l = route[route.length - 1]; return [l[0], l[1], route.length];
  }
  const fmtKm = (km) => (km <= 0 ? '0' : km < 10 ? km.toFixed(1) : Math.round(km).toLocaleString('en-GB'));
  // Two maps: a close-up of the Thames and the Channel while she's in English waters, then the whole Atlantic.
  function rowMap(km, opts) {
    opts = opts || {};
    const close = !opts.atlantic && km < UK_KM && window.UK_MAP;
    const m = close ? window.UK_MAP : window.ATLANTIC || { h: 157, land: '', route: ROUTE };
    const route = m.route, h = m.h, p = routePoint(route, Math.min(km, ROUTE_KM));
    const line = (pts) => pts.map((q, i) => (i ? 'L' : 'M') + q[0] + ' ' + q[1]).join('');
    const done = route.slice(0, p[2]).concat([[p[0], p[1]]]);
    const start = route[0], end = route[route.length - 1];
    const lbl = (x, y, t, anchor) => '<text x="' + x + '" y="' + y + '"' + (anchor ? ' text-anchor="' + anchor + '"' : '') + ' class="row-lbl">' + t + '</text>';
    const labels = !opts.labels ? '' : close
      ? lbl(start[0] - 4, start[1] + 12, 'Reading', 'middle') + lbl(258, 30, 'London') + lbl(end[0] + 4, end[1] - 6, '→ New York')
      : lbl(start[0] - 4, start[1] - 6, 'Reading', 'end') + lbl(end[0] + 5, end[1] + 12, 'New York');
    return '<svg class="row-map" viewBox="0 0 340 ' + h + '" role="img" aria-label="Map from Reading to New York, ' + fmtKm(km) + ' km rowed">' +
      '<rect width="340" height="' + h + '" fill="#CFE2EE"/><path d="' + m.land + '" fill="#FBFDFE" stroke="#A9CBE0" stroke-width="0.6" stroke-linejoin="round"/>' +
      '<path d="' + line(route) + '" fill="none" stroke="#1D4F91" stroke-width="1.3" stroke-dasharray="2 2.5" opacity="0.6"/>' +
      '<path d="' + line(done) + '" fill="none" stroke="#1D4F91" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle cx="' + start[0] + '" cy="' + start[1] + '" r="2.6" fill="#0F2A4A"/>' + (close ? '' : '<circle cx="' + end[0] + '" cy="' + end[1] + '" r="3" fill="#0F2A4A"/>') + labels +
      '<g transform="translate(' + p[0].toFixed(1) + ' ' + p[1].toFixed(1) + ')"><circle r="7.5" fill="#fff" stroke="#0F2A4A" stroke-width="1.2"/>' +
      '<path d="M-4.5 0.8 h9 l-1.6 2.2 h-5.8z" fill="#0F2A4A"/><path d="M-4 -0.6 l8 -2.2" stroke="#1D4F91" stroke-width="1.1" stroke-linecap="round"/></g></svg>';
  }
  function rowWhere(km) {
    if (km >= ROUTE_KM) return 'Made it to New York!';
    if (km <= 0) return 'Moored in Reading, ready to go';
    const at = placeAt(km), nx = nextPlace(km);
    return (at[0] === 0 ? 'Just left Reading' : 'Past ' + at[1]) + (nx ? ' · ' + fmtKm(nx[0] - km) + ' km to ' + nx[1] : '');
  }
  function rowPreview() {
    const r = rowTotals();
    return '<section class="section"><div class="section-head"><h2 class="title-m">Row to New York</h2><a href="#/row">' + fmtKm(r.km) + ' km</a></div>' +
      '<a class="card row-card" href="#/row">' + rowMap(r.km) + '<span class="row-where">' + rowWhere(r.km) + '</span></a></section>';
  }
  function renderRow() {
    const r = rowTotals(), mv = cd('move');
    let pace = '';
    if (r.km >= ROUTE_KM) pace = 'You rowed the whole way. Brilliant.';
    else if (r.perDay > 0.05) {
      const daysLeft = Math.ceil((ROUTE_KM - r.km) / r.perDay);
      if (mv && mv.days > 0 && daysLeft > mv.days) pace = 'At your pace over the last 4 weeks, you’ll be near ' + placeAt(r.km + r.perDay * mv.days)[1] + ' by move-in day.';
      else pace = 'At your pace over the last 4 weeks, you’ll reach New York on ' + fullDate(addDays(today(), daysLeft)) + (mv && mv.days > 0 ? ', before move-in day.' : '.');
    } else pace = 'Tick off sessions with metres in them, or add metres here, and the boat starts moving.';
    const logs = data.rowLog.slice().sort((a, b) => (a.date < b.date ? 1 : -1));
    return '<a class="back" href="#/">‹ Home</a><div><h1 class="title-l">Row to New York</h1><p class="sub">From Reading down the Thames and across the Atlantic. About ' + fmtKm(ROUTE_KM) + ' km.</p></div>' +
      '<div class="card row-card big">' + rowMap(r.km, { labels: true }) + '</div>' +
      '<div class="grid2"><div class="card mini"><span class="lbl">Rowed</span><span class="val">' + fmtKm(r.km) + '<small>km</small></span><span class="when">' + (Math.round(r.frac * 1000) / 10) + '% of the way</span></div>' +
      '<div class="card mini"><span class="lbl">To go</span><span class="val">' + fmtKm(Math.max(0, ROUTE_KM - r.km)) + '<small>km</small></span><span class="when">to New York</span></div></div>' +
      '<div class="card pad"><p style="font-weight:600">' + rowWhere(r.km) + '</p><p class="hint" style="margin-top:6px">' + pace + '</p></div>' +
      '<button class="btn primary" type="button" data-action="add-metres">+ Add metres</button>' +
      '<p class="hint">Ticked-off training sessions count by themselves when they have metres, like “Erg 8 × 500m” or “2 × 6k”. Add the metres to a session to count timed pieces. Add metres here for anything else.</p>' +
      (logs.length ? '<section class="section"><div class="section-head"><h2 class="title-m">Extra metres</h2></div><div class="card list">' + logs.map((x) =>
        '<div class="item"><div class="item-body"><span class="t">' + Number(x.metres).toLocaleString('en-GB') + ' m</span><span class="m">' + fullDate(parseISO(x.date)) + (x.note ? ' · ' + esc(x.note) : '') + '</span></div>' +
        '<button class="link-btn" type="button" data-action="delete-metres" data-id="' + x.id + '">Delete</button></div>').join('') + '</div></section>' : '');
  }
  function metresForm() {
    openSheet('<form id="metres-form" novalidate><h2>Add metres</h2>' +
      '<div class="field"><label for="mf-m">Metres</label><input id="mf-m" name="metres" inputmode="numeric" placeholder="e.g. 12000"></div>' +
      '<div class="field"><label for="mf-date">Date</label><input id="mf-date" name="date" type="date" value="' + iso(today()) + '"></div>' +
      '<div class="field"><label for="mf-note">Note (optional)</label><input id="mf-note" name="note" placeholder="e.g. Water outing, or metres from last month"></div>' +
      '<p class="error" id="mf-error" hidden></p>' +
      '<div class="btn-row"><button class="btn" type="button" data-action="close-sheet">Cancel</button><button class="btn primary" type="submit">Add</button></div></form>', (root) => {
      const f = $('#metres-form', root);
      setTimeout(() => f.metres.focus(), 50);
      f.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const m = Math.round(Number(String(f.metres.value).replace(/[,\s]/g, '').replace(/k$/i, '000')));
        if (!(m > 0) || m > 2000000) { const e = $('#mf-error', root); e.textContent = 'Type the metres as a number, like 12000.'; e.hidden = false; return; }
        const before = rowTotals().km;
        data.rowLog.push({ id: uid(), date: /^\d{4}-\d{2}-\d{2}$/.test(f.date.value) ? f.date.value : iso(today()), metres: m, note: f.note.value.trim() });
        save(); closeSheet(); render(); rowToast(before);
      });
    });
  }
  // Says when the boat passes a place.
  function rowToast(beforeKm) {
    const r = rowTotals(), a = placeAt(beforeKm), b = placeAt(r.km);
    if (b[0] > a[0]) toast(b[0] >= ROUTE_KM ? 'You’ve rowed to New York!' : 'Your boat just passed ' + b[1] + '!');
    else toast('+' + fmtKm(r.km - beforeKm) + ' km towards New York');
  }

  // ---------- New York right now ----------
  const NY = { name: 'New York', tz: 'America/New_York', lat: 40.7128, lon: -74.006 };
  const HOME = { name: 'Reading', tz: 'Europe/London', lat: 51.4543, lon: -0.9781 };
  const WEATHER_KEY = KEY + '-weather', WEATHER_OFF_KEY = KEY + '-weather-off';
  const weatherOn = () => ls.get(WEATHER_OFF_KEY) !== '1';
  const clockText = (tz) => { try { return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' }).format(new Date()); } catch (e) { return '--:--'; } };
  const dayText = (tz) => { try { return new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short' }).format(new Date()); } catch (e) { return ''; } };
  function tzOffset(tz) {
    try {
      const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date());
      const g = (t) => Number(parts.find((p) => p.type === t).value);
      return (Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute')) - Math.floor(Date.now() / 60000) * 60000) / 3600000;
    } catch (e) { return 0; }
  }
  function behindText() {
    const h = Math.round(tzOffset(HOME.tz) - tzOffset(NY.tz));
    return h > 0 ? 'New York is ' + plural(h, 'hour') + ' behind' : 'Same time';
  }
  // WMO weather codes, as Open-Meteo returns them.
  function weatherWord(code, isDay) {
    const c = Number(code);
    if (c === 0) return [isDay ? '☀️' : '🌙', 'Clear'];
    if (c <= 2) return [isDay ? '🌤️' : '☁️', 'Partly cloudy'];
    if (c === 3) return ['☁️', 'Cloudy'];
    if (c === 45 || c === 48) return ['🌫️', 'Foggy'];
    if (c >= 51 && c <= 57) return ['🌦️', 'Drizzle'];
    if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82)) return ['🌧️', 'Rain'];
    if ((c >= 71 && c <= 77) || c === 85 || c === 86) return ['🌨️', 'Snow'];
    if (c >= 95) return ['⛈️', 'Thunder'];
    return ['', ''];
  }
  let weatherBusy = false;
  function readWeather() { try { return JSON.parse(ls.get(WEATHER_KEY) || 'null'); } catch (e) { return null; } }
  // Asks Open-Meteo for the weather in the two cities. Only the two cities' map positions are sent, nothing of hers.
  function refreshWeather(force) {
    if (!weatherOn() || weatherBusy || !navigator.onLine) return;
    const w = readWeather();
    if (!force && w && Date.now() - w.at < 20 * 60000) return;
    weatherBusy = true;
    fetch('https://api.open-meteo.com/v1/forecast?latitude=' + NY.lat + ',' + HOME.lat + '&longitude=' + NY.lon + ',' + HOME.lon + '&current=temperature_2m,weather_code,is_day&timezone=auto')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('weather'))))
      .then((j) => {
        const pick = (x) => ({ t: x.current.temperature_2m, code: x.current.weather_code, day: x.current.is_day });
        ls.set(WEATHER_KEY, JSON.stringify({ at: Date.now(), ny: pick(j[0]), home: pick(j[1]) }));
        if (route() === 'home') render();
      })
      .catch(() => { /* keep the last weather we had */ })
      .finally(() => { weatherBusy = false; });
  }
  function cityCell(c, wx, showF) {
    const [ico, word] = wx ? weatherWord(wx.code, wx.day) : ['', ''];
    return '<div class="city"><span class="lbl">' + c.name + '</span><span class="clock" data-tz="' + c.tz + '">' + clockText(c.tz) + '</span>' +
      '<span class="wx">' + (wx ? ico + ' ' + Math.round(wx.t) + '°C' + (showF ? ' · ' + Math.round(wx.t * 9 / 5 + 32) + '°F' : '') + ' <span class="muted">' + word + '</span>' : '<span class="muted">' + dayText(c.tz) + '</span>') + '</span></div>';
  }
  function nycNow() {
    const w = weatherOn() ? readWeather() : null, fresh = w && Date.now() - w.at < 6 * 3600000;
    return '<section class="section"><div class="section-head"><h2 class="title-m">New York right now</h2></div>' +
      '<div class="card nyc-now">' + cityCell(NY, fresh ? w.ny : null, true) + cityCell(HOME, fresh ? w.home : null, false) +
      '<p class="nyc-foot">' + behindText() + (fresh ? ' · Weather: Open-Meteo' : '') + '</p></div></section>';
  }
  // Keeps the clocks ticking without redrawing the page.
  setInterval(() => document.querySelectorAll('.clock[data-tz]').forEach((el) => { el.textContent = clockText(el.dataset.tz); }), 15000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && route() === 'home') { render(); refreshWeather(); } });

  // ---------- New home header ----------
  // A drawn New York skyline with one slim line for the nearest date. Tapping it opens all the countdowns.
  const DATE_WORDS = { classes: 'to your first class', move: 'to move-in', training: 'to first training' };
  function nextDate() {
    return ['move', 'classes', 'training'].map((k) => Object.assign({ key: k }, cd(k) || {})).filter((x) => x.days > 0).sort((a, b) => a.days - b.days)[0];
  }
  function homeHeader() {
    const n = nextDate();
    const line = n ? '<span class="hh-n">' + n.days + '</span><span class="hh-w">' + (n.days === 1 ? 'day ' : 'days ') + DATE_WORDS[n.key] + '</span>'
      : '<span class="hh-w">Add your dates</span>';
    return '<header class="home-hero"><div class="hh-top"><div><p class="eyebrow">Countdown to</p><h1 class="title-xl">Columbia</h1>' +
      (data.name ? '<p class="sub">' + esc(data.name) + ' · New York</p>' : '') + '</div>' +
      '<button class="icon-btn" type="button" data-action="settings" aria-label="Settings and backup">' + GEAR + '</button></div>' +
      '<button class="hh-line" type="button" data-action="all-dates"><span class="hh-main">' + line + '</span><span class="hh-more">All dates ›</span></button></header>';
  }
  function datesSheet() {
    openSheet('<div class="sheet-body"><h2>Countdowns</h2><div class="dates-list">' + ['move', 'classes', 'training'].map((k) => {
      const c = cd(k);
      return '<button class="date-row" type="button" data-action="edit-date" data-id="' + k + '"><span><b>' + COUNTDOWNS[k].label + '</b><small>' + (c ? fullDate(c.date) : 'Tap to add the date') + '</small></span>' +
        '<span class="date-num">' + (c ? (c.days > 0 ? c.days + '<small> days</small>' : esc(daysText(c.days))) : 'TBC') + '</span></button>';
    }).join('') + '</div><p class="hint">Tap a date to change it.</p>' +
      '<button class="btn" type="button" data-action="close-sheet">Done</button></div>');
  }

  // ---------- Daily New York quiz ----------
  // One question a day, the same for everyone, starting from the first on Christmas Day 2026.
  // Her answers live in data.quiz as { 'YYYY-MM-DD': { q: question number, pick: answer index } }.
  const QUIZ_START = new Date(2026, 11, 25);
  function quizFor(day) {
    const list = window.QUIZ || [];
    if (!list.length) return null;
    const n = daysBetween(QUIZ_START, day), i = ((n % list.length) + list.length) % list.length;
    return { i, num: n + 1, q: list[i] };
  }
  function quizStreak() {
    const has = (d) => !!data.quiz[iso(d)];
    let d = today();
    if (!has(d)) d = addDays(d, -1);
    let s = 0;
    while (has(d)) { s++; d = addDays(d, -1); }
    let best = 0, run = 0;
    Object.keys(data.quiz).sort().forEach((k, i, arr) => {
      run = i && daysBetween(parseISO(arr[i - 1]), parseISO(k)) === 1 ? run + 1 : 1;
      best = Math.max(best, run);
    });
    return { now: s, best };
  }
  function quizCard() {
    const t = today(), qz = quizFor(t);
    if (!qz) return '';
    const [question, opts, right, fact] = qz.q, ans = data.quiz[iso(t)], st = quizStreak();
    const answered = ans && ans.q === qz.i;
    const streak = st.now ? '<span class="streak">🔥 ' + st.now + '-day streak</span>' : '';
    const optHtml = opts.map((o, k) => {
      let cls = 'quiz-opt';
      if (answered) cls += k === right ? ' right' : k === ans.pick ? ' wrong' : ' dim';
      return '<button class="' + cls + '" type="button" data-action="quiz-answer" data-id="' + k + '"' + (answered ? ' disabled' : '') + '><span class="ql">' + 'ABC'[k] + '</span><span>' + esc(o) + '</span>' + (answered && k === right ? '<span class="qtick">✓</span>' : '') + '</button>';
    }).join('');
    const mon = mondayOf(t);
    const week = DOW.map((dn, k) => {
      const d = addDays(mon, k), done = !!data.quiz[iso(d)];
      return '<span class="qd"><small>' + dn.charAt(0) + '</small><i class="' + (done ? 'on' : d > t ? 'future' : '') + '">' + (done ? CHECK : '') + '</i></span>';
    }).join('');
    const after = answered ? '<div class="quiz-fact"><p class="qres ' + (ans.pick === right ? 'ok' : 'no') + '">' + (ans.pick === right ? 'Correct!' : 'Not quite. It’s ' + esc(opts[right]) + '.') + '</p><p>' + esc(fact) + '</p></div>' +
      '<div class="quiz-week">' + week + '</div><p class="hint" style="text-align:center">Come back tomorrow for ' + (qz.num >= 0 ? 'question ' + (qz.num + 1) : 'another') + '.' + (st.best > 1 ? ' Best streak: ' + st.best + ' days.' : '') + '</p>'
      : '<p class="hint">One question a day. Answer to keep your streak going.</p>';
    return '<section class="section"><div class="section-head"><h2 class="title-m">Daily New York quiz</h2></div>' +
      '<div class="card quiz"><div class="quiz-head"><p class="eyebrow">' + (qz.num >= 1 ? 'Question ' + qz.num : 'Practice question') + '</p>' + streak + '</div>' +
      '<p class="quiz-q">' + esc(question) + '</p>' + optHtml + after + '</div></section>';
  }
  function answerQuiz(k) {
    const t = iso(today()), qz = quizFor(today());
    if (!qz || data.quiz[t]) return;
    data.quiz[t] = { q: qz.i, pick: k };
    save(); render();
    const st = quizStreak();
    toast(k === qz.q[2] ? (st.now > 1 ? 'Correct! ' + st.now + ' days in a row' : 'Correct!') : (st.now > 1 ? 'Streak kept: ' + st.now + ' days' : 'Answer saved'));
  }

  // ---------- New York bucket list ----------
  // Starts empty. "Get suggestions" offers ideas one by one: she adds the ones she likes and says no to the rest.
  // Every item can have a pin on the New York map (lat/lng).
  const BUCKET_CATS = [['eat', 'Eat'], ['see', 'See'], ['do', 'Do'], ['run', 'Run & row']];
  const SUGGESTIONS = [
    ['eat', 'Bagel at Absolute Bagels', 'Broadway near 108th, close to campus', 40.8025, -73.9671],
    ['see', 'Top of the Rock at sunset', '', 40.7593, -73.9794],
    ['do', 'Walk across the Brooklyn Bridge', '', 40.7061, -73.9969],
    ['run', 'Run the Central Park loop', 'About 6 miles', 40.7812, -73.9665],
    ['eat', 'Pastrami at Katz’s Delicatessen', 'Lower East Side. Hang on to your ticket', 40.7223, -73.9874],
    ['see', 'Statue of Liberty and Ellis Island', '', 40.6892, -74.0445],
    ['do', 'See a Broadway show', '', 40.7590, -73.9866],
    ['run', 'Run around the Reservoir in Central Park', 'About 1.6 miles', 40.7856, -73.9628],
    ['eat', 'A slice at Joe’s Pizza', 'Carmine Street', 40.7305, -74.0021],
    ['see', 'The Met', '', 40.7794, -73.9632],
    ['do', 'Walk the High Line', '', 40.7480, -74.0048],
    ['run', 'First outing on the Harlem River', '', 40.8735, -73.9145],
    ['eat', 'Cheesecake at Junior’s', 'Brooklyn', 40.6901, -73.9817],
    ['see', 'The whispering gallery at Grand Central', 'Outside the Oyster Bar', 40.7527, -73.9772],
    ['do', 'Ice skating at Rockefeller Center', 'Winter', 40.7587, -73.9787],
    ['run', 'Run the Hudson River Greenway', '', 40.7870, -73.9850],
    ['eat', 'Soul food at Sylvia’s in Harlem', '', 40.8086, -73.9446],
    ['see', 'Times Square at night', '', 40.7580, -73.9855],
    ['do', 'A Yankees game in the Bronx', '', 40.8296, -73.9262],
    ['run', 'Cheer on the NYC Marathon', 'First Sunday in November. The finish is in Central Park', 40.7724, -73.9770],
    ['eat', 'A cookie from Levain Bakery', 'Upper West Side', 40.7799, -73.9802],
    ['see', 'The Staten Island Ferry', 'Free, with a great view', 40.7013, -74.0130],
    ['do', 'The Thanksgiving Day Parade', 'It ends at Macy’s in Herald Square', 40.7505, -73.9884],
    ['run', 'Run along Riverside Park', 'Just west of campus', 40.8010, -73.9720],
    ['eat', 'Lunch at Chelsea Market', '', 40.7424, -74.0060],
    ['see', 'The 9/11 Memorial', '', 40.7115, -74.0134],
    ['do', 'A day at Coney Island', '', 40.5755, -73.9707],
    ['see', 'The American Museum of Natural History', '', 40.7813, -73.9740],
    ['do', 'A picnic on Sheep Meadow in Central Park', '', 40.7716, -73.9750],
    ['eat', 'A burger from the first Shake Shack', 'Madison Square Park', 40.7414, -73.9882],
    ['see', 'The Flatiron Building', '', 40.7411, -73.9897],
    ['do', 'The winter village in Bryant Park', 'Winter', 40.7536, -73.9832],
    ['see', 'The Cathedral of St John the Divine', 'Next door to campus', 40.8038, -73.9619],
    ['eat', 'A hot pretzel from a street cart', '', null, null]
  ];
  const COLUMBIA = [40.8075, -73.9626];
  let bucketFilter = 'all', pickOffset = 0, bucketPhotoFor = null, sugOffset = 0;
  function bucketPick() {
    const open = data.bucket.filter((x) => !x.done);
    if (!open.length) return null;
    return open[(daysBetween(QUIZ_START, today()) * 7 + pickOffset + open.length * 100) % open.length];
  }
  const catName = (c) => (BUCKET_CATS.find((x) => x[0] === c) || ['', 'Do'])[1];
  const sugLeft = () => SUGGESTIONS.filter((s) => !data.bucket.some((b) => b.sug === s[1]) && !data.bucketNo.includes(s[1]));
  function startCard() {
    return '<div class="pick"><p class="eyebrow">Your New York bucket list</p><p class="pick-t">Places to eat, see and run when you get there</p>' +
      '<p class="pick-n">Get some ideas to choose from, or add your own.</p>' +
      '<div class="btn-row"><button class="btn pick-another" type="button" data-action="bucket-suggest">💡 Get suggestions</button><a class="btn pick-done" href="#/bucket">Add my own</a></div></div>';
  }
  function pickCard() {
    if (!data.bucket.length) return startCard();
    const p = bucketPick();
    if (!p) return '<div class="card pad"><p style="font-weight:600">You’ve done the lot. Add some more!</p></div>';
    return '<div class="pick"><p class="eyebrow">Picked for you · ' + catName(p.cat) + '</p><p class="pick-t">' + esc(p.text) + '</p>' + (p.note ? '<p class="pick-n">' + esc(p.note) + '</p>' : '') +
      '<div class="btn-row"><button class="btn pick-another" type="button" data-action="bucket-another">🎲 Pick another</button><button class="btn pick-done" type="button" data-action="bucket-toggle" data-id="' + p.id + '">I’ve done it</button></div></div>';
  }
  function bucketRow(x) {
    const ph = x.photoId && photos.find((p) => p.id === x.photoId);
    return '<div class="item' + (x.done ? ' done' : '') + '">' + check(x.done, 'bucket-toggle', x.id, x.text) +
      '<button class="item-body" type="button" data-action="bucket-edit" data-id="' + x.id + '"><span class="t">' + esc(x.text) + '</span><span class="m"><span class="cat cat-' + x.cat + '">' + catName(x.cat) + '</span>' +
      (x.lat != null ? '<span class="pin-mark" title="On the map">📍</span>' : '') +
      (x.done && x.doneAt ? ' Done ' + shortDate(parseISO(x.doneAt)) : x.note ? ' ' + esc(x.note) : '') + '</span></button>' +
      (ph ? '<button class="bthumb" type="button" data-action="view-photo" data-id="' + ph.id + '"><img src="' + ph.src + '" alt="Photo from that day"></button>' : '') + '</div>';
  }
  function bucketPreview() {
    const all = data.bucket, done = all.filter((x) => x.done).length, p = bucketPick();
    const more = all.filter((x) => !x.done && (!p || x.id !== p.id)).slice(0, 2);
    return '<section class="section"><div class="section-head"><h2 class="title-m">New York bucket list</h2><a href="#/bucket">' + (all.length ? done + ' of ' + all.length + ' done' : 'Open') + '</a></div>' +
      pickCard() + (more.length ? '<div class="card list">' + more.map(bucketRow).join('') + '</div>' : '') +
      '<div class="btn-row"><a class="btn" href="#/map">🗺️ New York map</a>' + (all.length ? '<button class="btn" type="button" data-action="bucket-suggest">💡 Suggestions</button>' : '<a class="btn" href="#/bucket">Open the list</a>') + '</div></section>';
  }
  function renderBucket() {
    const all = data.bucket, done = all.filter((x) => x.done).length;
    const chips = [['all', 'All']].concat(BUCKET_CATS).map(([k, l]) => '<button class="chip' + (bucketFilter === k ? ' on' : '') + '" type="button" data-action="bucket-filter" data-id="' + k + '" aria-pressed="' + (bucketFilter === k) + '">' + l + '</button>').join('');
    const groups = BUCKET_CATS.filter(([k]) => bucketFilter === 'all' || bucketFilter === k).map(([k, l]) => {
      const items = all.filter((x) => x.cat === k).sort((a, b) => (a.done - b.done) || (a.created - b.created));
      return items.length ? '<section class="section"><p class="flabel">' + l + '</p><div class="card list">' + items.map(bucketRow).join('') + '</div></section>' : '';
    }).join('');
    return '<a class="back" href="#/">‹ Home</a><div><h1 class="title-l">New York bucket list</h1><p class="sub">' + (all.length ? plural(all.length, 'idea') + ' · ' + done + ' done' : 'Empty for now') + '</p></div>' +
      (all.length ? bar(done / all.length) : '') + pickCard() +
      (all.length ? '<div class="btn-row"><a class="btn" href="#/map">🗺️ See the map</a><button class="btn" type="button" data-action="bucket-suggest">💡 Suggestions</button></div>' +
        '<div class="chips">' + chips + '</div>' + (groups || '<p class="empty">Nothing of this type yet.</p>') : '') +
      '<p class="hint">Add your own with the bar at the bottom. Tap one to edit it or put it on the map.</p>';
  }
  // Suggestions, a few at a time. Add puts it on the list (with its map pin), No thanks hides it for good.
  function suggestSheet() {
    const left = sugLeft();
    const start = left.length ? sugOffset % left.length : 0;
    const shown = left.slice(start, start + 4).concat(left.slice(0, Math.max(0, start + 4 - left.length))).slice(0, Math.min(4, left.length));
    openSheet('<div class="sheet-body"><h2>Suggestions</h2>' +
      (shown.length ? '<p class="hint">Add the ones you like. They go on your list and on the map.</p><div class="sug-list">' + shown.map((s) =>
        '<div class="sug"><div class="sug-body"><span class="cat cat-' + s[0] + '">' + catName(s[0]) + '</span><b>' + esc(s[1]) + '</b>' + (s[2] ? '<small>' + esc(s[2]) + '</small>' : '') + '</div>' +
        '<div class="sug-btns"><button class="btn small" type="button" data-action="sug-no" data-id="' + esc(s[1]) + '">No thanks</button><button class="btn small primary" type="button" data-action="sug-add" data-id="' + esc(s[1]) + '">+ Add</button></div></div>').join('') + '</div>' +
        '<p class="hint">' + plural(left.length, 'idea') + ' left.</p>' + (left.length > 4 ? '<button class="btn" type="button" data-action="sug-more">🔄 Show me different ones</button>' : '')
        : '<p class="hint" style="font-size:15px">That’s all the suggestions. Add your own any time with the bar on the bucket list page.</p>') +
      (data.bucketNo.length ? '<button class="link-btn" type="button" data-action="sug-reset" style="align-self:center">Bring back the ' + plural(data.bucketNo.length, 'one') + ' I said no to</button>' : '') +
      '<button class="btn primary" type="button" data-action="close-sheet">Done</button></div>');
  }
  function addSuggestion(text) {
    const s = SUGGESTIONS.find((x) => x[1] === text);
    if (!s || data.bucket.some((b) => b.sug === text)) return;
    data.bucket.push({ id: uid(), cat: s[0], text: s[1], note: s[2], lat: s[3], lng: s[4], sug: s[1], done: false, created: Date.now() });
    save(); render(); suggestSheet(); toast('Added: ' + s[1]);
  }
  function bucketForm(x, at) {
    const isNew = !x;
    x = x || { text: '', cat: bucketFilter !== 'all' ? bucketFilter : 'do', note: '', lat: at ? at[0] : null, lng: at ? at[1] : null };
    openSheet('<form id="bucket-form" novalidate><h2>' + (isNew ? 'Add to bucket list' : 'Edit') + '</h2>' +
      '<div class="field"><label for="bf-text">What</label><input id="bf-text" name="text" required value="' + esc(x.text) + '" placeholder="e.g. Brunch in the West Village"></div>' +
      '<div class="field"><label for="bf-cat">Type</label><select id="bf-cat" name="cat">' + BUCKET_CATS.map(([k, l]) => '<option value="' + k + '"' + (x.cat === k ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></div>' +
      '<div class="field"><label for="bf-note">Note (optional)</label><input id="bf-note" name="note" value="' + esc(x.note || '') + '" placeholder="Where, when, who with"></div>' +
      (isNew && at ? '<p class="hint">📍 Pinned where you tapped on the map.</p>' : '') +
      '<div class="btn-row"><button class="btn" type="button" data-action="close-sheet">Cancel</button><button class="btn primary" type="submit">Save</button></div>' +
      (isNew ? '' : '<button class="btn" type="button" data-action="bucket-place" data-id="' + x.id + '">📍 ' + (x.lat != null ? 'Move its pin on the map' : 'Put it on the map') + '</button>' +
        (x.done ? '<button class="btn" type="button" data-action="bucket-photo" data-id="' + x.id + '">' + (x.photoId ? 'Change the photo' : 'Add a photo') + '</button>' : '') +
        '<button class="btn danger" type="button" data-action="bucket-delete" data-id="' + x.id + '">Delete</button>') + '</form>', (root) => {
      const f = $('#bucket-form', root);
      if (isNew) setTimeout(() => f.text.focus(), 50);
      f.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const text = f.text.value.trim();
        if (!text) { f.text.focus(); return; }
        if (isNew) data.bucket.push({ id: uid(), cat: f.cat.value, text, note: f.note.value.trim(), lat: x.lat, lng: x.lng, done: false, created: Date.now() });
        else Object.assign(x, { text, cat: f.cat.value, note: f.note.value.trim() });
        save(); closeSheet(); render(); toast(isNew ? 'Added' : 'Saved');
      });
    });
  }
  function toggleBucket(id) {
    const x = data.bucket.find((b) => b.id === id);
    if (!x) return;
    x.done = !x.done; x.doneAt = x.done ? iso(today()) : null;
    save(); render();
    if (x.done) {
      openSheet('<div class="sheet-body"><h2>Nice one!</h2><p class="hint" style="font-size:15px">“' + esc(x.text) + '” is ticked off. Add a photo from that day?</p>' +
        '<div class="btn-row"><button class="btn" type="button" data-action="close-sheet">Not now</button><button class="btn primary" type="button" data-action="bucket-photo" data-id="' + x.id + '">Add a photo</button></div></div>');
    }
  }

  // ---------- New York map ----------
  // Leaflet (lib/leaflet) with OpenStreetMap's standard tiles. Only map squares of New York are fetched.
  let nyMap = null, mapPlacing = null, mapAdding = false;
  function renderMap() {
    const placing = mapPlacing && (data.bucket.find((b) => b.id === mapPlacing) || data.places.find((b) => b.id === mapPlacing));
    const pinned = data.bucket.filter((b) => b.lat != null).length + data.places.length;
    const msg = placing ? 'Tap the map where “' + esc(placing.text || placing.name) + '” is.' : mapAdding ? 'Tap the map to drop a pin for a new place.' : '';
    return '<a class="back" href="#/">‹ Home</a><div><h1 class="title-l">New York map</h1><p class="sub">' + plural(pinned, 'place') + ' on the map · ★ is Columbia</p></div>' +
      (msg ? '<div class="map-msg"><span>' + msg + '</span><button type="button" data-action="map-cancel">Cancel</button></div>' : '') +
      '<div class="map-wrap"><div id="ny-map" class="ny-map' + (msg ? ' placing' : '') + '"></div><p id="map-offline" class="map-offline" hidden>The streets need an internet connection. Your pins still work.</p></div>' +
      (msg ? '' : '<button class="btn primary" type="button" data-action="map-add">📍 Drop a pin for a new place</button>') +
      '<div class="map-key">' + BUCKET_CATS.map(([k, l]) => '<span><i class="dot-' + k + '"></i>' + l + '</span>').join('') + '<span><i class="dot-done"></i>Done</span><span><i class="dot-place"></i>My places</span></div>' +
      '<p class="hint">Pin anything: your halls, the boathouse, a favourite café. Tick “Add to my bucket list” if it’s somewhere you want to go. Tap a pin to see or change it. Map © OpenStreetMap contributors.</p>';
  }
  // A pin for any place. Ticking "Add to my bucket list" makes it a bucket list item instead (same pin, on the list too).
  function placeForm(pl, at) {
    const isNew = !pl;
    pl = pl || { name: '', note: '', lat: at[0], lng: at[1] };
    openSheet('<form id="place-form" novalidate><h2>' + (isNew ? 'New place' : 'Edit place') + '</h2>' +
      '<div class="field"><label for="pf-name">Name</label><input id="pf-name" name="name" required value="' + esc(pl.name) + '" placeholder="e.g. My halls, the boathouse, best coffee"></div>' +
      '<div class="field"><label for="pf-note">Note (optional)</label><input id="pf-note" name="note" value="' + esc(pl.note || '') + '"></div>' +
      '<label class="check-line"><input type="checkbox" name="bucket"> Add to my bucket list</label>' +
      '<div class="field" id="pf-catf" hidden><label for="pf-cat">Type</label><select id="pf-cat" name="cat">' + BUCKET_CATS.map(([k, l]) => '<option value="' + k + '"' + (k === 'do' ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></div>' +
      '<div class="btn-row"><button class="btn" type="button" data-action="close-sheet">Cancel</button><button class="btn primary" type="submit">Save</button></div>' +
      (isNew ? '' : '<button class="btn" type="button" data-action="bucket-place" data-id="' + pl.id + '">📍 Move its pin</button><button class="btn danger" type="button" data-action="place-delete" data-id="' + pl.id + '">Delete</button>') + '</form>', (root) => {
      const f = $('#place-form', root);
      if (isNew) setTimeout(() => f.name.focus(), 50);
      f.bucket.addEventListener('change', () => { $('#pf-catf', root).hidden = !f.bucket.checked; });
      f.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const name = f.name.value.trim();
        if (!name) { f.name.focus(); return; }
        if (f.bucket.checked) {
          data.bucket.push({ id: uid(), cat: f.cat.value, text: name, note: f.note.value.trim(), lat: pl.lat, lng: pl.lng, done: false, created: Date.now() });
          if (!isNew) data.places = data.places.filter((x) => x.id !== pl.id);
        } else if (isNew) data.places.push({ id: uid(), name, note: f.note.value.trim(), lat: pl.lat, lng: pl.lng, created: Date.now() });
        else Object.assign(pl, { name, note: f.note.value.trim() });
        save(); closeSheet(); render(); toast(f.bucket.checked ? 'Added to your bucket list' : 'Place saved');
      });
    });
  }
  function initMap() {
    if (nyMap) { nyMap.closePopup(); nyMap.stop(); nyMap.off(); nyMap.remove(); nyMap = null; }
    const el = document.getElementById('ny-map');
    if (!el || !window.L) { if (el) el.innerHTML = '<p class="empty" style="padding:16px">The map couldn’t load.</p>'; return; }
    nyMap = L.map(el, { zoomControl: true, attributionControl: true }).setView([40.765, -73.975], 12);
    // OpenStreetMap's own tiles: free, no key, credit shown on the map. If they can't load (no signal),
    // the pins still work and a small note says the streets will appear when back online.
    let tileFails = 0, tileOk = 0;
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(nyMap);
    tiles.on('tileload', () => { tileOk++; const n = document.getElementById('map-offline'); if (n) n.hidden = true; });
    tiles.on('tileerror', () => { tileFails++; if (tileFails >= 3 && !tileOk) { const n = document.getElementById('map-offline'); if (n) n.hidden = false; } });
    L.marker(COLUMBIA, { icon: L.divIcon({ className: 'pin-cu', html: '★', iconSize: [30, 30] }), title: 'Columbia' }).addTo(nyMap).bindPopup('<b>Columbia</b><br>Home from August');
    const pts = [COLUMBIA];
    data.bucket.filter((b) => b.lat != null).forEach((b) => {
      const m = L.marker([b.lat, b.lng], { icon: L.divIcon({ className: 'pin pin-' + (b.done ? 'done' : b.cat), html: b.done ? '✓' : '', iconSize: [22, 22] }), title: b.text }).addTo(nyMap);
      m.bindPopup('<b>' + esc(b.text) + '</b>' + (b.note ? '<br>' + esc(b.note) : '') + '<br><button type="button" class="link-btn" data-action="bucket-edit" data-id="' + b.id + '">Open</button>');
      pts.push([b.lat, b.lng]);
    });
    data.places.forEach((pl) => {
      const m = L.marker([pl.lat, pl.lng], { icon: L.divIcon({ className: 'pin pin-place', html: '', iconSize: [22, 22] }), title: pl.name }).addTo(nyMap);
      m.bindPopup('<b>' + esc(pl.name) + '</b>' + (pl.note ? '<br>' + esc(pl.note) : '') + '<br><button type="button" class="link-btn" data-action="place-edit" data-id="' + pl.id + '">Open</button>');
      pts.push([pl.lat, pl.lng]);
    });
    if (pts.length > 1) nyMap.fitBounds(pts, { padding: [30, 30], maxZoom: 14, animate: false });
    nyMap.on('click', (ev) => {
      const at = [Number(ev.latlng.lat.toFixed(5)), Number(ev.latlng.lng.toFixed(5))];
      if (mapPlacing) {
        const b = data.bucket.find((x) => x.id === mapPlacing) || data.places.find((x) => x.id === mapPlacing); mapPlacing = null;
        if (b) { b.lat = at[0]; b.lng = at[1]; save(); toast('Pinned: ' + (b.text || b.name)); }
        render();
      } else if (mapAdding) {
        mapAdding = false; render(); placeForm(null, at);
      }
    });
    setTimeout(() => nyMap && nyMap.invalidateSize(), 60);
  }

  // A clock face showing the time now in a city, for the welcome slides.
  function clockFace(c) {
    const [h, m] = clockText(c.tz).split(':').map(Number);
    const hand = (deg, len, w, col) => '<line x1="50" y1="50" x2="' + (50 + len * Math.sin(deg * Math.PI / 180)).toFixed(1) + '" y2="' + (50 - len * Math.cos(deg * Math.PI / 180)).toFixed(1) + '" stroke="' + col + '" stroke-width="' + w + '" stroke-linecap="round"/>';
    let ticks = '';
    for (let i = 0; i < 12; i++) ticks += '<line x1="50" y1="9" x2="50" y2="' + (i % 3 ? 13 : 16) + '" stroke="#0F2A4A" stroke-width="' + (i % 3 ? 1.5 : 2.5) + '" transform="rotate(' + i * 30 + ' 50 50)"/>';
    return '<figure><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" fill="#EAF2FA" stroke="#B9D9EB" stroke-width="4"/>' + ticks +
      hand(((h % 12) + m / 60) * 30, 24, 4.5, '#0F2A4A') + hand(m * 6, 34, 3, '#1D4F91') + '<circle cx="50" cy="50" r="3.5" fill="#E0323E"/></svg>' +
      '<figcaption>' + c.name + '<b>' + clockText(c.tz) + '</b></figcaption></figure>';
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
    const forItem = bucketPhotoFor; bucketPhotoFor = null;
    let firstId = null;
    for (const f of files) {
      try { const id = uid(); await photoDB.put({ id, src: await shrink(f), added: Date.now() + n }); firstId = firstId || id; n++; } catch (e) { /* skip files that aren't images */ }
    }
    // A photo added from the bucket list is linked to that item, and also goes in the gallery.
    const it = forItem && data.bucket.find((b) => b.id === forItem);
    if (it && firstId) { it.photoId = firstId; save(); }
    await refreshPhotos();
    toast(n ? (it ? 'Photo added to “' + it.text + '” and the gallery' : plural(n, 'photo') + ' added') : 'Couldn’t read those files');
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
      '<p class="flabel" style="margin-top:6px">Weather</p>' +
      '<div class="chips"><button class="chip' + (weatherOn() ? ' on' : '') + '" type="button" data-action="weather-toggle" aria-pressed="' + weatherOn() + '">' + (weatherOn() ? 'Weather on' : 'Weather off') + '</button></div>' +
      '<p class="hint">Shows the weather in New York and Reading from Open-Meteo, a free weather service. Only those two cities are looked up. Nothing of yours is sent.</p>' +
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
  const SKY = '#B9D9EB', GOLD = '#FFC857', RED = '#E0323E', DEEP = '#16365C';
  const WL_ART = {
    countdown: '<svg viewBox="0 0 300 170" aria-hidden="true">' +
      '<rect x="80" y="20" width="140" height="132" rx="16" fill="#EAF2FA"/><rect x="80" y="20" width="140" height="34" rx="16" fill="' + RED + '"/><rect x="80" y="40" width="140" height="14" fill="' + RED + '"/>' +
      '<rect x="110" y="10" width="8" height="22" rx="4" fill="' + SKY + '"/><rect x="182" y="10" width="8" height="22" rx="4" fill="' + SKY + '"/>' +
      '<text x="150" y="44" text-anchor="middle" font-family="Inter, sans-serif" font-weight="700" font-size="12" letter-spacing="2" fill="#fff">DAYS TO GO</text>' +
      '<text x="150" y="122" text-anchor="middle" font-family="DM Serif Display, Georgia, serif" font-size="64" fill="#0F2A4A">' + '{{days}}' + '</text>' +
      '<path d="M236 60l3 8 8 3-8 3-3 8-3-8-8-3 8-3z M58 104l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="' + GOLD + '"/></svg>',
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
      { photo: 'row2', kicker: 'A present for you', title: 'Merry Christmas' + nm, body: 'Here’s your own countdown to Columbia. Everything for the big move, in one place. Have a quick look round.' },
      { art: 'countdown', kicker: 'Countdowns', title: 'Every day closer', body: 'Days to go until you move into halls, classes start and your first training. Add the dates still to come as you find them out.' },
      { photo: 'row1', kicker: 'Arrive ready', title: 'Summer training', body: 'Plan your weeks, tick off sessions, and set goals for move-in day to see if you’re on track.' },
      { art: 'row', kicker: 'Every metre counts', title: 'Row to New York', body: 'Your training moves a little boat from Reading, down the Thames and across the Atlantic. How far can you get before move-in day?' },
      { art: 'safe', kicker: 'All yours', title: 'Kept on your phone', body: 'Your lists and photos stay on this phone, nowhere else. Tap Back up now and then to keep a copy safe.' },
      { art: 'nyc', kicker: 'Every day', title: 'A bit of New York', body: 'The time and weather in New York next to home, a daily New York quiz, and a bucket list for when you get there. Then all that’s left is getting there.' }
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
        (s.photo ? '<div class="wl-photo' + (s.photo.startsWith('row') ? ' wide' : '') + '"><img src="photos/' + s.photo + '.jpg" alt=""></div>'
          : s.art === 'row' ? '<div class="wl-art wl-map">' + rowMap(rowTotals().km, { atlantic: true, labels: true }) + '</div>'
          : s.art === 'nyc' ? '<div class="wl-art wl-clocks">' + clockFace(NY) + clockFace(HOME) + '</div>'
          : '<div class="wl-art">' + WL_ART[s.art].replace('{{days}}', c && c.days > 0 ? c.days : 'TBC') + '</div>') +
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
      if (!p || typeof p.src !== 'string' || !/^(data:image\/(jpeg|png|webp|gif);base64,|photos\/[a-z0-9-]+\.jpg$)/.test(p.src)) continue;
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
    data = Object.assign(emptyData(), d, { bucketV2: !!d.bucketV2, adminV2: !!d.adminV2 });
    data.dates = Object.assign({ classes: '', move: '', training: '' }, d.dates);
    ['rowLog', 'bucket', 'places'].forEach((k) => { if (!Array.isArray(data[k])) data[k] = []; });
    fixBuyWhere(data);
    if (!data.quiz || typeof data.quiz !== 'object' || Array.isArray(data.quiz)) data.quiz = {};
    if (!Array.isArray(data.bucketNo)) data.bucketNo = [];
    migrateLists(data);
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
      case 'buy-where': buyWhere = id === 'us' ? 'us' : 'uk'; render(); break;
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
      case 'toggle-session': {
        const s = data.sessions.find((x) => x.id === id);
        if (s) {
          const before = rowTotals().km;
          s.done = !s.done; save(); render();
          if (s.done) { if (sessionMetres(s) > 0) rowToast(before); else toast('Nice work'); }
        }
        break;
      }
      case 'add-metres': metresForm(); break;
      case 'all-dates': datesSheet(); break;
      case 'quiz-answer': answerQuiz(Number(id)); break;
      case 'bucket-another': pickOffset++; render(); break;
      case 'bucket-toggle': toggleBucket(id); break;
      case 'bucket-edit': { const x = data.bucket.find((b) => b.id === id); if (x) bucketForm(x); break; }
      case 'bucket-filter': bucketFilter = id; render(); break;
      case 'bucket-suggest': sugOffset = 0; suggestSheet(); break;
      case 'sug-add': addSuggestion(id); break;
      case 'sug-no': if (!data.bucketNo.includes(id)) data.bucketNo.push(id); save(); suggestSheet(); break;
      case 'sug-more': sugOffset += 4; suggestSheet(); break;
      case 'sug-reset': data.bucketNo = []; save(); suggestSheet(); break;
      case 'bucket-place': mapPlacing = id; mapAdding = false; closeSheet(); if (route() === 'map') render(); else location.hash = '#/map'; break;
      case 'map-add': mapAdding = true; mapPlacing = null; render(); break;
      case 'place-edit': { const pl = data.places.find((x) => x.id === id); if (pl) placeForm(pl); break; }
      case 'place-delete':
        if (confirm('Delete this place from the map?')) { data.places = data.places.filter((x) => x.id !== id); save(); closeSheet(); render(); toast('Deleted'); }
        break;
      case 'map-cancel': mapAdding = false; mapPlacing = null; render(); break;
      case 'bucket-photo': bucketPhotoFor = id; closeSheet(); photoInput.click(); break;
      case 'bucket-delete':
        if (confirm('Delete this from the bucket list?')) { data.bucket = data.bucket.filter((b) => b.id !== id); save(); closeSheet(); render(); toast('Deleted'); }
        break;
      case 'delete-metres':
        if (confirm('Delete these metres?')) { data.rowLog = data.rowLog.filter((x) => x.id !== id); save(); render(); toast('Deleted'); }
        break;
      case 'weather-toggle': ls.set(WEATHER_OFF_KEY, weatherOn() ? '1' : null); if (weatherOn()) refreshWeather(true); settingsSheet(); render(); break;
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
  refreshWeather();
  refreshPhotos().then(async () => {
    // Adds the built-in photos once. If she deletes one later it stays deleted.
    if (!data.builtInPhotosAdded) {
      const have = new Set(photos.map((p) => p.id)), base = Date.now();
      for (let i = 0; i < BUILT_IN_PHOTOS.length; i++) {
        const n = BUILT_IN_PHOTOS[i];
        if (!have.has(builtInId(n))) await photoDB.put({ id: builtInId(n), src: 'photos/' + n + '.jpg', added: base + i }).catch(() => {});
      }
      data.builtInPhotosAdded = true; save(); refreshPhotos();
    }
  });
  if (shouldShowWelcome()) showWelcome();

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
