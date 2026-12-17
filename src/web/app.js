/* Yojana Saathi: cross-lingual scheme search.
 * The only model call is POST /api/embed (BharatGen Param 2 Embedding), made once per new query.
 * Everything else (ranking, filters, tabs, "similar schemes", language labels, UI text) is plain math and rules. */
'use strict';

const LANGS = {
  en: ['English', 'English'], hi: ['Hindi', 'हिन्दी'], bn: ['Bengali', 'বাংলা'], ta: ['Tamil', 'தமிழ்'], te: ['Telugu', 'తెలుగు'],
  mr: ['Marathi', 'मराठी'], gu: ['Gujarati', 'ગુજરાતી'], kn: ['Kannada', 'ಕನ್ನಡ'], ml: ['Malayalam', 'മലയാളം'], pa: ['Punjabi', 'ਪੰਜਾਬੀ'],
  or: ['Odia', 'ଓଡ଼ିଆ'], as: ['Assamese', 'অসমীয়া'], ur: ['Urdu', 'اردو'], ne: ['Nepali', 'नेपाली'], sa: ['Sanskrit', 'संस्कृतम्'],
  kok: ['Konkani', 'कोंकणी'], mai: ['Maithili', 'मैथिली'], doi: ['Dogri', 'डोगरी'], brx: ['Bodo', 'बड़ो'], ks: ['Kashmiri', 'كٲشُر'],
  sd: ['Sindhi', 'سنڌي'], sat: ['Santali', 'ᱥᱟᱱᱛᱟᱲᱤ'], mni: ['Manipuri', 'ꯃꯩꯇꯩꯂꯣꯟ'],
};

// Unicode-script detection (a rule, not a model).
const SCRIPTS = [
  ['Devanagari', /[ऀ-ॿ]/g, ['hi', 'mr', 'ne', 'sa', 'kok', 'mai', 'doi', 'brx']],
  ['Bengali–Assamese', /[ঀ-৿]/g, ['bn', 'as']],
  ['Gurmukhi', /[਀-੿]/g, ['pa']],
  ['Gujarati', /[઀-૿]/g, ['gu']],
  ['Odia', /[଀-୿]/g, ['or']],
  ['Tamil', /[஀-௿]/g, ['ta']],
  ['Telugu', /[ఀ-౿]/g, ['te']],
  ['Kannada', /[ಀ-೿]/g, ['kn']],
  ['Malayalam', /[ഀ-ൿ]/g, ['ml']],
  ['Perso-Arabic', /[؀-ۿ]/g, ['ur', 'ks', 'sd']],
  ['Ol Chiki', /[᱐-᱿]/g, ['sat']],
  ['Meetei Mayek', /[ꯀ-꯿]/g, ['mni']],
  ['Latin', /[A-Za-z]/g, ['en']],
];
function detectScript(text) {
  let best = null, n = 0;
  for (const [name, re, langs] of SCRIPTS) {
    const c = (text.match(re) || []).length;
    if (c > n) { n = c; best = { script: name, langs }; }
  }
  return best || { script: 'Unknown', langs: [] };
}

const EXAMPLES = [
  'बारिश से मेरी फसल खराब हो गई',
  'என் அம்மாவுக்கு 70 வயது, பென்ஷன் கிடைக்குமா?',
  'আমার মেয়ের পড়াশোনার খরচ',
  'gas cylinder free milega kya',
];
const DROPS = [['Agriculture', '🌾'], ['Health', '🏥'], ['Housing', '🏠'], ['Students & Scholarships', '🎓'], ['Women & Child', '👩‍👧']];

// Similarity cut-offs, calibrated on evaluation/queries.json (see evaluation/RESULTS.md).
// Calibrated on evaluation/RESULTS.md: correct top-1 sims 0.53-0.81 (avg 0.69), out-of-scope max 0.42.
const CONF = { strong: 0.66, good: 0.50, floor: 0.48 };
const TOP_K = 6;

const $ = (s, el = document) => el.querySelector(s);
const state = { index: null, chunks: [], centroids: [], level: '', cat: '', ui: localStorage.getItem('ui') || 'en', lastQuery: '' };
const T = (k) => (I18N[state.ui] && I18N[state.ui][k]) || I18N.en[k] || k;

