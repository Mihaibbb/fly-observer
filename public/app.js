import { Scene, wrap } from './scene.js';
import { Sim, HUBS } from './sim.js';
import { Live } from './live.js';
import { tv } from './tv.js';
import { RAD, R_KM, TYPES, KINDS, SQUAWK, EMERGENCY, confirmed, alertCode, sane, SRC, AIRLINES, kindOf, country, N, N1, esc, compass, hm, clock, gcDist, gcInterp, posAt } from './info.js';

const $ = i => document.getElementById(i), doc = document.documentElement, still = matchMedia('(prefers-reduced-motion:reduce)').matches, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const save = (k, v) => { try { localStorage.setItem('cer.' + k, JSON.stringify(v)); } catch { } }, load = (k, d) => { try { return JSON.parse(localStorage.getItem('cer.' + k)) ?? d; } catch { return d; } };
// Orașele din airports.json, curățate: fără paranteze, cartiere sau „Ciudad de”. CITY repară ce rămâne greșit sau nefolositor.
const CITY = 'BRU:Brussels|CRL:Brussels Charleroi|BVA:Paris Beauvais|HHN:Frankfurt Hahn|NYO:Stockholm Skavsta|VST:Västerås|TRF:Sandefjord|CGN:Cologne|GLA:Glasgow|MME:Teesside|TRN:Turin|FLR:Florence|NAP:Naples|GOA:Genoa|VRN:Verona|SVQ:Seville|BSL:Basel|LDE:Lourdes|SPC:La Palma|FUE:Fuerteventura|ACE:Lanzarote|SID:Sal|RHO:Rhodes|CFU:Corfu|CHQ:Chania|KBP:Kyiv|KIV:Chișinău|NRT:Tokyo|NGO NKM:Nagoya|SDJ:Sendai|FSZ:Shizuoka|OKA:Okinawa|HKG:Hong Kong|MFM:Macau|TPE TSA:Taipei|CJU:Jeju|MWX:Muan|XIY:Xi’an|KUL SZB:Kuala Lumpur|CEB:Cebu|CRK:Clark|ILO:Iloilo|USM:Ko Samui|UPG:Makassar|DJJ:Jayapura|DPS:Bali|GOI:Goa|HRI:Hambantota|ISB:Islamabad|DMM:Dammam|DWC:Dubai|NQZ:Astana|HSA:Turkistan|VVO:Vladivostok|IAD:Washington|PVD:Providence|CVG:Cincinnati|RFD:Rockford|GUM:Guam|SPN:Saipan|MEX:Mexico City|MTY:Monterrey|GDL:Guadalajara|BJX:León|PTY:Panama City|ASU:Asunción|MVD:Montevideo|PBM:Paramaribo|CAY:Cayenne|VRA:Varadero|GCM:George Town|SEZ:Mahé|MRU:Mauritius|RUN:Réunion|SHO:Manzini|AVV:Melbourne Avalon|BGY:Milan Bergamo|WMI:Warsaw Modlin|ZAD:Zadar|EFL:Kefalonia|JSH:Sitia|MAH:Menorca|MZT:Mazatlán'.split('|').reduce((m, s) => { const [k, v] = s.split(':'); for (const i of k.split(' ')) m[i] = v; return m; }, {});
const cityName = (iata, city, iso) => { if (CITY[iata]) return CITY[iata]; let c = city.replace(/ \(.*\)$/, '').replace(/^Ciudad de /, ''); if (iso !== 'US') c = c.split('/')[0].trim(); if (c.includes(', ')) c = c.split(', ')[iso === 'CN' || iso === 'TR' ? 1 : 0]; if (/^(GR|ES|VN)$/.test(iso)) c = c.replace(/ Island$/, ''); return iso === 'RO' ? c.replace(/ş/g, 'ș').replace(/ţ/g, 'ț') : c; };
const LIVE = doc.dataset.date === 'live' && !/[?&]demo/.test(location.search), T0 = Date.now() / 1000;
const S = { src: null, sel: null, list: [], all: 0, follow: false, chase: false, panel: null, ap: null, styles: load('styles', ['sat', 'map']), kinds: new Set(), alt: null, al: null, mode: 0 };
let airports = [], byIata = new Map(), airlines = new Map(), byAirIata = new Map(), lands = [];

let sc; try { sc = new Scene($('gl')); } catch { $('stat').textContent = 'This browser could not start 3D graphics (WebGL). Try another browser, or turn on hardware acceleration.'; throw new Error('WebGL'); }
const V = sc.view, ov = $('ov'), g = ov.getContext('2d'); sc.tiles = LIVE;
const HOME = () => ({ lon: 22 * RAD, lat: (V.t > .5 ? 44 : 36) * RAD, span: V.t > .5 ? 1.1 : homeSpan(), tilt: 0, brg: 0 }), homeSpan = () => { const a = Math.min(1, sc.w / sc.h), h = Math.atan(.325 * a) * (a < 1 ? .97 : .86); return (1 / Math.sin(h) - 1) * .65 * a; };

// --- culori după altitudine (metri) ---
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), RAMP = [[0, '#ff6f4d'], [3500, '#ffb347'], [8000, '#ffe98a'], [10200, '#ffffff'], [11400, '#a9dcfa'], [12500, '#5fb2f0']], GROUND = [.62, .67, .70];
const LUT = (st => Array.from({ length: 64 }, (_, i) => { const a = i / 63 * 12500; let j = 0; while (j < st.length - 2 && a > st[j + 1][0]) j++; const f = clamp((a - st[j][0]) / (st[j + 1][0] - st[j][0]), 0, 1); return st[j][1].map((v, q) => v + (st[j + 1][1][q] - v) * f); }))(RAMP.map(([a, c]) => [a, hex(c)]));
const color = a => a.gnd ? GROUND : LUT[clamp(Math.round(a.alt / 12500 * 63), 0, 63)];
$('ramp').style.background = `linear-gradient(90deg,${RAMP.map(([a, c]) => `${c} ${a / 125}%`).join(',')})`; sc.uEdge.value.setRGB(.02, .04, .07);
const sizeOf = a => { const t = a.type || ''; return a.kind === 'mic' || a.kind === 'heli' ? .72 : a.cat === 'A5' || /^(B74|B77|B78|A3[3-8]|A124|C17)/.test(t) ? 1.22 : /^(AT|DH8|CRJ|E1|E7)/.test(t) ? .88 : 1; };

function setStyle(s, keep) { sc.style = s; if (!keep) { S.styles[S.mode] = s; save('styles', S.styles); } if (S.src) rebuild(); }

// --- lista vizibilă după filtre ---
const ALTS = [['Below 3 km', 0, 3000], ['3–9 km', 3000, 9000], ['Above 9 km', 9000, 1e9]];
const pass = a => (!S.kinds.size || S.kinds.has(a.kind)) && (!S.alt || (a.alt >= ALTS[S.alt - 1][1] && a.alt < ALTS[S.alt - 1][2] && !a.gnd)) && (!S.al || a.al === S.al);
function rebuild() {
  const out = []; let air = 0; for (const a of S.src.map.values()) { if (!a.kind) { a.kind = kindOf(a); a.size = sizeOf(a); } if (!a.gnd) air++; if (a === S.sel || pass(a)) out.push(a); }
  if (S.sel && S.src.map.get(S.sel.id) !== S.sel) { const n = S.src.map.get(S.sel.id); if (n && !S.sel.sim) S.sel = n; else S.gone = true; } else S.gone = false;
  S.list = out; S.all = air; sc.setPlanes(out, T0, color, S.sel); status();
}
// Cât de vechi sunt pozițiile din zona privită, nu ultima cerere: lumea vine la 15 minute, zonele la câteva secunde.
// Fără OpenSky (pe Vercel) traficul se adună zonă cu zonă, așa că numărul crește de la zero și spunem cât din glob e parcurs.
function age() { const now = Date.now() / 1000, R = Math.max(.08, V.span * .6), L = []; for (const a of S.list) if (!a.gnd && gcDist(V.lon, V.lat, a.lon, a.lat) < R) L.push(now - a.t); return Math.max(0, L.length ? L.sort((a, b) => a - b)[L.length >> 1] : now - S.src.last); }
let boot = still ? 1 : 0, boot0 = 0, bootAt = 0;
function status() {
  const f = S.kinds.size || S.alt || S.al, all = N(S.all * (1 - (1 - boot) ** 3)), n = f ? `${N(S.list.length)} of ${all}` : all, el = $('stat'); let t, s = '';
  if (S.src.demo) { t = `<b>${n}</b> aircraft in the air, simulated`; s = 'sim'; } else if (S.src.last) { const g = age(); s = g < 120 ? 'live' : 'vechi'; const done = S.src.world ? 1 : S.src.tiles.filter(x => x.at).length / S.src.tiles.length; t = `<b>${n}</b> aircraft ${done < .97 ? 'so far' : 'in the air'}, ${g < 120 ? 'live' : `positions from ${hm(g)} ago`}`; if (done < .97) t += `, loading the world (${Math.floor(done * 100)}%)`; if (S.src.err && g >= 120) t += `, ${esc(S.src.err)}`; } else if (S.src.err) s = 'vechi', t = `No live data yet: ${esc(S.src.err)}. Trying again.`; else t = 'Looking for aircraft…';
  if (el.innerHTML !== t) el.innerHTML = t; el.dataset.s = s;
}

