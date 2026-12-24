// Agentul vocal: convorbirea (ElevenLabs Agents, prin WebRTC), butonul și subtitrarea.
// Se încarcă după app.js, deci self.cer există deja. Uneltele agentului sunt în agent-tools.js.
import { tools, selectionKey, selectionText } from './agent-tools.js';

const SDK = 'https://cdn.jsdelivr.net/npm/@elevenlabs/client@1.45.0/+esm';
const IDLE = 30000, CONNECT = 20000, HOLD = 4000; // închidere după liniște, limita de conectare, cât rămâne ultima replică
const FALSE_WAKE = 12000, REST = 4000, HIDDEN = 5000; // trezită degeaba, pauza până la următoarea trezire, pagina ascunsă
const doc = document.documentElement, now = () => performance.now();

// --- butonul și subtitrarea ---
const dock = document.createElement('section'); dock.id = 'voce'; dock.setAttribute('aria-label', 'Voice guide');
dock.innerHTML = `<div class="v-text"><p class="v-om"></p><p class="v-el"><span class="v-prev"></span> <span class="v-now"></span></p></div><p class="v-msg" role="status"></p><p class="v-note" role="status"></p>
<div class="v-bar"><button type="button" class="v-wake" role="switch" aria-checked="false" aria-label="Wake phrase “Hey, Flyer”" title="While this is on, your browser's speech service listens to the room for “Hey, Flyer”." hidden><i></i><span>Wake<b> phrase</b></span></button>
<button type="button" class="v-btn"><i class="v-ring"></i><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11.500" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/><path class="v-cut" d="M4 4l16 16"/></svg><span class="v-wave" aria-hidden="true"><i></i><i></i><i></i><i></i></span></button>
<p class="v-cap"><b></b><small></small></p></div>`; // „small" e comanda de la tastatură
const el = c => dock.querySelector('.v-' + c), btn = el('btn'), text = el('text');
const CAP = { off: 'Ask Flyer', connecting: 'Connecting…', listening: 'Listening', thinking: 'Thinking…', speaking: 'Speaking', error: 'Not available' };

function set(state) {
  if (voice.state === state) return; const was = voice.state; voice.state = state; doc.dataset.voice = state; const on = state !== 'off' && state !== 'error';
  btn.setAttribute('aria-label', on ? 'End the conversation' : 'Ask Flyer'); btn.setAttribute('aria-pressed', on); caption();
  if (state !== 'error') { clearTimeout(errT); el('msg').textContent = ''; } if (on) note(''); if (!on) { voice.level = 0; if (was && was !== 'off' && was !== 'error') wake.rest = now() + REST; } wake.sync();
}
function caption() { // cât timp fraza de trezire chiar e ascultată, ea e îndemnul principal
  const s = voice.state, say = s === 'off' && wake.live; el('cap').firstChild.textContent = say ? 'Say “Hey, Flyer”' : CAP[s];
  el('cap').lastChild.innerHTML = say ? 'or press <kbd>Space</kbd>' : s === 'off' ? '<kbd>Space</kbd>' : s === 'error' ? '<kbd>Space</kbd> to try again' : '<kbd>Space</kbd> to stop'; dock.classList.toggle('armed', say);
}
let errT = 0, noteT = 0;
function fail(msg) { set('error'); el('msg').textContent = msg; hideText(); clearTimeout(errT); errT = setTimeout(() => { if (voice.state === 'error') set('off'); }, 10000); }
function note(msg) { el('note').textContent = msg; clearTimeout(noteT); if (msg) noteT = setTimeout(note, 12000, ''); } // un rând mic lângă buton, nu o eroare: starea rămâne „off"