/* ---------- vectors ---------- */
function b64ToVec(b64, scale) {
  const bin = atob(b64);
  const v = new Float32Array(bin.length);
  for (let i = 0; i < bin.length; i++) { let b = bin.charCodeAt(i); if (b > 127) b -= 256; v[i] = b * scale; }
  return v;
}
function normalize(v) { let s = 0; for (const x of v) s += x * x; s = Math.sqrt(s) || 1; for (let i = 0; i < v.length; i++) v[i] /= s; return v; }
function dot(a, b) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; }

/* ---------- motion (decoration only) ---------- */
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FX = {
  target: 0, shown: 0, raf: 0,
  paint() {
    const n = $('#plNum'), b = $('#plBar');
    if (n) n.textContent = String(Math.round(FX.shown * 100)).padStart(3, '0');
    if (b) b.style.transform = `scaleX(${FX.shown})`;
  },
  progress(p) {                                   // 0..1 real load progress; the counter eases toward it
    FX.target = Math.max(FX.target, Math.min(1, p));
    if (REDUCED) { FX.shown = FX.target; FX.paint(); return; }
    if (FX.raf) return;
    const step = () => {
      FX.shown = Math.min(FX.target, FX.shown + Math.max(0.012, (FX.target - FX.shown) * 0.12));
      FX.paint();
      FX.raf = FX.shown < FX.target ? requestAnimationFrame(step) : 0;
    };
    FX.raf = requestAnimationFrame(step);
  },
  hidePreloader() {
    const pl = $('#preloader'); if (!pl || pl.dataset.leaving) return;
    pl.dataset.leaving = '1';
    FX.progress(1);
    if (REDUCED) { pl.remove(); return; }
    const t0 = performance.now();
    const wait = () => {                          // let the counter reach 100, but never wait more than ~0.9s
      if (FX.shown < 1 && performance.now() - t0 < 900) return requestAnimationFrame(wait);
      FX.shown = 1; FX.paint();
      setTimeout(() => { pl.classList.add('gone'); decode($('#hero h1'), T('h1'), 200); setTimeout(() => pl.remove(), 1000); }, 160);
    };
    requestAnimationFrame(wait);
  },
};
setTimeout(FX.hidePreloader, 2500);               // never block longer than this, even if loading stalls
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/<>-_+=*';
// Scramble Latin text into place; non-ASCII (Indic etc.) gets a blur-to-sharp fade so shaping stays intact.
function decode(el, text, delay = 0) {
  el.textContent = text;
  if (REDUCED || !text) return;
  if (/[^\x00-\x7F]/.test(text)) { el.classList.remove('soft-in'); void el.offsetWidth; el.classList.add('soft-in'); return; }
  const token = (el._dec = (el._dec || 0) + 1);
  const dur = Math.min(1100, 380 + text.length * 22), t0 = performance.now() + delay;
  const frame = (now) => {
    if (el._dec !== token) return;
    const k = Math.max(0, (now - t0) / dur);
    if (k >= 1) { el.textContent = text; return; }
    const fixed = Math.floor(k * text.length);
    let out = text.slice(0, fixed);
    for (let i = fixed; i < text.length; i++) {
      const ch = text[i];
      if (!/[A-Za-z0-9]/.test(ch)) { out += ch; continue; }     // keep spaces/punctuation so width barely shifts
      const g = GLYPHS[(Math.random() * 36) | 0];
      out += ch >= 'a' && ch <= 'z' ? g.toLowerCase() : g;
    }
    el.textContent = out;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

async function readJSONWithProgress(r) {
  const total = +r.headers.get('content-length') || 0;
  if (!r.body || !r.body.getReader || !total) { const j = await r.json(); FX.progress(1); return j; }
  const reader = r.body.getReader(), parts = []; let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length; FX.progress(got / total * 0.95);
  }
  const buf = new Uint8Array(got); let o = 0;
  for (const p of parts) { buf.set(p, o); o += p.length; }
  return JSON.parse(new TextDecoder().decode(buf));
}

async function loadIndex() {
  const r = await fetch('data/index.json');
  if (!r.ok) throw new Error('index.json missing: run src\\scripts\\build_index.ps1');
  const idx = await readJSONWithProgress(r);
  state.index = idx;
  state.chunks = idx.chunks.map((c) => ({ s: c.s, lang: c.lang, v: normalize(b64ToVec(c.v, c.sc)) }));
  state.centroids = idx.schemes.map(() => new Float32Array(idx.dims));
  for (const c of state.chunks) { const t = state.centroids[c.s]; for (let i = 0; i < t.length; i++) t[i] += c.v[i]; }
  state.centroids.forEach(normalize);
  return idx;
}

/* ---------- filters (rules, not AI) ---------- */
function passes(s) {
  const st = $('#stateSel').value;
  if (state.level && s.level !== state.level) return false;
  if (st && s.level === 'State' && s.state !== st) return false;
  if (state.cat && s.category !== state.cat) return false;
  return true;
}
function updateCount() {
  if (!state.index) return;
  const n = state.index.schemes.filter(passes).length;
  const el = $('#count');
  if (el.textContent !== String(n)) { el.textContent = n; el.classList.remove('roll'); void el.offsetWidth; el.classList.add('roll'); }
}

/* ---------- search ---------- */
async function embedQuery(text) {
  const key = 'emb:' + text;
  const hit = sessionStorage.getItem(key);
  if (hit) return { embedding: JSON.parse(hit), cached: true };
  const r = await fetch('api/embed', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ input: text }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.embedding) throw new Error(j.error || `embedding service unavailable (HTTP ${r.status})`);
  try { sessionStorage.setItem(key, JSON.stringify(j.embedding)); } catch (_) {}
  return j;
}