// --- mișcarea camerei ---
let tw = null, vel = [0, 0], down = false, lastAct = 0; const halt = () => { tw = null; vel = [0, 0]; };
// wake ține doar desenul treaz; act înseamnă că cineva (om sau voce) a făcut ceva, deci oprește pilotul automat
const wake = () => { lastAct = performance.now(); }, act = () => { wake(); if (!tv.own) tv.poke(); }, ease = x => x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2;
function maxSpan() { const a = Math.min(1, sc.w / sc.h); return V.t > .5 ? Math.min(2.9, 5.6 * Math.cos(V.lat) / Math.max(sc.w / sc.h, sc.h / sc.w, 1.6)) : homeSpan() * 1.35; }
function fly(to, ms = 1300) {
  act(); vel = [0, 0]; const from = { ...V }, dl = to.lon == null ? 0 : wrap(to.lon - V.lon), far = to.lat == null ? 0 : gcDist(V.lon, V.lat, V.lon + dl, to.lat), hop = Math.min(1, far * .55);
  const go = k => { const e = ease(k); if (to.lon != null) V.lon = from.lon + dl * e; if (to.lat != null) V.lat = from.lat + (to.lat - from.lat) * e; if (to.span) V.span = Math.exp(Math.log(from.span) + (Math.log(to.span) - Math.log(from.span)) * e) + hop * Math.sin(Math.PI * e) * .8 * (to.span < 1 ? 1 : 0); if (to.tilt != null) V.tilt = from.tilt + (to.tilt - from.tilt) * e; if (to.brg != null) V.brg = from.brg + wrap(to.brg - from.brg) * e; if (to.t != null) V.t = from.t + (to.t - from.t) * e; };
  if (still) { go(1); V.lon = wrap(V.lon); tw = null; to.end?.(); return; } tw = { go, t0: performance.now(), ms, end: to.end };
}
function setMode(m) {
  if (m === S.mode && !tw) return; S.mode = m; $('m3').setAttribute('aria-pressed', !m); $('m2').setAttribute('aria-pressed', !!m); setStyle(S.styles[m], true); if (S.chase) stopFollow();
  const small = V.span < .8; fly({ t: m, tilt: 0, brg: 0, span: small ? V.span : m ? 1.5 : homeSpan(), lat: small ? V.lat : clamp(V.lat, -.9, m ? .75 : .7) }, 1500);
}
function move(dx, dy) { const k = 2 * Math.tan(18 * RAD) * sc.dist / sc.h, cb = Math.cos(V.brg), sb = Math.sin(V.brg), y = dy / Math.max(.35, Math.cos(V.tilt)), E = -dx * cb + y * sb, Nn = dx * sb + y * cb; V.lat = clamp(V.lat + Nn * k, -1.35, 1.35); V.lon = wrap(V.lon + E * k / Math.max(.25, Math.cos(V.lat))); }
function zoom(f, x, y) { const p = x == null || S.follow ? null : sc.unproject(x, y); V.span = clamp(V.span * f, .012, maxSpan()); if (p && f < 1) { const k = 1 - f; V.lon = wrap(V.lon + wrap(p[0] - V.lon) * k); V.lat = clamp(V.lat + (p[1] - V.lat) * k, -1.35, 1.35); } act(); }
function tilt(d) { V.tilt = clamp(V.tilt + d, 0, (V.t > .5 ? 52 : 80) * RAD); }
{
  const c = $('gl'), P = new Map(); let moved = 0, t0 = 0, two = null, lt = 0;
  c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 1) { moved = 0; t0 = performance.now(); } else moved = 99; two = null; tw = null; vel = [0, 0]; down = true; act(); c.classList.add('drag'); });
  c.addEventListener('pointermove', e => {
    const p = P.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; act();
    if (P.size === 1) { moved += Math.abs(dx) + Math.abs(dy); if (moved > 6) { if (e.buttons & 2 || e.ctrlKey || e.shiftKey) { V.brg = wrap(V.brg + dx * .006); tilt(-dy * .006); } else { if (S.follow) stopFollow(); move(dx, dy); const dt = Math.max(8, performance.now() - lt); vel = [vel[0] * .6 + dx / dt * .4, vel[1] * .6 + dy / dt * .4]; lt = performance.now(); } } P.set(e.pointerId, [e.clientX, e.clientY]); return; }
    P.set(e.pointerId, [e.clientX, e.clientY]); const [a, b] = [...P.values()], d = Math.hypot(b[0] - a[0], b[1] - a[1]), an = Math.atan2(b[1] - a[1], b[0] - a[0]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (two) { zoom(two.d / d, m[0], m[1]); if (V.span < 1.2 || V.t > .5) V.brg = wrap(V.brg + wrap(an - two.an)); const my = m[1] - two.m[1]; if (Math.abs(my) > Math.abs(d - two.d) * 1.2 && V.span < 1.2) tilt(-my * .007); else if (!S.follow) move(m[0] - two.m[0], my); } two = { d, an, m };
  });
  const up = e => { if (!P.delete(e.pointerId)) return; two = null; down = P.size > 0; if (!down) { c.classList.remove('drag'); if (performance.now() - lt > 80) vel = [0, 0]; if (moved <= 6 && performance.now() - t0 < 600 && e.type === 'pointerup') tap(e.clientX, e.clientY, e.pointerType === 'mouse' ? 16 : 28); } };
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('contextmenu', e => e.preventDefault());
  c.addEventListener('wheel', e => { e.preventDefault(); tw = null; zoom(Math.exp(clamp(e.deltaY, -120, 120) * (e.ctrlKey ? .008 : .0022)), e.clientX, e.clientY); }, { passive: false });
}
// Tastatură și telecomandă. Space e al agentului vocal.
const DIR = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }, mid = () => [(sc.w - V.padX) / 2, (sc.h - V.pad) / 2]; let aimT = 0, cand = null;
const aim = () => { aimT = performance.now() + 4000; };
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return; const k = e.key, el = e.target, typing = el.matches?.('input,textarea,select,[contenteditable]'), globe = el === $('gl') || el === document.body, back = k === 'Escape' || k === 'GoBack' || k === 'BrowserBack' || k === 'XF86Back' || e.keyCode === 10009 || e.keyCode === 461 || (!typing && k === 'Backspace');
  if (back) { if (!S.panel && globe) return; if (S.panel) closePanel(); $('gl').focus({ preventScroll: true }); }
  else if (typing) return;
  else if (globe && DIR[k]) { const [x, y] = DIR[k], q = S.rem, behind = S.chase; if (S.follow) stopFollow(); if (still) move(x * q * 4, y * q * 4); else if (!behind) { tw = null; vel = [x * q * .03 || vel[0], y * q * .03 || vel[1]]; } aim(); act(); }
  else if (globe && (k === '+' || k === '=')) { tw = null; zoom(.75); aim(); } else if (globe && k === '-') { tw = null; zoom(1.33); aim(); }
  else if (globe && k === 'Enter') { const [x, y] = mid(), a = nearest(x, y, sc.h * .2); if (a && a !== S.sel) select(a); else if (a) tv.claim(); aimT = 0; if (tv.on) (document.querySelector(a ? '#body .acts button' : '.tools button')).focus(); act(); }
  else if (k === 't' || k === 'T') tv.set(!tv.on, true); else if (k === 'f' || k === 'F') tv.full(); else if (k === 'm' || k === 'M') setMode(S.mode ? 0 : 1); else return;
  e.preventDefault();
});
let keys = false; addEventListener('keydown', () => { keys = true; }, true); addEventListener('pointerdown', () => { keys = false; }, true); // după un clic cu mausul, butonul nu păstrează focusul: altfel Space l-ar apăsa din nou în loc să pornească vocea (detail e 0 la „clicul” din tastatură)
document.addEventListener('click', e => { if (e.detail && document.activeElement?.closest('button')) $('gl').focus({ preventScroll: true }); });
$('gl').addEventListener('focus', () => { if (keys) aim(); }); $('gl').addEventListener('blur', () => { aimT = 0; });

// --- selecție ---
const pt = {}, tmp = {};
let bd = 0;
function nearest(x, y, r) { const now = S.src?.now(), ex = sc.exag(); let best = null; bd = r; if (now) for (const a of S.list) { posAt(a, now, tmp); sc.project(tmp.lon, tmp.lat, tmp.alt / 6371008.8 * ex, pt); if (!pt.vis) continue; const d = Math.hypot(pt.x - x, pt.y - y); if (d < bd) { bd = d; best = a; } } return best; }
function tap(x, y, r) {
  if (!S.src) return; const best = nearest(x, y, r);
  let ap = null, ad = Math.min(bd - 4, r * .8); for (const l of labels) if (l.ap) { const d = Math.hypot(l.x - x, l.y - y); if (d < ad) { ad = d; ap = l.ap; } if (x > l.x && x < l.x + l.w && Math.abs(y - l.y) < 14 && bd > 12) { ad = 0; ap = l.ap; } }
  if (ap) openAirport(ap); else if (best) select(best); else if (S.sel || S.panel) closePanel();
}
function select(a, center) {
  S.sel = a; S.gone = false; S.ap = null; stopFollow(); rebuild(); openPanel('zbor'); if (center) { posAt(a, S.src.now(), tmp); fly({ lon: tmp.lon, lat: clamp(tmp.lat, -1.3, 1.3), span: Math.min(V.span, .35) }); }
  if (!a.sim) { const id = a.id; S.src.detail(a).then(() => { if (S.sel?.id === id) { draw(true); wake(); } }).catch(() => { a.asked = true; draw(true); }); S.nextP = 0; }
}
function stopFollow() { if (S.chase) fly({ tilt: 0, brg: 0, span: Math.max(V.span, .25) }, 900); S.follow = S.chase = false; }
function track() { tv.claim(); if (S.follow && !S.chase) { S.follow = false; return draw(true); } const was = S.chase; S.chase = false; S.follow = true; posAt(S.sel, S.src.now(), tmp); fly({ lon: tmp.lon, lat: tmp.lat, span: was ? .3 : Math.min(V.span, .3), tilt: 0, brg: 0 }, 1000); draw(true); }
function chase() { tv.claim(); if (S.chase) { stopFollow(); return draw(true); } if (S.mode) setMode(0); S.follow = S.chase = true; posAt(S.sel, S.src.now(), tmp); V.t = S.mode ? V.t : 0; fly({ lon: tmp.lon, lat: tmp.lat, span: .065, tilt: 74 * RAD, brg: S.sel.trk }, 1600); draw(true); }
function whole() { tv.claim(); const r = S.sel.route; if (!r) return; stopFollow(); const [lo, la] = gcInterp(r.from.lon, r.from.lat, r.to.lon, r.to.lat, .5), d = gcDist(r.from.lon, r.from.lat, r.to.lon, r.to.lat); fly({ lon: lo, lat: clamp(la, -1.2, 1.2), span: clamp(d * (sc.w < 900 ? 1.9 : 1.5), .06, maxSpan()), tilt: 0, brg: 0 }); draw(true); }