// Subtitrarea: textul întreg vine când agentul începe să vorbească, așa că îl împart în replici scurte
// și le înaintez după cât a vorbit. Ritmul (litere pe secundă) se corectează după fiecare răspuns.
let cues = [], total = 0, pos = 0, burst = 0, cps = 15, shown = -1, hideAt = 0;
function split(t) { // propoziții; cele lungi se rup la virgulă sau înaintea unei legături, cât mai aproape de mijloc
  const out = []; for (let s of t.replace(/\s+/g, ' ').trim().replace(/([.!?…]) /g, '$1\n').split('\n')) {
    while (s.length > 84) {
      const goal = s.length > 150 ? 70 : s.length / 2; let best = -1, score = 1e9;
      for (const m of s.matchAll(/ /g)) { const i = m.index; if (i < 20 || i > 84) continue; const v = Math.abs(i - goal) - (/[,;:]$/.test(s.slice(0, i)) ? 30 : /^ (and|or|but|so|which|that|who|where|when|while|because|with|from|to|at|for|on) /.test(s.slice(i)) ? 14 : 0) + (/ (a|an|the|of|to|at|in|on|and|or|is|are|about|around|its|by)$/.test(s.slice(0, i)) ? 25 : 0); if (v < score) { score = v; best = i; } }
      if (best < 0) break; out.push(s.slice(0, best)); s = s.slice(best + 1);
    } if (s) out.push(s);
  } return out;
}
function agentSays(t) {
  if (!t) return; const speaking = voice.state === 'speaking';
  if (!speaking || pos >= total - 4) { cues = []; total = 0; shown = -1; pos = speaking ? Math.min(burst, 1.5) * cps : 0; }
  for (const c of split(t)) { cues.push({ c, at: total }); total += c.length + 1; } hideAt = 0; advance(0);
}
function advance(dt) {
  pos += dt * cps; let i = cues.length - 1; while (i > 0 && cues[i].at > pos) i--; if (i < 0 || i === shown) return; shown = i;
  const p = el('prev'); p.textContent = i ? cues[i - 1].c : ''; el('now').textContent = cues[i].c; text.classList.add('on');
  if (i && el('el').offsetHeight > 3.4 * parseFloat(getComputedStyle(el('el')).lineHeight)) p.textContent = '';
}
function userSaid(t) { cues = []; total = pos = 0; shown = -1; el('prev').textContent = el('now').textContent = ''; el('om').textContent = t; text.classList.add('on'); hideAt = 0; }
function hideText() { text.classList.remove('on'); hideAt = 0; cues = []; total = pos = 0; shown = -1; }
function finishText() { if (cues.length && shown < cues.length - 1) { pos = total; advance(0); } if (text.classList.contains('on')) hideAt = now() + HOLD; }

// --- convorbirea ---
// Tot ce ține de o convorbire stă în obiectul ei. Un răspuns sau o unealtă a alteia, deja încheiată, nu mai atinge nimic.
let ses = null, tries = 0;
const within = ms => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; }; // AbortSignal.timeout lipsește pe televizoarele mai vechi
const oops = m => Object.assign(new Error(m), { shown: true });
const loadSDK = () => import(tries++ ? `${SDK}?retry=${tries}` : SDK).then(m => { tries = 0; return m; }, () => { throw oops('The voice could not load. Check the internet connection and try again.'); }); // unele browsere țin minte un import eșuat
const config = async () => {
  const r = await fetch('./api/voice', { cache: 'no-store', signal: within(10000) }).catch(() => null), c = r?.ok ? await r.json().catch(() => null) : null; if (c?.agentId || c?.conversationToken) return c;
  throw oops(r?.status === 503 ? 'Flyer is not set up on this server. The setup steps are in the README.' : 'The app’s server did not answer. Check the connection and try again.');
};
const microphone = () => navigator.mediaDevices.getUserMedia({ audio: true }).catch(e => {
  throw oops(/NotAllowed|Security/.test(e.name) ? 'The microphone is blocked. Allow it for this page in the browser settings, then try again.' : /NotFound|Overconstrained/.test(e.name) ? 'No microphone found. Connect one and try again.' : 'The microphone won’t start. Another app may be using it; close that app and try again.');
});
const explain = m => /origin/i.test(m) ? 'Flyer can’t be used from this web address. It works at fly-observer.vercel.app and on localhost.' : /quota|credit|limit/i.test(m) ? 'The ElevenLabs account has no voice minutes left.' : /authenticat|authoriz|\b40[13]\b/i.test(m) ? 'ElevenLabs refused the conversation. Either the account is out of minutes, or the agent is private and the server has no key.' : navigator.onLine === false ? 'The internet connection dropped. Try again when it is back.' : '';
const SILENT = 'Flyer isn’t answering right now. Try again in a few seconds.', CUT = 'The conversation was cut off. Start it again.';

