// Trafic simulat: companii, hub-uri și aeroporturi reale, zboruri inventate.
// Fiecare zbor merge pe ortodromă, cu urcare, croazieră și coborâre.
import { RAD, R_KM, gcDist, gcBearing, gcInterp } from './info.js';

// companie | hub-uri | tipuri scurt-mediu | tipuri lung-curier | pondere
const FLEET = `ROT|OTP CLJ|B738 AT76 A318||26
HYS|OTP CLJ RMO|A320 A21N||16
WZZ|OTP BUD KTW GDN SOF|A320 A321 A21N||90
WMT|OTP TIA BEG FCO|A321 A21N||60
RYR|STN DUB BGY CRL OTP BVA|B738 B38M||260
RUK|STN MAN|B738||20
EZY|LGW LTN BRS|A320 A20N||80
EJU|MXP CDG BER GVA|A320 A319||80
DLH|FRA MUC|A320 A20N A321|A359 A343 B748 B789|110
EWG|DUS HAM STR|A320 A319||40
AFR|CDG ORY|A320 A318 BCS3|B77W A359 B789|100
KLM|AMS|B738 E190 A21N|B77W B789 B78X|80
BAW|LHR LGW|A320 A20N|B77W A35K B789 A388|100
SWR|ZRH GVA|A320 BCS3|B77W A333|45
AUA|VIE|A320 E195|B789|30
ITY|FCO LIN|A320 A20N BCS3|A339 A359|40
IBE|MAD|A320 A20N|A359 A333|45
VLG|BCN AGP|A320 A20N||60
TAP|LIS OPO|A20N A21N E190|A339|35
SAS|CPH ARN OSL|A20N CRJ9|A359|45
NOZ|OSL BGO|B738 B38M||35
FIN|HEL|A320 E190|A359|22
LOT|WAW|E75L B38M E195|B789|32
AEE|ATH|A320 A21N||26
BTI|RIX|BCS3||22
THY|IST SAW|B738 A321 A21N B38M|B77W A359 B789|150
PGT|SAW ADB|A20N A21N||60
UAE|DXB||B77W A388 A359|95
FDB|DXB|B738 B38M||35
QTR|DOH|A320 B38M|B77W A359 A35K B788|80
ETD|AUH|A320 A321|B789 B78X A35K|32
SVA|JED RUH|A320 A321|B77W B789 A333|55
ELY|TLV|B738 B739|B789|16
MSR|CAI|B738 A20N|B789 B77W|26
ETH|ADD|B738 B38M|A359 B788 B77W|40
KQA|NBO|E190 B738|B788|14
SAA|JNB|A320|A333|10
RAM|CMN|B738|B788|18
AIC|DEL BOM|A20N A21N|B77W B788 A359|65
IGO|DEL BOM BLR HYD CCU MAA|A20N A21N AT76||200
AKJ|BLR BOM|B38M||24
SIA|SIN|B38M|A359 B78X B77W A388|48
SCO|SIN|A20N A21N|B788 B789|20
MAS|KUL|B738 B38M|A359 A333|28
AXM|KUL BKI|A320 A20N||50
THA|BKK|A320|B77W A359 B789|32
VJC|SGN HAN|A320 A321|A333|36
HVN|HAN SGN|A321 A21N|A359 B789|32
GIA|CGK DPS|B738|B77W A333|22
LNI|CGK SUB|B738 B739||42
PAL|MNL|A321 A21N|B77W A359|18
CPA|HKG|A21N|A359 A35K B77W|42
CCA|PEK CTU|A320 A321 B738|B77W A359 B789|105
CES|PVG SHA KMG|A320 A20N B738 C919|A359 B77W A333|125
CSN|CAN SZX|A320 A21N B738|A359 B77W B789|125
CHH|HAK PEK|B738|B789 A333|45
KAL|ICN GMP|B738 A21N|B77W B789 A333|45
AAR|ICN|A321 A21N|A359|22
ANA|HND NRT ITM|B738 A21N|B789 B77W B788|70
JAL|HND NRT FUK|B738|B789 A35K A359|60
QFA|SYD MEL BNE|B738|B789 A388 A333|50
JST|MEL SYD|A320 A21N|B788|26
VOZ|BNE MEL|B738 B38M||28
ANZ|AKL CHC|A320 A21N AT76|B789 B77W|24
DAL|ATL DTW MSP SLC JFK LAX|B738 A321 A21N B739 BCS3|A359 A339 B763|250
UAL|ORD DEN EWR IAH SFO IAD|B738 B39M A320 A21N|B789 B77W B78X B772|240
AAL|DFW CLT MIA PHL PHX ORD|A321 B738 B38M A319|B77W B789 B788|250
SWA|DAL MDW BWI LAS DEN PHX HOU|B738 B38M B737||280
JBU|JFK BOS FLL|A320 A321 BCS3||65
ASA|SEA PDX ANC|B739 B39M E75L|A332|65
SKW|DEN ORD SLC LAX|E75L CRJ7||130
FFT|DEN MCO|A20N A21N||35
ACA|YYZ YVR YUL|A320 BCS3 B38M|B77W B789 A333|65
WJA|YYC YYZ|B738 B38M|B789|32
AMX|MEX MTY|B738 B38M|B789|30
VOI|GDL TIJ MEX|A20N A21N||32
AVA|BOG|A320 A20N|B788|28
CMP|PTY|B738 B39M||24
LAN|SCL LIM|A320 A20N|B789|30
TAM|GRU BSB|A320 A321|B77W A359|40
AZU|VCP CNF|E195 A20N|A339|32
GLO|CGH GIG|B738 B38M||30
ARG|AEP EZE|B738|A332|18
FDX|MEM IND CGN||B77L B763 MD11|38
UPS|SDF CGN||B748 B763 MD11|32
BCS|LEJ BRU|B752|A306 A333|18
CLX|LUX||B748|12
GTI|ANC CVG||B748 B77L|14`.split('\n').map(l => { const [al, hubs, s, lg, w] = l.split('|'); return { al, hubs: hubs.split(' '), s: s ? s.split(' ') : [], l: lg ? lg.split(' ') : [], w: +w }; });
const LONG = 'JFK EWR BOS IAD ATL ORD DFW IAH MIA LAX SFO SEA YYZ YVR YUL MEX PTY BOG LIM SCL EZE GRU GIG LHR CDG FRA MUC AMS MAD BCN FCO MXP ZRH VIE LIS CPH ARN HEL WAW IST ATH CAI CMN ADD NBO JNB CPT LOS ACC DXB AUH DOH RUH JED TLV DEL BOM BLR MAA CMB DAC SIN KUL BKK HKT SGN HAN CGK DPS MNL HKG TPE PVG PEK CAN CTU ICN HND NRT KIX SYD MEL BNE PER AKL HNL ANC MLE'.split(' ');
export const HUBS = [...new Set(LONG.concat(FLEET.flatMap(f => f.hubs)))]; // cele mari întâi: în ordinea asta primesc și etichete pe hartă
// perechi de țări care nu au zboruri directe
const no = (a, b) => a === 'UA' || b === 'UA' || (a === 'RU') !== (b === 'RU') && !/TR|AE|QA|CN|IN|EG|ET|MA|TH|VN|SA/.test(a === 'RU' ? b : a) || (a === 'IL') !== (b === 'IL') && /QA|SA|LB|SY|IQ|IR|YE|KW|OM|DZ|TN|LY|PK|BD|MY|ID/.test(a === 'IL' ? b : a);
const SLOW = /^(AT7|DH8)/;

