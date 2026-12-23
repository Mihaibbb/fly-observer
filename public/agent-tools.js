// Uneltele agentului vocal: citesc și conduc aplicația prin self.cer (app.js).
// Fiecare primește obiectul de parametri și întoarce un JSON scurt: chei și valori în engleză, numere rotunjite.
import { RAD, R_KM, TYPES, SQUAWK, EMERGENCY, alertCode, confirmed, country, hm, clock, gcDist, posAt } from './info.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sleep = ms => new Promise(r => setTimeout(r, ms));
const to = (x, step) => Math.round(x / step) * step, km = rad => rad * R_KM, roundKm = d => d < 20 ? Math.round(d) : to(d, d < 200 ? 5 : 10);
const cer = () => self.cer, S = () => self.cer.S, V = () => self.cer.V;
const norm = s => cer().norm(s).replace(/[^A-Z0-9]+/g, ' ').trim(), tight = s => norm(s).replace(/ /g, '');

function slim(o) {
  if (Array.isArray(o)) return o.map(slim);
  if (!o || typeof o !== 'object') return o;
  const out = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)) out[k] = slim(v);
  return out;
}
const LOADING = 'The map is still loading. Try again in a few seconds.';

// --- țări: granițele din lume.json, potrivite cu numele din tari.json ---
let geoP = null, shapes = [];
function geo() {
  return geoP ||= fetch('./data/lume.json').then(r => r.json()).then(topo => {
    if (!cer().lands.length) throw new Error('tari.json has not arrived yet');
    const { scale: [kx, ky], translate: [tx, ty] } = topo.transform;
    const arcs = topo.arcs.map(a => { let x = 0, y = 0; return a.map(p => { x += p[0]; y += p[1]; return [x * kx + tx, y * ky + ty]; }); });
    const ring = ids => ids.flatMap((i, n) => { const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i]; return n ? a.slice(1) : a; });
    const all = topo.objects.countries.geometries.filter(g => g.arcs).map(g => (g.type === 'Polygon' ? [g.arcs] : g.arcs).map(poly => {
      const rings = poly.map(ring), xs = rings[0].map(p => p[0]), ys = rings[0].map(p => p[1]);
      return { rings, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    }));
    for (const c of cer().lands) { const polys = all.find(g => inside(g, c[1], c[2])); if (polys) shapes.push({ name: c[0], polys }); }
  }).catch(() => { geoP = null; });
}
function inside(polys, lo, la) {
  for (const p of polys) {
    if (lo < p.x0 || lo > p.x1 || la < p.y0 || la > p.y1) continue;
    let hit = false;
    for (const r of p.rings) for (let i = 1; i < r.length; i++) { const [x1, y1] = r[i - 1], [x2, y2] = r[i]; if ((y1 > la) !== (y2 > la) && lo < (x2 - x1) * (la - y1) / (y2 - y1) + x1) hit = !hit; }
    if (hit) return true;
  }
  return false;
}
const degLon = lon => { const d = lon / RAD; return d - 360 * Math.floor((d + 180) / 360); };
const countryAt = (lon, lat) => { const lo = degLon(lon), la = lat / RAD; return shapes.find(s => inside(s.polys, lo, la))?.name || ''; };