function rank(qv) {
  const schemes = state.index.schemes;
  const best = new Map();
  for (const c of state.chunks) {
    if (!passes(schemes[c.s])) continue;
    const sim = dot(qv, c.v);
    const cur = best.get(c.s);
    if (!cur || sim > cur.sim) best.set(c.s, { s: c.s, sim, lang: c.lang });
  }
  return [...best.values()].sort((a, b) => b.sim - a.sim);
}
function confLabel(sim) {
  if (sim >= CONF.strong) return [T('strong'), 'strong'];
  if (sim >= CONF.good) return [T('good'), 'good'];
  return [T('maybe'), 'maybe'];
}

/* ---------- action button: droplet melts in, then opens the official site ---------- */
function setupActionButton(btn, url) {
  const label = $('.ab-label', btn);
  label.textContent = T('official');
  btn.addEventListener('click', () => {
    if (btn.classList.contains('merged')) { window.open(url, '_blank', 'noopener'); return; }
    const w = window.open('about:blank', '_blank');           // opened inside the click so it isn't blocked
    btn.classList.add('merged'); btn.setAttribute('aria-busy', 'true');
    label.textContent = T('opening'); $('.ab-spin', btn).hidden = false;
    setTimeout(() => {
      if (w) { w.opener = null; w.location.href = url; } else window.open(url, '_blank', 'noopener');
      $('.ab-spin', btn).hidden = true; $('.ab-check', btn).hidden = false;
      label.textContent = T('opened'); btn.classList.add('done'); btn.removeAttribute('aria-busy');
    }, 650);
  });
}

