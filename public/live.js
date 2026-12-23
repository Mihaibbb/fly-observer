// Trafic real, prin serverul propriu (/api). Întâi cere toată lumea de la OpenSky;
// dacă OpenSky nu răspunde, mătură globul pe zone de 460 km, începând cu ce se vede.
import { RAD, R_KM, MAX_DR, gcDist, gcBearing, hexCountry } from './info.js';
const FT = .3048, KT = .514444, API = './api/';
// AbortSignal.timeout lipsește din browserele de televizor mai vechi
const within = ms => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
const CATS = ['', '', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'B1', 'B2', 'B3', 'B4', '', 'B6', 'B7', 'C1', 'C2', 'C3'];

export class Live {
  constructor(airports) {
    this.map = new Map(); this.world = null; this.changed = false; this.err = ''; this.last = 0; this.busy = false; this.nextArea = 0; this.turn = 0; this.by = new Map(airports.map(a => [a.iata, a])); this.tiles = this.grid(airports); this.pull();
  }
  now() { return Date.now() / 1000; }
  grid(airports) {
    const out = [], S = 5.8, R = 463 / R_KM; for (let la = -52.2; la < 75; la += S) { const n = Math.round(360 / (S / Math.cos(la * RAD))); for (let i = 0; i < n; i++) { const t = { la, lo: -180 + 360 * i / n, w: 0, at: 0 }; t.x = t.lo * RAD; t.y = t.la * RAD; out.push(t); } }
    for (const a of airports) for (const t of out) if (Math.abs(a.lat - t.y) < R && gcDist(a.lon, a.lat, t.x, t.y) < R) t.w += a.big ? 4 : 1;
    return out.filter(t => t.w >= 4);
  }
  async get(p) { let r; try { r = await fetch(API + p, { signal: within(20000) }); } catch (e) { throw new Error(e.name === 'AbortError' ? 'the data source is not responding' : 'the server cannot be reached'); } if (!r.ok) throw new Error(r.status === 429 ? 'the data source is limiting requests' : 'the data source is not responding'); return r.json(); }
  async pull() {
    try {
      const w = await this.get('world'); if (!w.ac) throw 0; this.world = { every: w.every, src: w.src };
      for (const s of w.ac) this.put({ id: s[0], cs: s[1], country: '', cname: s[2], lon: s[3] * RAD, lat: s[4] * RAD, alt: s[5] || 0, gs: s[6] || 0, trk: (s[7] || 0) * RAD, hd: s[7] != null, vr: s[8] || 0, gnd: !!s[9], sq: s[10] || '', cat: CATS[s[11]] || '', t: s[12], src: 'os' + (s[13] || 0) });
      this.done(); setTimeout(() => this.pull(), Math.max(20, w.every) * 1000);
    } catch { this.world = null; setTimeout(() => this.pull(), 600000); }
  }
  done() { this.changed = true; this.last = this.now(); this.err = ''; }
  put(a) {
    let o = this.map.get(a.id); if (o && o.t > a.t) { for (const k of ['type', 'reg', 'desc', 'mil', 'raw']) if (a[k] && !o[k]) o[k] = a[k]; return; }
    if (!o) { o = { id: a.id, trail: [] }; this.map.set(a.id, o); }
    for (const k in a) if (a[k] !== undefined && !(a[k] === '' && o[k] && k !== 'sq')) o[k] = a[k]; // un cod squawk dispărut trebuie să dispară și aici
    o.kind = null;
    if (o.route) this.check(o); o.al = /^[A-Z]{3}\d/.test(o.cs || '') ? o.cs.slice(0, 3) : ''; if (!o.country) o.country = hexCountry(o.id);
    const T = o.trail, l = T[T.length - 1]; if (!o.gnd && (!l || gcDist(l[0], l[1], o.lon, o.lat) > 3e-4)) { T.push([o.lon, o.lat, o.alt, o.t]); if (T.length > 240) T.shift(); }
  }
  addRaw(list, now) {
    for (const r of list) { if (r.lat == null || r.lon == null || r.t === 'TWR' || r.t === 'GND' || r.t === 'SERV' || /^C[12]$/.test(r.category || '') || /^[~]/.test(r.hex)) continue; const g = r.alt_baro === 'ground';
      this.put({ id: r.hex, cs: (r.flight || '').trim(), reg: r.r, type: r.t, desc: r.desc, lon: r.lon * RAD, lat: r.lat * RAD, alt: g ? 0 : (r.alt_baro ?? r.alt_geom ?? 0) * FT, gs: (r.gs || 0) * KT, trk: (r.track ?? r.true_heading ?? 0) * RAD, hd: (r.track ?? r.true_heading) != null, vr: (r.baro_rate ?? r.geom_rate ?? 0) * FT / 60, gnd: g, sq: r.squawk || '', cat: r.category || '', mil: !!(r.dbFlags & 1), t: now - (r.seen_pos || 0), src: r.type, raw: r }); }
  }
  tick(now, view) {
    if (view && !this.busy && now > this.nextArea && !document.hidden && (!this.world || view.span < .35)) this.sweep(now, view);
    if (!this.changed) return false; this.changed = false; const max = this.world ? Math.max(300, this.world.every * 1.5) : MAX_DR; // fără lista mondială, turul globului durează 10–15 minute
    for (const [k, a] of this.map) if (now - a.t > (a.gnd ? 180 : max)) this.map.delete(k); return true;
  }
  async sweep(now, view) {
    const pick = all => { let best = null, bp = 0; for (const t of this.tiles) { const d = gcDist(view.lon, view.lat, t.x, t.y), reach = Math.max(.09, view.span * .7), v = d < reach ? 1 + 2 * (1 - d / reach) : .1 / (1 + d); const age = t.at ? now - t.at : 900; if (age < 7) continue; const p = all ? (t.at ? age : 1e5) * (1 + Math.min(t.w, 30) / 30) : age * v * (4 + Math.min(t.w, 30)); if (p > bp) { bp = p; best = t; } } return best; };
    // Ce se vede are întâietate, dar fără lista mondială o parte din cereri merg la zona care așteaptă de cel mai mult timp; altfel cealaltă parte a globului ar rămâne goală.
    let best = pick(false); if (best && best.at && !this.world && ++this.turn % (view.span > .35 || !this.whole ? 2 : 3) === 0) best = pick(true) || best;
    this.whole ||= this.tiles.every(t => t.at); if (!best) return; this.busy = true; best.at = now;
    try { const j = await this.get(`area?lat=${best.la.toFixed(2)}&lon=${best.lo.toFixed(2)}`); this.addRaw(j.ac || [], j.now || now); this.done(); this.nextArea = this.now() + 1.2; }
    catch (e) { this.err = e.message; this.nextArea = this.now() + 12; } this.busy = false;
  }
  // se reface la fiecare poziție nouă: ruta e bună, avionul e departe de ea ('far') sau se îndepărtează de destinație ('away')
  check(ac) { const r = ac.route; r.why = mismatch(ac, r.from, r.to); r.ok = !r.why; }
  // toate detaliile unui avion selectat
  // Zborul (rută, avion, poză) vine de obicei sub o secundă; urma lui poate dura mult când OpenSky nu răspunde, așa că sosește separat, prin onTrail.
  async detail(ac) {
    const cs = /^[A-Z0-9]{3,8}$/.test(ac.cs || '') ? ac.cs : '', q = `hex=${ac.id}` + (cs ? `&cs=${cs}` : '');
    this.get('track?hex=' + ac.id).then(({ path: p }) => { if (!(p?.length > 1)) return; const end = p[p.length - 1][0]; ac.trail = p.map(p => [p[2] * RAD, p[1] * RAD, p[3] || 0, p[0]]).concat(ac.trail.filter(p => p[3] > end)); this.onTrail?.(ac); }).catch(() => { });
    try {
      const d = await this.get('flight?' + q); ac.info = d.aircraft || null; ac.photo = d.photo || null; if (d.aircraft) { ac.reg ||= d.aircraft.registration; ac.type ||= d.aircraft.icao_type; } const f = d.route;
      if (f && f.origin && f.destination) { const mk = p => this.by.get(p.iata_code) || ({ iata: p.iata_code || p.icao_code, icao: p.icao_code, name: p.name, city: p.municipality, iso: p.country_iso_name, lat: p.latitude * RAD, lon: p.longitude * RAD, elev: p.elevation }); const from = mk(f.origin), to = mk(f.destination); ac.iataNo = f.callsign_iata; ac.alName = f.airline?.name; ac.route = { from, to }; this.check(ac); }
    } catch { }
    ac.asked = true; return ac;
  }
  async refresh(ac) { const j = await this.get('plane?hex=' + ac.id); if (j.ac?.length) { this.addRaw(j.ac, j.now); this.changed = true; } }
}
// Baza publică de rute poate fi veche: o rută din care avionul s-a abătut mult nu e de încredere.
// Nici una de care avionul se îndepărtează: în croazieră (departe de ambele capete) direcția lui trebuie să ducă spre destinație.
function mismatch(ac, a, b) {
  const D = gcDist(a.lon, a.lat, b.lon, b.lat), dA = gcDist(a.lon, a.lat, ac.lon, ac.lat), dB = gcDist(ac.lon, ac.lat, b.lon, b.lat); if (dA + dB >= D * 1.25 + 250 / R_KM) return 'far';
  if (ac.gnd || ac.hd === false || !(ac.gs > 60) || dA < 150 / R_KM || dB < 200 / R_KM) return '';
  const off = gcBearing(ac.lon, ac.lat, b.lon, b.lat) - ac.trk; return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < 100 * RAD ? '' : 'away';
}