async function start(byWake) {
  if (voice.state !== 'off' && voice.state !== 'error') return;
  const me = ses = { conv: null, mode: 'listening', quietAt: 0, talkAt: now(), answering: true, waiting: false, waitAt: 0, busy: 0, seen: '', want: '', wantAt: 0, woken: byWake === true, heard: false, loudAt: 0, loud: false, hushed: false };
  const live = () => ses === me, mine = f => (...a) => { if (live()) f(...a); }; let mic = null;
  const call = name => async params => {
    if (!live()) return '{"error":"The conversation has ended."}'; me.busy++; if (me.mode !== 'speaking') set('thinking');
    const r = await tools[name](params); voice.debug?.('tool', { name, params, r }); if (live()) { me.busy--; me.seen = me.want = selectionKey(); me.waiting = true; me.waitAt = now(); } return r;
  };
  set('connecting'); hideText(); el('om').textContent = ''; loop();
  try {
    if (navigator.onLine === false) throw oops('There is no internet connection, and Flyer needs one.');
    if (!self.isSecureContext) throw oops('Browsers only allow the microphone on a secure page. Open this app at its https:// address.');
    if (!navigator.mediaDevices?.getUserMedia || !self.RTCPeerConnection) throw oops('This browser can’t hold a voice conversation. Try Chrome, Edge or Safari.');
    mic = microphone(); const [{ Conversation }, cfg] = await Promise.all([loadSDK(), config(), mic]); if (!live()) return;
    const session = Conversation.startSession({
      ...(cfg.conversationToken ? { conversationToken: cfg.conversationToken } : { agentId: cfg.agentId }), connectionType: 'webrtc', clientTools: Object.fromEntries(Object.keys(tools).map(k => [k, call(k)])),
      onMessage: mine(m => m.role === 'user' ? heard(me, m.message) : agentSays(m.message)),
      onModeChange: mine(m => { me.mode = m.mode; me.hushed = false; if (m.mode === 'speaking') { if (voice.state !== 'speaking') burst = 0; me.loudAt = now(); me.waiting = false; set('speaking'); } else me.quietAt = now(); }),
      onInterruption: mine(() => { me.mode = 'listening'; me.quietAt = 0; hideText(); }),
      onAgentToolResponse: mine(t => { if (t.tool_name === 'skip_turn') me.waiting = false; }),
      onDisconnect: mine(d => { console.info('[voice] ended:', d.reason, d.message || d.closeReason || ''); ses = null; if (d.reason === 'error') fail(explain(`${d.message} ${d.closeReason || ''}`) || CUT); else { finishText(); set('off'); } }),
      onError: (m, c) => console.warn('[voice]', m, c ?? ''),
      onIncomingEvent: e => voice.debug?.('<', e), onOutgoingEvent: e => voice.debug?.('>', e),
    });
    session.then(c => { if (!live()) c.endSession(); }, () => { }); // omul a oprit între timp
    const c = await Promise.race([session, new Promise((_, no) => setTimeout(no, CONNECT, new Error('timed out')))]); if (!live()) return;
    me.conv = c; me.seen = me.want = selectionKey(); me.talkAt = now(); wake.allowed(); if (voice.state === 'connecting') set(me.mode === 'speaking' ? 'speaking' : 'listening');
  } catch (e) { if (!live()) return; ses = null; console.warn('[voice]', e); fail(e.shown ? e.message : explain(e.message || '') || SILENT); }
  finally { mic?.then(s => s.getTracks().forEach(t => t.stop()), () => { }); }
}
function stop() { const c = ses?.conv; ses = null; if (voice.state === 'off') return; set('off'); hideText(); c?.endSession().catch(() => { }); }
const toggle = () => voice.state === 'off' || voice.state === 'error' ? start() : stop();