/* ---------- rendering ---------- */
function glassBadge(word) {
  const b = document.createElement('span'); b.className = 'gbadge'; b.setAttribute('aria-label', word); b.setAttribute('role', 'note');
  const f = document.createElement('span'); f.className = 'flow'; f.setAttribute('aria-hidden', 'true');
  for (let k = 0; k < 6; k++) { const s = document.createElement('span'); s.textContent = word; f.appendChild(s); f.appendChild(document.createElement('i')); }
  b.appendChild(f); return b;
}
function renderCard(hit, qScript) {
  const s = state.index.schemes[hit.s];
  const el = $('#cardTpl').content.firstElementChild.cloneNode(true);
  el.querySelectorAll('[data-i18n]').forEach((n) => { n.textContent = T(n.dataset.i18n); });
  el.querySelector('.name').textContent = s.name;  // decoded in doSearch once the card is staggered in
  const [cl, cc] = confLabel(hit.sim);
  const m = el.querySelector('.match'); m.textContent = cl; m.classList.add(cc);
  const cross = qScript && !qScript.langs.includes(hit.lang);
  const meta = el.querySelector('.meta');
  const tags = [[s.level === 'State' ? s.state : T('t_central'), ''], [s.category, ''], [`similarity ${hit.sim.toFixed(3)}`, '']];
  if (cross) tags.push([`${T('matched_in')} ${LANGS[hit.lang]?.[0] || hit.lang} · ${T('cross')}`, 'xl']);
  for (const [t, c] of tags) { const sp = document.createElement('span'); sp.className = 'tag ' + c; sp.textContent = t; meta.appendChild(sp); }
  el.querySelector('.benefit').textContent = s.benefit || '';
  el.querySelector('.elig').textContent = T('who') + (s.eligibility || '');
  // Show the passage in the reader's chosen language when the scheme has it; else the passage that matched.
  const showLang = (state.ui !== 'en' && s.texts[state.ui]) ? state.ui : hit.lang;
  el.querySelector('.plabel').textContent = showLang === hit.lang
    ? `${T('matched_in')} ${LANGS[hit.lang]?.[1] || hit.lang}${cross ? ' · ' + T('cross') : ''}`
    : `${LANGS[showLang][1]} · (${T('matched_in')} ${LANGS[hit.lang]?.[1] || hit.lang})`;
  const pt = el.querySelector('.ptext'); pt.textContent = s.texts[showLang]; pt.lang = showLang;
  setupActionButton(el.querySelector('.action-btn'), s.url);
  el.querySelector('.share').href = 'https://wa.me/?text=' + encodeURIComponent(`${s.name}\n${s.benefit}\n${s.url}`);
  const box = el.querySelector('.extra');
  el.querySelector('.more').addEventListener('click', (e) => { box.hidden = !box.hidden; e.target.textContent = box.hidden ? T('more') : T('less'); });
  const drawer = el.querySelector('.drawer');
  el.querySelector('.langs').addEventListener('click', () => {
    drawer.innerHTML = '';
    for (const [lc, txt] of Object.entries(s.texts)) {
      if (lc === showLang) continue;
      const d = document.createElement('div'); d.className = 'alt';
      d.innerHTML = '<b></b><span></span>'; d.querySelector('b').textContent = LANGS[lc]?.[1] || lc; d.querySelector('span').textContent = txt;
      drawer.appendChild(d);
    }
  });
  el.querySelector('.similar').addEventListener('click', () => {
    drawer.innerHTML = '';
    const c = state.centroids[hit.s];
    const sims = state.centroids.map((v, i) => [i, i === hit.s ? -1 : dot(c, v)]).sort((a, b) => b[1] - a[1]).slice(0, 4);
    for (const [i, sim] of sims) {
      const row = document.createElement('div'); row.className = 'sim';
      row.innerHTML = '<span></span><span class="muted"></span>';
      row.children[0].textContent = state.index.schemes[i].name; row.children[1].textContent = sim.toFixed(2);
      row.addEventListener('click', () => window.open(state.index.schemes[i].url, '_blank', 'noopener'));
      drawer.appendChild(row);
    }
  });
  return el;
}

