// Globul, harta și avioanele. Totul e calculat relativ la centrul vederii:
// uT = 0 înseamnă sferă, uT = 1 înseamnă hartă Mercator, iar între ele globul se desface.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js'; // adresă directă: import map cere un browser mai nou decât multe televizoare
import { RAD, posAt, subsolar } from './info.js';

const PI = Math.PI, TAU = 2 * PI, LATMAX = 1.4844;
export const FOV = 36;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), merc = la => Math.log(Math.tan(PI / 4 + clamp(la, -LATMAX, LATMAX) / 2)), imerc = y => 2 * Math.atan(Math.exp(y)) - PI / 2;
export const wrap = d => d - TAU * Math.floor((d + PI) / TAU);

const PLACE = `
uniform vec2 uC; uniform float uT;
float merc(float la){ la=clamp(la,-1.4844,1.4844); return log(tan(.7853981633974483+la*.5)); }
vec3 sph(float d,float la,float r){ float cl=cos(la),sl=sin(la),c0=cos(uC.y),s0=sin(uC.y),cd=cos(d); return vec3(cl*sin(d),c0*sl-s0*cl*cd,s0*sl+c0*cl*cd)*r-vec3(0.,0.,1.); }
vec3 pln(float d,float la,float h){ float k=cos(uC.y); return vec3(d*k,(merc(la)-merc(uC.y))*k,h); }
vec3 place(float d,float la,float h){ if(uT<=0.) return sph(d,la,1.+h); if(uT>=1.) return pln(d,la,h); return mix(sph(d,la,1.+h),pln(d,la,h),uT); }
`;
const LIGHT = `
uniform vec2 uSun; uniform float uNight;
vec3 dusk(vec3 day){ return mix(day,vec3(dot(day,vec3(.3,.59,.11))),.6); }
float lights(sampler2D t,float lon,float la){ return smoothstep(.14,.66,texture2D(t,vec2(lon/6.283185307+.5,la/3.141592654+.5)).r); }
float night(float lon,float la){ float c=sin(la)*sin(uSun.y)+cos(la)*cos(uSun.y)*cos(lon-uSun.x); return (1.-smoothstep(-.16,.09,c))*uNight; }
`;

// Harta „radar”: mare adâncă, uscat cu o treaptă mai deschis, linii luminoase
const MAPCOL = { sea: '#071422', land: '#13293c', line: 'rgba(150,196,226,.34)' };