function heard(me, t) { t = (t || '').trim(); if (!t || t === '...') return; me.talkAt = me.waitAt = now(); me.answering = me.waiting = me.heard = true; userSaid(t); if (me.mode !== 'speaking') set('thinking'); }

// Desenul merge la fiecare cadru; starea și liniștea se verifică și dintr-un ceas, fiindcă într-o pagină ascunsă cadrele se opresc.
let lastF = 0;
function loop() { lastF = now(); requestAnimationFrame(frame); }
function frame() {
  const t = now(), dt = Math.min(.1, (t - lastF) / 1000), s = voice.state, conv = ses?.conv; lastF = t;
  if (hideAt && t > hideAt) hideText();
  if (s === 'off' || s === 'error') { if (hideAt) requestAnimationFrame(frame); return; } requestAnimationFrame(frame); self.cer?.act();
  if (!conv) return; const me = ses, out = s === 'speaking' || me.hushed ? conv.getOutputVolume() : 0; if (out > .02) { me.loudAt = t; me.loud = true; }
  if (me.hushed && out > .06) { me.hushed = false; me.mode = 'speaking'; me.waiting = false; burst = 0; set('speaking'); return; } // vocea a revenit fără ca SDK-ul să anunțe
  const raw = s === 'speaking' ? out : s === 'listening' ? conv.getInputVolume() : 0, v = Math.max(0, Math.min(1, (raw - .04) * 2.2));
  voice.level += (v - voice.level) * (1 - Math.exp(-dt / (v > voice.level ? .05 : .22))); dock.style.setProperty('--nivel', voice.level.toFixed(3));
  if (s === 'speaking') { burst += dt; advance(dt); } step(t);
}
function step(t) {
  const me = ses, s = voice.state; if (!me?.conv) return;
  if (s === 'speaking') {
    if (me.answering) me.talkAt = t;
    // SDK-ul anunță uneori târziu că agentul a tăcut; dacă nivelul lui e zero de o secundă, credem nivelul (doar dacă l-am văzut măcar o dată mișcându-se)
    const hush = me.loud ? t - me.loudAt : 0, spoke = burst - hush / 1000;
    if (me.mode !== 'speaking' && t - me.quietAt > 600 || hush > 1000) { if (me.mode === 'speaking') { me.mode = 'listening'; me.hushed = true; } if (total > 40 && spoke > 3) cps = Math.max(11, Math.min(20, cps * .6 + total / spoke * .4)); finishText(); const more = me.busy || me.waiting; set(more ? 'thinking' : 'listening'); if (!more) me.answering = false; }
  } else if (s === 'thinking' && !me.busy && (!me.waiting || t - me.waitAt > 12000)) { me.waiting = false; set('listening'); }
  else if (s === 'listening') {
    if (me.busy || me.waiting) set('thinking'); // o trezire din greșeală nu ține convorbirea deschisă: dacă nu s-a auzit nicio întrebare, se încheie repede
    else if (t - me.talkAt > (me.woken && !me.heard ? voice.level > .3 ? FALSE_WAKE + 8000 : FALSE_WAKE : IDLE)) return stop();
  }
  // ce alege omul pe ecran în timpul convorbirii ajunge la agent, după ce s-a așezat (și ruta a avut timp să vină)
  const key = selectionKey(); if (key !== me.want) { me.want = key; me.wantAt = t; } else if (!me.busy && key !== me.seen && t - me.wantAt > 1200) { me.seen = key; me.talkAt = t; me.conv.sendContextualUpdate(selectionText()); }
}
setInterval(() => step(now()), 1000);
let hideT = 0; document.addEventListener('visibilitychange', () => { wake.sync(); clearTimeout(hideT); if (document.hidden) hideT = setTimeout(stop, HIDDEN); });