let searchSeq = 0;
async function doSearch(text) {
  text = text.trim();
  if (!text) return;
  if (!state.index) { $('#status').textContent = T('searching'); state.pending = text; return; }
  state.lastQuery = text; const my = ++searchSeq;
  const btn = $('#go'), status = $('#status'), out = $('#results');
  btn.disabled = true; $('.spinner', btn).hidden = false; $('.arrow', btn).hidden = true;
  $('#hero').classList.add('compact'); $('#chips').hidden = true; $('#widgets').hidden = true; hideDrops();
  const qs = detectScript(text);
  status.textContent = T('searching');
  out.innerHTML = '';
  try {
    const t0 = performance.now();
    const emb = await embedQuery(text);
    if (my !== searchSeq) return;
    const qv = normalize(Float32Array.from(emb.embedding));
    const ranked = rank(qv);
    const shown = ranked.filter((h) => h.sim >= CONF.floor).slice(0, TOP_K);
    const langsSearched = new Set(state.chunks.map((c) => c.lang)).size;
    status.innerHTML = '';
    const b = document.createElement('b'); b.textContent = `${shown.length} ${T('schemes')} ${T('found')}`; status.appendChild(b);
    status.append(` · ${state.chunks.length} passages · ${langsSearched} languages · ${Math.round(performance.now() - t0)} ms`);
    status.title = `${qs.script} script · ${emb.cached ? 'cached, 0 model calls' : '1 Param 2 Embedding call'}`;
    if (!shown.length || shown[0].sim < CONF.good) {
      const w = document.createElement('span'); w.className = 'warn'; w.textContent = T('notsure'); status.appendChild(w);
    }
    shown.forEach((h, i) => {
      const c = renderCard(h, qs); c.style.animationDelay = i * 90 + 'ms';
      decode(c.querySelector('.name'), state.index.schemes[h.s].name, i * 90 + 120);
      if (i === 0 && h.sim >= CONF.good) c.appendChild(glassBadge(T('best')));
      out.appendChild(c);
    });
    history.replaceState(null, '', '#q=' + encodeURIComponent(text));
  } catch (e) { if (my !== searchSeq) return;
    status.innerHTML = '';
    const w = document.createElement('span'); w.className = 'warn'; w.textContent = 'Search failed: ' + e.message; status.appendChild(w);
  } finally {
    if (my === searchSeq) btn.disabled = false; $('.spinner', btn).hidden = true; $('.arrow', btn).hidden = false;
  }
}
const rerun = () => { updateCount(); if (state.lastQuery) doSearch(state.lastQuery); };

/* ---------- components ---------- */
function initTabs() {
  const tabs = $('#levelTabs'), lens = $('.lens', tabs);
  const place = (btn) => { if (!btn || !btn.offsetWidth) return; lens.style.width = btn.offsetWidth + 'px'; lens.style.transform = `translateX(${btn.offsetLeft - 3}px)`; };
  tabs.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
    tabs.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    lens.classList.remove('moving'); void lens.offsetWidth; lens.classList.add('moving');
    place(b); state.level = b.dataset.v; rerun();
  }));
  tabs.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const bs = [...tabs.querySelectorAll('button')], i = bs.findIndex((x) => x.getAttribute('aria-checked') === 'true');
    const n = bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length]; n.click(); n.focus();
  });
  const relayout = () => place(tabs.querySelector('[aria-checked="true"]'));
  addEventListener('resize', relayout); requestAnimationFrame(relayout);
  return relayout;
}

let dropTimer = null;
function initDroplets() {
  const wrap = $('#droplets'), q = $('#q');
  DROPS.forEach(([cat, icon], i) => {
    const d = document.createElement('button'); d.type = 'button'; d.className = 'drop'; d.setAttribute('aria-label', cat);
    d.innerHTML = `<span></span><span class="tip"></span>`; d.children[0].textContent = icon; d.children[1].textContent = cat;
    d.dataset.i = i;
    d.addEventListener('click', () => { setLayer(cat, icon); hideDrops(); q.focus(); });
    wrap.appendChild(d);
  });
  const arm = () => { clearTimeout(dropTimer); if (!q.value.trim()) dropTimer = setTimeout(showDrops, 1200); };
  q.addEventListener('focus', arm); $('.search').addEventListener('pointerenter', arm);
  q.addEventListener('input', () => { if (q.value.trim()) hideDrops(); else arm(); });
  q.addEventListener('keydown', (e) => { if (e.key === 'Backspace' && !q.value && state.cat) setLayer('', ''); });
  $('#layerChip').addEventListener('click', () => setLayer('', ''));
}
function showDrops() {
  const wrap = $('#droplets'); if (wrap.classList.contains('out')) return;
  wrap.classList.add('out');
  // Bud sideways off the field's end when there is room, else drop below it.
  const r = $('.search').getBoundingClientRect(), side = innerWidth - r.right > DROPS.length * 56 + 20;
  $('#searchForm').classList.toggle('drops-below', !side);
  [...wrap.children].forEach((d, i) => {
    d.style.transitionDelay = i * 70 + 'ms';
    d.style.transform = side ? `translateX(${(i + 1) * 56 + 8}px) scale(1)` : `translate(${-i * 56}px, 58px) scale(1)`;
  });
}
function hideDrops() {
  clearTimeout(dropTimer);
  const wrap = $('#droplets'); wrap.classList.remove('out'); $('#searchForm').classList.remove('drops-below');
  [...wrap.children].forEach((d) => { d.style.transitionDelay = '0ms'; d.style.transform = 'translateX(0) scale(.3)'; });
}
function setLayer(cat, icon) {
  state.cat = cat;
  const chip = $('#layerChip'); chip.hidden = !cat; chip.textContent = cat ? `${icon} ${cat}` : '';
  rerun();
}

