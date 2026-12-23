// Modul televizor: scară mare, ceas, ecran care nu adoarme, navigare din telecomandă
// și un pilot automat care ține imaginea vie când nu se uită nimeni la comenzi.
// Parametri: ?tv pornește modul, ?tv=0 îl oprește, ?auto=5 scurtează așteptarea pilotului (secunde, implicit 45).
import { RAD, R_KM, alertCode, sane, gcDist, posAt } from './info.js';
import { wrap } from './scene.js';

const doc = document.documentElement, $ = i => document.getElementById(i), Q = new URLSearchParams(location.search);
const WAIT = (+Q.get('auto') || 45) * 1000, HIDE = 5000;
const IS_TV = /Tizen|Web0S|WebOS\.TV|CrKey|\bAFT[A-Z0-9]+\b|BRAVIA|GoogleTV|\bTV\b|SMART-TV|SmartTV/.test(navigator.userAgent);
const HEAVY = /^(A388|A124|A225|B74|B52|C17|C5M|E3|K35|A400|C919|MD11|A35K|B77W)/;

let app = null, last = performance.now(), lock = null, state = '', until = 0, next = 0, tick = 0, shown = [], px = null;

export const tv = {
  on: false,
  auto: false,  // pilotul automat e la comandă acum
  own: false,   // adevărat cât timp pilotul automat apelează el însuși funcțiile aplicației
  mine: null,   // avionul ales de pilotul automat, nu de om sau de voce

  init(a) {
    app = a;
    const saved = app.load('tv', null);
    this.on = Q.has('tv') ? Q.get('tv') !== '0' : saved ?? IS_TV;
    this.apply();
    for (const t of ['pointerdown', 'wheel', 'keydown', 'touchstart']) addEventListener(t, () => this.poke(), { capture: true, passive: true });
    // browserul trimite pointermove și când se mișcă pagina sub cursor, așa că verific poziția
    addEventListener('pointermove', e => { const p = e.clientX + ',' + e.clientY; if (px !== null && p !== px) this.poke(); px = p; }, { capture: true, passive: true });
    addEventListener('keydown', walk);
    for (const t of ['pointerdown', 'wheel']) $('sheet').addEventListener(t, () => this.claim(), { passive: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) awake(); });
  },
  set(on, gesture) {
    this.on = on; app.save('tv', on); this.poke(); this.apply(); app.size(); this.poke();
    if (gesture && on !== !!document.fullscreenElement) this.full();
  },
  apply() {
    doc.classList.toggle('tv', this.on); doc.classList.toggle('clk', this.on && app.live); $('clock').hidden = !(this.on && app.live);
    $('btv').setAttribute('aria-pressed', this.on); clock(); awake(); if (this.on && document.activeElement === document.body) $('gl').focus({ preventScroll: true });
  },
  full() { const p = document.fullscreenElement ? document.exitFullscreen?.() : doc.requestFullscreen?.(); p?.catch?.(() => { }); },

  // cineva a făcut ceva: controalele revin și pilotul automat se oprește pe loc
  poke() {
    last = performance.now(); doc.classList.remove('idle');
    if (this.auto) { this.auto = false; state = ''; app.halt(); app.S.follow = false; }
  },
  // orice face omul sau vocea cu avionul arătat de pilot îl face al lor
  claim() { if (!this.own) this.mine = null; },
  frame(ts, dt, talk) {
    if (!this.on) return;
    if (ts - tick > 1000) { tick = ts; clock(); }
    if (talk !== 'off') this.poke();
    else if (ts - last > HIDE) doc.classList.add('idle');
    if (!app.still && ts - last > WAIT) pilot(ts, dt);
  },
};

function clock() {
  const d = new Date(), f = o => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', ...o });
  $('cloc').textContent = f(); $('cutc').textContent = f({ timeZone: 'UTC' }) + ' UTC';
}
function awake() {
  if (!tv.on) { lock?.release().catch(() => { }); lock = null; return; }
  if (!document.hidden && (!lock || lock.released)) navigator.wakeLock?.request('screen').then(l => { lock = l; }, () => { });
}