// --- panouri ---
function openPanel(p) { tv.claim(); S.panel = p; doc.classList.add('open'); $('bsearch').setAttribute('aria-pressed', p === 'cauta'); $('bfilter').setAttribute('aria-pressed', p === 'filtre'); $('sheet').classList.toggle('tall', p === 'cauta'); draw(); $('body').scrollTop = 0; fit(); }
function closePanel() { if ($('body').contains(document.activeElement)) $('gl').focus({ preventScroll: true }); stopFollow(); S.panel = S.sel = S.ap = null; doc.classList.remove('open'); $('bsearch').setAttribute('aria-pressed', false); $('bfilter').setAttribute('aria-pressed', false); fit(); if (S.src) rebuild(); }
function fit() { const wide = innerWidth >= 900, h = S.panel && !wide ? $('sheet').offsetHeight : 0; doc.style.setProperty('--sheet', (S.panel === 'cauta' || $('sheet').classList.contains('tall') ? 0 : h) + 'px'); S.pad = $('sheet').classList.contains('tall') ? S.pad || 0 : h; S.padX = S.panel && wide ? $('sheet').offsetWidth : 0; doc.style.setProperty('--side', S.padX + 'px'); act(); }
const NOW = new Map(AIRLINES.map(r => [r[0], r[2]]));
const X = `<button type="button" class="x" data-do="close" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5 5 19"/></svg></button>`;
const PLANE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.500c-1 0-1.500 1.200-1.500 2.600v5L2 14.200v2.200l8.500-2.600v4.700L8 20.400V22l4-1.100 4 1.100v-1.600l-2.500-1.900v-4.700l8.500 2.600v-2.200l-8.500-5.100v-5c0-1.400-.5-2.600-1.500-2.600z"/></svg>`;
const alName = a => NOW.get(a.al) || a.alName || airlines.get(a.al)?.[2] || a.info?.registered_owner || '', apl = a => a.city || a.name, dl = rows => { const r = rows.filter(x => x[1] !== '' && x[1] != null); return r.length ? `<dl>${r.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>` : ''; };
const flightNo = a => a.iataNo || (a.sim && airlines.get(a.al)?.[1] ? airlines.get(a.al)[1] + a.cs.slice(3) : '');
const big = n => `<span class="id">${n}</span>`, sect = (t, rows) => { const d = dl(rows); return d ? `<h3>${t}</h3>${d}` : ''; };
// Viteza obișnuită de croazieră, în m/s: elicoptere, turbopropulsoare, avioane mici, lung-curier, restul reactoarelor
const cruise = a => a.kind === 'heli' ? 65 : /^(AT[4-7]|DH8|SF34|SB20|L410|D328|C130|C30J|AN2)/.test(a.type || '') ? 138 : a.cat === 'A1' ? 65 : a.cat === 'A5' ? 250 : 230;
// Secunde până la aterizare, sau 0 când nu se poate ști. Distanța la viteza de acum, plus până la 7 minute pentru coborâre și apropiere, adaos care scade pe ultimii 200 km.
// Cât urcă, avionul e mult mai lent decât va fi, așa că socotim cu viteza de croazieră și până la 5 minute pentru urcare. Verificat pe zborurile simulate: eroare tipică de cel mult un minut.
// Agentul vocal folosește tot funcția asta.
function arrival(a) {
  const now = S.src.now(), r = a.route; if (a.sim) return Math.max(0, a.eta - now); if (!r?.ok || a.gnd || !(a.gs > 60 && a.gs <= 390)) return 0;
  const p = posAt(a, now), left = gcDist(p.lon, p.lat, r.to.lon, r.to.lat) * R_KM, c = cruise(a), climb = left > 100 && a.gs < c && (a.vr > 2 || (a.vr > -1 && p.alt < 7000 && a.gs < .8 * c));
  return left * 1000 / (climb ? c : a.gs) + 420 * Math.min(1, left / 200) + (climb ? 300 * (1 - a.gs / c) : 0);
}
function flightView() {
  const a = S.sel, now = S.src.now(), p = posAt(a, now), r = a.route, raw = a.raw || {}, ok = r?.ok, tot = ok ? gcDist(r.from.lon, r.from.lat, r.to.lon, r.to.lat) * R_KM : 0, left = ok ? gcDist(p.lon, p.lat, r.to.lon, r.to.lat) * R_KM : 0, done = ok ? clamp(1 - left / tot, 0, 1) : 0, deg = ((a.trk / RAD) % 360 + 360) % 360, vs = a.vr;
  const eta = arrival(a), model = TYPES[a.type] || (a.info ? `${a.info.manufacturer} ${a.info.type}` : '') || a.desc || a.type || '', T = 15 - 6.5 * Math.min(11, p.alt / 1000), mach = raw.mach || (a.sim ? a.gs / Math.sqrt(1.4 * 287 * (T + 273.15)) : 0);
  // codul e doar ce transmite avionul: uneori e pus sau recepționat greșit, așa că nu îl prezentăm ca pe un fapt
  const e = alertCode(a) ? `Transmitting squawk ${a.sq}, the code for ${SQUAWK[a.sq].toLowerCase()}. It can be sent by mistake.` : (confirmed(a) && raw.emergency && raw.emergency !== 'none' ? EMERGENCY[raw.emergency] || 'Emergency: ' + raw.emergency : '');
  let h = `<div class="hd"><div><h2 class="id">${esc(a.cs || a.reg || a.id.toUpperCase())}</h2><p>${[alName(a), model].filter(Boolean).map(esc).join(', ') || country(a.country)}</p></div>${X}</div>`;
  if (S.gone) h += a.sim ? '<p class="note">This flight has landed.</p>' : '<p class="alarm">Signal lost. Showing the last known position.</p>'; else if (e) h += `<p class="alarm">${esc(e)}</p>`;
  if (ok) h += `<div class="rt"><button type="button" data-ap="${esc(r.from.iata)}"><b class="id">${esc(r.from.iata)}</b><small><span>${esc(apl(r.from))}</span>${a.sim ? '<br>' + clock(a.dep) : ''}</small></button><div class="bar"><i style="width:${done * 100}%"></i><span>${PLANE.replace('<svg', `<svg style="left:${done * 100}%"`)}</span></div><button type="button" data-ap="${esc(r.to.iata)}"><b class="id">${esc(r.to.iata)}</b><small><span>${esc(apl(r.to))}</span>${eta > 0 ? '<br>' + (a.sim ? '' : 'around ') + clock(now + eta) : ''}</small></button></div><p class="left">${N(left)} km to go${eta > 0 ? `, ${eta < 60 ? 'under a minute' : 'about ' + hm(eta)}` : ''}</p>`;
  else if (r) h += `<p class="note">The public route database lists ${esc(r.from.iata)}–${esc(r.to.iata)}, but this aircraft is ${r.why === 'away' ? `flying away from ${esc(apl(r.to))}` : 'nowhere near that route'}. The entry is probably out of date, so the route is not drawn.</p>`; else if (!a.sim) h += `<p class="note">${a.asked ? 'No public route is listed for this callsign.' : 'Looking up the route and photo…'}</p>`;
  h += `<div class="acts"><button type="button" data-do="track" aria-pressed="${S.follow && !S.chase}">Follow</button><button type="button" data-do="chase" aria-pressed="${S.chase}">Chase view</button>${ok ? '<button type="button" data-do="whole">Whole route</button>' : ''}</div>`;
  h += `<div class="cells"><div><span>Altitude</span><b>${a.gnd ? 'On the ground' : big(N(p.alt)) + ' m'}</b><small>${a.gnd ? '' : N(p.alt / .3048) + ' ft'}</small></div><div><span>Ground speed</span><b>${big(N(a.gs * 3.6))} km/h</b><small>${N(a.gs / .514444)} knots</small></div><div><span>Heading</span><b>${big(N(deg))}° ${compass(deg)}</b><small>${esc(p.lat >= 0 ? N1(p.lat / RAD) + '° N' : N1(-p.lat / RAD) + '° S')}, ${esc(wrap(p.lon) >= 0 ? N1(wrap(p.lon) / RAD) + '° E' : N1(-wrap(p.lon) / RAD) + '° W')}</small></div><div><span>${a.gnd || Math.abs(vs) < .8 ? 'Vertical speed' : vs > 0 ? 'Climbing' : 'Descending'}</span><b>${a.gnd ? '—' : Math.abs(vs) < .8 ? 'Level' : big(N1(Math.abs(vs))) + ' m/s'}</b><small>${a.gnd || Math.abs(vs) < .8 ? '' : N(Math.abs(vs) * 196.85) + ' ft/min'}</small></div></div>`;
  if (a.photo) h += `<figure class="ph"><a href="${esc(a.photo.link)}" target="_blank" rel="noopener"><img src="${esc(a.photo.src)}" alt="Aircraft ${esc(a.reg || '')}" loading="lazy"></a><figcaption>Photo: ${esc(a.photo.by)}, planespotters.net</figcaption></figure>`;
  h += profileView(a, now);
  h += sect('Flight', [['Callsign', esc(a.cs)], ['Flight number', esc(flightNo(a))], [a.alName || airlines.has(a.al) ? 'Airline' : 'Owner', esc(alName(a))], ['Category', KINDS.find(k => k[0] === a.kind)?.[1]], ...(ok ? [['From', `${esc(r.from.name)} (${esc(r.from.icao)})`], ['To', `${esc(r.to.name)} (${esc(r.to.icao)})`], ['Route length', N(tot) + ' km'], ['Completed', N(done * 100) + '%']] : [])]);
  h += sect('Aircraft', [['Model', esc(model)], ['Type code', esc(a.type)], ['Registration', esc(a.reg)], ['Registered owner', esc(a.info?.registered_owner)], ['Registered in', a.sim ? '' : esc(a.country ? country(a.country) : a.cname)], ['ICAO address', a.sim ? '' : esc(a.id.toUpperCase())]]);
  h += sect('In the air', [['GPS altitude', raw.alt_geom ? N(raw.alt_geom * .3048) + ' m' : ''], ['Selected altitude', raw.nav_altitude_mcp ? N(raw.nav_altitude_mcp * .3048) + ' m' : ''], ['Mach', mach && !a.gnd ? (a.sim ? '≈ ' : '') + mach.toLocaleString('en-GB', { maximumFractionDigits: 2 }) : ''], ['Indicated airspeed', raw.ias ? N(raw.ias * 1.852) + ' km/h' : ''], ['True airspeed', raw.tas ? N(raw.tas * 1.852) + ' km/h' : ''], ['Wind', raw.ws != null ? `${N(raw.ws * 1.852)} km/h from ${compass(raw.wd)} (${N(raw.wd)}°)` : ''], ['Outside temperature', raw.oat != null ? `${N(raw.oat)} °C` : a.sim ? `≈ ${N(T)} °C (standard atmosphere)` : ''], ['Bank angle', raw.roll != null ? N1(raw.roll) + '°' : ''], ['Magnetic heading', raw.mag_heading ? N(raw.mag_heading) + '°' : ''], ['Altimeter setting', raw.nav_qnh ? N1(raw.nav_qnh) + ' hPa' : ''], ['Squawk', esc(a.sq) + (SQUAWK[a.sq] && !confirmed(a) ? ' (not confirmed)' : '')]]);
  if (!a.sim) h += sect('Signal', [['Source', esc(SRC[a.src] || a.src || '')], ['Last position', `${N(Math.max(0, now - a.t))} s ago`], ['Signal strength', raw.rssi ? N1(raw.rssi) + ' dBFS' : ''], ['Messages received', raw.messages ? N(raw.messages) : '']]);
  else h += `<p class="note">Simulated flight: the airline and airports are real, the flight is not. With live traffic you also see the registration, photo, wind, squawk and signal here.</p>`;
  return h;
}
function profileView(a, now) {
  let pts, at = 1, l = '', r = ''; if (a.sim) { const p = S.src.profile(a); pts = p.pts; at = p.at; l = clock(p.dep); r = clock(p.eta); } else { const T = (a.trail || []).filter(p => p[3]); if (T.length < 4 || T[T.length - 1][3] - T[0][3] < 240) return ''; const t0 = T[0][3], t1 = Math.max(now, T[T.length - 1][3]); pts = T.map(p => [(p[3] - t0) / (t1 - t0), p[2]]); l = clock(t0); r = clock(t1); }
  const W = 380, H = 120, top = Math.max(3000, ...pts.map(p => p[1])) * 1.12, xy = p => `${(p[0] * W).toFixed(1)},${(H - 22 - p[1] / top * (H - 30)).toFixed(1)}`, all = pts.map(xy).join(' '); let cur = pts[pts.length - 1]; if (a.sim) { const i = at * (pts.length - 1), j = Math.min(pts.length - 2, Math.floor(i)); cur = [at, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * (i - j)]; } const c = xy(cur).split(','), pre = pts.filter(p => p[0] <= at).map(xy).join(' ');
  return `<h3>${a.sim ? 'Altitude along the route' : 'Altitude so far'}</h3><svg class="prof" viewBox="0 0 ${W} ${H - 20}" role="img" aria-label="Altitude profile, highest point ${N(Math.max(...pts.map(p => p[1])))} metres"><polygon class="aria" points="0,${H - 22} ${pre} ${c.join(',')} ${c[0]},${H - 22}"/><polyline class="tot" points="${all}"/><polyline class="par" points="${pre} ${c.join(',')}"/><circle cx="${c[0]}" cy="${c[1]}" r="5"/><line class="sol" x1="0" x2="${W}" y1="${H - 22}" y2="${H - 22}"/></svg><p class="ore"><span>${l}</span><span>${r}</span></p>`;
}
const flightRow = (a, now, extra) => `<li><button type="button" data-id="${esc(a.id)}"><span><b class="id">${esc(a.cs || a.reg || a.id.toUpperCase())}</b><small>${esc(alName(a) || TYPES[a.type] || country(a.country))}</small></span><span>${a.route?.ok ? `${esc(a.route.from.iata)}–${esc(a.route.to.iata)}` : esc(a.type || '')}<small>${extra || (a.gnd ? 'on the ground' : N(a.alt) + ' m')}</small></span></button></li>`;
const apRow = p => `<li><button type="button" data-ap="${esc(p.iata)}"><span><b>${esc(p.city)}</b><small>${esc(p.name)}, ${esc(country(p.iso))}</small></span><b class="id">${esc(p.iata)}</b></button></li>`;
const norm = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
function searchView() { return `<div class="hd"><div><h2>Search</h2></div>${X}</div><input id="q" type="search" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="BA117, Ryanair, London, JFK" aria-label="Flight, airline, registration or airport" value="${esc(S.q || '')}"><div id="res"></div>`; }
function results() {
  const q = norm(S.q).trim().replace(/\s+/g, ' '), el = $('res'); if (!el) return; const now = S.src.now(); let h = '';
  if (!q) { const L = S.list.filter(a => !a.gnd).map(a => { posAt(a, now, tmp); return [gcDist(V.lon, V.lat, tmp.lon, tmp.lat), a]; }).sort((a, b) => a[0] - b[0]).slice(0, 25); h = `<h3>Closest to the centre of the map</h3><ul class="list">${L.map(x => flightRow(x[1], now, N(x[0] * R_KM) + ' km')).join('')}</ul>`; }
  else {
    const c = q.replace(/[\s-]/g, ''), m = c.match(/^([A-Z0-9]{2})(\d{1,4}[A-Z]?)$/), alt = m && byAirIata.has(m[1]) ? byAirIata.get(m[1]).map(i => i + m[2]) : [];
    const ap = airports.map(p => [p.iata === c || p.icao === c ? 0 : p.key.startsWith(q) || p.key.includes(' ' + q) ? 1 : q.length > 2 && p.key.includes(q) ? 2 : 9, p]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0] || b[1].big - a[1].big).slice(0, 5);
    const fl = []; for (const a of S.src.map.values()) { const cs = a.cs || '', s = cs === c || alt.includes(cs) || norm(a.reg).replace('-', '') === c || a.id.toUpperCase() === c ? 0 : cs.startsWith(c) ? 1 : c.length > 1 && (a.type === c || norm(alName(a)).startsWith(q)) ? 2 : 9; if (s < 9) fl.push([s, a]); } fl.sort((a, b) => a[0] - b[0]);
    if (ap.length) h += `<h3>Airports</h3><ul class="list">${ap.map(x => apRow(x[1])).join('')}</ul>`; if (fl.length) h += `<h3>Flights in the air: ${N(fl.length)}</h3><ul class="list">${fl.slice(0, 40).map(x => flightRow(x[1], now)).join('')}</ul>`; if (!h) h = `<p class="note">Nothing found for “${esc(S.q)}”. ${S.src.demo ? 'The simulation only has made-up flights; try Ryanair or London.' : 'The flight may be on the ground or out of range of the receivers.'}</p>`;
  } el.innerHTML = h;
}
function filterView() {
  const k = {}, al = {}; let hi = null, fa = null; for (const a of S.src.map.values()) { if (a.gnd) continue; k[a.kind] = (k[a.kind] || 0) + 1; if (a.al) al[a.al] = (al[a.al] || 0) + 1; if (!sane(a)) continue; if (!hi || a.alt > hi.alt) hi = a; if (!fa || a.gs > fa.gs) fa = a; }
  const top = Object.entries(al).sort((a, b) => b[1] - a[1]).slice(0, 10), mx = top[0]?.[1] || 1, on = b => `aria-pressed="${!!b}"`; if (S.al && !top.some(t => t[0] === S.al)) top.push([S.al, al[S.al] || 0]);
  return `<div class="hd"><div><h2>Filters</h2><p>${N(S.list.length)} of ${N(S.all)} aircraft on the map</p></div>${X}</div>
<h3>Altitude</h3><div class="chips"><button type="button" data-alt="0" ${on(!S.alt)}>All</button>${ALTS.map((x, i) => `<button type="button" data-alt="${i + 1}" ${on(S.alt === i + 1)}>${x[0]}</button>`).join('')}</div>
<h3>Type of flight</h3><div class="chips">${KINDS.filter(x => k[x[0]]).map(x => `<button type="button" data-kind="${x[0]}" ${on(S.kinds.has(x[0]))}>${x[1]}<small>${N(k[x[0]])}</small></button>`).join('')}</div>
<h3>Airlines with the most aircraft in the air</h3><div class="co">${top.map(([c, n]) => `<button type="button" data-al="${esc(c)}" ${on(S.al === c)}><span>${esc(airlines.get(c)?.[2] || c)}</span><i style="width:${Math.max(2, n / mx * 100)}%"></i><span>${N(n)}</span></button>`).join('')}</div>
${hi ? `<h3>Records right now</h3><ul class="list">${flightRow(hi, 0, 'highest: ' + N(hi.alt) + ' m')}${flightRow(fa, 0, 'fastest: ' + N(fa.gs * 3.6) + ' km/h')}</ul>` : ''}
<h3>Lighting</h3><div class="chips"><button type="button" data-do="night" ${on(sc.u.uNight.value)}>Day and night</button></div>
<p class="note">${S.src.demo ? 'The flights are simulated.' : 'Positions: OpenSky Network, adsb.fi and adsb.lol (ODbL). Routes: adsbdb. Photos: planespotters.net.'} Imagery: NASA. Borders: Natural Earth. Airports: OurAirports. Airlines: OpenFlights.</p>`;
}
function openAirport(p) { S.ap = p; S.sel = null; stopFollow(); rebuild(); openPanel('aeroport'); fly({ lon: p.lon, lat: p.lat, span: Math.min(V.span, .16), tilt: 0 }); }
function airportView() {
  const p = S.ap, now = S.src.now(), ar = [], de = [], nr = []; for (const a of S.src.map.values()) { const r = a.route; if (r?.ok && r.to.iata === p.iata) ar.push(a); else if (r?.ok && r.from.iata === p.iata) de.push(a); else { posAt(a, now, tmp); const d = gcDist(p.lon, p.lat, tmp.lon, tmp.lat) * R_KM; if (d < 120) nr.push([d, a]); } }
  ar.sort((a, b) => a.eta - b.eta); de.sort((a, b) => b.dep - a.dep); nr.sort((a, b) => a[0] - b[0]);
  return `<div class="hd"><div><h2>${esc(p.city)}</h2><p>${esc(p.name)}, ${esc(country(p.iso))}</p></div>${X}</div><div class="cells"><div><span>Code</span><b>${big(esc(p.iata))}</b><small>${esc(p.icao)}</small></div><div><span>Elevation</span><b>${big(N(p.elev * .3048))} m</b><small>${N(p.elev)} ft</small></div></div>`
    + (ar.length ? `<h3>Arriving: ${ar.length}</h3><ul class="list">${ar.slice(0, 30).map(a => flightRow(a, now, a.sim ? 'arrives ' + clock(a.eta) : '')).join('')}</ul>` : '') + (de.length ? `<h3>Departed: ${de.length}</h3><ul class="list">${de.slice(0, 30).map(a => flightRow(a, now, a.sim ? 'left ' + clock(a.dep) : '')).join('')}</ul>` : '') + (nr.length ? `<h3>${ar.length + de.length ? 'Other aircraft' : 'Aircraft'} within 120 km</h3><ul class="list">${nr.slice(0, 30).map(x => flightRow(x[1], now, `${x[0] < 1 ? 'under 1' : N(x[0])} km away, ${x[1].gnd ? 'on the ground' : N(x[1].alt) + ' m'}`)).join('')}</ul>` : '') + (ar.length + de.length + nr.length ? '' : '<p class="note">No aircraft nearby right now.</p>');
}
let drawn = '';
function morph(o, n) {
  if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName) return o.replaceWith(n);
  if (o.nodeType === 3) { if (o.data !== n.data) o.data = n.data; return; }
  for (const x of [...o.attributes]) if (!n.hasAttribute(x.name)) o.removeAttribute(x.name); for (const x of n.attributes) if (o.getAttribute(x.name) !== x.value) o.setAttribute(x.name, x.value);
  const A = [...o.childNodes], B = [...n.childNodes]; B.forEach((b, i) => A[i] ? morph(A[i], b) : o.append(b)); A.slice(B.length).forEach(x => x.remove());
}
function draw(soft) {
  const b = $('body'), p = S.panel; if (!p || !S.src) return; if (p === 'zbor' && !S.sel) return closePanel(); const h = p === 'zbor' ? flightView() : p === 'cauta' ? searchView() : p === 'filtre' ? filterView() : airportView();
  if (soft && h === drawn) return; if (soft) { const n = document.createElement('div'); n.innerHTML = h; const A = [...b.childNodes], B = [...n.childNodes]; B.forEach((x, i) => A[i] ? morph(A[i], x) : b.append(x)); A.slice(B.length).forEach(x => x.remove()); drawn = h; if (p === 'cauta') results(); return; }
  b.innerHTML = drawn = h; b.scrollTop = 0;
  if (p === 'cauta') { const q = $('q'); q.oninput = () => { S.q = q.value; results(); }; results(); if (innerWidth >= 900) q.focus(); }
}
$('body').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.do === 'close') closePanel(); else if (d.do === 'track') track(); else if (d.do === 'chase') chase(); else if (d.do === 'whole') whole(); else if (d.do === 'night') { sc.u.uNight.value = sc.u.uNight.value ? 0 : 1; save('night', sc.u.uNight.value); draw(true); act(); }
  else if (d.id) { const a = S.src.map.get(d.id); if (a) select(a, true); } else if (d.ap) { const p = byIata.get(d.ap); if (p) openAirport(p); }
  else if (d.alt != null) { S.alt = +d.alt || null; rebuild(); draw(true); } else if (d.kind) { S.kinds.has(d.kind) ? S.kinds.delete(d.kind) : S.kinds.add(d.kind); rebuild(); draw(true); } else if (d.al) { S.al = S.al === d.al ? null : d.al; rebuild(); draw(true); }
});
{ const s = $('sheet'), gr = $('grab'); let y0 = null; const set = t => { s.classList.toggle('tall', t); fit(); }; gr.onclick = () => { if (y0 !== 'd') set(!s.classList.contains('tall')); y0 = null; }; gr.onpointerdown = e => { gr.setPointerCapture(e.pointerId); y0 = e.clientY; }; gr.onpointerup = e => { const d = e.clientY - y0; if (Math.abs(d) < 24) { y0 = null; return; } y0 = 'd'; if (d < 0) set(true); else if (s.classList.contains('tall') && S.panel !== 'cauta') set(false); else closePanel(); setTimeout(() => { y0 = null; }, 50); }; }
$('bsearch').onclick = () => S.panel === 'cauta' ? closePanel() : (S.sel = null, stopFollow(), rebuild(), openPanel('cauta'));
$('bfilter').onclick = () => S.panel === 'filtre' ? closePanel() : (S.sel = null, stopFollow(), rebuild(), openPanel('filtre'));
$('bstyle').onclick = () => { setStyle(sc.style === 'sat' ? 'map' : 'sat'); act(); }; $('bhome').onclick = () => { stopFollow(); fly(HOME()); draw(true); };
$('zin').onclick = () => fly({ span: clamp(V.span * .55, .012, maxSpan()) }, 350); $('zout').onclick = () => fly({ span: clamp(V.span * 1.8, .012, maxSpan()) }, 350);
$('m3').onclick = () => setMode(0); $('m2').onclick = () => setMode(1); $('btv').onclick = () => tv.set(!tv.on, true);
const SPEEDS = [1, 20, 120]; $('time').onclick = () => { const s = SPEEDS[(SPEEDS.indexOf(S.src.speed) + 1) % SPEEDS.length]; S.src.setSpeed(s); clockUI(); act(); };
function clockUI() { if (!S.src?.demo) return; $('tclock').textContent = clock(S.src.now()); $('tspeed').textContent = '×' + S.src.speed; $('time').setAttribute('aria-label', `Simulated time ${clock(S.src.now())}, running at ${S.src.speed} times normal speed. Press to change the speed.`); }