function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// Viteza față de sol crește liniar la urcare și scade la coborâre.
function profile(km, cruise) {
  const v0 = 78, v1 = 72, S = km * 1000; let tc = 1080, td = 1320;
  const need = (v0 + cruise) / 2 * tc + (v1 + cruise) / 2 * td; if (need > S * .94) { const k = S * .94 / need; tc *= k; td *= k; }
  const sc = (v0 + cruise) / 2 * tc, sd = (v1 + cruise) / 2 * td, tm = (S - sc - sd) / cruise;
  return { v0, v1, tc, td, tm, sc, sd, S, cruise, T: tc + tm + td };
}
function kin(p, t, top) {
  const e = x => 1 - (1 - x) ** 1.7;
  if (t < p.tc) { const a = (p.cruise - p.v0) / p.tc, x = t / p.tc; return { s: p.v0 * t + a * t * t / 2, v: p.v0 + a * t, alt: top * e(x), vr: top * 1.7 * (1 - x) ** .7 / p.tc }; }
  if (t < p.tc + p.tm) return { s: p.sc + p.cruise * (t - p.tc), v: p.cruise, alt: top, vr: 0 };
  const u = p.T - t, a = (p.cruise - p.v1) / p.td, x = u / p.td; return { s: p.S - (p.v1 * u + a * u * u / 2), v: p.v1 + a * u, alt: top * x ** .9, vr: -top * .9 * Math.max(x, .02) ** -.1 / p.td };
}