// --- pilotul automat: plutește, arată un avion, îi dă drumul, trece mai departe ---
const mine = f => { tv.own = true; try { f(); } finally { tv.own = false; } };
function pilot(ts, dt) {
  const { S, V } = self.cer; if (!S.src) return;
  // ce a ales omul sau vocea rămâne pe ecran; doar căutarea și filtrele uitate deschise se închid, după vreo 5 minute
  if (!tv.auto) { const left = /^(cauta|filtre)$/.test(S.panel) && ts - last > WAIT * 6.7; if (S.panel && !left && !S.gone && !(tv.mine && S.sel?.id === tv.mine)) return; tv.auto = true; drift(ts, false); }
  if (state === 'drift') {
    V.lon = wrap(V.lon + .5 * RAD * dt / 1000);
    if (ts > until) { const a = pick(); if (a) show(a, ts); else drift(ts, true); }
  } else if (ts > until || S.gone || S.sel?.id !== tv.mine) drift(ts, next++ % 2 === 1);
}
function drift(ts, travel) {
  const { S, V, HOME, fly, closePanel } = self.cer, h = HOME(), b = travel && busy(S.list, V); state = 'drift'; until = ts + Math.max(5000, WAIT * .55);
  if (b) { h.lon = b.lon; h.lat = b.lat * .8; } else if (!travel) h.lon = V.lon;
  mine(() => { if (S.panel) closePanel(); tv.mine = null; fly(h, 4500); });
}
// O zonă aglomerată, de preferat departe de cea privită. Se caută printre avioanele care există deja, nu pe o listă fixă:
// fără OpenSky (pe Vercel) unele continente sunt încă goale, iar acolo nu are ce arăta.
function busy(list, V) {
  let best = null, top = 40; for (let i = 0; i < 24 && list.length; i++) {
    const a = list[Math.floor(Math.random() * list.length)], away = gcDist(V.lon, V.lat, a.lon, a.lat) > .6; let n = 0; for (const o of list) if (gcDist(a.lon, a.lat, o.lon, o.lat) < .35) n++;
    if ((n *= away ? 1 : .2) > top) { top = n; best = a; }
  } return best;
}
// Coboară sub pragul la care zona e reîmprospătată la câteva secunde (V.span < .35), ca poziția să fie reală, nu estimată.
function show(a, ts) {
  const { S, select, fly } = self.cer; state = 'show'; until = ts + Math.max(6000, WAIT); shown.push(a.id); if (shown.length > 40) shown.shift();
  posAt(a, S.src.now(), P); mine(() => { select(a); tv.mine = a.id; S.follow = true; fly({ lon: P.lon, lat: P.lat, span: .3, tilt: 0, brg: 0 }, 4500); });
}
const P = {}, O = {};
// Doar date pe care traficul real le are înainte de selectare: cod squawk, tip, categorie, altitudine, viteză, militar.
function pick() {
  const { S, sc } = self.cer, now = S.src.now(), W = sc.w, H = sc.h, out = [];
  for (const a of S.list) {
    if (!sane(a) || a.gs < 60 || shown.includes(a.id) || a.alt < (alertCode(a) ? 600 : 3000)) continue;
    const far = a.route?.ok ? gcDist(a.route.from.lon, a.route.from.lat, a.route.to.lon, a.route.to.lat) * R_KM : 0;
    let s = alertCode(a) ? 50 : 0; if (HEAVY.test(a.type || '')) s += 4; else if (a.cat === 'A5') s += 2; if (far > 8000) s += 3; if (a.alt > 12500) s += 2; if (a.gs > 285) s += 2; if (a.mil) s += 2; if (!s) continue; if (a.al) s += 2; // la zborurile de companie, ruta se știe de obicei
    if (a.eta && a.eta - now < 1800) continue; // zborurile simulate pe cale să aterizeze
    posAt(a, now, P); sc.project(P.lon, P.lat, 0, O); if (!O.vis || O.x < W * .2 || O.x > W * .8 || O.y < H * .15 || O.y > H * .85) continue;
    out.push([s + Math.random() * 5, a]);
  }
  return out.sort((x, y) => y[0] - x[0])[0]?.[1];
}

// --- telecomanda: cât focusul e pe un buton, săgețile trec la cel mai apropiat control din direcția aceea ---
function walk(e) {
  const from = document.activeElement, dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!tv.on || !dir || e.defaultPrevented || !from || from === $('gl') || from === document.body || (from.matches('input') && dir[0])) return;
  const c = r => [r.x + r.width / 2, r.y + r.height / 2], [x, y] = c(from.getBoundingClientRect()); let best = null, bd = 1e9;
  for (const el of document.querySelectorAll('button,a[href],input')) {
    const r = el.getBoundingClientRect(); if (el === from || !r.width || el.disabled || getComputedStyle(el).visibility === 'hidden') continue;
    const [ex, ey] = c(r), along = (ex - x) * dir[0] + (ey - y) * dir[1], off = Math.abs((ex - x) * dir[1]) + Math.abs((ey - y) * dir[0]); if (along < Math.max(4, off * .4)) continue; // doar ce e cu adevărat în direcția săgeții
    const d = along + off * 2.5; if (d < bd) { bd = d; best = el; }
  }
  const body = $('body'); e.preventDefault();
  if (dir[1] && body.contains(from) && (!best || !body.contains(best) || Math.abs(best.getBoundingClientRect().y - y) > innerHeight * .5)) { const was = body.scrollTop; body.scrollBy({ top: dir[1] * innerHeight * .4, behavior: app.still ? 'auto' : 'smooth' }); if (dir[1] > 0 ? was + body.clientHeight < body.scrollHeight - 2 : was > 2) return; }
  if (best) best.focus(); else $('gl').focus({ preventScroll: true });
}