function initLangMenu() {
  const dd = $('#langDD'), trig = $('.dd-trigger', dd), menu = $('.dd-menu', dd);
  const close = () => { menu.hidden = true; dd.classList.remove('open'); trig.setAttribute('aria-expanded', 'false'); };
  for (const [code, t] of Object.entries(I18N)) {
    const it = document.createElement('button'); it.className = 'dd-item'; it.setAttribute('role', 'menuitemradio'); it.dataset.code = code;
    it.innerHTML = '<span></span><small></small>'; it.children[0].textContent = t.name; it.children[1].textContent = code.toUpperCase();
    it.addEventListener('click', () => { applyUI(code); close(); trig.focus(); });
    menu.appendChild(it);
  }
  trig.addEventListener('click', () => {
    if (!menu.hidden) return close();
    menu.hidden = false; dd.classList.add('open'); trig.setAttribute('aria-expanded', 'true');
    [...menu.children].forEach((c, i) => { c.style.animationDelay = 80 + i * 35 + 'ms'; });
    (menu.querySelector('[aria-checked="true"]') || menu.firstChild).focus();
  });
  menu.addEventListener('keydown', (e) => {
    const items = [...menu.children], i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    if (e.key === 'Escape') { close(); trig.focus(); }
  });
  document.addEventListener('click', (e) => { if (!dd.contains(e.target)) close(); });
}

let relayoutTabs = () => {};
function applyUI(code) {
  state.ui = I18N[code] ? code : 'en';
  localStorage.setItem('ui', state.ui);
  document.documentElement.lang = state.ui;
  document.querySelectorAll('body [data-i18n]').forEach((n) => { if (!n.closest('template')) n.textContent = T(n.dataset.i18n); });
  decode($('#hero h1'), T('h1'));
  $('#q').placeholder = T('placeholder');
  $('#langCur').textContent = I18N[state.ui].name;
  document.querySelectorAll('#langDD .dd-item').forEach((it) => it.setAttribute('aria-checked', String(it.dataset.code === state.ui)));
  renderDate(); renderWidgets();
  requestAnimationFrame(relayoutTabs);
  if (state.lastQuery) doSearch(state.lastQuery);
}

function renderDate() {
  const loc = { en: 'en-IN', hi: 'hi-IN', ta: 'ta-IN', bn: 'bn-IN', mr: 'mr-IN', te: 'te-IN' }[state.ui] || 'en-IN';
  const d = new Date();
  const parts = [d.toLocaleDateString(loc, { weekday: 'short' }), d.toLocaleDateString(loc, { day: 'numeric' }), d.toLocaleDateString(loc, { month: 'short' }), String(d.getFullYear())];
  const reel = $('#dateReel'); reel.innerHTML = '';
  parts.forEach((p, i) => { const w = document.createElement('span'); w.className = 'wheel'; const s = document.createElement('span'); s.textContent = p; s.style.animationDelay = i * 120 + 'ms'; w.appendChild(s); reel.appendChild(w); });
  reel.setAttribute('aria-label', d.toLocaleDateString(loc, { dateStyle: 'full' }));
}