// --- stratul de desen: rută, urmă, etichete ---
let labels = [], ui = [], latY = [0, 0], tapeA = 0; const CUL = Object.fromEntries(['alb', 'abur', 'cyan', 'magenta'].map(k => [k, getComputedStyle(doc).getPropertyValue('--' + k).trim()])), HALO = 'rgba(4,7,13,.85)';
// zonele ocupate de interfață, ocolite de etichetele de pe hartă; vocea se citește la fiecare cadru, fiindcă subtitrarea apare și crește oricând
// în dreapta titlului rămâne loc liber: un nume de țară lipit de el s-ar citi ca parte din titlu
const pad = r => [r.x - 6, r.y - 4, r.width + 12, r.height + 8];
const uiBoxes = () => { const q = s => [...document.querySelectorAll(s)].map(e => e.getBoundingClientRect()).filter(r => r.width); ui = q('#time,#clock,.tools,.leg,.mode,.zoom').map(pad).concat(q('.top h1,#stat').map(r => [r.x - 6, r.y - 4, r.width + 3 * S.rem, r.height + 8])); latY = [Math.max(...q('.top h1,#stat,#time').map(r => r.bottom)) + S.rem * 2.5, q('.low')[0].top - S.rem * 2.5]; };
const voiceBoxes = () => [...document.querySelectorAll('.v-btn,.v-cap,.v-wake,.v-msg,.v-text.on .v-om,.v-text.on .v-prev,.v-text.on .v-now')].flatMap(e => getComputedStyle(e).visibility === 'hidden' ? [] : [...e.getClientRects()]).filter(r => r.width && r.height).map(pad);
const font = (w, r, id) => { g.font = `${w} ${r * S.rem}px ${id ? 'Michroma,B612,sans-serif' : 'B612,Verdana,sans-serif'}`; };
const text = (s, x, y, c = CUL.alb) => { g.lineJoin = 'round'; g.lineWidth = S.rem * .22; g.strokeStyle = HALO; g.strokeText(s, x, y); g.fillStyle = c; g.fillText(s, x, y); };