// --- fraza de trezire „Hey, Flyer": recunoașterea vorbirii din browser, doar cât nu e nicio convorbire ---
// Se declanșează pe loc la „hey flyer" și variantele ei apropiate, oriunde în frază. Variantele nesigure („a flyer", „hey fire", doar „flyer")
// contează doar dacă sunt toată replica sau sunt urmate de o întrebare ori o comandă, și doar după ce textul s-a așezat.
const FLYER = '(?:fl[iy]ers?|fly ?(?:her|er|are))', SURE = new RegExp(`\\b(?:hey|hay|hei|heya|hello|okay) ${FLYER}\\b`), ALSO = /\bhey fl[iy]er\b/; // ALSO: pentru variantele de rezervă ale recunoscătorului
const MAYBE = new RegExp(`^(?:(?:hey|hay|ay) (?:fires?|fryer|friar|fly|flowers?|flour|flare)|(?:a|ay|eh|ey|he|hate) ${FLYER}|(?:hi )?fl[iy]er)(?:$| (?:what|which|where|who|how|why|when|can|could|do|does|show|take|tell|find|follow|zoom|go|give|open|close|stop|switch|please|is (?:this|that|it|there)|are there)\\b)`);
const words = t => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const wake = {
  Rec: self.SpeechRecognition || self.webkitSpeechRecognition, on: false, live: false, rec: null, fails: 0, timer: 0, calm: 0, rest: 0, given: false, // given: a renunțat pe pagina asta
  // Implicit ascultă peste tot, de la prima tastă sau apăsare (browserul cere atunci voie la microfon).
  // Ce s-a ales se ține minte: „1" pornită, „0" oprită de om, „n" browserul nu poate, „x" microfonul e refuzat (revine singură când e permis).
  // Excepție: pe telefoanele cu Android nu pornește singură decât în modul televizor: acolo recunoașterea repornește la câteva secunde, cu un sunet de sistem.
  get saved() { try { return localStorage.getItem('cer.heyflyer'); } catch { return null; } }, set saved(v) { try { localStorage.setItem('cer.heyflyer', v); } catch { } },
  init() {
    if (!this.Rec || !self.isSecureContext) return; el('wake').hidden = false; this.turn(this.saved ? this.saved === '1' : this.auto);
    new MutationObserver(() => { if (!this.saved && !this.given && this.on !== this.auto) this.turn(this.auto); }).observe(doc, { attributes: true, attributeFilter: ['class'] });
    // browserul cere un gest înainte de microfon și sunet: ascultarea începe la prima tastă sau apăsare
    const GO = ['keydown', 'pointerup', 'click'], go = () => { if (!this.touched) return; for (const e of GO) removeEventListener(e, go, true); this.sync(); }; if (!this.touched) for (const e of GO) addEventListener(e, go, true);
  },
  get tv() { return doc.classList.contains('tv'); },
  get auto() { return this.tv || !/Android/.test(navigator.userAgent); }, // pornită fără să fi fost aleasă
  get touched() { return navigator.userActivation?.hasBeenActive ?? true; },
  turn(on) { this.on = on; this.fails = 0; el('wake').setAttribute('aria-checked', on); this.sync(); },
  allowed() { if (this.Rec && (this.saved === 'x' || !this.saved && this.auto)) { this.saved = '1'; this.turn(true); } }, // o convorbire a pornit, deci microfonul e permis
  lost(msg, why) { this.given = true; if (why) this.saved = why; this.turn(false); note(msg); },
  sync() {
    clearTimeout(this.timer); if (this.on && this.touched && voice.state === 'off' && !document.hidden) { if (!this.rec) this.timer = setTimeout(() => this.listen(), Math.max(this.fails ? Math.min(60000, 1000 * 2 ** this.fails) : 300, this.rest - now())); return; }
    clearTimeout(this.calm); const r = this.rec; this.rec = null; if (r) r.onresult = r.onstart = r.onerror = r.onend = null; try { r?.abort(); } catch { } this.show(false);
  },
  show(live) { if (live !== this.live) { this.live = live; caption(); } },
  listen() {
    const r = this.rec = new this.Rec(), t0 = now(), heardPhrase = () => { if (this.rec === r && !document.hidden) start(true); }; let ok = false; Object.assign(r, { lang: 'en-US', continuous: true, interimResults: true, maxAlternatives: 3 });
    r.onstart = () => this.show(true);
    r.onresult = e => {
      ok = true; clearTimeout(this.calm); let tail = '', from = e.resultIndex; while (from && !e.results[from - 1].isFinal) from--; // textul încă nesigur vine rupt în bucăți („hey" + „flyer"), deci se judecă lipit
      for (let i = from; i < e.results.length; i++) {
        const res = e.results[i], said = words(res[0].transcript); if (!res.isFinal) { tail += ' ' + said; continue; }
        if (SURE.test(said) || MAYBE.test(said) || [...res].some(a => ALSO.test(words(a.transcript)))) return heardPhrase();
      }
      tail = tail.trim(); if (SURE.test(tail)) heardPhrase(); else if (MAYBE.test(tail)) this.calm = setTimeout(heardPhrase, 700);
    };
    r.onerror = e => {
      if (e.error === 'not-allowed') this.lost('Microphone blocked, so the wake phrase is off', 'x');
      else if (/service-not-allowed|language/.test(e.error)) this.lost('The wake phrase doesn’t work in this browser', 'n');
      else if (e.error === 'audio-capture') this.lost('No microphone found, so the wake phrase is off');
    };
    // browserul oprește singur ascultarea cam la un minut; dacă se oprește imediat, de mai multe ori, așteptăm din ce în ce mai mult
    r.onend = () => { this.rec = null; this.fails = ok || now() - t0 > 5000 ? 0 : this.fails + 1; if (this.fails) this.show(false); if (this.fails > 7) this.lost('The wake phrase is off: speech service unavailable'); else this.sync(); };
    try { r.start(); } catch { r.onend(); }
  },
};