// --- locuri ---
// În listă, unele aeroporturi mari au localitatea în care se află pista, nu orașul căruia îi servesc.
const CITY = { HKG: 'Hong Kong', KUL: 'Kuala Lumpur', TPE: 'Taipei', PTY: 'Panama City', IAD: 'Washington', MTY: 'Monterrey', GDL: 'Guadalajara', TIJ: 'Tijuana' };
const cityOf = p => CITY[p.iata] || (cer().byIata.get(p.iata)?.city || p.city || p.name || '').replace(/ \(.*\)$/, '').replace(/ş/g, 'ș').replace(/ţ/g, 'ț').replace(/Ş/g, 'Ș').replace(/Ţ/g, 'Ț');
const MAIN = new Set('OTP LHR CDG JFK FCO MXP SVO IST HND PEK PVG ICN BKK ORD IAD GRU EZE KIX IKA MCO DXB BRU'.split(' ')); // aeroportul principal al orașelor cu mai multe
const NICK = { OTOPENI: 'OTP', KOGALNICEANU: 'CND' };
// Țările se potrivesc după codul ISO, ca să meargă orice nume uzual: engleză, română, scurt sau vechi.
const ALIAS = { USA: 'US', US: 'US', AMERICA: 'US', 'UNITED STATES OF AMERICA': 'US', SUA: 'US', 'STATELE UNITE': 'US', UK: 'GB', BRITAIN: 'GB', 'GREAT BRITAIN': 'GB', ENGLAND: 'GB', ANGLIA: 'GB', 'MAREA BRITANIE': 'GB', HOLLAND: 'NL', OLANDA: 'NL', 'CZECH REPUBLIC': 'CZ', TURKEY: 'TR', MOLDOVA: 'MD', KOREA: 'KR', UAE: 'AE', EMIRATES: 'AE', 'UNITED ARAB EMIRATES': 'AE', BURMA: 'MM', MYANMAR: 'MM', BOSNIA: 'BA', 'BOSNIA AND HERZEGOVINA': 'BA', MACEDONIA: 'MK', CONGO: 'CD', 'DR CONGO': 'CD', 'DEMOCRATIC REPUBLIC OF THE CONGO': 'CD', 'DEMOCRATIC REPUBLIC OF CONGO': 'CD', 'REPUBLIC OF THE CONGO': 'CG', 'IVORY COAST': 'CI', 'EAST TIMOR': 'TL', 'TIMORUL DE EST': 'TL', SWAZILAND: 'SZ', PALESTINE: 'PS' };
const REGIONS = [['Europe', 15, 50, 2200], ['Asia', 90, 40, 4200], ['Africa', 20, 3, 3900], ['North America', -98, 42, 3200], ['South America', -60, -18, 3300], ['Middle East', 46, 28, 1600], ['Atlantic Ocean', -38, 42, 2300], ['Pacific Ocean', -165, 20, 4500], ['Indian Ocean', 78, -15, 3500], ['Black Sea', 34.5, 43.3, 550], ['Mediterranean Sea', 18, 36, 1600]];
let isoNames = null, keys = null;
function isoOf(q) {
  if (!isoNames) {
    isoNames = new Map(Object.entries(ALIAS)); const AZ = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'], codes = new Set([...cer().airports.map(a => a.iso), ...AZ.flatMap(a => AZ.map(b => a + b))]); // întâi codurile în uz: Intl știe și coduri vechi, cu același nume
    for (const lang of ['ro', 'en']) try { const d = new Intl.DisplayNames([lang], { type: 'region', fallback: 'none' }); for (const c of codes) { const n = norm(d.of(c) || ''); if (n && !isoNames.has(n)) isoNames.set(n, c); } } catch { }
  }
  return isoNames.get(q) || '';
}
const landPlace = c => ({ type: 'country', name: c[0], lon: c[1] * RAD, lat: c[2] * RAD, r: Math.sqrt(c[3] * 12365 / Math.PI) });
// aeroport, oraș, țară sau regiune
function findPlace(text) {
  const raw = String(text || '').trim(), q = norm(raw).replace(/^THE /, '').replace(/^((INTERNATIONAL )?AIRPORT|CITY|COUNTRY) (OF|IN|AT) /, '').replace(/ (INTERNATIONAL )?AIRPORTS?$/, ''); if (!q) return null;
  const { airports, byIata, lands } = cer(), port = a => ({ type: 'airport', name: cityOf(a), lon: a.lon, lat: a.lat, r: 150, ap: a, codes: new Set(airports.filter(b => b.iso === a.iso && b.city === a.city).map(b => b.iata)) });
  if (/^[A-Z]{3}$/.test(raw) && !ALIAS[raw] && byIata.has(raw)) return port(byIata.get(raw));
  if (NICK[q]) return port(byIata.get(NICK[q]));
  const iso = isoOf(q), c = lands.find(l => norm(l[0]) === q || iso && isoOf(norm(l[0])) === iso); if (c) return landPlace(c);
  const g = REGIONS.find(x => norm(x[0]) === q || norm(x[0]).replace(/ (OCEAN|SEA)$/, '') === q); if (g) return { type: 'region', name: g[0], lon: g[1] * RAD, lat: g[2] * RAD, r: g[3] };
  keys ||= new Map(airports.map(a => [a, norm(cityOf(a) + ' ' + a.key + ' ' + a.iata)])); const words = q.split(' ');
  const hits = airports.map(a => { const k = keys.get(a); return [norm(cityOf(a)) === q || norm(a.city) === q ? 0 : k.startsWith(q + ' ') ? 1 : k.startsWith(q) ? 2 : q.length > 3 && k.includes(' ' + q) ? 3 : a.iata === q || a.icao === q ? 4 : words.length > 1 && words.every(w => (' ' + k + ' ').includes(' ' + w + ' ')) ? 5 : 9, a]; }).filter(x => x[0] < 9)
    .sort((x, y) => x[0] - y[0] || MAIN.has(y[1].iata) - MAIN.has(x[1].iata) || x[1].rank - y[1].rank);
  if (hits.length) return port(hits[0][1]);
  const a = iso && airports.filter(b => b.iso === iso).sort((x, y) => x.rank - y.rank)[0]; return a ? port(a) : null; // țări mici, fără graniță în listă: aeroportul principal
}
const NOPLACE = p => ({ error: `No place called “${p}” in the list. Airports, cities with a larger airport, countries, continents and oceans work; try the nearest big city or the country.` });
function nearestBig(lon, lat) { let best = null, bd = 9; for (const a of cer().airports) { if (!a.big && a.rank) continue; const d = gcDist(lon, lat, a.lon, a.lat); if (d < bd) { bd = d; best = a; } } return best && { a: best, km: roundKm(km(bd)) }; }