export class Scene {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.setClearColor(0x04070d, 1); r.sortObjects = true;
    this.maxTex = Math.min(r.capabilities.maxTextureSize, 4096);
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(FOV, 1, .001, 60);
    this.view = { lon: 25 * RAD, lat: 38 * RAD, span: 2.6, tilt: 0, brg: 0, t: 0, tz: 0, pad: 0, padX: 0 };
    this.u = { uC: { value: new THREE.Vector2() }, uT: { value: 0 }, uSun: { value: new THREE.Vector2() }, uNight: { value: 1 }, uStyle: { value: 0 }, uTime: { value: 0 }, uEx: { value: 5 }, uPx: { value: .01 }, uDay: { value: null }, uNightTex: { value: null }, uMask: { value: null }, uSeaMap: { value: new THREE.Color(MAPCOL.sea) }, uLandMap: { value: new THREE.Color(MAPCOL.land) }, uLine: { value: .5 }, uGlow: { value: 0 } };
    for (const k of ['uSeaMap', 'uLandMap']) this.u[k].value.convertLinearToSRGB();
    const px = new THREE.DataTexture(new Uint8Array([5, 13, 36, 255]), 1, 1); px.needsUpdate = true; this.u.uDay.value = this.u.uMask.value = px;
    const nx = new THREE.DataTexture(new Uint8Array([3, 10, 24, 255]), 1, 1); nx.needsUpdate = true; this.u.uNightTex.value = nx;
    this.base(); this.glow(); this.stars(); this.patch(); this.planes();
    this.v3 = new THREE.Vector3(); this.style = 'sat'; this.ui = 1;
  }
  mat(vs, fs, uniforms = {}, o = {}) { return new THREE.ShaderMaterial({ vertexShader: PLACE + vs, fragmentShader: LIGHT + fs, uniforms: { ...this.u, ...uniforms }, ...o }); }
  add(geo, mat, order) { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; this.scene.add(m); return m; }

  base() {
    const nx = 220, ny = 130, p = [], idx = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) p.push((i / nx * 2 - 1) * PI, (j / ny - .5) * PI, 0);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx);
    this.add(g, this.mat(`
varying vec2 vLL; varying vec3 vN,vP;
void main(){ vLL=vec2(uC.x+position.x,position.y); vec3 q=place(position.x,position.y,0.); vN=normalize(mix(q+vec3(0.,0.,1.),vec3(0.,0.,1.),uT)); vP=q; gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }`, `
uniform sampler2D uDay,uNightTex,uMask; uniform float uStyle,uT,uGlow; uniform vec3 uSeaMap,uLandMap; varying vec2 vLL; varying vec3 vN,vP;
void main(){ vec2 uv=vec2(vLL.x/6.283185307+.5,vLL.y/3.141592654+.5); float n=night(vLL.x,vLL.y);
 vec3 day=pow(texture2D(uDay,uv).rgb,vec3(.86))*1.16;
 vec3 dark=dusk(day)*vec3(.09,.13,.21)+vec3(1.,.74,.42)*lights(uNightTex,vLL.x,vLL.y)*1.25;
 vec3 sat=mix(day,dark,n);
 vec3 mp=mix(uSeaMap,uLandMap,texture2D(uMask,uv).r); mp=mix(mp,mp*vec3(.58,.64,.74),n);
 vec3 c=mix(sat,mp,uStyle); float rim=pow(1.-max(0.,dot(normalize(vN),normalize(cameraPosition-vP))),3.2)*(1.-uT);
 c=mix(c,mix(vec3(.45,.70,.95),vec3(.10,.20,.36),n),rim*min(1.,.75+uGlow*.25)); gl_FragColor=vec4(c,1.); }`), 0);
  }
  // Atmosfera este și chipul vocii: uVo = cât ascultă, cât se gândește, cât vorbește; uLv = tăria vocii
  glow() {
    const g = new THREE.SphereGeometry(1.36, 64, 48); this.gu = { uT: this.u.uT, uC: this.u.uC, uSun: this.u.uSun, uNight: this.u.uNight, uVo: { value: new THREE.Vector3() }, uLv: { value: 0 }, uTm: { value: 0 }, uPow: { value: 0 } };
    this.glowM = this.add(g, new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.gu, vertexShader: `varying vec3 w; void main(){ w=position; gl_Position=projectionMatrix*viewMatrix*vec4(position-vec3(0.,0.,1.),1.); }`,
      fragmentShader: `uniform float uT,uLv,uTm,uPow,uNight; uniform vec2 uC,uSun; uniform vec3 uVo; varying vec3 w; void main(){ vec3 c=cameraPosition+vec3(0.,0.,1.); vec3 d=normalize(w-c); vec3 p=c-d*dot(c,d); float b=length(p),an=atan(p.y,p.x);
 float wave=.5*sin(an*7.+uTm*2.1)*sin(an*4.-uTm*1.3)+.35*sin(an*17.-uTm*3.4)*sin(an*3.+uTm)+.3*sin(an*31.+uTm*5.);
 float reach=1.16+uVo.x*(.01+.06*uLv)+uVo.z*(.02+uLv*(.07+.05*wave));
 float f=1.-smoothstep(.985,reach,b),dl=uSun.x-uC.x; vec3 sun=vec3(cos(uSun.y)*sin(dl),cos(uC.y)*sin(uSun.y)-sin(uC.y)*cos(uSun.y)*cos(dl),sin(uC.y)*sin(uSun.y)+cos(uC.y)*cos(uSun.y)*cos(dl));
 float lit=mix(1.,smoothstep(-.55,.5,dot(p/b,sun)),uNight),talk=min(1.,uVo.x+uVo.y+uVo.z);
 float a=(pow(f,9.)*1.1+pow(f,2.8)*.55)*mix(mix(.3,1.,lit),1.,talk*.75);
 float run=pow(.5+.5*cos(an+uTm*1.7),18.);
 float gain=.95+uVo.x*(.05+.6*uLv)+uVo.y*(run*1.5-.3)+uVo.z*(.1+uLv*(.75+.6*wave));
 vec3 col=mix(vec3(.22,.46,.80),vec3(.38,.72,1.),clamp(uVo.x*uLv*.7+uVo.y*run*.8+uVo.z*(.2+uLv*.6),0.,1.));
 gl_FragColor=vec4((1.-exp(-col*a*gain*1.25))*uPow*(1.-smoothstep(0.,.35,uT)),1.); }` }), -1);
  }
  // state și level vin din self.cerVoice; calm = fără mișcare (prefers-reduced-motion)
  voice(state, level, dt, calm) {
    const g = this.gu, v = g.uVo.value, k = 1 - Math.exp(-dt / 180), to = (a, b) => a + (b - a) * k; v.set(to(v.x, +(state === 'listening' || state === 'connecting')), to(v.y, +(state === 'thinking')), to(v.z, +(state === 'speaking')));
    g.uLv.value += ((calm ? .35 : clamp(level || 0, 0, 1)) - g.uLv.value) * (1 - Math.exp(-dt / 70)); if (!calm) g.uTm.value = (g.uTm.value + dt / 1000) % 6283.185307179586; this.u.uGlow.value = v.x * (.3 + g.uLv.value * .7) + v.y * .3 + v.z * (.4 + g.uLv.value * .6);
  }
  stars() {
    const n = 2600, p = new Float32Array(n * 3), s = new Float32Array(n); let a = 7; const r = () => (a = a * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) { const z = r() * 2 - 1, t = r() * TAU, q = Math.sqrt(1 - z * z); p.set([q * Math.cos(t) * 40, q * Math.sin(t) * 40, z * 40], i * 3); s[i] = r() ** 4; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 1));
    // stelele se rotesc odată cu centrul vederii, ca fundalul să rămână fix față de Pământ
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { uC: this.u.uC, uT: this.u.uT, uDpr: this.uDpr = { value: 1 } }, vertexShader: `attribute float s; uniform vec2 uC; uniform float uDpr; varying float v; void main(){ v=.34+.66*s; float a=-uC.x,b=uC.y; vec3 p=position; p=vec3(p.x*cos(a)-p.y*sin(a),p.x*sin(a)+p.y*cos(a),p.z); p=vec3(p.y,cos(b)*p.z-sin(b)*p.x,sin(b)*p.z+cos(b)*p.x); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); gl_PointSize=(1.+1.6*s)*uDpr; }`, fragmentShader: `uniform float uT; varying float v; void main(){ vec2 q=gl_PointCoord-.5; gl_FragColor=vec4(vec3(.86,.92,1.),v*(1.-uT)*smoothstep(.5,.2,length(q))); }` }));
    m.frustumCulled = false; m.renderOrder = -2; this.scene.add(m);
  }

  // Petic de detaliu: o bucată de hartă desenată clar pentru zona vizibilă, când ești aproape
  patch() {
    const n = 40, uv = [], idx = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) uv.push(i / n, j / n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    const g = this.pg = new THREE.BufferGeometry(); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(uv.length / 2 * 3), 3)); g.setIndex(idx);
    this.pc = document.createElement('canvas'); this.px = this.pc.getContext('2d');
    this.pu = { uP: { value: null }, uMid: { value: 0 }, uA: { value: 0 }, uLit: { value: 1 } }; this.pbox = null;
    this.pm = this.add(g, this.mat(`
uniform float uMid; varying vec2 vUv,vLL;
void main(){ float m=uMid-uC.x; m-=6.283185307179586*floor((m+3.141592653589793)/6.283185307179586); float d=position.x+m; vUv=uv; vLL=vec2(uC.x+d,position.y); gl_Position=projectionMatrix*viewMatrix*vec4(place(d,position.y,0.),1.); }`, `
uniform sampler2D uP,uNightTex; uniform float uA,uStyle,uLit; varying vec2 vUv,vLL;
void main(){ vec3 c=texture2D(uP,vUv).rgb; float n=night(vLL.x,vLL.y); c=mix(c,mix(dusk(c)*vec3(.17,.24,.38)+vec3(1.,.74,.42)*lights(uNightTex,vLL.x,vLL.y)*uLit,c*vec3(.58,.64,.74),uStyle),n); vec2 e=min(vUv,1.-vUv); gl_FragColor=vec4(c,uA*smoothstep(0.,.07,min(e.x,e.y))); }`, this.pu, { transparent: true, depthTest: false, depthWrite: false }), 1);
    this.pm.visible = false;
  }
  updatePatch(force) {
    const v = this.view, b = this.pbox, on = v.span < .75 && this.land; if (!on) { this.pm.visible = false; return; }
    const asp = this.w / this.h, half = v.span * (asp > 1 ? Math.min(asp, 2) : 1 / Math.max(asp, .5)) * (1 + v.tilt * .9) * .62;
    if (b && !force && b.style === this.style && Math.abs(wrap(v.lon - b.lon)) * Math.cos(v.lat) < b.half * .32 && Math.abs(v.lat - b.lat) < b.half * .32 && half < b.half * 1.12 && half > b.half * .42) return;
    const H = half * 1.35, k = 1 / Math.cos(clamp(v.lat, -1.3, 1.3)), dl = Math.min(PI * .98, H * k), my = merc(v.lat), y0 = my - H * k, y1 = my + H * k;
    const S = this.maxTex >= 4096 && !this.small ? 2048 : 1536, c = this.pc, g = this.px; if (c.width !== S) c.width = c.height = S;
    const sat = this.style === 'sat', X = lon => (lon + dl) / (2 * dl) * S, Y = m => (y1 - m) / (y1 - y0) * S;
    g.globalCompositeOperation = 'source-over'; g.fillStyle = sat ? '#07142b' : MAPCOL.sea; g.fillRect(0, 0, S, S);
    g.beginPath(); const p = new Path2D(), lt = imerc(y1), lb = imerc(y0);
    for (const f of this.land) {
      if (f.y1 < lb || f.y0 > lt) continue;
      for (const off of [-TAU, 0, TAU]) { const lo = off - v.lon; if (f.x1 + lo < -dl || f.x0 + lo > dl) continue; const r = f.r; for (let i = 0; i < r.length; i += 2) { const x = X(r[i] + lo), y = Y(f.m[i / 2]); i ? p.lineTo(x, y) : p.moveTo(x, y); } p.closePath(); }
    }
    if (sat) {
      g.save(); g.clip(p, 'evenodd'); g.filter = 'none';
      const im = this.dayImg; if (im) { const W = im.width, Hh = im.height, N = 48; g.fillStyle = '#4b5136'; g.fillRect(0, 0, S, S);
        for (let i = 0; i < N; i++) { const ya = y1 - (y1 - y0) * i / N, yb = y1 - (y1 - y0) * (i + 1) / N, sa = (.5 - imerc(ya) / PI) * Hh, sb = (.5 - imerc(yb) / PI) * Hh; const lon0 = v.lon - dl; for (let q = -1; q <= 1; q++) { const sx = ((lon0 + q * TAU) / TAU + .5) * W, sw = 2 * dl / TAU * W; const ax = Math.max(0, sx), bx = Math.min(W, sx + sw); if (bx <= ax) continue; g.drawImage(im, ax, sa, bx - ax, Math.max(.01, sb - sa), (ax - sx) / sw * S, i * S / N, (bx - ax) / sw * S, S / N + 1); } }
        g.globalCompositeOperation = 'screen'; g.fillStyle = '#1b1d16'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'source-over'; }
      g.restore(); g.strokeStyle = 'rgba(190,214,228,.38)'; g.lineWidth = S / 1500; g.stroke(p);
    } else { g.fillStyle = MAPCOL.land; g.fill(p, 'evenodd'); g.strokeStyle = MAPCOL.line; g.lineWidth = S / 1300; g.stroke(p); }
    const pos = this.pg.attributes.position, uv = this.pg.attributes.uv; for (let i = 0; i < pos.count; i++) pos.setXYZ(i, (uv.getX(i) * 2 - 1) * dl, imerc(y0 + (y1 - y0) * uv.getY(i)), 0); pos.needsUpdate = true;
    if (this.pu.uP.value) this.pu.uP.value.dispose(); const t = this.pu.uP.value = new THREE.CanvasTexture(c); t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    this.pu.uMid.value = v.lon; this.pbox = { lon: v.lon, lat: v.lat, half, style: this.style }; this.pm.visible = true; this.pStart = performance.now();
    if (this.tiles && sat) this.loadTiles(X, Y, dl, y0, y1, S, v.lon, t);
  }
  // Imagini NASA GIBS, doar în varianta live (domeniu public, 500 m/pixel)
  loadTiles(X, Y, dl, y0, y1, S, lon0, tex) {
    const z = clamp(Math.ceil(Math.log2(S / 256 * TAU / (2 * dl))), 2, 8), n = 2 ** z, ty = m => (1 - m / PI) / 2 * n, tx = l => (l + PI) / TAU * n, g = this.px, key = this.tk = (this.tk || 0) + 1;
    const a = Math.floor(tx(lon0 - dl)), b = Math.floor(tx(lon0 + dl)), c = Math.max(0, Math.floor(ty(y1))), d = Math.min(n - 1, Math.floor(ty(y0))); if ((b - a + 1) * (d - c + 1) > 160) return;
    let q = 0; const up = () => { if (!q) q = setTimeout(() => { q = 0; if (key === this.tk) { tex.needsUpdate = true; this.dirty = true; } }, 120); };
    for (let y = c; y <= d; y++) for (let x = a; x <= b; x++) { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { if (key !== this.tk) return; const x0 = X((x / n) * TAU - PI - lon0), x1 = X(((x + 1) / n) * TAU - PI - lon0), t0 = Y(PI * (1 - 2 * y / n)), t1 = Y(PI * (1 - 2 * (y + 1) / n)); g.filter = 'brightness(1.12)'; g.drawImage(im, x0, t0, x1 - x0 + .6, t1 - t0 + .6); g.filter = 'none'; up(); };
      im.src = `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/${z}/${y}/${((x % n) + n) % n}.jpeg`; }
  }

  setWorld(topo) {
    const { scale: [kx, ky], translate: [tx, ty] } = topo.transform, arcs = topo.arcs.map(a => { let x = 0, y = 0; return a.map(p => { x += p[0]; y += p[1]; return [(x * kx + tx) * RAD, (y * ky + ty) * RAD]; }); });
    // linii: coaste și granițe, fiecare arc o singură dată; arcul folosit de două țări e graniță, celelalte sunt coastă
    const use = new Uint8Array(arcs.length), walk = x => Array.isArray(x) ? x.forEach(walk) : use[x < 0 ? ~x : x]++; for (const geo of topo.objects.countries.geometries) if (geo.arcs) walk(geo.arcs);
    const P = [], M = [], B = []; for (let n = 0; n < arcs.length; n++) for (let i = 1, a = arcs[n]; i < a.length; i++) { const p = a[i - 1], q = a[i]; if (Math.abs(p[0] - q[0]) > 3 || (Math.abs(Math.abs(p[0]) - PI) < 1e-4 && Math.abs(Math.abs(q[0]) - PI) < 1e-4)) continue; P.push(p[0], p[1], 0, q[0], q[1], 0); const m = (p[0] + q[0]) / 2; M.push(m, m); B.push(+(use[n] > 1), +(use[n] > 1)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aM', new THREE.Float32BufferAttribute(M, 1)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 1));
    const l = this.lines = new THREE.LineSegments(g, this.mat(`attribute float aM,aB; varying vec2 vLL; varying float vB; void main(){ vB=aB; float m=aM-uC.x; float d=position.x-uC.x-6.283185307179586*floor((m+3.141592653589793)/6.283185307179586); vLL=position.xy; gl_Position=projectionMatrix*viewMatrix*vec4(place(d,position.y,.0003),1.); }`,
      `uniform float uStyle,uLine; varying vec2 vLL; varying float vB; void main(){ float n=night(vLL.x,vLL.y); gl_FragColor=mix(vec4(.80,.90,.98,mix(.42,.34,n)*uLine),vec4(mix(vec3(.66,.84,.96),vec3(.50,.68,.82),n),mix(1.,.42,vB)*min(1.,uLine*1.25)),uStyle); }`, {}, { transparent: true, depthWrite: false })); l.frustumCulled = false; l.renderOrder = 2; this.scene.add(l);
    const land = []; for (const geo of topo.objects.countries.geometries) { if (!geo.arcs) continue; for (const poly of geo.type === 'Polygon' ? [geo.arcs] : geo.arcs) for (const ring of poly) { const r = [], m = []; let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const i of ring) { const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i]; for (let k = r.length ? 1 : 0; k < a.length; k++) { let [x, y] = a[k]; if (r.length) x += TAU * Math.round((r[r.length - 2] - x) / TAU); r.push(x, y); m.push(merc(y)); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } } if (Math.abs(r[r.length - 2] - r[0]) > 3) { r.push(r[r.length - 2], -PI / 2, r[0], -PI / 2); m.push(-3.2, -3.2); y0 = -PI / 2; } land.push({ r, m, x0, x1, y0, y1 }); } }
    this.land = land;
    const c = document.createElement('canvas'); c.width = this.small ? 2048 : 4096; c.height = c.width / 2; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff'; x.beginPath(); for (const f of land) for (const off of [-1, 0, 1]) { if (off && f.x0 >= -PI - .001 && f.x1 <= PI + .001) continue; for (let i = 0; i < f.r.length; i += 2) { const a = (f.r[i] / TAU + .5 + off) * c.width, b = (.5 - f.r[i + 1] / PI) * c.height; i ? x.lineTo(a, b) : x.moveTo(a, b); } x.closePath(); } x.fill('evenodd');
    const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; this.u.uMask.value = t; this.dirty = true;
  }
  setImage(which, img) { const t = new THREE.Texture(img); t.wrapS = THREE.RepeatWrapping; t.anisotropy = Math.min(8, this.r.capabilities.getMaxAnisotropy()); t.needsUpdate = true; if (which === 'day') { this.u.uDay.value = t; this.dayImg = img; if (this.pbox) this.pbox.half = 0; } else this.u.uNightTex.value = t; this.dirty = true; }

  // --- avioane ---
  planes() {
    const MAX = this.max = 14000, vs = `
attribute vec4 iA,iB; attribute vec4 iC; attribute float shade; uniform float uTime,uEx,uPx,uOut,uBig; varying vec4 vC; varying float vS;
void main(){ float dt=clamp(uTime-iA.w,0.,900.); float a=iB.y*dt,s=sin(iB.x),c=cos(iB.x); float la=iA.y+a*c-.5*a*a*s*s*tan(iA.y); float lo=iA.x+a*s/cos((la+iA.y)*.5);
 float d=lo-uC.x; d-=6.283185307179586*floor((d+3.141592653589793)/6.283185307179586); float h=max(0.,iA.z+iB.z*min(dt,60.))*uEx+.0004; vec3 p=place(d,la,h);
 float sd=sin(d),cd=cos(d),s0=sin(uC.y),c0=cos(uC.y),sl=sin(la),cl=cos(la);
 vec3 e=normalize(mix(vec3(cd,s0*sd,-c0*sd),vec3(1.,0.,0.),uT)),n=normalize(mix(vec3(-sl*sd,c0*cl+s0*sl*cd,s0*cl-c0*sl*cd),vec3(0.,1.,0.),uT)),u=normalize(mix(vec3(cl*sd,c0*sl-s0*cl*cd,s0*sl+c0*cl*cd),vec3(0.,0.,1.),uT));
 vec3 f=n*c+e*s,r=e*c-n*s; float z=-(viewMatrix*vec4(p,1.)).z; float k=uPx*z*iB.w*uBig; vec3 q=p+(r*position.x+f*position.y+u*(position.z+uOut))*k;
 vC=iC; vS=shade; gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }`;
    const fs = `varying vec4 vC; varying float vS; void main(){ if(vC.a<.02) discard; gl_FragColor=vec4(vC.rgb*vS,vC.a); }`, fo = `varying vec4 vC; uniform vec3 uEdge; void main(){ if(vC.a<.02) discard; gl_FragColor=vec4(uEdge,vC.a); }`;
    const mk = (geo, n) => { const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; g.setAttribute('position', geo.attributes.position); g.setAttribute('shade', geo.attributes.shade); for (const k of ['iA', 'iB', 'iC']) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0; return g; };
    const share = (geo, from) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', geo.attributes.position); g.setAttribute('shade', geo.attributes.shade); for (const k of ['iA', 'iB', 'iC']) g.setAttribute(k, from.attributes[k]); g.instanceCount = 0; return g; };
    this.uEdge = { value: new THREE.Color(0, 0, 0) }; this.uMark = { value: new THREE.Color(0, 0, 0) }; this.uMark.value.setRGB(1, .31, .64); const U = (o, b = 1, e = this.uEdge) => ({ uOut: { value: o }, uBig: { value: b }, uEdge: e });
    this.ig = mk(flatPlane(1), MAX); this.og = share(flatPlane(1.0, .17), this.ig);
    this.add(this.og, this.mat(vs, fo, U(-.16), { transparent: true, depthWrite: false, side: THREE.DoubleSide }), 3);
    this.add(this.ig, this.mat(vs, fs, U(0), { transparent: true, side: THREE.DoubleSide }), 4);
    // avionul selectat: model 3D detaliat
    this.sg = mk(jet(), 1); this.so = share(flatPlane(1.0, .16), this.sg); this.sBig = U(-.3, 1, this.uMark);
    this.add(this.so, this.mat(vs, fo, this.sBig, { transparent: true, depthWrite: false, side: THREE.DoubleSide }), 5);
    this.sBig2 = U(0); this.add(this.sg, this.mat(vs, fs, this.sBig2, { transparent: true, side: THREE.DoubleSide }), 6);
  }
  setPlanes(list, T0, color, sel) {
    const { iA, iB, iC } = this.ig.attributes, n = Math.min(list.length, this.max), dim = sel ? .5 : 1; let j = 0;
    const put = (a, i, A, B, C, col, sz) => { const q = i * 4; A.array.set([a.lon, a.lat, a.gnd ? 0 : a.alt / 6371008.8, a.t - T0], q); B.array.set([a.trk, a.gnd ? 0 : a.gs / 6371008.8, a.gnd ? 0 : a.vr / 6371008.8, sz], q); C.array.set([col[0], col[1], col[2], a === sel ? 1 : dim], q); };
    for (let i = 0; i < n; i++) { const a = list[i]; if (a === sel) continue; put(a, j++, iA, iB, iC, color(a), a.size); }
    this.ig.instanceCount = this.og.instanceCount = j; for (const b of [iA, iB, iC]) { b.clearUpdateRanges(); b.addUpdateRange(0, j * 4); b.needsUpdate = true; }
    const s = this.sg.attributes; if (sel) { put(sel, 0, s.iA, s.iB, s.iC, [1, 1, 1], 2.7 * Math.max(1, sel.size)); s.iA.needsUpdate = s.iB.needsUpdate = s.iC.needsUpdate = true; } this.sg.instanceCount = this.so.instanceCount = sel ? 1 : 0; this.dirty = true;
  }

  resize(w, h, dpr) { this.w = w; this.h = h; this.small = Math.min(w, h) < 600; this.r.setPixelRatio(dpr); this.r.setSize(w, h, false); this.uDpr.value = dpr; this.cam.aspect = w / h; if (this.pbox) this.pbox.half = 0; this.dirty = true; }
  get dist() { const v = this.view, a = Math.min(1, (this.w - v.padX) / this.h, (this.h - v.pad) / this.h * 1.1); return v.span / (2 * Math.tan(FOV * RAD / 2) * Math.max(.2, a)); }
  exag() { return clamp(1.6 + this.view.span * 5, 1.6, 9); }
  frame(simT, T0) {
    const v = this.view, u = this.u, d = this.dist, c = this.cam, st = Math.sin(v.tilt), ct = Math.cos(v.tilt), sb = Math.sin(v.brg), cb = Math.cos(v.brg);
    u.uC.value.set(v.lon, v.lat); u.uT.value = v.t; u.uTime.value = simT - T0; u.uEx.value = this.exag(); const sun = subsolar(simT); u.uSun.value.set(sun[0], sun[1]);
    const px = clamp(7.2 * (1.7 / Math.max(v.span, .02)) ** .42, 6.4, 27) * (this.small ? .86 : 1.05) * this.ui; this.planePx = px; u.uPx.value = px / 2 * 2 * Math.tan(FOV * RAD / 2) / this.h;
    this.sBig2.uBig.value = 1 + v.tilt * 1.1; this.sBig.uBig.value = v.tilt > .5 ? 0 : 1 + v.tilt * 1.1;
    c.position.set(-sb * st * d, -cb * st * d, ct * d + v.tz); c.up.set(sb * ct, cb * ct, st); c.near = Math.max(.0004, d * .02); c.far = d + 60; c.lookAt(0, 0, v.tz);
    c.setViewOffset(this.w, this.h, v.padX / 2 * (v.padSide || 1), v.pad / 2, this.w, this.h); c.updateMatrixWorld(); this.vp = (this.vp || new THREE.Matrix4()).multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    this.updatePatch(); if (this.pm.visible) { this.pu.uA.value = clamp((.75 - v.span) / .2, 0, 1); this.pu.uLit.value = clamp(v.span * 1.3, .12, .8); } this.r.render(this.scene, c); this.dirty = false;
  }
  // aceeași formulă ca în shader, pentru etichete, trasee și selecție
  local(lon, lat, h) {
    const v = this.view, d = wrap(lon - v.lon), t = v.t, c0 = Math.cos(v.lat), s0 = Math.sin(v.lat), cl = Math.cos(lat), sl = Math.sin(lat), cd = Math.cos(d), r = 1 + h, o = this.v3;
    const x = cl * Math.sin(d) * r, y = (c0 * sl - s0 * cl * cd) * r, z = (s0 * sl + c0 * cl * cd) * r - 1; if (t <= 0) return o.set(x, y, z);
    const X = d * c0, Y = (merc(lat) - merc(v.lat)) * c0; return o.set(x + (X - x) * t, y + (Y - y) * t, z + (h - z) * t);
  }
  project(lon, lat, h, out) {
    const p = this.local(lon, lat, h), c = this.cam.position; let vis = true;
    if (this.view.t < .5) { const dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z, L = Math.hypot(dx, dy, dz), ox = c.x, oy = c.y, oz = c.z + 1, b = (ox * dx + oy * dy + oz * dz) / L, q = ox * ox + oy * oy + oz * oz - .9994, D = b * b - q; if (D > 0) { const s = -b - Math.sqrt(D); if (s > 0 && s < L * .9995) vis = false; } }
    const e = this.vp.elements, w = e[3] * p.x + e[7] * p.y + e[11] * p.z + e[15]; if (w <= 0) vis = false;
    out.x = ((e[0] * p.x + e[4] * p.y + e[8] * p.z + e[12]) / w * .5 + .5) * this.w; out.y = (.5 - (e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13]) / w * .5) * this.h; out.vis = vis; return out;
  }
  // coordonatele aflate sub un punct de pe ecran, sau null dacă e cer
  unproject(x, y) {
    const n = new THREE.Vector3(x / this.w * 2 - 1, 1 - y / this.h * 2, .5).applyMatrix4(this.cam.projectionMatrixInverse).applyMatrix4(this.cam.matrixWorld), c = this.cam.position, d = n.sub(c).normalize(), v = this.view;
    if (v.t > .5) { if (d.z >= 0) return null; const s = -c.z / d.z, k = Math.cos(v.lat); return [v.lon + (c.x + d.x * s) / k, imerc(merc(v.lat) + (c.y + d.y * s) / k)]; }
    const ox = c.x, oy = c.y, oz = c.z + 1, b = ox * d.x + oy * d.y + oz * d.z, q = ox * ox + oy * oy + oz * oz - 1, D = b * b - q; if (D < 0) return null; const s = -b - Math.sqrt(D), X = ox + d.x * s, Y = oy + d.y * s, Z = oz + d.z * s, c0 = Math.cos(v.lat), s0 = Math.sin(v.lat), zz = c0 * Y + s0 * Z, xx = c0 * Z - s0 * Y; return [v.lon + Math.atan2(X, xx), Math.asin(clamp(zz, -1, 1))];
  }
}