// Scalele de coordonate: diviziunile sunt meridianele și paralelele care trec prin centrul vederii, proiectate acolo unde sunt.
const STEPS = [[.1, .02], [.2, .05], [.5, .1], [1, .2], [2, .5], [5, 1], [10, 2], [20, 5], [30, 10]];
function scales(W, H, dt) {
  const u = S.rem, ok = innerWidth >= 900 && (V.t <= 0 || V.t >= 1) && V.tilt < .25 && Math.abs(V.brg) < .25; tapeA = ok ? still ? 1 : Math.min(1, tapeA + dt / 300) : 0; if (!tapeA) return [];
  const [cx, cy] = mid(), k = H / (2 * Math.tan(18 * RAD) * sc.dist) * RAD, X0 = S.safe[0], Y0 = S.safe[1], x1 = W - V.padX - X0, grid = [], open = 1 - (1 - boot) ** 3;
  const deg = (x, pos, neg, n = 0) => { const d = +x.toFixed(n); return `${Math.abs(d).toLocaleString('en-GB', { minimumFractionDigits: n, maximumFractionDigits: n })}°${d && Math.abs(d) < 180 ? ' ' + (d > 0 ? pos : neg) : ''}`; };
  const tape = (c, px, gap, lo, hi, mid0, name, at, tick, label) => {
    const [big, small] = STEPS.find(s => s[0] * px >= gap * u) || STEPS[STEPS.length - 1], range = Math.min(88, (hi - lo) / px), n0 = Math.ceil((c - range) / small), n1 = Math.floor((c + range) / small), dec = big < 1 ? 1 : 0; let last = -1e9;
    for (let i = n0; i <= n1; i++) { const v = i * small, major = Math.abs(v / big - Math.round(v / big)) < 1e-6, q = at(v); if (q == null || q < lo || q > hi || Math.abs(q - mid0) > open * (hi - lo)) continue; if (major) grid.push([name, v]); if (!major && Math.abs(q - last) < u * .3) continue; last = q; const fade = Math.min(1, (q - lo) / (3 * u), (hi - q) / (3 * u)); g.globalAlpha = tapeA * Math.max(0, fade) * (major ? .75 : .4); tick(q, major); if (major && Math.abs(q - mid0) > gap * .62 * u && Math.abs(q - (at(v - Math.sign(v - c) * big) ?? 1e9)) > gap * .45 * u) label(deg(name === 'lon' ? wrap(v * RAD) / RAD : v, name === 'lon' ? 'E' : 'N', name === 'lon' ? 'W' : 'S', dec), q, CUL.abur); }
    g.globalAlpha = tapeA; tick(mid0, true, CUL.alb); label(deg(name === 'lon' ? wrap(c * RAD) / RAD : c, name === 'lon' ? 'E' : 'N', name === 'lon' ? 'W' : 'S', big < 5 ? 1 : 0), mid0, CUL.alb); g.globalAlpha = 1;
  };
  g.lineCap = 'butt'; font(400, .875); const seg = (a, b, c, d, col = CUL.alb) => { g.lineWidth = Math.max(1, u / 12); g.strokeStyle = col; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); };
  tape(V.lon / RAD, k * Math.cos(V.lat), 6.5, X0, x1, cx, 'lon', v => { sc.project(v * RAD, V.lat, 0, pt); return pt.vis ? pt.x : null; }, (x, M, col) => seg(x, Y0 - u * (M ? .625 : .3), x, Y0, col), (s, x, c) => text(s, x - g.measureText(s).width / 2, Y0 + u * .75, c));
  if (latY[1] - latY[0] > 12 * u) tape(V.lat / RAD, k, 4, latY[0], latY[1], cy, 'lat', v => { if (Math.abs(v) > 85) return null; sc.project(V.lon, v * RAD, 0, pt); return pt.vis ? pt.y : null; }, (y, M, col) => seg(X0 - u * (M ? .625 : .3), y, X0, y, col), (s, y, c) => text(s, X0 + u * .5, y, c));
  return grid;
}
function overlay(now, ts, dt) {
  const W = sc.w, H = sc.h, u = S.rem, map = sc.style === 'map', ex = sc.exag(), K = ex / 6371008.8, boxes = [...ui, ...voiceBoxes()], out = []; g.clearRect(0, 0, W, H); labels = out; const folding = V.t > 0 && V.t < 1;
  const E = W - V.padX, HH = H - V.pad, way = [], hit = ([x, y, w, h]) => boxes.some(b => x < b[0] + b[2] && x + w > b[0] && y < b[1] + b[3] && y + h > b[1]), box = (x, y, w, h) => x > 2 && x + w < E - 2 && y + h < HH && !hit([x, y, w, h]) && boxes.push([x, y, w, h]) > 0;
  const line = (P, w, c, dash) => { g.beginPath(); let pen = false, lx = 0, ly = 0; for (const q of P) { sc.project(q[0], q[1], q[2] * K, pt); if (!pt.vis || (pen && Math.abs(pt.x - lx) > W * 1.2)) { pen = false; if (!pt.vis) continue; } if (c === CUL.magenta) { const n = pen ? Math.min(200, Math.ceil(Math.hypot(pt.x - lx, pt.y - ly) / u)) : 1; for (let i = 1; i <= n; i++) way.push([lx + (pt.x - lx) * i / n, ly + (pt.y - ly) * i / n]); } pen ? g.lineTo(pt.x, pt.y) : g.moveTo(pt.x, pt.y); pen = true; lx = pt.x; ly = pt.y; } g.setLineDash(dash || []); g.lineCap = dash ? 'butt' : 'round'; g.lineWidth = w * u / 16; g.strokeStyle = c; g.stroke(); g.setLineDash([]); };
  const a = S.sel, ring = a ? Math.max(1.3 * u, sc.planePx * 1.35 * Math.max(1, a.size || 1) + .3 * u) : 0, hole = q => { sc.project(q[0], q[1], q[2] * K, pt); g.save(); g.beginPath(); g.rect(0, 0, W, H); g.arc(pt.x, pt.y, S.chase ? Math.min(W, H) * .12 : ring, 0, 7); g.clip('evenodd'); };
  // numele unui capăt de rută sau al aeroportului ales: în dreapta, în stânga, sub sau deasupra punctului; întâi cu orașul, apoi doar codul.
  // Se scrie mereu cât timp punctul e în zona liberă: dacă nu e loc nicăieri, codul merge unde acoperă cel mai puțin.
  const tag = (p, gap, me) => {
    const px = pt.x, py = pt.y; boxes.push([px - .5 * u, py - .5 * u, u, u]); if (px < 0 || px > E || py < 0 || py > HH) return; const dot = boxes.pop(); let best = null;
    const over = b => boxes.reduce((s, o) => s + Math.max(0, Math.min(b[0] + b[2], o[0] + o[2]) - Math.max(b[0], o[0])) * Math.max(0, Math.min(b[1] + b[3], o[1] + o[3]) - Math.max(b[1], o[1])), me ? Math.max(0, Math.min(b[0] + b[2], me[0] + me[2]) - Math.max(b[0], me[0] - me[2])) * Math.max(0, Math.min(b[1] + b[3], me[1] + me[2]) - Math.max(b[1], me[1] - me[2])) : 0);
    for (const s of [`${p.iata} ${p.city}`, p.iata]) { const w = g.measureText(s).width; for (const [x, y] of [[px + gap, py], [px - gap - w, py], [px - w / 2, py + gap + .6 * u], [px - w / 2, py - gap - .6 * u]]) { const b = [x - 4, y - .75 * u, w + 8, 1.5 * u]; if (x < 4 || x + w > E - 6 || b[1] < 0 || b[1] + b[3] > HH) continue; const c = over(b); if (!best || c < best.c) best = { s, x, y, w, b, c }; if (!c) break; } if (best && !best.c) break; best = s === p.iata ? best : null; }
    boxes.push(dot); if (!best) return; boxes.push(best.b); text(best.s, best.x, best.y); out.push({ ap: byIata.get(p.iata), x: px, y: py, w: best.w + gap });
  };
  g.textBaseline = 'middle'; const grid = scales(W, H, dt);
  // pe harta radar, meridianele și paralelele continuă diviziunile scalelor
  if (map && grid.length) { const L = Math.min(1.4, V.span * 1.4), at = (o, i, m) => o + (i / 24 - .5) * 2 * Math.min(m, L * W / H); g.globalAlpha = .1 * tapeA; for (const [t, v] of grid) line(Array.from({ length: 25 }, (_, i) => t === 'lon' ? [v * RAD, clamp(at(V.lat, i, 1.4), -1.4, 1.4), 0] : [at(V.lon, i, 1.5), v * RAD, 0]), 1, CUL.alb); g.globalAlpha = 1; }
  if (tapeA) boxes.push([0, 0, W, S.safe[1] + u * 1.4], [0, latY[0] - u, S.safe[0] + u * 4.5, latY[1] - latY[0] + 2 * u]);
  if (a && !folding) {
    posAt(a, now, tmp); const me = [tmp.lon, tmp.lat, tmp.alt], r = a.route;
    if (r?.ok) { const seg = (A, B, a0, a1, top) => { const D = gcDist(A[0], A[1], B[0], B[1]) * R_KM, n = Math.max(12, Math.min(110, D / 60 | 0)), P = []; for (let i = 0; i <= n; i++) { const f = i / n, [lo, la] = gcInterp(A[0], A[1], B[0], B[1], f), dA = f * D, dB = (1 - f) * D; P.push([lo, la, Math.min(top, a0 + dA * 55, a1 + dB * 45)]); } return P; }, top = Math.max(me[2], a.sim ? a.slot.top : 10500), F = [r.from.lon, r.from.lat], T = [r.to.lon, r.to.lat]; const past = a.trail?.length > 5 && gcDist(a.trail[0][0], a.trail[0][1], F[0], F[1]) < .02 ? a.trail.concat([me]) : seg(F, me, 0, me[2], top), next = seg(me, T, me[2], 0, top);
      hole(me);
      line(next, 5, HALO); line(next, 2.5, CUL.magenta, [.5 * u, .45 * u]); line(past, 6, HALO); line(past, 3.5, CUL.magenta); g.restore(); font(700, 1); sc.project(me[0], me[1], me[2] * K, pt); const mx = pt.x, my = pt.y;
      for (const p of [r.from, r.to]) { sc.project(p.lon, p.lat, 0, pt); if (!pt.vis) continue; g.beginPath(); g.arc(pt.x, pt.y, .375 * u, 0, 7); g.fillStyle = CUL.magenta; g.fill(); g.lineWidth = .15 * u; g.strokeStyle = HALO; g.stroke(); tag(p, .75 * u, [mx, my, ring]); }
    } else if (a.trail?.length > 1) { hole(me); line(a.trail.concat([me]), 6, HALO); line(a.trail.concat([me]), 3.5, CUL.magenta); g.restore(); }
    sc.project(me[0], me[1], me[2] * K, pt); if (pt.vis) { const x = pt.x, y = pt.y; if (V.tilt > .15) { sc.project(me[0], me[1], 0, pt); g.beginPath(); g.moveTo(x, y); g.lineTo(pt.x, pt.y); g.lineWidth = .09 * u; g.strokeStyle = CUL.alb; g.setLineDash([.2 * u, .25 * u]); g.stroke(); g.setLineDash([]); g.beginPath(); g.ellipse(pt.x, pt.y, .45 * u, .45 * u * Math.cos(V.tilt), 0, 0, 7); g.fillStyle = 'rgba(0,0,0,.55)'; g.fill(); } if (!S.chase) mark(a, x, y, ring, E, boxes, way); else boxes.push([x - 7 * u, y - 4 * u, 14 * u, 8 * u]); }
  }
  if (S.ap && !folding) { sc.project(S.ap.lon, S.ap.lat, 0, pt); if (pt.vis) { g.beginPath(); g.arc(pt.x, pt.y, .7 * u, 0, 7); g.lineWidth = .15 * u; g.strokeStyle = CUL.cyan; g.stroke(); font(700, 1); tag(S.ap, 1.1 * u); } }
  if (ts < aimT && !folding) reticle(now, K, boxes);
  if (folding) return; const sp = V.span, R = sp * (W > H ? W / H : H / W) * (1 + V.tilt) * .75 + .02, top = tapeA ? S.safe[1] + u * 1.4 : 0;
  if (sp < 1.35 && sp > .16) { font(400, 1); const lim = sp > .8 ? 30 : sp > .45 ? 6 : 1.2; let n = 0; for (const c of lands) { if (c[3] < lim || n > 26) break; const lo = c[1] * RAD, la = c[2] * RAD; if (gcDist(V.lon, V.lat, lo, la) > R) continue; sc.project(lo, la, 0, pt); if (!pt.vis || pt.y < top) continue; const w = g.measureText(c[0]).width; if (way.some(q => Math.abs(q[0] - pt.x) < w / 2 + .5 * u && Math.abs(q[1] - pt.y) < u)) continue; if (!box(pt.x - w / 2 - 6, pt.y - .7 * u, w + 12, 1.4 * u)) continue; g.globalAlpha = .75; text(c[0], pt.x - w / 2, pt.y); g.globalAlpha = 1; n++; } }
  if (sp < .75) {
    let n = 0; const mx = W < 600 ? 22 : 46, d = .22 * u, ends = a?.route?.ok ? [a.route.from, a.route.to] : []; // lângă un capăt al rutei nu se scriu aeroporturile secundare
     font(700, .875);
    for (const p of airports) { if (n >= mx) break; if (p === S.ap || ends.some(e => e.iata === p.iata || (p.second && gcDist(e.lon, e.lat, p.lon, p.lat) < .025))) continue; if (p.rank > (sp > .4 ? 0 : sp > .17 ? 1 : 2)) break; if (Math.abs(p.lat - V.lat) > R || gcDist(V.lon, V.lat, p.lon, p.lat) > R) continue; sc.project(p.lon, p.lat, 0, pt); const x = pt.x, y = pt.y; if (!pt.vis || y < top) continue; const s = sp < .3 ? `${p.iata} ${p.city}` : p.iata, w = g.measureText(s).width; if (!box(x - .4 * u, y - .65 * u, w + 1.3 * u, 1.3 * u)) continue; g.fillStyle = CUL.alb; g.fillRect(x - d, y - d, 2 * d, 2 * d); g.lineWidth = .1 * u; g.strokeStyle = HALO; g.strokeRect(x - d, y - d, 2 * d, 2 * d); text(s, x + .55 * u, y); out.push({ ap: p, x, y, w: w + .75 * u }); n++; }
  }
  if (sp < .34) { const vis = []; for (const b of S.list) { if (Math.abs(b.lat - V.lat) > R) continue; posAt(b, now, tmp); if (gcDist(V.lon, V.lat, tmp.lon, tmp.lat) > R) continue; sc.project(tmp.lon, tmp.lat, tmp.alt * K, pt); if (!pt.vis || pt.x < 0 || pt.x > E || pt.y < top || pt.y > HH) continue; vis.push([pt.x, pt.y, b]); if (vis.length > 130) return; } font(400, .875); for (const [x, y, b] of vis) { const s = b.cs || b.reg; if (!s || b === S.sel) continue; const w = g.measureText(s).width; if (box(x + .8 * u, y - 1.25 * u, w + 4, 1.15 * u)) text(s, x + .9 * u, y - .68 * u); } }
}
// Avionul ales, marcat ca pe un ecran radar: cerc, indicativ și o linie subțire până la geamul cu detalii.
// Linia e albă, ca să nu pară o a doua rută, iar indicativul stă în colțul cel mai liber și mai departe de ruta adevărată (way).
function mark(a, x, y, r, edge, boxes, way) {
  const u = S.rem, s = a.cs || a.reg || a.id.toUpperCase(), c = r * Math.SQRT1_2, k = c + 1.1 * u, taken = boxes.slice(), cross = (b, o) => b[0] < o[0] + o[2] && b[0] + b[2] > o[0] && b[1] < o[1] + o[3] && b[1] + b[3] > o[1]; g.lineCap = 'butt';
  g.save(); g.shadowColor = 'rgba(255,79,163,.45)'; g.shadowBlur = .6 * u * (ov.width / sc.w); for (const [w, col] of [[.3, HALO], [.14, CUL.magenta]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.lineWidth = w * u; g.strokeStyle = col; g.stroke(); } g.restore(); boxes.push([x - r - 4, y - r - 4, 2 * r + 8, 2 * r + 8]); if (x < 0 || x > edge || y < 0 || y > sc.h - V.pad) return;
  font(400, 1.25, true); const w = g.measureText(s).width, pane = S.panel === 'zbor' && V.padX > S.padX * .9 && V.padX > 1;
  const { h, v, box, y1, line } = [[1, -1], [1, 1], [-1, -1], [-1, 1]].map(([h, v]) => {
    const x1 = x + h * k, y1 = y + v * k, box = [h > 0 ? x1 - 4 : x1 - w - 4, y1 - 1.75 * u, w + 8, 1.95 * u], line = h > 0 && pane && x1 + w < edge - 2 * u; let cost = box[0] < 4 || box[0] + box[2] > edge - 4 || taken.some(b => cross(box, b)) ? 1000 : h < 0 ? 5 : 0;
    for (const p of way) if (cross(box, [p[0] - 2, p[1] - 2, 4, 4])) cost += 20; else if (line && p[0] > x1 && p[0] < edge && Math.abs(p[1] - y1) < .7 * u) cost += 2; return { h, v, box, y1, line, cost };
  }).sort((p, q) => p.cost - q.cost)[0];
  // niciun colț liber (ecran mic): eticheta se trage înapoi din marginea ecranului și de sub unelte
  const lim = Math.min(edge, ...taken.filter(b => b[0] > x && b[1] < box[1] + box[3] && b[1] + b[3] > box[1]).map(b => b[0])); if (h > 0 && box[0] + box[2] > lim - 4) box[0] = Math.max(4, lim - 4 - box[2]); if (box[0] < 4) box[0] = 4;
  const end = line ? edge : h > 0 ? box[0] + box[2] - 4 : box[0] + 4; g.globalAlpha = .85;
  for (const [lw, col] of [[.2, HALO], [.065, CUL.alb]]) { g.beginPath(); g.moveTo(x + h * c, y + v * c); g.lineTo(x + h * k, y1); g.lineTo(end, y1); g.lineWidth = lw * u; g.strokeStyle = col; g.stroke(); } g.globalAlpha = 1;
  if (line) { g.fillStyle = CUL.magenta; g.fillRect(edge - .14 * u, y1 - 1.1 * u, .14 * u, 2.2 * u); box[2] = edge - box[0]; } text(s, box[0] + 4, y1 - .95 * u); boxes.push(box);
}
// Ținta din centru apare doar cât cineva conduce din taste; avionul care ar fi ales cu Enter e încercuit.
let candT = 0;
function reticle(now, K, boxes) {
  const u = S.rem, [x, y] = mid(), t = performance.now(); if (t - candT > 120) { candT = t; cand = nearest(x, y, sc.h * .2); } g.globalAlpha = Math.min(1, (aimT - t) / 500); g.lineCap = 'butt';
  for (const [w, c] of [[.28, HALO], [.1, CUL.cyan]]) { g.lineWidth = w * u; g.strokeStyle = c; g.beginPath(); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(x + i * u * .6, y + j * u * .6); g.lineTo(x + i * u * 1.5, y + j * u * 1.5); } g.stroke(); }
  if (cand && cand !== S.sel) { posAt(cand, now, tmp); sc.project(tmp.lon, tmp.lat, tmp.alt * K, pt); if (pt.vis) { const s = cand.cs || cand.reg || cand.id.toUpperCase(); g.beginPath(); g.arc(pt.x, pt.y, .95 * u, 0, 7); g.stroke(); font(400, 1.125, true); const w = g.measureText(s).width; boxes.push([pt.x + 1.1 * u, pt.y - 1.6 * u, w + .4 * u, 1.6 * u]); text(s, pt.x + 1.25 * u, pt.y - .85 * u, CUL.cyan); } } g.globalAlpha = 1;
}