// Updates card: what is in the index right now (facts about our own index, no claims about scheme dates).
function renderWidgets() {
  const d = new Date(), loc = { hi: 'hi-IN', ta: 'ta-IN', bn: 'bn-IN', mr: 'mr-IN', te: 'te-IN' }[state.ui] || 'en-IN';
  $('#wDay').textContent = d.toLocaleDateString(loc, { weekday: 'long' });
  $('#wDate').textContent = d.getDate();
  if (!state.index) return;
  const sch = state.index.schemes;
  $('#wSchemes').textContent = sch.length;
  $('#wLangs').textContent = new Set(state.chunks.map((c) => c.lang)).size;
  $('#wStates').textContent = new Set(sch.filter((s) => s.level === 'State').map((s) => s.state)).size;
  const colours = ['#ff9e3d', '#4fd1a1', '#5a8cff'];
  const picks = sch.filter((s) => s.level === 'State').slice(-2).concat(sch.filter((s) => s.level !== 'State').slice(-1));
  const ul = $('#wUpdates'); ul.innerHTML = '';
  picks.forEach((s, i) => {
    const li = document.createElement('li');
    li.innerHTML = '<span class="bar"></span><span><b></b><small></small></span>';
    li.querySelector('.bar').style.background = colours[i % 3];
    li.querySelector('b').textContent = s.name;
    li.querySelector('small').textContent = `${s.level === 'State' ? s.state : T('t_central')} · ${Object.keys(s.texts).map((l) => LANGS[l]?.[1] || l).join(' · ')}`;
    li.addEventListener('click', () => { $('#q').value = s.texts.en || s.name; doSearch($('#q').value); });
    ul.appendChild(li);
  });
}

function renderBrowse() {
  const sch = state.index.schemes, groups = {};
  sch.forEach((s) => (groups[s.category] = groups[s.category] || []).push(s));
  $('#browseSub').textContent = `${sch.length} schemes · ${state.chunks.length} passages`;
  const root = $('#browse'); root.innerHTML = '';
  for (const cat of Object.keys(groups).sort()) {
    const g = document.createElement('div'); g.className = 'bgroup glass';
    g.innerHTML = '<h3></h3><div class="bitems"></div>'; g.querySelector('h3').textContent = `${cat} (${groups[cat].length})`;
    for (const s of groups[cat]) {
      const a = document.createElement('a'); a.className = 'bitem'; a.href = s.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = s.name;
      g.querySelector('.bitems').appendChild(a);
    }
    root.appendChild(g);
  }
}

function initUI() {
  for (const t of EXAMPLES) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = t;
    b.addEventListener('click', () => { $('#q').value = t; grow(); doSearch(t); });
    $('#chips').appendChild(b);
  }
  const q = $('#q');
  const grow = () => { q.style.height = 'auto'; q.style.height = q.scrollHeight + 'px'; };
  q.addEventListener('input', grow);
  $('#searchForm').addEventListener('submit', (e) => { e.preventDefault(); doSearch(q.value); });
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); doSearch(q.value); } });
  $('#stateSel').addEventListener('change', rerun);
  document.querySelectorAll('[data-view]').forEach((t) => t.addEventListener('click', (e) => {
    e.preventDefault();
    const v = t.dataset.view;
    document.querySelectorAll('.seg').forEach((x) => x.classList.toggle('active', x.dataset.view === v));
    document.querySelectorAll('.view').forEach((x) => x.classList.toggle('active', x.id === 'view-' + v));
    requestAnimationFrame(relayoutTabs);  // the lens can't measure its tab while the search view is hidden
  }));
  // Cursor-follow light on result cards (CSS vars only).
  $('#results').addEventListener('pointermove', (e) => {
    const c = e.target.closest('.card'); if (!c) return;
    const r = c.getBoundingClientRect();
    c.style.setProperty('--mx', (e.clientX - r.left) + 'px'); c.style.setProperty('--my', (e.clientY - r.top) + 'px');
  });
  relayoutTabs = initTabs();
  initDroplets();
  initLangMenu();
  applyUI(state.ui);
}

(async function boot() {
  initUI();
  try {
    const idx = await loadIndex();
    const states = [...new Set(idx.schemes.filter((s) => s.level === 'State').map((s) => s.state))].sort();
    for (const s of states) $('#stateSel').add(new Option(s, s));
    $('#indexInfo').textContent = `Index: ${idx.schemes.length} schemes, ${state.chunks.length} passages, ${idx.dims}-d vectors from ${idx.model}, built ${idx.built}.`;
    renderBrowse(); updateCount(); renderWidgets();
    FX.hidePreloader();
    if (state.pending) { const p = state.pending; state.pending = null; doSearch(p); }
    const m = location.hash.match(/^#q=(.+)$/);
    if (m) { const q = decodeURIComponent(m[1]); $('#q').value = q; doSearch(q); }
  } catch (e) {
    $('#status').textContent = 'Could not load the scheme index: ' + e.message;
  }
  FX.hidePreloader();
})();