// --- zboruri ---
const age = a => a.sim ? 0 : Math.max(0, S().src.now() - a.t);
// Lista mondială vine la 15 minute, iar un avion care cobora atunci a aterizat între timp. Unde tocmai am cerut poziții proaspete, ce zbura jos și n-a mai apărut e tot la sol.
const landed = (a, fresh) => { const t = age(a); return t > 120 && (a.vr < -1 && a.alt + a.vr * t < 500 || fresh && a.alt < 3000); };
const flying = fresh => [...S().src.map.values()].filter(a => !a.gnd && !landed(a, fresh));
const areas = new Map();
const seen = t => t.at && S().src.now() - t.at < 900, tilesNear = (lon, lat, r) => (S().src.tiles || []).filter(t => km(gcDist(lon, lat, t.x, t.y)) < r);
// Pozițiile de acum din jurul unui loc (o cerere acoperă o rază de 460 km). Întoarce true dacă tot locul e proaspăt.
// Fără lista mondială (pe Vercel), pentru un loc mai mare cere cele mai aglomerate trei zone încă neaduse.
async function refresh(lon, lat, r) {
  const src = S().src; if (src.demo) return false; const whole = r <= 460;
  const get = (la, lo) => { const q = `area?lat=${la.toFixed(2)}&lon=${lo.toFixed(2)}`; let c = areas.get(q);
    if (!c || Date.now() - c.at > 15000) { c = { at: Date.now(), p: src.get(q).then(j => { src.addRaw(j.ac || [], j.now || src.now()); src.done(); return true; }).catch(() => { areas.delete(q); return false; }) }; areas.set(q, c); } return c.p; };
  const jobs = whole ? [get(lat / RAD, degLon(lon))] : src.world ? [] : tilesNear(lon, lat, r).filter(t => !seen(t)).sort((x, y) => y.w - x.w).slice(0, 3).map(t => get(t.la, t.lo).then(ok => { if (ok) t.at = src.now(); return ok; }));
  if (!jobs.length) return false; const got = await Promise.race([Promise.all(jobs), sleep(3500).then(() => [false])]); cer().rebuild(); return whole && got[0];
}
// Cât din trafic a sosit deja, când vine zonă cu zonă: un număr mic nu e totalul lumii.
function partial(place) { // „partial" stă lângă număr, ca agentul să nu-l dea drept total
  const src = S().src; if (src.demo || src.world) return ''; // procentul lumii e cel de pe ecran; pentru un loc contează zonele aduse de curând
  const T = place ? tilesNear(place.lon, place.lat, place.r) : src.tiles, n = T.filter(t => place ? seen(t) : t.at).length; if (n >= T.length * .97) return '';
  return place ? `Only ${n} of the ${T.length} areas needed for ${place.name} have loaded so far, so this count is partial.` : `Only ${Math.floor(n / T.length * 100)}% of the world has loaded so far, so worldwide figures are partial, not totals.`;
}
// felurile de zbor: numele din schema agentului și cele interne din info.js
const KIND = { airline: 'linie', cargo: 'marfa', private: 'mic', helicopter: 'heli', military: 'mil' }, kindName = k => Object.keys(KIND).find(x => KIND[x] === k);
const call = a => a.cs || a.reg || 'no callsign';
const model = a => TYPES[a.type] || (a.info ? `${a.info.manufacturer || ''} ${a.info.type || ''}`.trim() : '') || a.desc || a.type || '';
// Un cod de urgență e ceea ce transmite avionul, nu ceea ce se întâmplă: așa îl spunem și agentului.
const status = a => { const e = a.raw?.emergency; return e && e !== 'none' ? EMERGENCY[e] || e : ''; }, alarm = a => !!SQUAWK[a.sq] || !!status(a) && !/lifeguard|minfuel/.test(a.raw.emergency);
// Doar coduri confirmate de sursa de zonă (adsb.fi/adsb.lol); cele din lista mondială sunt des greșite.
const sends = a => alertCode(a) ? `squawk ${a.sq}, the code for ${SQUAWK[a.sq].toLowerCase()}` : confirmed(a) && status(a) && `the status “${status(a).toLowerCase()}”`;
const reg = a => a.sim ? '' : a.country ? country(a.country) : a.cname || '';
// Cum se rostește: „RYR6XL" devine „Ryanair six X L", „N800PE" devine „N eight zero zero P E", „HAWK282" devine „Hawk two eight two".
const DIGIT = 'zero one two three four five six seven eight nine'.split(' '), title = s => s.replace(/\b[A-Z]{4,}\b/g, w => w[0] + w.slice(1).toLowerCase());
const spell = s => s.replace(/^[A-Z]{4,}(?=\d)/, w => title(w) + ' ').replace(/[A-Z](?![a-z])|\d/g, c => ' ' + (DIGIT[c] || c)).replace(/[\s-]+/g, ' ').trim();
const spoken = a => { const name = cer().alName(a), cs = a.cs || a.reg || ''; return /^[A-Z]{3}\d/.test(cs) && name ? `${title(name)} ${spell(cs.slice(3))}` : spell(cs); };
const metres = a => a.gnd ? 0 : Math.max(0, to(a.alt, a.alt < 1000 ? 50 : 100)), kmh = a => to(a.gs * 3.6, 5);
const climb = a => a.gnd ? 'on the ground' : Math.abs(a.vr) < .8 ? 'level' : `${a.vr > 0 ? 'climbing' : 'descending'} at ${Math.round(Math.abs(a.vr))} m/s`;
const ROSE = 'north north-east east south-east south south-west west north-west'.split(' '), toward = deg => ROSE[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
const ticket = a => { const n = cer().flightNo(a); return /^[A-Z0-9]{2}\d{1,4}$/.test(n || '') ? n : ''; }; // „LH8M" e indicativ radio, nu număr de pe bilet
// Transponderele mai trimit și prostii: un avion de linie nu zboară la 30 km și nici cu 10 km/h la mare înălțime.
const sane = a => !(a.alt > (/linie|marfa/.test(a.kind) ? 14500 : 15600) && a.kind !== 'mil') && !(a.alt > 3000 && a.gs < 15) && !(a.gs > 370 && a.kind !== 'mil');
const CODE_NOTE = 'These are codes being transmitted, not confirmed events: a code can be sent by mistake, or appear for a few seconds while the pilot changes codes. Say what is transmitted, not what is happening.';
// un zbor pe scurt; from = [lon, lat] de la care se măsoară distanța
function brief(a, now, from) {
  const p = posAt(a, now), r = a.route?.ok ? a.route : null;
  return { id: a.id, callsign: call(a), say_as: spoken(a), airline: cer().alName(a), registered_in: cer().alName(a) ? '' : reg(a), aircraft: model(a), route: r ? `${cityOf(r.from)} to ${cityOf(r.to)}` : '', altitude_m: metres(a), speed_kmh: kmh(a), vertical: Math.abs(a.vr) < .8 || a.gnd ? '' : a.vr > 0 ? 'climbing' : 'descending', on_ground: a.gnd || undefined, km: from ? roundKm(km(gcDist(from[0], from[1], p.lon, p.lat))) : undefined, position_age_min: age(a) > 120 ? Math.round(age(a) / 60) : undefined };
}
// tot ce arată fișa zborului (flightView din app.js)
function full(a) {
  const now = S().src.now(), p = posAt(a, now), r = a.route, ok = r?.ok, raw = a.raw || {}, deg = ((a.trk / RAD) % 360 + 360) % 360, gone = S().sel === a && S().gone;
  const tot = ok ? km(gcDist(r.from.lon, r.from.lat, r.to.lon, r.to.lat)) : 0, left = ok ? km(gcDist(p.lon, p.lat, r.to.lon, r.to.lat)) : 0;
  const eta = ok ? cer().arrival(a) : 0, near = nearestBig(p.lon, p.lat), T = 15 - 6.5 * Math.min(11, p.alt / 1000);
  const port = x => `${cityOf(x)} (${x.iata}), ${country(x.iso)}`;
  return {
    id: a.id, callsign: call(a), say_as: spoken(a), flight_number: ticket(a), airline: cer().alName(a), aircraft: model(a), registration: a.reg, registered_in: reg(a), kind: kindName(a.kind),
    status: gone ? (a.sim ? 'landed' : 'signal lost, last known position') : a.gnd ? 'on the ground' : landed(a, true) ? 'has probably landed; no longer transmitting' : age(a) > 300 ? 'airborne at the last signal; the current position is estimated' : 'in the air', emergency: sends(a) && `Transmitting ${sends(a)}. It can be sent by mistake.`,
    route: ok ? { from: port(r.from), to: port(r.to), length_km: roundKm(tot), done_percent: Math.round(clamp(1 - left / tot, 0, 1) * 100), left_km: roundKm(left), departed_at: a.sim ? clock(a.dep) : '', left_time: eta > 0 ? hm(eta) : '', arrives_at: eta > 0 ? (a.sim ? '' : 'around ') + clock(now + eta) : '' } : undefined,
    route_note: ok ? '' : r ? 'The public database gives a route the aircraft is far from, so it is probably out of date. The real route is unknown.' : a.asked ? 'The route is not in the public database.' : 'The route has not been looked up yet; show_flight looks it up.',
    altitude_m: metres(a), altitude_ft: a.gnd ? undefined : Math.max(0, to(a.alt / .3048, 100)), speed_kmh: kmh(a), speed_knots: to(a.gs / .514444, 5), vertical: climb(a), heading: `${toward(deg)}, ${Math.round(deg)} degrees`,
    over: countryAt(p.lon, p.lat) || (shapes.length ? 'sea or ocean' : ''), nearest_airport: near && `${cityOf(near.a)} (${near.a.iata}), ${near.km} km away`,
    squawk: a.sq, wind: raw.ws != null ? `${to(raw.ws * 1.852, 5)} km/h from the ${toward(raw.wd)}` : '', outside_temp_c: raw.oat ?? (a.sim ? Math.round(T) : undefined), mach: raw.mach, photo_on_screen: a.photo ? true : undefined,
    position_age_s: a.sim ? undefined : Math.max(0, Math.round(now - a.t)),
  };
}
const airport = p => ({ name: p.name, city: cityOf(p), country: country(p.iso), code: p.iata, elevation_m: Math.round(p.elev * .3048) });

// Un singur loc care spune cât de proaspete sunt datele.
function data() {
  const src = S().src, now = src.now(); if (src.demo) return { source: 'simulated', note: 'The airlines and airports are real, the flights are invented.', time: clock(now), time_speed: src.speed > 1 ? `${src.speed} times faster than real time` : '' };
  const ages = [...src.map.values()].map(a => now - a.t).sort((a, b) => a - b), mid = ages[ages.length >> 1] || 0;
  return { source: 'live', time: clock(now), last_update_s_ago: src.last ? Math.round(now - src.last) : undefined, typical_position_age: mid < 90 ? `${Math.round(mid)} s` : hm(mid), whole_world_refresh: src.world ? `every ${hm(src.world.every)}` : 'area by area, in turn', note: !src.last ? 'No data has arrived yet.' : [src.err && 'Problem with the data source: ' + src.err + '.', partial()].filter(Boolean).join(' ') };
}
function filters() { const s = S(); return s.kinds.size || s.alt || s.al ? { kind: [...s.kinds].map(kindName).join(', '), altitude: s.alt ? ['below 3 km', 'between 3 and 9 km', 'above 9 km'][s.alt - 1] : '', airline: s.al ? cer().airlines.get(s.al)?.[2] || s.al : '' } : undefined; }
const widthKm = (span = V().span) => { const w = km(span) * Math.max(1, cer().sc.w / cer().sc.h); return w > 9000 ? 'almost the whole globe' : to(w, w < 200 ? 10 : 50); };
const camera = () => ({ mode: S().mode ? '2D map' : '3D globe', style: cer().sc.style === 'map' ? 'radar' : 'satellite', following: S().chase ? 'Chase view' : S().follow ? 'Follow' : '' });

// Live, ruta se știe doar după o căutare. Folosim detail() din live.js, dar fără urma zborului:
// OpenSky dă fără cont doar 100 de urme pe zi, iar fișa zborului are nevoie de ele.
const asking = new Map(), lookUp = a => { const src = S().src; if (!asking.has(a.id)) asking.set(a.id, src.detail.call(Object.create(src, { get: { value: p => p.startsWith('track') ? Promise.reject(0) : src.get(p) } }), a).finally(() => asking.delete(a.id))); return asking.get(a.id); };
async function enrich(cands, cap = 3500) {
  const todo = cands.filter(a => !a.sim && !a.route && !a.asked && /^[A-Z]{3}\d/.test(a.cs || '')).slice(0, 8);
  if (todo.length) await Promise.race([Promise.allSettled(todo.map(lookUp)), sleep(cap)]);
}
// Zborurile din jurul unui aeroport, împărțite în sosiri, plecări și treceri.
async function around(codes, lon, lat, r, extra = () => true) {
  const fresh = await refresh(lon, lat, r), now = S().src.now(), dist = a => { const p = posAt(a, now); return km(gcDist(lon, lat, p.lon, p.lat)); };
  const all = flying(fresh).filter(extra).map(a => [dist(a), a]), near = all.filter(x => x[0] <= r);
  // întâi cele care urcă sau coboară lângă aeroport, apoi cele aflate în croazieră
  const checked = near.slice().sort((x, y) => x[0] + (x[1].alt > 8500 && Math.abs(x[1].vr) < 1.5 ? 400 : 0) - y[0] - (y[1].alt > 8500 && Math.abs(y[1].vr) < 1.5 ? 400 : 0)).map(x => x[1]);
  await enrich(checked);
  const rel = a => a.route?.ok ? codes.has(a.route.to.iata) ? 'arriving' : codes.has(a.route.from.iata) ? 'departed' : 'passing' : 'unknown';
  const list = [...near, ...all.filter(x => x[0] > r && /arriving|departed/.test(rel(x[1])))].map(([d, a]) => ({ a, d, rel: rel(a) })), n = k => list.filter(x => x.rel === k).length;
  if (S().src.demo) return { list, counts: { total: list.length, arriving: n('arriving'), departed: n('departed'), passing: n('passing') } };
  // live: spunem câte rute am verificat, ca agentul să nu prezinte sosirile găsite drept toate sosirile
  const asked = near.filter(x => x[1].asked || x[1].route).length;
  return { list, counts: { total: list.length, aircraft_in_radius: near.length, routes_checked: asked, arriving: n('arriving'), departed: n('departed'), passing: n('passing'), unknown_route: n('unknown'), note: asked < near.length ? `Routes were looked up for only ${asked} of the ${near.length} aircraft nearby, so more of them may be arriving or departing.` : '' } };
}

// --- potrivirea textului (aceeași idee ca results() din app.js) ---
const NUMBER = new RegExp(`\\b(${DIGIT.join('|')})\\b`, 'gi');
function matchFlights(text) {
  const q = norm(text), c = tight(text); if (!c) return []; const { byAirIata, airlines } = cer();
  const m = c.match(/^([A-Z0-9]{2})(\d{1,4}[A-Z]?)$/), alts = new Set((m && byAirIata.get(m[1]) || []).map(i => i + m[2]));
  const w = q.replace(NUMBER, d => DIGIT.indexOf(d.toLowerCase())).match(/^(\D{3,}?) ?(\d[A-Z0-9 ]{0,8})$/), tail = w?.[2].replace(/ /g, ''); if (w && tail.length < 6) for (const al of airlines.values()) if (norm(al[2]).startsWith(w[1]) || norm(al[3]) === w[1]) alts.add(al[0] + tail); // „Tarom 301", „Ryanair six X L"
  const out = []; for (const a of S().src.map.values()) {
    const cs = a.cs || '', name = norm(cer().alName(a));
    const s = a.id === text || cs === c || alts.has(cs) || (a.iataNo && a.iataNo === c) || (a.reg && tight(a.reg) === c) || a.id.toUpperCase() === c ? 0 : cs.startsWith(c) && /\d/.test(c) ? 1 : c.length > 1 && (a.type === c || name.startsWith(q) || a.al === c) ? 2 : q.length > 3 && (name.includes(q) || norm(model(a)).includes(q)) ? 3 : 9;
    if (s < 9) out.push([s, a]);
  } return out.sort((x, y) => x[0] - y[0]);
}

const SORT = { highest: (x, y) => y.a.alt - x.a.alt, lowest: (x, y) => x.a.alt - y.a.alt, fastest: (x, y) => y.a.gs - x.a.gs, slowest: (x, y) => x.a.gs - y.a.gs, nearest_to_center: (x, y) => x.d - y.d };
async function search_flights({ query, near, radius_km, sort, kind, limit } = {}) {
  await geo(); const now = S().src.now(), v = V(), n = Math.round(limit ?? 6), ok = a => !kind || a.kind === KIND[kind];
  let place = null; if (near) { place = findPlace(near); if (!place) return NOPLACE(near); }
  let hits = query ? new Map(matchFlights(query).map(([s, a]) => [a, s])) : null; if (hits) { const best = Math.min(...hits.values()); if (best < 2) hits = new Map([...hits].filter(x => x[1] === best)); }
  const pass = a => ok(a) && (!hits || hits.has(a)), from = place ? [place.lon, place.lat] : [v.lon, v.lat], r = radius_km || (place?.type === 'airport' ? 150 : place?.r || 150); let list, extra = {};
  if (place?.type === 'airport') { const res = await around(place.codes, place.lon, place.lat, r, pass); list = res.list; extra = res.counts; const o = { arriving: 0, departed: 1, passing: 2, unknown: 3 }; list.sort((x, y) => o[x.rel] - o[y.rel] || x.d - y.d); }
  else {
    const fresh = place && await refresh(place.lon, place.lat, place.r);
    list = (hits ? [...hits.keys()].filter(a => ok(a) && (hits.get(a) < 1 || !a.gnd && !landed(a, fresh))) : flying(fresh).filter(ok)).map(a => { const p = posAt(a, now); return { a, p, d: km(gcDist(from[0], from[1], p.lon, p.lat)) }; });
    const shape = place?.type === 'country' && shapes.find(s => s.name === place.name), over = x => inside(shape.polys, degLon(x.p.lon), x.p.lat / RAD);
    if (shape) { if (radius_km) { extra.inside_borders = list.filter(over).length; list = list.filter(x => x.d <= r); } else list = list.filter(over); } else if (place) list = list.filter(x => x.d <= r);
    if (!fresh) extra.partial = partial(place); extra.total = list.length; list.sort((x, y) => (hits ? hits.get(x.a) - hits.get(y.a) : 0) || x.d - y.d);
  }
  if (SORT[sort]) { if (sort !== 'nearest_to_center') list = list.filter(x => sane(x.a)); list.sort(SORT[sort]); }
  const area = !place ? '' : place.type === 'country' && !radius_km ? `${place.name}, inside its borders` : `${place.name}, within ${Math.round(r)} km`;
  return { ...extra, area, km_measured_from: place ? place.name : 'the centre of the screen', flights: list.slice(0, n).map(x => ({ ...brief(x.a, now, from), relation: { arriving: 'arriving in ' + place?.name, departed: 'departed from ' + place?.name, passing: 'passing by' }[x.rel] })), note: extra.note || (!list.length ? S().src.demo ? 'No match. The flights are simulated, so not every real one exists here.' : 'No match right now. The flight may be on the ground, out of antenna range, or using a radio callsign that differs from the ticket number.' : '') };
}

async function show_flight({ flight, camera: cam = 'center' } = {}) {
  await geo(); const hit = matchFlights(flight), a = hit[0]?.[1], c = cer();
  if (!a || (hit[0][0] > 0 && hit.length > 1)) return hit.length ? { error: `“${flight}” matches ${hit.length} flights. Pick one by id.`, matches: hit.slice(0, 5).map(x => brief(x[1], S().src.now())) } : { error: `Flight “${flight}” is not among the aircraft right now. It may be on the ground, out of antenna range, or using a radio callsign that differs from the ticket number. ${partial()}`.trim() };
  if (age(a) > 20) await Promise.race([S().src.refresh(a).catch(() => { }), sleep(2000)]); // camera merge unde e avionul acum, nu unde era în ultima listă
  c.select(a, cam === 'center' || cam === 'route'); if (cam === 'follow') c.track(); else if (cam === 'chase') c.chase();
  if (!a.sim) for (let i = 0; i < 40 && !a.asked; i++) await sleep(100);
  let note = ''; if (cam === 'route' && S().sel?.id === a.id) { if (S().sel.route?.ok) c.whole(); else note = 'The route is unknown, so the camera is centred on the aircraft.'; } c.draw(true);
  return { shown: true, ...camera(), flight: full(S().sel?.id === a.id ? S().sel : a), note };
}

async function show_place({ place } = {}) {
  await geo(); const p = findPlace(place); if (!p) return NOPLACE(place); const c = cer(), now = S().src.now();
  if (p.type === 'airport') {
    c.openAirport(p.ap); const res = await around(new Set([p.ap.iata]), p.lon, p.lat, 120), pick = (k, n) => res.list.filter(x => x.rel === k).sort((x, y) => k === 'arriving' && x.a.sim ? x.a.eta - y.a.eta : x.d - y.d).slice(0, n).map(({ a, d }) => ({ id: a.id, callsign: call(a), airline: c.alName(a), registered_in: c.alName(a) ? '' : reg(a), city: k === 'arriving' ? 'from ' + cityOf(a.route.from) : k === 'departed' ? 'to ' + cityOf(a.route.to) : undefined, arrives_at: k === 'arriving' && a.sim ? clock(a.eta) : '', altitude_m: metres(a), km: roundKm(d) }));
    if (S().ap === p.ap) c.draw(true); const others = [...p.codes].filter(x => x !== p.ap.iata);
    return { shown: true, airport: airport(p.ap), other_airports_in_city: others.map(x => c.byIata.get(x)).filter(a => a.big).map(a => `${a.name} (${a.iata})`).slice(0, 4), ...res.counts, arrivals: pick('arriving', 4), departures: pick('departed', 4), nearby: [...pick('unknown', 3), ...pick('passing', 3)].sort((x, y) => x.km - y.km).slice(0, 3) };
  }
  if (S().panel) c.closePanel(); else c.stopFollow();
  c.fly({ lon: p.lon, lat: clamp(p.lat, -1.2, 1.2), span: clamp(2.6 * p.r / R_KM, .06, c.maxSpan()), tilt: 0, brg: 0 });
  const fresh = await refresh(p.lon, p.lat, p.r), shape = shapes.find(s => s.name === p.name), list = flying(fresh).map(a => { const q = posAt(a, now); return { a, q, d: km(gcDist(p.lon, p.lat, q.lon, q.lat)) }; }).filter(x => shape ? inside(shape.polys, degLon(x.q.lon), x.q.lat / RAD) : x.d <= p.r);
  return { shown: true, place: p.name, counted: shape ? 'inside its borders' : `within ${to(p.r, 50)} km`, aircraft: list.length, partial: fresh ? '' : partial(p), top_airlines: topAirlines(list.map(x => x.a), 4), nearest_to_middle: list.sort((x, y) => x.d - y.d).slice(0, 3).map(x => brief(x.a, now)) };
}

function topAirlines(list, n) { const m = {}; for (const a of list) if (a.al) m[a.al] = (m[a.al] || 0) + 1; return Object.entries(m).sort((x, y) => y[1] - x[1]).slice(0, n).map(([k, c]) => `${cer().airlines.get(k)?.[2] || k}: ${c}`); }

async function get_view() {
  await geo(); const s = S(), v = V(), now = s.src.now(), near = nearestBig(v.lon, v.lat), from = [v.lon, v.lat];
  return {
    ...camera(), data: data(), in_air: s.all, filters: filters(),
    centre: { lat: +(v.lat / RAD).toFixed(1), lon: +degLon(v.lon).toFixed(1), over: countryAt(v.lon, v.lat) || (shapes.length ? 'sea or ocean' : ''), nearest_airport: near && `${cityOf(near.a)} (${near.a.iata}), ${country(near.a.iso)}, ${near.km} km away`, view_width_km: widthKm() },
    selected_flight: s.sel ? full(s.sel) : undefined, selected_airport: s.ap ? airport(s.ap) : undefined, nothing_selected: !s.sel && !s.ap ? true : undefined,
    nearest_to_centre: s.list.filter(a => !a.gnd && a !== s.sel).map(a => { const p = posAt(a, now); return [gcDist(v.lon, v.lat, p.lon, p.lat), a]; }).sort((x, y) => x[0] - y[0]).slice(0, 6).map(x => { const { speed_kmh, vertical, ...b } = brief(x[1], now, from); return b; }),
  };
}

const NEEDS = { error: 'No flight is selected. Select one first with show_flight.' };
async function control_view({ action } = {}) {
  const c = cer(), s = S(), v = V(), zoom = k => { const span = clamp(v.span * k, .012, c.maxSpan()); c.fly({ span }, 700); return { done: k < 1 ? 'Zoomed in.' : 'Zoomed out.', view_width_km: widthKm(span) }; };
  const night = on => { c.sc.u.uNight.value = on; try { localStorage.setItem('cer.night', on); } catch { } c.draw(true); c.act(); return on ? 'Day and night are shown.' : 'The whole globe is lit.'; };
  const A = {
    zoom_in: () => zoom(.45), zoom_out: () => zoom(2.2),
    home: () => { c.stopFollow(); c.fly(c.HOME()); c.draw(true); return 'Back to the starting view.'; },
    globe_3d: () => { if (!s.mode) return 'It was already the 3D globe.'; c.setMode(0); return 'Switched to the 3D globe.'; }, map_2d: () => { if (s.mode) return 'It was already the 2D map.'; c.setMode(1); return 'Switched to the 2D map.'; },
    style_satellite: () => { c.setStyle('sat'); c.act(); return 'Satellite image.'; }, style_radar: () => { c.setStyle('map'); c.act(); return 'Radar map.'; },
    follow: () => { if (!s.sel) return NEEDS; if (s.follow && !s.chase) return `Already following ${call(s.sel)}.`; c.track(); return `Following ${call(s.sel)}.`; },
    chase: () => { if (!s.sel) return NEEDS; if (s.chase) return `Already in the chase view behind ${call(s.sel)}.`; c.chase(); return `Chase view: the camera is behind ${call(s.sel)}.`; },
    whole_route: () => { if (!s.sel) return NEEDS; if (!s.sel.route?.ok) return { error: 'The route of this flight is unknown, so it cannot be shown.' }; c.whole(); return `The whole route is on screen: ${cityOf(s.sel.route.from)} to ${cityOf(s.sel.route.to)}.`; },
    stop_follow: () => { const was = s.follow; c.stopFollow(); c.draw(true); return was ? 'Stopped following.' : 'No aircraft was being followed.'; },
    close_panel: () => { const was = s.panel; c.closePanel(); return was ? 'Closed the details panel.' : 'No panel was open.'; },
    day_night_on: () => night(1), day_night_off: () => night(0),
  };
  const r = A[action](); return { ...(typeof r === 'string' ? { done: r } : r), ...camera() };
}

const BANDS = { all: null, low: 1, mid: 2, high: 3 };
async function set_filters({ kind, altitude, airline, clear } = {}) {
  const s = S(), c = cer(); let also;
  if (airline && norm(airline) !== 'ALL') { // întâi verificăm compania, ca o greșeală să nu schimbe nimic
    const q = norm(airline), n = {}; for (const a of flying()) if (a.al) n[a.al] = (n[a.al] || 0) + 1;
    const hit = [...c.airlines.values()].map(a => [a[0] === q || a[1] === q ? 0 : norm(a[2]) === q ? 1 : norm(a[2]).startsWith(q) ? 2 : q.length > 3 && (norm(a[2]).includes(q) || norm(a[3]) === q) ? 3 : 9, a]).filter(x => x[0] < 9).sort((x, y) => (n[y[1][0]] || 0) - (n[x[1][0]] || 0) || x[0] - y[0]);
    const exact = hit.find(x => x[0] < 2 && n[x[1][0]]) || hit[0]; if (!exact) return { error: `No airline called “${airline}” in the list.` };
    if (clear) { s.kinds.clear(); s.alt = null; } s.al = exact[1][0]; also = hit.filter(x => x !== exact && n[x[1][0]]).slice(0, 3).map(x => `${x[1][2]} (${x[1][0]}): ${n[x[1][0]]}`);
  } else if (airline || clear) { s.al = null; if (clear) { s.kinds.clear(); s.alt = null; } }
  if (kind) { s.kinds.clear(); if (kind !== 'all') s.kinds.add(KIND[kind]); } if (altitude) s.alt = BANDS[altitude];
  c.rebuild(); c.draw(true); c.act();
  const band = s.alt && c.ALTS[s.alt - 1], fits = a => (!s.kinds.size || s.kinds.has(a.kind)) && (!s.al || a.al === s.al) && (!band || a.alt >= band[1] && a.alt < band[2] && !a.gnd); // zborul selectat rămâne desenat chiar dacă nu trece de filtru
  const kept = s.sel && !fits(s.sel), ground = s.list.filter(a => a.gnd).length; return { visible: s.list.length - (kept ? 1 : 0), selected_flight_also_shown: kept || undefined, of_which_on_ground: ground || undefined, in_air: s.all, filters: filters() || 'none, every aircraft is shown', similar_airlines_not_shown: also };
}

async function get_stats() {
  const v = V(); if (!S().src.world) await refresh(v.lon, v.lat, km(v.span) * .6 * Math.max(1, cer().sc.w / cer().sc.h)); // fără lista mondială, măcar ce se vede să fie complet
  const all = [...S().src.map.values()], air = all.filter(a => !a.gnd), kinds = {}, now = S().src.now(); let hi = null, fa = null;
  // În lista mondială (OpenSky), un cod de urgență e adesea clipa în care pilotul schimbă codul: îl spunem doar dacă îl confirmă și a doua sursă, acum.
  const second = a => S().src.demo || !/^os/.test(a.src || '') && age(a) < 60, codes = air.filter(alarm).sort((a, b) => (a.sq > b.sq) - (a.sq < b.sq)), ask = codes.filter(a => !second(a)).slice(0, 3);
  if (ask.length) await Promise.race([Promise.allSettled(ask.map(a => S().src.refresh(a))), sleep(3000)]);
  const sure = codes.filter(a => alarm(a) && second(a)), unsure = codes.filter(a => alarm(a) && !second(a)).length;
  for (const a of air) { const k = kindName(a.kind) || 'unknown'; kinds[k] = (kinds[k] || 0) + 1; if (!sane(a)) continue; if (!hi || a.alt > hi.alt) hi = a; if (!fa || a.gs > fa.gs) fa = a; }
  return { partial: partial(), in_air: air.length, on_ground: all.length - air.length, by_kind: kinds, top_airlines: topAirlines(air, 8), highest: hi && brief(hi, now), fastest: fa && brief(fa, now), emergencies: sure.slice(0, 5).map(a => ({ id: a.id, callsign: call(a), say_as: spoken(a), transmitting: sends(a) })), emergency_note: sure.length ? CODE_NOTE : unsure ? 'Some aircraft had an emergency code in the last list, but it could not be confirmed. Do not report them as emergencies.' : 'No confirmed emergency right now.', data: data(), filters: filters() };
}

// Parametrii vin de la un model de limbaj: fiecare se verifică la fel. Un text = obligatoriu cu „!", [min, max] = număr, listă = valori permise.
const ACTIONS = 'zoom_in zoom_out home globe_3d map_2d style_satellite style_radar follow chase whole_route stop_follow close_panel day_night_on day_night_off'.split(' ');
const SPEC = {
  get_view: {}, get_stats: {}, show_place: { place: 'text!' }, control_view: { action: ACTIONS }, show_flight: { flight: 'text!', camera: ['center', 'follow', 'chase', 'route'] },
  search_flights: { query: 'text', near: 'text', radius_km: [5, 5000], sort: Object.keys(SORT), kind: Object.keys(KIND), limit: [1, 12] },
  set_filters: { kind: ['all', ...Object.keys(KIND)], altitude: Object.keys(BANDS), airline: 'text', clear: 'flag' },
};
function check(name, given) {
  const out = {}, src = given && typeof given === 'object' && !Array.isArray(given) ? given : {}, no = m => { throw Object.assign(new Error(m), { told: true }); };
  for (const [k, rule] of Object.entries(SPEC[name])) {
    let v = Object.prototype.hasOwnProperty.call(src, k) ? src[k] : undefined; if (typeof v === 'string') v = v.trim(); if (v === null || v === '') v = undefined;
    if (v === undefined) { if (rule === 'text!' || rule === ACTIONS) no(`${k} is required.`); continue; }
    if (rule === 'flag') { if (v !== true && v !== false && v !== 'true' && v !== 'false') no(`${k} must be true or false.`); v = String(v) === 'true'; }
    else if (typeof v === 'object' || typeof v === 'boolean') no(`${k} must be a single value.`);
    else if (Array.isArray(rule) && typeof rule[0] === 'number') { const x = Number(v); if (!Number.isFinite(x) || x <= 0) no(`${k} must be a number between ${rule[0]} and ${rule[1]}.`); v = clamp(x, ...rule); }
    else if (Array.isArray(rule)) { v = String(v).toLowerCase(); if (!rule.includes(v)) no(`Unknown ${k} “${v.slice(0, 40)}”. Use one of: ${rule.join(', ')}.`); }
    else { v = String(v); if (v.length > 80) no(`${k} is too long. Use a short name or code.`); }
    out[k] = v;
  } return out;
}
const guard = (name, fn) => async given => {
  let out; try { const params = check(name, given); out = self.cer?.S.src ? await fn(params) : { error: LOADING }; } catch (e) { if (!e.told) console.warn('[tool]', e); out = { error: e.told ? e.message : 'The tool failed: ' + e.message }; }
  return JSON.stringify(slim(out));
};
export const tools = Object.fromEntries(Object.entries({ get_view, search_flights, show_flight, show_place, control_view, set_filters, get_stats }).map(([k, f]) => [k, guard(k, f)]));
self.cerTools = tools;

// Ce e selectat acum, într-o propoziție, pentru actualizările trimise agentului în timpul convorbirii.
export const selectionKey = () => { const s = self.cer?.S; return s?.sel ? 'z' + s.sel.id : s?.ap ? 'a' + s.ap.iata : ''; };
export function selectionText() {
  const s = S(); if (s.ap) return `The user opened an airport on the screen: ${s.ap.name}, ${cityOf(s.ap)} (${s.ap.iata}).`; if (!s.sel) return 'The user closed the details panel. Nothing is selected now.';
  const a = s.sel, r = a.route?.ok ? `, from ${cityOf(a.route.from)} to ${cityOf(a.route.to)}` : ''; return `The user selected flight ${call(a)} on the screen (${[cer().alName(a), model(a)].filter(Boolean).join(', ') || 'unknown operator'}${r}). Its current details come from get_view.`;
}
