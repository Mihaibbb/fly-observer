// Sursele publice de date, puse la un loc. Fără dependențe; rulează local și pe Vercel.
const env = process.env, ua = () => `FlyObserver/1.0 (${env.CONTACT || 'personal, non-commercial project'})`; // variabilele se citesc la fiecare cerere, nu la încărcare
const cache = new Map();

async function json(url, { ms = 7000, headers = {}, method, body } = {}) {
  const r = await fetch(url, { method, body, headers: { 'user-agent': ua(), accept: 'application/json', ...headers }, signal: AbortSignal.timeout(ms) });
  if (!r.ok) { const e = new Error(`${new URL(url).host}: ${r.status}`); e.status = r.status; throw e; } return r.json();
}
// Păstrează răspunsul „sec” secunde; cererile simultane pentru aceeași cheie împart un singur apel.
function keep(key, sec, fn) {
  const c = cache.get(key), now = Date.now(); if (c && now < c.until) return c.p;
  const p = fn(); cache.set(key, { p, until: now + sec * 1000 }); p.catch(() => cache.set(key, { p, until: Date.now() + 5000 }));
  if (cache.size > 3000) for (const [k, v] of cache) if (v.until < now) cache.delete(k); return p;
}
// adsb.fi și adsb.lol cer cel mult o cerere pe secundă.
const lane = {}; function paced(name, fn, gap = 1050) { const t = Math.max(Date.now(), (lane[name] || 0) + gap); lane[name] = t; return new Promise(r => setTimeout(r, t - Date.now())).then(fn); }