// --- bucla principală ---
let lastF = 0, tUI = 0, tBox = 0, tPan = 0, sty = 0;
function loop(ts) {
  requestAnimationFrame(loop); if (!S.src) { if (ts - lastF > 50) { lastF = ts; sc.frame(Date.now() / 1000, T0); } return; } const talk = self.cerVoice?.state || 'off';
  const slow = tv.auto || S.follow, busy = tw || down || talk !== 'off' || boot < 1 || ts < aimT || sc.u.uGlow.value > .01 || S.chase || ts - lastAct < 900 || Math.abs(vel[0]) + Math.abs(vel[1]) > .01 || Math.abs((S.pad || 0) - V.pad) > .5 || (S.src.demo && S.src.speed > 1 && !still); if (!busy && ts - lastF < (slow ? 30 : sc.dirty ? 0 : 66)) return; const dt = Math.min(60, ts - lastF); lastF = ts; if (boot < 1 && (S.all || ts > (bootAt ||= ts + 5000))) { boot0 ||= ts; // fără date, pornirea se încheie oricum după 5 secunde
     boot = Math.min(1, (ts - boot0) / 1600); status(); }
  tv.frame(ts, dt, talk); const now = S.src.now(); if (S.src.tick(now, V)) rebuild();
  if (tw) { const k = Math.min(1, (ts - tw.t0) / tw.ms); tw.go(Math.max(0, k)); if (k >= 1) { const e = tw.end; tw = null; V.lon = wrap(V.lon); e?.(); } }
  else if (!down && Math.abs(vel[0]) + Math.abs(vel[1]) > .01 && !still) { move(vel[0] * dt, vel[1] * dt); const f = .994 ** dt; vel[0] *= f; vel[1] *= f; }
  if (S.follow && S.sel) { posAt(S.sel, now, tmp); if (!tw) { V.lon = wrap(tmp.lon); V.lat = clamp(tmp.lat, -1.4, 1.4); if (S.chase) V.brg += wrap(S.sel.trk - V.brg) * .06; } V.tz += ((S.chase ? tmp.alt / 6371008.8 * sc.exag() : 0) - V.tz) * .12; } else V.tz *= .85;
  V.pad += ((S.pad || 0) - V.pad) * (still ? 1 : .2); V.padX += ((S.padX || 0) - V.padX) * (still ? 1 : .2); const st = sc.style === 'map' ? 1 : 0; sty += (st - sty) * (still ? 1 : .16); if (Math.abs(st - sty) < .004) sty = st; else wake(); sc.u.uStyle.value = sty; sc.u.uLine.value = V.span < .5 ? .45 : .75;
  if (!tw) V.span = Math.min(V.span, maxSpan()); if (V.t > .5) { const hh = V.span * (sc.h > sc.w ? sc.h / sc.w : 1) / 2 / Math.max(.2, Math.cos(V.lat)), M = Math.log(Math.tan(Math.PI / 4 + V.lat / 2)), lim = Math.max(0, 3.13 - hh); if (Math.abs(M) > lim && !tw) V.lat = 2 * Math.atan(Math.exp(Math.sign(M) * lim)) - Math.PI / 2; }
  sky(talk, dt); sc.frame(now, T0); overlay(now, ts, dt);
  if (ts - tBox > 250) { tBox = ts; uiBoxes(); }
  if (ts - tUI > 1000) { tUI = ts; status(); clockUI(); if (!S.src.demo && S.sel && !S.gone && ts > (S.nextP || 0)) { S.nextP = ts + 7000; const s = S.sel; S.src.refresh(s).catch(() => { }); } }
  if (ts - tPan > (S.panel === 'zbor' ? 700 : 5000)) { tPan = ts; if ((S.panel === 'zbor' || S.panel === 'aeroport')) draw(true); }
}
// Vocea aprinde atmosfera; când marginea planetei nu e pe ecran, aprinde orizontul de jos (#zare)
function sky(talk, dt) {
  sc.gu.uPow.value = 1 - (1 - boot) ** 3; sc.voice(talk, self.cerVoice?.level, dt, still); const near = Math.max(V.t, clamp((1.7 - V.span) / .7, 0, 1)), o = sc.u.uGlow.value * near, st = $('zare').style; $('scrim').style.opacity = near.toFixed(2);
  if (o > .004 || st.opacity > 0) { st.opacity = o.toFixed(3); st.transform = `scaleY(${(.55 + sc.gu.uLv.value * .45).toFixed(3)})`; }
}
// pe televizor, scena 3D rămâne sub 4,2 milioane de pixeli
function size() { const d = Math.min(devicePixelRatio || 1, innerWidth < 900 ? 2 : 1.75), cs = getComputedStyle(document.querySelector('.low')); S.rem = parseFloat(getComputedStyle(doc).fontSize); S.safe = [parseFloat(cs.left), parseFloat(cs.bottom) - (parseFloat(doc.style.getPropertyValue('--sheet')) || 0)];
  sc.ui = tv.on ? S.rem / 16 * .75 : 1; sc.resize(innerWidth, innerHeight, tv.on ? Math.min(d, Math.sqrt(4.2e6 / (innerWidth * innerHeight))) : d); ov.width = innerWidth * d; ov.height = innerHeight * d; g.setTransform(d, 0, 0, d, 0, 0); fit(); uiBoxes(); }