export class Sim {
  constructor(airports) {
    this.demo = true; this.speed = 20; this.base = Date.now() / 1000; this.wall = this.base; this.next = 0; this.map = new Map();
    const by = new Map(airports.map(a => [a.iata, a])), big = airports.filter(a => a.big), r = rng(20261223);
    this.slots = [];
    const near = new Map();
    const pool = (h, lo, hi) => { const k = h.iata + lo; if (!near.has(k)) near.set(k, airports.filter(a => { if (a === h || no(h.iso, a.iso)) return false; const d = gcDist(h.lon, h.lat, a.lon, a.lat) * R_KM; return d > lo && d < hi && (a.big || a.iso === h.iso); })); return near.get(k); };
    const far = LONG.map(c => by.get(c)).filter(Boolean);
    let n = 0;
    for (const f of FLEET) for (let i = 0; i < f.w * 1.55; i++) {
      const h = by.get(f.hubs[i % f.hubs.length]); if (!h) continue;
      const lh = f.l.length && (!f.s.length || r() < .5), types = lh ? f.l : f.s, type = types[Math.floor(r() * types.length)];
      let o; const slow = SLOW.test(type);
      if (lh) { for (let k = 0; k < 12; k++) { o = far[Math.floor(r() * far.length)]; const d = gcDist(h.lon, h.lat, o.lon, o.lat) * R_KM; if (d > 3800 && d < 13500 && !no(h.iso, o.iso)) break; } }
      else { const p = slow ? pool(h, 150, 800) : pool(h, 420, 2900); if (!p.length) continue; o = p[Math.floor(r() * p.length)]; if (o.iso !== h.iso && r() < .3) o = p[Math.floor(r() * p.length)]; }
      if (!o || o === h || no(h.iso, o.iso)) continue;
      const km = gcDist(h.lon, h.lat, o.lon, o.lat) * R_KM, cruise = slow ? 138 : (lh ? 247 : 228) + r() * 12, p = profile(km, cruise);
      const lv = slow ? 17 + Math.floor(r() * 7) : km < 700 ? 25 + Math.floor(r() * 7) : lh ? 34 + Math.floor(r() * 8) : 31 + Math.floor(r() * 9);
      this.slots.push({ id: 'sim' + (++n), al: f.al, a: h, b: o, km, p, type, top: lv * 304.8, num: 100 + Math.floor(r() * 880) * 2, gap: 1500 + r() * 2400, ph: r() * 1e6 });
    }
    this.refresh();
  }
  now() { const w = Date.now() / 1000; this.base += (w - this.wall) * this.speed; this.wall = w; return this.base; }
  setSpeed(s) { this.now(); this.speed = s; this.next = 0; }
  // întoarce true când pozițiile s-au schimbat
  tick(now) { if (now < this.next) return false; this.refresh(now); return true; }
  refresh(now = this.now()) {
    this.next = now + Math.max(8, this.speed * 1.2);
    for (const s of this.slots) {
      const per = s.p.T + s.gap, x = now + s.ph, c = Math.floor(x / per), t = x - c * per, id = s.id;
      if (t >= s.p.T) { this.map.delete(id); continue; }
      const back = c & 1, A = back ? s.b : s.a, B = back ? s.a : s.b, k = kin(s.p, t, s.top), f = Math.min(1, k.s / s.p.S);
      const [lon, lat] = gcInterp(A.lon, A.lat, B.lon, B.lat, f);
      let ac = this.map.get(id); if (!ac || ac.leg !== c) { ac = { id, leg: c, cs: s.al + (s.num + back), al: s.al, type: s.type, cat: /^(B74|B77|B78|A3[3-8]|MD11|B76)/.test(s.type) ? 'A5' : 'A3', kind: null, sim: true, route: { from: A, to: B, ok: true } }; this.map.set(id, ac); }
      ac.lon = lon; ac.lat = lat; ac.alt = k.alt; ac.gs = k.v; ac.vr = k.vr; ac.trk = gcBearing(lon, lat, B.lon, B.lat); ac.gnd = false; ac.t = now; ac.dep = now - t; ac.eta = now - t + s.p.T; ac.slot = s; ac.tleg = t;
    }
  }
  detail(ac) { return Promise.resolve(null); }
  // profilul de altitudine al întregului zbor: [fracțiune din timp, metri]
  profile(ac) { const s = ac.slot, out = []; for (let i = 0; i <= 60; i++) { const t = s.p.T * i / 60; out.push([i / 60, i === 60 ? 0 : kin(s.p, t, s.top).alt]); } return { pts: out, at: Math.min(1, ac.tleg / s.p.T), dep: ac.dep, eta: ac.eta }; }
}