function geo(tris, shades) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3)); g.setAttribute('shade', new THREE.Float32BufferAttribute(shades, 1)); return g; }
// Siluetă ușoară pentru miile de avioane; „grow” o îngroașă pentru contur
function flatPlane(k, grow = 0) {
  const G = grow, q = (pts, s) => ({ pts, s }), parts = [
    q([[-.1 - G * .8, -.86 - G], [.1 + G * .8, -.86 - G], [.1 + G * .8, .8], [-.1 - G * .8, .8]], 1), q([[-.1 - G * .8, .8], [.1 + G * .8, .8], [.02 + G * .4, 1 + G], [-.02 - G * .4, 1 + G]], 1),
    q([[0, .34 + G * 1.3], [1 + G, -.3 + G * .5], [1 + G, -.46 - G * .7], [0, -.1 - G]], .97), q([[0, .34 + G * 1.3], [-1 - G, -.3 + G * .5], [-1 - G, -.46 - G * .7], [0, -.1 - G]], .97),
    q([[0, -.56 + G * 1.2], [.4 + G, -.8 + G * .5], [.4 + G, -.9 - G], [0, -.8 - G]], .95), q([[0, -.56 + G * 1.2], [-.4 - G, -.8 + G * .5], [-.4 - G, -.9 - G], [0, -.8 - G]], .95)], t = [], s = [];
  for (const p of parts) for (const i of [0, 1, 2, 0, 2, 3]) { t.push(p.pts[i][0] * k, p.pts[i][1] * k, 0); s.push(p.s); } return geo(t, s);
}
// Model 3D de avion de linie: fuzelaj rotund, aripi cu winglet, ampenaj, două motoare
function jet() {
  const t = [], s = [], L = [.35, .25, .9], tri = (a, b, c, tone = 1) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1, d = (n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / l; t.push(...a, ...b, ...c); const sh = (.62 + .42 * d) * tone; s.push(sh, sh, sh); };
  const tube = (cx, cz, st, tone) => { const N = 12; for (let j = 0; j < st.length - 1; j++) { const [y0, r0, z0 = 0] = st[j], [y1, r1, z1 = 0] = st[j + 1]; for (let i = 0; i < N; i++) { const a = i / N * TAU, b = (i + 1) / N * TAU, P = (y, r, z, w) => [cx + Math.cos(w) * r, y, cz + z + Math.sin(w) * r]; const A = P(y0, r0, z0, a), B = P(y0, r0, z0, b), C = P(y1, r1, z1, a), D = P(y1, r1, z1, b); tri(A, C, B, tone); tri(B, C, D, tone); } } };
  tube(0, 0, [[-1, .015, .06], [-.8, .06, .035], [-.5, .105, 0], [.68, .105, 0], [.84, .085, -.008], [.95, .045, -.02], [1, .008, -.028]], 1);
  const slab = (p, th, tone) => { const up = p.map(q => [q[0], q[1], q[2] + th]), dn = p.map(q => [q[0], q[1], q[2] - th]); const ccw = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]) > 0; const f = (a, b, c) => ccw ? tri(a, b, c, tone) : tri(a, c, b, tone), g = (a, b, c) => ccw ? tri(a, c, b, tone * .8) : tri(a, b, c, tone * .8); f(up[0], up[1], up[2]); f(up[0], up[2], up[3]); g(dn[0], dn[1], dn[2]); g(dn[0], dn[2], dn[3]); };
  for (const k of [-1, 1]) {
    slab([[k * .06, .32, -.05], [k * .96, -.3, .05], [k * .96, -.42, .05], [k * .06, -.12, -.05]], .012, .94);
    slab([[k * .04, -.68, .05], [k * .37, -.86, .07], [k * .37, -.94, .07], [k * .04, -.86, .05]], .008, .92);
    const w = [[k * .96, -.3, .05], [k * .96, -.42, .05], [k * 1.02, -.5, .2], [k * 1.02, -.43, .2]]; tri(w[0], w[1], w[2], .8); tri(w[0], w[2], w[3], .8);
    tube(k * .33, -.1, [[-.06, .03], [.02, .055], [.22, .06], [.27, .045]], .72);
  }
  const fin = [[0, -.62, .08], [0, -.9, .42], [0, -1, .42], [0, -.93, .06]]; tri(fin[0], fin[1], fin[2], 1.05); tri(fin[0], fin[2], fin[3], 1.05); return geo(t, s);
}