tv.init({ S, still, save, load, size, halt, live: LIVE }); addEventListener('resize', size); size(); V.span = homeSpan(); V.lat = 36 * RAD; V.lon = 22 * RAD; sc.u.uNight.value = load('night', 1); setStyle(S.styles[0], true); requestAnimationFrame(loop);

const json = f => fetch('./data/' + f).then(r => { if (!r.ok) throw new Error(f); return r.json(); }), img = f => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = './data/' + f; });
img('zi-mic.webp').then(i => sc.dayImg || sc.setImage('day', i)).catch(() => { }).then(() => { img('zi.webp').then(i => sc.setImage('day', i)); img('noapte.webp').then(i => sc.setImage('night', i)); });
json('lume.json').then(t => { sc.setWorld(t); wake(); }); json('tari.json').then(t => { lands = t; });
Promise.all([json('airports.json'), json('airlines.json')]).then(([ap, al]) => {
  for (const r of al) { airlines.set(r[0], r); if (r[1]) byAirIata.has(r[1]) ? byAirIata.get(r[1]).push(r[0]) : byAirIata.set(r[1], [r[0]]); }
  for (const [k, iata, n] of AIRLINES) { const o = airlines.get(k); airlines.set(k, [k, o?.[1] || iata, n, o?.[3] || '']); if (iata && !byAirIata.get(iata)?.includes(k)) byAirIata.set(iata, [...(byAirIata.get(iata) || []), k]); }
  const hub = new Map(HUBS.map((k, i) => [k, i])), second = new Set('LGW STN LTN LCY ORY BVA CRL CIA BGY LIN SAW WMI NYO BMA HHN IEV VKO DME LGA MDW HOU DAL OAK TSA GMP SHA ITM DMK TFN CGH AEP LDA'.split(' ')), ord = p => (hub.get(p.iata) ?? 999) + (p.second ? 2000 : 0); airports = ap.map(r => ({ iata: r[0], icao: r[1], name: r[2], city: cityName(r[0], r[3], r[4]), iso: r[4], lat: r[5] * RAD, lon: r[6] * RAD, elev: r[7], big: r[8] === 1, second: second.has(r[0]), rank: hub.has(r[0]) ? 0 : r[8] === 1 ? 1 : 2, key: norm(cityName(r[0], r[3], r[4]) + ' ' + r[3] + ' ' + r[2]) })).sort((a, b) => a.rank - b.rank || ord(a) - ord(b)); byIata = new Map(airports.map(a => [a.iata, a]));
  S.src = LIVE ? new Live(airports) : new Sim(airports); S.src.onTrail = a => { if (S.sel === a) { draw(true); wake(); } }; if (still && S.src.demo) S.src.speed = 1; if (S.src.demo) { $('time').hidden = false; clockUI(); } rebuild(); wake(); uiBoxes();
}).catch(() => { $('stat').textContent = 'Could not load the airport list. Reload the page to try again.'; });
// Puntea pentru agentul vocal (voice.js, agent-tools.js) și pentru teste. Nu scoate nimic de aici.
self.cer = { S, V, sc, select, setMode, fly, chase, closePanel, openPanel, track, whole, stopFollow, openAirport, setStyle, rebuild, draw, act, wake, tv, zoom, maxSpan, HOME, ALTS, alName, flightNo, arrival, norm, get airports() { return airports; }, get byIata() { return byIata; }, get airlines() { return airlines; }, get byAirIata() { return byAirIata; }, get lands() { return lands; } };