const voice = self.cerVoice = { state: '', level: 0, start, stop, toggle, debug: null }; // debug(sens, eveniment): pentru teste
if (self.cer) document.body.append(dock); // fără glob nu are ce explica
set('off'); wake.init();
btn.onclick = toggle; el('wake').onclick = () => { wake.saved = wake.on ? '0' : '1'; wake.turn(!wake.on); }; addEventListener('pagehide', stop);
new ResizeObserver(() => { const w = dock.clientWidth / parseFloat(getComputedStyle(doc).fontSize); dock.classList.toggle('narrow', w < 60); dock.classList.toggle('tight', w < 50); }).observe(dock); // în loc de @container, care lipsește pe televizoarele mai vechi
// Space vorbește cu Flyer, mai puțin într-un câmp de text sau pe un buton la care omul a ajuns din tastatură (acolo îl apasă).
let byKeys = false; addEventListener('focusin', e => { try { byKeys = e.target.matches(':focus-visible'); } catch { byKeys = true; } }, true);
addEventListener('keydown', e => {
  if (e.key === 'Escape' && voice.state !== 'off') { e.preventDefault(); e.stopImmediatePropagation(); return stop(); }
  if (e.code !== 'Space' || e.ctrlKey || e.metaKey || e.altKey) return; const on = document.activeElement;
  if (on?.matches?.('input,textarea,select,[contenteditable]') || byKeys && on?.matches?.('button,a[href],summary,[role=button]')) return;
  e.preventDefault(); if (on?.matches?.('button,a[href]')) document.getElementById('gl')?.focus({ preventScroll: true }); if (!e.repeat) toggle();
}, true);