// --- OpenSky: toată lumea într-o singură cerere ---
let tok = null;
async function osHeaders() {
  if (!env.OPENSKY_CLIENT_ID || !env.OPENSKY_CLIENT_SECRET) return {};
  if (!tok || Date.now() > tok.until) { const j = await json('https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'client_credentials', client_id: env.OPENSKY_CLIENT_ID, client_secret: env.OPENSKY_CLIENT_SECRET }) }); tok = { v: j.access_token, until: Date.now() + (j.expires_in - 60) * 1000 }; }
  return { authorization: 'Bearer ' + tok.v };
}
// O cerere globală costă 4 credite: cu cont gratuit ajung 4000 pe zi, fără cont 400.
const every = () => env.OPENSKY_CLIENT_ID ? 90 : 900;
let osDown = 0;
async function world() {
  if (Date.now() < osDown) throw new Error('OpenSky cannot be reached from this server');
  return keep('world', every() - 5, async () => {
    try {
      const j = await json('https://opensky-network.org/api/states/all?extended=1', { ms: env.VERCEL ? 6000 : 20000, headers: await osHeaders() });
      return { src: 'OpenSky', every: every(), time: j.time, ac: (j.states || []).filter(s => s[5] != null && s[6] != null).map(s => [s[0], (s[1] || '').trim(), s[2], s[5], s[6], s[7] ?? s[13] ?? 0, s[9], s[10], s[11], s[8] ? 1 : 0, s[14], s[17] ?? 0, s[3] || s[4], s[16]]) };
    } catch (e) { osDown = Date.now() + 600000; throw e; }
  });
}
// Urma e un ornament: pe Vercel OpenSky nu răspunde, deci nici nu o cerem; local așteptăm puțin. Căderea ei nu oprește lista mondială, de aceea are semnul ei.
let trackDown = 0; const NONE = { path: null };
const track = async hex => env.VERCEL || Date.now() < Math.max(osDown, trackDown) ? NONE : keep('t' + hex, 60, async () => json(`https://opensky-network.org/api/tracks/all?icao24=${hex}&time=0`, { ms: 4000, headers: await osHeaders() }).catch(e => { if (!e.status || e.status >= 500) trackDown = Date.now() + 600000; return NONE; }));

// --- adsb.fi, cu adsb.lol ca rezervă ---
const lol = p => json('https://api.adsb.lol' + p, { headers: env.ADSBLOL_KEY ? { 'x-api-key': env.ADSBLOL_KEY } : {} });
const KEYS = 'hex type flight r t desc dbFlags alt_baro alt_geom gs ias tas mach wd ws oat track roll mag_heading true_heading baro_rate geom_rate squawk emergency category nav_qnh nav_altitude_mcp lat lon seen_pos seen messages rssi'.split(' ');
const slim = j => ({ now: (j.now || Date.now()) / 1000, ac: (j.ac || j.aircraft || []).map(a => { const o = {}; for (const k of KEYS) if (a[k] !== undefined) o[k] = a[k]; return o; }) });
const either = (fi, l) => paced('fi', () => json('https://opendata.adsb.fi/api' + fi)).catch(() => paced('lol', () => lol(l))).then(slim);
const area = (la, lo) => keep(`a${la},${lo}`, 7, () => either(`/v3/lat/${la}/lon/${lo}/dist/250`, `/v2/point/${la}/${lo}/250`));
const plane = hex => keep('p' + hex, 5, () => either(`/v2/hex/${hex}`, `/v2/hex/${hex}`));

// --- rută, avion, poză ---
const db = p => json('https://api.adsbdb.com/v0/' + p).then(j => typeof j.response === 'object' ? j.response : {}).catch(e => { if (e.status === 404) return {}; throw e; });
const flight = (hex, cs) => keep(`f${hex},${cs}`, 3600, async () => {
  const [a, r, p] = await Promise.allSettled([db('aircraft/' + hex), cs ? db('callsign/' + cs) : {}, json('https://api.planespotters.net/pub/photos/hex/' + hex)]);
  if (a.status === 'rejected' && r.status === 'rejected') throw a.reason;
  const f = p.value?.photos?.[0], t = f && (f.thumbnail_large || f.thumbnail);
  return { aircraft: a.value?.aircraft || null, route: r.value?.flightroute || null, photo: t ? { src: t.src, link: f.link, by: f.photographer } : null };
});

// --- agentul vocal: cheia rămâne aici, browserul primește id-ul agentului public sau un jeton pentru o singură convorbire ---
const voice = async () => {
  const agentId = env.ELEVENLABS_AGENT_ID, key = env.ELEVENLABS_API_KEY; if (!agentId) throw Object.assign(new Error('The voice guide is not set up: ELEVENLABS_AGENT_ID is missing (see README)'), { status: 503, setup: true });
  return key ? { agentId, conversationToken: (await json('https://api.elevenlabs.io/v1/convai/conversation/token?agent_id=' + encodeURIComponent(agentId), { headers: { 'xi-api-key': key } })).token } : { agentId };
};

const HEX = /^[0-9a-f]{6}$/, CS = /^[A-Z0-9]{3,8}$/;
const bad = m => Object.assign(new Error(m), { status: 400 });
const R = {
  world: [() => world(), () => every() - 10],
  area: [q => { const la = +q.get('lat'), lo = +q.get('lon'); if (!q.get('lat') || !q.get('lon') || !(Math.abs(la) <= 85) || !(Math.abs(lo) <= 180)) throw bad('lat and lon are missing or invalid'); return area(la.toFixed(2), lo.toFixed(2)); }, () => 7],
  plane: [q => { const h = (q.get('hex') || '').toLowerCase(); if (!HEX.test(h)) throw bad('invalid hex'); return plane(h); }, () => 5],
  track: [q => { const h = (q.get('hex') || '').toLowerCase(); if (!HEX.test(h)) throw bad('invalid hex'); return track(h); }, () => 60],
  flight: [q => { const h = (q.get('hex') || '').toLowerCase(), c = (q.get('cs') || '').toUpperCase(); if (!HEX.test(h) || (c && !CS.test(c))) throw bad('invalid hex or callsign'); return flight(h, c); }, () => 3600],
  voice: [voice, () => 0],
};
export async function handle(name, req, res) {
  const send = (code, body, cc) => { res.statusCode = code; res.setHeader('content-type', 'application/json; charset=utf-8'); res.setHeader('cache-control', cc); res.end(JSON.stringify(body)); };
  const r = Object.hasOwn(R, name) && R[name]; if (!r) return send(404, { error: 'not found' }, 'no-store');
  try { const d = await r[0](new URL(req.url, 'http://x').searchParams); const s = r[1](); send(200, d, s ? `public, max-age=0, s-maxage=${s}, stale-while-revalidate=${s}` : 'no-store'); }
  catch (e) { send(e.status === 400 || e.status === 429 || e.setup ? e.status : 502, { error: e.message }, 'no-store'); }
}
