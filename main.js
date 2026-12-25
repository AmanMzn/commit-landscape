import * as THREE from 'three';

const $ = (id) => document.getElementById(id);
const DAY = 864e5;
const PALETTE = ['#3b82f6', '#fb923c', '#4ade80', '#a855f7', '#facc15', '#ef4444', '#22d3ee', '#f472b6', '#2dd4bf', '#a3e635'];
const FIX_RE = /fix|bug|regress|revert/i;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const fmtDate = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const fmtShort = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ------------------------------------------------------------------ scene */
const GX0 = -80, GX1 = 80, GZ0 = -65, GZ1 = 50, CELL = 1.6;
const NX = Math.round((GX1 - GX0) / CELL), NZ = Math.round((GZ1 - GZ0) / CELL);
const LAKE = { x: 24, z: 14, rx: 19, rz: 13 };
const WATER_Y = -0.35;

const stage = $('stage');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
} catch (e) { $('nogl').hidden = false; throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const FOG = new THREE.Color('#6a3a63');
scene.fog = new THREE.Fog(FOG, 150, 380);
const camera = new THREE.PerspectiveCamera(46, 1, 0.5, 900);

const SKY_GLSL = `
  vec3 skyColor(vec3 d, float time) {
    float h = clamp(d.y, -0.2, 1.0);
    vec3 horizon = vec3(1.0, 0.45, 0.22), mid = vec3(0.72, 0.22, 0.42), top = vec3(0.10, 0.07, 0.28);
    vec3 c = mix(horizon, mid, smoothstep(0.0, 0.22, h));
    c = mix(c, top, smoothstep(0.18, 0.75, h));
    vec3 sunDir = normalize(vec3(0.62, 0.07, -0.78));
    float s = max(dot(d, sunDir), 0.0);
    c += vec3(1.0, 0.55, 0.2) * pow(s, 6.0) * 0.55 + vec3(1.0, 0.8, 0.45) * pow(s, 90.0) * 0.9;
    c += vec3(1.0, 0.95, 0.75) * smoothstep(0.9994, 0.9998, s) * 2.0;
    // stretched dusk cloud streaks
    vec2 p = vec2(atan(d.x, -d.z) * 2.2 + time * 0.01, d.y * 9.0);
    float n = 0.0, a = 0.5; vec2 q = p * vec2(1.0, 2.2);
    for (int i = 0; i < 4; i++) { n += a * (sin(q.x * 1.7 + sin(q.y * 1.3)) * 0.5 + 0.5) * (sin(q.y * 2.1 + q.x * 0.6) * 0.5 + 0.5); q = q * 2.03 + 1.7; a *= 0.5; }
    float band = smoothstep(0.05, 0.25, h) * (1.0 - smoothstep(0.45, 0.8, h));
    vec3 cloud = mix(vec3(0.25, 0.1, 0.3), vec3(1.0, 0.5, 0.35), pow(s, 2.0) + 0.15);
    c = mix(c, cloud, smoothstep(0.35, 0.8, n) * band * 0.65);
    return c;
  }`;
const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uTime: { value: 0 } },
  vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `varying vec3 vD; uniform float uTime; ${SKY_GLSL}
    void main(){ gl_FragColor = vec4(skyColor(normalize(vD), uTime), 1.0); }`,
}));
sky.renderOrder = -10;
scene.add(sky);

scene.add(new THREE.HemisphereLight(0xd0b0ff, 0xb06a40, 1.5));
const sunLight = new THREE.DirectionalLight(0xffa860, 2.6);
sunLight.position.set(70, 22, 30);
scene.add(sunLight);
const rimLight = new THREE.DirectionalLight(0x8a6cff, 0.8);
rimLight.position.set(-60, 30, 10);
scene.add(rimLight);
const flashLight = new THREE.PointLight(0xaec8ff, 0, 60, 1.6);
scene.add(flashLight);

// distant low-poly mountains
{
  const r = rng(7), g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({});
  for (let i = 0; i < 46; i++) {
    const a = lerp(-1.25, 1.25, i / 45) + (r() - .5) * .08;
    const dist = 190 + r() * 70, hgt = 16 + r() * 26;
    const m = new THREE.Mesh(new THREE.ConeGeometry(22 + r() * 20, hgt, 5 + (r() * 2 | 0), 2), mat.clone());
    m.material.color.setHSL(0.74 + r() * .05, 0.3, 0.13 + r() * .08);
    m.position.set(Math.sin(a) * dist * 1.5, hgt / 2 - 6, -Math.cos(a) * dist + 20);
    m.rotation.y = r() * 6;
    g.add(m);
  }
  scene.add(g);
}

// water
const water = new THREE.Mesh(new THREE.PlaneGeometry(GX1 - GX0, GZ1 - GZ0).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
  transparent: true, fog: false, uniforms: { uTime: { value: 0 } },
  vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `varying vec3 vW; uniform float uTime; ${SKY_GLSL}
    void main(){
      vec3 v = normalize(vW - cameraPosition);
      vec2 w = vW.xz * vec2(1.4, 3.2);
      vec3 n = normalize(vec3(sin(w.x + uTime * .8) * .05 + sin(w.y * 1.7 - uTime) * .04, 1.0, sin(w.y * 1.3 + uTime * .7) * .06));
      vec3 r = reflect(v, n);
      r.y = abs(r.y);
      vec3 refl = skyColor(normalize(r), uTime);
      float f = pow(1.0 - clamp(dot(-v, n), 0.0, 1.0), 2.0);
      vec3 deep = vec3(0.07, 0.07, 0.25);
      vec3 c = mix(deep, refl, 0.35 + 0.6 * f);
      float d = length(vW - cameraPosition);
      c = mix(c, vec3(0.42, 0.23, 0.39), smoothstep(80.0, 260.0, d));
      gl_FragColor = vec4(c, 0.93);
    }`,
}));
water.position.set((GX0 + GX1) / 2, WATER_Y, (GZ0 + GZ1) / 2);
scene.add(water);

/* ---------------------------------------------------------------- terrain */
const VN = (NX + 1) * (NZ + 1);
const gx = new Float32Array(VN), gz = new Float32Array(VN), baseH = new Float32Array(VN), H = new Float32Array(VN);
const gCol = new Float32Array(VN * 3), baseCol = new Float32Array(VN * 3);
{
  const r = rng(99);
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    const k = j * (NX + 1) + i;
    const edge = i > 0 && i < NX && j > 0 && j < NZ;
    const x = GX0 + i * CELL + (edge ? (r() - .5) * CELL * .4 : 0), z = GZ0 + j * CELL + (edge ? (r() - .5) * CELL * .4 : 0);
    gx[k] = x; gz[k] = z;
    let h = 1.1 + Math.sin(x * .09) * Math.cos(z * .11) * .9 + Math.sin(x * .23 + z * .17) * .35 + Math.sin(z * .31 - x * .13) * .25;
    h += smooth(clamp((Math.abs(x) - 58) / 22, 0, 1)) * 7 + smooth(clamp((-z - 42) / 23, 0, 1)) * 8;
    const lx = (x - LAKE.x) / LAKE.rx, lz = (z - LAKE.z) / LAKE.rz, ld = Math.sqrt(lx * lx + lz * lz);
    h -= smooth(clamp(1.35 - ld, 0, 1)) * 4.2;
    baseH[k] = h;
  }
}
const IDX = [];
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
  const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1;
  if ((i + j) & 1) IDX.push(a, c, b, b, c, d); else IDX.push(a, c, d, a, d, b);
}
const terrGeo = new THREE.BufferGeometry();
const tPos = new Float32Array(IDX.length * 3), tCol = new Float32Array(IDX.length * 3);
terrGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
terrGeo.setAttribute('color', new THREE.BufferAttribute(tCol, 3));
const terrain = new THREE.Mesh(terrGeo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
terrain.frustumCulled = false;
scene.add(terrain);
const faceJitter = new Float32Array(IDX.length / 3).map(() => Math.random());

// trees
const treeCap = 4200;
const coneGeo = new THREE.ConeGeometry(1, 1, 6, 1).translate(0, .5, 0);
const trunkGeo = new THREE.CylinderGeometry(.12, .16, 1, 5).translate(0, .5, 0);
const mkInst = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, treeCap); m.count = 0; m.frustumCulled = false; scene.add(m); return m; };
const foliage1 = mkInst(coneGeo, new THREE.MeshLambertMaterial({ flatShading: true }));
const foliage2 = mkInst(coneGeo, new THREE.MeshLambertMaterial({ flatShading: true }));
const trunks = mkInst(trunkGeo, new THREE.MeshLambertMaterial({ color: 0x3a2428 }));

// fireflies
const ff = (() => {
  const n = 160, p = new Float32Array(n * 3), r = rng(5);
  for (let i = 0; i < n; i++) { p[i * 3] = (r() - .5) * 90; p[i * 3 + 1] = 1 + r() * 7; p[i * 3 + 2] = -30 + r() * 60; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d');
  const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(.3, 'rgba(255,220,120,.8)'); gr.addColorStop(1, 'rgba(255,200,80,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.1, map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .8 }));
  pts.frustumCulled = false; scene.add(pts); return pts;
})();

/* ----------------------------------------------------------------- storms */
const glowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(170,200,255,.7)'); gr.addColorStop(1, 'rgba(120,150,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
})();
const cloudMat = new THREE.MeshLambertMaterial({ color: 0x4a4560, emissive: 0x1a1030, flatShading: true });
function makeStorm(seed) {
  const r = rng(seed), g = new THREE.Group();
  const puffs = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), cloudMat);
    const a = r() * 6.28, d = r() * 3.2;
    m.position.set(Math.cos(a) * d, (r() - .3) * 1.4, Math.sin(a) * d * .8);
    m.scale.setScalar(1.3 + r() * 1.5); m.scale.y *= .75;
    puffs.add(m);
  }
  g.add(puffs);
  const rainN = 90, rp = new Float32Array(rainN * 6), rs = [];
  for (let i = 0; i < rainN; i++) rs.push([(r() - .5) * 6, r(), (r() - .5) * 5]);
  const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0x9bb4ff, transparent: true, opacity: .5, fog: false }));
  rain.frustumCulled = false; g.add(rain);
  const boltN = 16, bp = new Float32Array(boltN * 6 * 3);
  const boltGeo = new THREE.BufferGeometry(); boltGeo.setAttribute('position', new THREE.BufferAttribute(bp, 3));
  const bolt = new THREE.LineSegments(boltGeo, new THREE.LineBasicMaterial({ color: 0xe8f0ff, fog: false, transparent: true, blending: THREE.AdditiveBlending }));
  bolt.frustumCulled = false; bolt.visible = false; scene.add(bolt);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  glow.visible = false; glow.scale.setScalar(5); scene.add(glow);
  scene.add(g);
  return { g, puffs, rain, rs, rp, bolt, boltN, bp, glow, vis: 0, flash: 0, next: 0.5 + r() * 1.5, r, target: new THREE.Vector3() };
}

/* ------------------------------------------------------------------ state */
const S = { model: null, T: 0, t0: 0, t1: 1, playing: false, dirty: true, label: [], yaw: 0, pitch: 0.3, dist: 78, dragging: false, lastInput: -99 };
const trees = { list: [], };
let storms = new Map();

function buildModel(data) {
  const commits = data.commits.map((c) => ({ ...c, t: Date.parse(c.date) })).filter((c) => !isNaN(c.t)).sort((a, b) => a.t - b.t);
  if (!commits.length) throw new Error('No commits found');
  const t0 = commits[0].t, t1 = Math.max(commits[commits.length - 1].t, t0 + DAY);
  const span = t1 - t0;

  const authors = new Map();
  for (const c of commits) {
    let a = authors.get(c.author); if (!a) authors.set(c.author, a = { name: c.author, churn: 0, commits: 0 });
    a.commits++;
    for (const f of c.files) a.churn += f.add + f.del;
  }
  const alist = [...authors.values()].sort((a, b) => b.churn - a.churn || b.commits - a.commits);
  alist.forEach((a, i) => { a.color = new THREE.Color(PALETTE[i % PALETTE.length]); a.hex = PALETTE[i % PALETTE.length]; });

  const files = new Map();
  for (const c of commits) {
    const fix = FIX_RE.test(c.message || '');
    c.fix = fix;
    for (const f of c.files) {
      let o = files.get(f.path); if (!o) files.set(f.path, o = { path: f.path, total: 0, ev: [] });
      o.total += f.add + f.del;
      o.ev.push({ t: c.t, add: f.add, del: f.del, author: authors.get(c.author), fix });
    }
  }
  let flist = [...files.values()].sort((a, b) => b.total - a.total).slice(0, 60);
  const groupOf = (p) => { const s = p.split('/'); if (s.length === 1) return '(root)'; return s.slice(0, s.length > 2 ? 2 : 1).join('/'); };
  const gt = new Map();
  for (const f of flist) gt.set(groupOf(f.path), (gt.get(groupOf(f.path)) || 0) + f.total);
  const topGroups = new Set([...gt.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map((e) => e[0]));
  for (const f of flist) { const g = groupOf(f.path); f.group = topGroups.has(g) ? g : 'misc'; }
  const groups = [...new Set(flist.map((f) => f.group))].map((name) => ({ name, files: flist.filter((f) => f.group === name) }));
  groups.forEach((g) => { g.total = g.files.reduce((s, f) => s + f.total, 0); });
  groups.sort((a, b) => b.total - a.total);

  // group centers via seeded dart throwing, away from the lake
  const r = rng(hashStr(data.repo || 'x'));
  const placed = [];
  groups.forEach((g, gi) => {
    let md = 17, best = null;
    for (let tries = 0; tries < 400 && !best; tries++) {
      if (tries && tries % 80 === 0) md *= .8;
      const x = lerp(-40, 36, r()), z = lerp(-34, 18, r());
      const lx = (x - LAKE.x) / (LAKE.rx + 6), lz = (z - LAKE.z) / (LAKE.rz + 5);
      if (lx * lx + lz * lz < 1) continue;
      if (placed.every((p) => Math.hypot(p.x - x, p.z - z) > md)) best = { x, z };
    }
    g.c = best || { x: lerp(-38, 32, r()), z: lerp(-36, 0, r()) };
    placed.push(g.c);
    g.files.forEach((f, i) => {
      const a = i * 2.39996 + gi, rad = i === 0 ? 0 : 3.4 + Math.sqrt(i) * 2.6;
      f.x = g.c.x + Math.cos(a) * rad; f.z = g.c.z + Math.sin(a) * rad * .85;
      f.group = g;
    });
  });
  const maxTotal = Math.max(...flist.map((f) => f.total), 1);
  for (const f of flist) {
    f.norm = Math.sqrt(f.total / maxTotal);
    f.sigma = 3.4 + 3.2 * f.norm;
    f.amp = 0; f.target = 0; f.w = []; f.first = f.ev[0].t;
    // static footprint on the terrain grid
    const R = f.sigma * 3, i0 = Math.max(0, Math.floor((f.x - R - GX0) / CELL)), i1 = Math.min(NX, Math.ceil((f.x + R - GX0) / CELL));
    const j0 = Math.max(0, Math.floor((f.z - R - GZ0) / CELL)), j1 = Math.min(NZ, Math.ceil((f.z + R - GZ0) / CELL));
    f.vi = []; f.vw = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * (NX + 1) + i, d = Math.hypot(gx[k] - f.x, gz[k] - f.z) / f.sigma;
      if (d < 3) { f.vi.push(k); f.vw.push(Math.exp(-Math.pow(d, 1.5) * 0.95)); }
    }
    f.color = new THREE.Color('#58a050'); f.quiet = 0; f.stab = 0; f.fixI = 0;
  }

  // trees: one cluster per file event + ancient trees per file
  const tl = [];
  const tr = rng(1234);
  for (const f of flist) {
    for (const e of f.ev) {
      const n = clamp(Math.round(Math.sqrt(e.add + e.del) / 5), 1, 4);
      for (let i = 0; i < n; i++) tl.push(mkTree(f, tr, e.t, e.author, false));
    }
    for (let i = 0; i < 7; i++) tl.push(mkTree(f, tr, f.first, null, true));
  }
  let tList = tl;
  if (tList.length > treeCap) { const keep = treeCap / tList.length; tList = tList.filter((_, i) => (i * keep) % 1 < keep); }
  function mkTree(f, rr, t, author, old) {
    const a = rr() * 6.283, d = f.sigma * (0.25 + Math.sqrt(rr()) * (old ? 2.2 : 1.9));
    return { f, x: f.x + Math.cos(a) * d, z: f.z + Math.sin(a) * d, t, author, old, s: 0.8 + rr() * 0.7, j: rr(), grow: 0 };
  }

  const fixes = commits.filter((c) => c.fix);
  return { data, commits, t0, t1, span, authors: alist, files: flist, groups, trees: tList, fixes, name: data.repo || 'repository' };
}

function setModel(m) {
  S.model = m; S.t0 = m.t0; S.t1 = m.t1; S.T = m.t1;
  for (const s of storms.values()) { scene.remove(s.g, s.bolt, s.glow); }
  storms = new Map();
  for (const f of m.files) { f.amp = 0; }
  m.groups.forEach((g, i) => storms.set(g, makeStorm(i * 77 + 3)));
  $('repoName').textContent = m.name;
  $('scrub').value = 1000;
  buildTimelineUI(m);
  S.dirty = true; S.playing = false; syncPlay();
  const flashed = [];
  tickModel(0, true);
  void flashed;
}

function buildTimelineUI(m) {
  const mk = $('markers'); mk.replaceChildren();
  for (const c of m.fixes) { const s = document.createElement('span'); s.style.left = ((c.t - m.t0) / m.span * 100) + '%'; mk.appendChild(s); }
  const tk = $('ticks'); tk.replaceChildren();
  const n = innerWidth < 700 ? 2 : 6;
  for (let i = 0; i <= n; i++) {
    const s = document.createElement('span'); s.style.left = (i / n * 100) + '%';
    s.textContent = fmtShort(m.t0 + m.span * i / n) + (innerWidth >= 700 && (i === 0 || i === n) ? ' ' + new Date(m.t0 + m.span * i / n).getUTCFullYear() : '');
    if (i === 0) s.style.transform = 'none'; if (i === n) s.style.transform = 'translateX(-100%)';
    tk.appendChild(s);
  }
}

/* ------------------------------------------------------- per-frame model */
const tmpC = new THREE.Color(), tmpC2 = new THREE.Color();
const dummy = new THREE.Object3D();
const DEEP = new THREE.Color('#1f6b4a');

function sampleH(x, z) {
  const fx = (x - GX0) / CELL, fz = (z - GZ0) / CELL;
  const i = clamp(Math.floor(fx), 0, NX - 1), j = clamp(Math.floor(fz), 0, NZ - 1), u = clamp(fx - i, 0, 1), v = clamp(fz - j, 0, 1);
  const k = j * (NX + 1) + i;
  return lerp(lerp(H[k], H[k + 1], u), lerp(H[k + NX + 1], H[k + NX + 2], u), v);
}

function tickModel(dt, force) {
  const m = S.model; if (!m) return;
  const T = S.T;
  let moving = force || S.dirty;
  const win = Math.max(2.5 * DAY, m.span * 0.03);

  for (const f of m.files) {
    let churn = 0, adds = 0, dels = 0, last = -1, fixI = 0, fixAdd = 0, fixDel = 0, fixN = 0;
    const auth = new Map();
    for (const e of f.ev) {
      if (e.t > T) break;
      const c = e.add + e.del; churn += c; adds += e.add; dels += e.del; last = e.t;
      auth.set(e.author, (auth.get(e.author) || 0) + c);
      if (e.fix) { const age = T - e.t; if (age < win * 1.6) { fixI += Math.exp(-age / win); fixAdd += e.add; fixDel += e.del; fixN++; } }
    }
    f.cur = { churn, adds, dels };
    f.target = churn > 0 ? 0.6 + 8.5 * Math.pow(churn / (m.files[0].total || 1), 0.55) : 0;
    let best = null, bv = -1; for (const [a, v] of auth) if (v > bv) { bv = v; best = a; }
    f.dom = best;
    f.fixI = fixI; f.fixAdd = fixAdd; f.fixDel = fixDel; f.fixN = fixN;
    const quiet = last < 0 ? 0 : T - last, age = last < 0 ? 0 : T - f.first;
    f.stab = clamp(quiet / (0.3 * m.span), 0, 1) * clamp(age / (0.3 * m.span), 0, 1);
    const k = 1 - Math.exp(-dt * 5);
    const na = force ? f.target : lerp(f.amp, f.target, k);
    if (Math.abs(na - f.amp) > 0.002) moving = true;
    f.amp = Math.abs(na - f.target) < 0.01 ? f.target : na;
  }
  if (!moving) return;
  S.dirty = false;

  // heights + colors
  H.set(baseH);
  const cr = new Float32Array(VN), cg = new Float32Array(VN), cb = new Float32Array(VN), cw = new Float32Array(VN);
  for (const f of m.files) {
    if (f.amp < 0.01) continue;
    if (f.dom) f.color.copy(f.dom.color);
    for (let q = 0; q < f.vi.length; q++) {
      const k = f.vi[q], w = f.vw[q] * f.amp;
      H[k] += w; cr[k] += f.color.r * w; cg[k] += f.color.g * w; cb[k] += f.color.b * w; cw[k] += w;
    }
  }
  for (let k = 0; k < VN; k++) {
    const h = H[k], w = cw[k];
    // base: sand/shore -> dusky grass -> dark forest floor with height
    tmpC.setRGB(0.2, 0.55, 0.16);
    if (h < 0.5) tmpC.lerp(tmpC2.setRGB(0.55, 0.38, 0.36), clamp((0.5 - h) / 1.2, 0, 1));
    if (h > 6) tmpC.lerp(tmpC2.setRGB(0.55, 0.48, 0.5), clamp((h - 6) / 14, 0, .35));
    if (w > 0) {
      const mix = clamp(w * 0.9, 0, .92);
      tmpC2.setRGB(cr[k] / w, cg[k] / w, cb[k] / w);
      const hh = clamp((h - 1) / 12, 0, 1);
      tmpC2.multiplyScalar(0.62 + hh * 0.5);
      tmpC.lerp(tmpC2, mix);
    }
    gCol[k * 3] = tmpC.r; gCol[k * 3 + 1] = tmpC.g; gCol[k * 3 + 2] = tmpC.b;
  }
  for (let n = 0; n < IDX.length; n += 3) {
    const a = IDX[n], b = IDX[n + 1], c = IDX[n + 2];
    const jit = 0.86 + faceJitter[n / 3] * 0.28;
    for (let v = 0; v < 3; v++) {
      const k = IDX[n + v], o = (n + v) * 3;
      tPos[o] = gx[k]; tPos[o + 1] = H[k]; tPos[o + 2] = gz[k];
      tCol[o] = (gCol[a * 3] + gCol[b * 3] + gCol[c * 3]) / 3 * jit;
      tCol[o + 1] = (gCol[a * 3 + 1] + gCol[b * 3 + 1] + gCol[c * 3 + 1]) / 3 * jit;
      tCol[o + 2] = (gCol[a * 3 + 2] + gCol[b * 3 + 2] + gCol[c * 3 + 2]) / 3 * jit;
    }
  }
  terrGeo.attributes.position.needsUpdate = true; terrGeo.attributes.color.needsUpdate = true;
  terrGeo.computeVertexNormals();

  // trees
  let n = 0;
  for (const t of m.trees) {
    if (t.t > T) continue;
    const f = t.f;
    let sc;
    if (t.old) { sc = clamp((f.stab - 0.12) / 0.4, 0, 1) * 1.25; if (sc <= 0) continue; }
    else sc = smooth(clamp((T - t.t) / (1.2 * DAY + m.span * 0.01), 0, 1)) * (1 + 0.55 * f.stab);
    if (f.amp < 0.05) continue;
    const y = sampleH(t.x, t.z); if (y < 0.05) continue;
    const s = t.s * sc * 0.62;
    dummy.rotation.set(0, t.j * 6.28, 0);
    dummy.position.set(t.x, y - 0.1, t.z); dummy.scale.set(0.5 * s, 0.9 * s, 0.5 * s); dummy.updateMatrix(); trunks.setMatrixAt(n, dummy.matrix);
    dummy.position.set(t.x, y + 0.5 * s, t.z); dummy.scale.set(1.1 * s, 2.0 * s, 1.1 * s); dummy.updateMatrix(); foliage1.setMatrixAt(n, dummy.matrix);
    dummy.position.set(t.x, y + 1.5 * s, t.z); dummy.scale.set(0.8 * s, 1.6 * s, 0.8 * s); dummy.updateMatrix(); foliage2.setMatrixAt(n, dummy.matrix);
    if (t.old) tmpC.copy(DEEP).offsetHSL(0, 0, (t.j - .5) * .06);
    else { tmpC.copy(t.author.color).offsetHSL((t.j - .5) * .04, 0, (t.j - .5) * .12); if (f.stab > 0) tmpC.lerp(DEEP, f.stab * .35); }
    foliage1.setColorAt(n, tmpC); tmpC.multiplyScalar(1.12); foliage2.setColorAt(n, tmpC);
    n++;
  }
  foliage1.count = foliage2.count = trunks.count = n;
  for (const im of [foliage1, foliage2, trunks]) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }

  updateStats();
}

function updateStats() {
  const m = S.model, T = S.T;
  let commits = 0, files = new Set(), au = new Set(), adds = new Map();
  for (const c of m.commits) {
    if (c.t > T) break;
    commits++; au.add(c.author);
    for (const f of c.files) files.add(f.path);
    let v = 0; for (const f of c.files) v += f.add + f.del;
    adds.set(c.author, (adds.get(c.author) || 0) + v);
  }
  $('stFiles').textContent = files.size.toLocaleString();
  $('stCommits').textContent = commits.toLocaleString();
  $('stAuthors').textContent = au.size;
  $('stDays').textContent = Math.max(1, Math.ceil((T - m.t0) / DAY));
  $('dateRead').textContent = fmtDate(T);
  let tot = 0; for (const v of adds.values()) tot += v;
  const ul = $('legendList'); ul.replaceChildren();
  const shown = m.authors.slice(0, 8);
  for (const a of shown) {
    const li = document.createElement('li'), i = document.createElement('i'), nm = document.createElement('span'), pc = document.createElement('em');
    i.style.background = a.hex; i.style.color = a.hex; nm.textContent = a.name;
    pc.textContent = tot ? ((adds.get(a.name) || 0) / tot * 100).toFixed(1) + '%' : '0%';
    li.append(i, nm, pc); ul.appendChild(li);
  }
  if (m.authors.length > shown.length) { const li = document.createElement('li'); li.textContent = `+${m.authors.length - shown.length} more`; li.style.color = 'var(--dim)'; ul.appendChild(li); }
}

/* -------------------------------------------------------- storms + labels */
const _v = new THREE.Vector3();
function updateStorms(dt, time) {
  const m = S.model; if (!m) return;
  let strike = null;
  for (const g of m.groups) {
    const st = storms.get(g);
    let I = 0, top = null, tI = 0, n = 0, add = 0, del = 0;
    for (const f of g.files) { I += f.fixI; n += f.fixN; add += f.fixAdd; del += f.fixDel; if (f.fixI > tI) { tI = f.fixI; top = f; } }
    st.info = { n, add, del, I };
    const want = I > 0.3 ? clamp(0.55 + I * 0.25, 0.55, 1.6) : 0;
    st.vis = lerp(st.vis, want, 1 - Math.exp(-dt * 3));
    const on = st.vis > 0.03;
    st.g.visible = on; st.rain.visible = on;
    if (!on || !top) { st.bolt.visible = false; st.glow.visible = false; continue; }
    const ph = sampleH(top.x, top.z);
    st.g.position.set(top.x + Math.sin(time * .3 + g.c.x) * .8, ph + 8.5 + st.vis * 1.2, top.z);
    st.g.scale.setScalar(st.vis * 1.15);
    st.puffs.rotation.y = time * 0.12;
    st.target.set(top.x, ph + 0.4, top.z);
    // rain
    const p = st.rp;
    for (let i = 0; i < st.rs.length; i++) {
      const q = st.rs[i], y = ((q[1] + time * 1.1 + i * .013) % 1);
      const px = q[0] * 0.9, pz = q[2] * 0.9, py = -y * 8;
      p.set([px, py, pz, px - .12, py - 0.9, pz], i * 6);
    }
    st.rain.geometry.attributes.position.needsUpdate = true;
    // lightning
    st.next -= dt;
    if (st.next <= 0) {
      st.flash = 0.28; st.next = (0.5 + st.r() * 1.8) / clamp(st.vis, .5, 1.5);
      const a = new THREE.Vector3(st.g.position.x, st.g.position.y - 1.2, st.g.position.z), b = st.target;
      const pts = [a.clone()];
      for (let i = 1; i < st.boltN; i++) {
        const t = i / st.boltN, j = (1 - t) * 1.6 + .2;
        pts.push(new THREE.Vector3(lerp(a.x, b.x, t) + (st.r() - .5) * j, lerp(a.y, b.y, t) + (st.r() - .5) * .3, lerp(a.z, b.z, t) + (st.r() - .5) * j));
      }
      pts.push(b.clone());
      for (let i = 0; i < st.boltN; i++) st.bp.set([pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z], i * 6);
      st.bolt.geometry.attributes.position.needsUpdate = true;
      st.glow.position.copy(b).y += .6;
    }
    st.flash = Math.max(0, st.flash - dt);
    const fl = st.flash > 0 ? (Math.sin(st.flash * 70) > -.35 ? 1 : .25) : 0;
    st.bolt.visible = fl > 0; st.glow.visible = fl > 0; st.bolt.material.opacity = fl;
    st.glow.material.opacity = fl;
    if (fl > 0 && (!strike || st.vis > strike.vis)) strike = { st, fl, vis: st.vis };
  }
  if (strike) { flashLight.position.copy(strike.st.target).y += 4; flashLight.intensity = strike.fl * 220; }
  else flashLight.intensity = 0;
}

const labelEls = [];
function updateLabels() {
  const m = S.model; if (!m) return;
  const holder = $('labels');
  const W = innerWidth, Hh = innerHeight;
  const cands = [];
  const perGroup = new Map();
  for (const f of m.files) { if (f.amp < 1.5) continue; const o = perGroup.get(f.group); if (!o || f.amp > o.amp) perGroup.set(f.group, f); }
  const top = [...perGroup.values()].sort((a, b) => b.amp - a.amp).slice(0, 5);
  top.forEach((f, i) => cands.push({ kind: 'hill', f, x: f.x, y: sampleH(f.x, f.z) + .3, z: f.z, title: f.path, sub: `+${f.cur.adds.toLocaleString()} −${f.cur.dels.toLocaleString()}` + (i === 0 ? ' (high churn)' : '') }));
  let bestS = null; for (const [g, st] of storms) if (st.vis > .4 && (!bestS || st.vis > bestS.st.vis)) bestS = { g, st };
  if (bestS && bestS.st.info.n) cands.unshift({ kind: 'storm', x: bestS.st.g.position.x, y: bestS.st.g.position.y + 1, z: bestS.st.g.position.z, title: 'Bug fix burst', sub: `+${bestS.st.info.add.toLocaleString()} −${bestS.st.info.del.toLocaleString()} (${bestS.st.info.n} commit${bestS.st.info.n > 1 ? 's' : ''})` });
  const placed = [];
  let used = 0;
  S.label = [];
  for (const c of cands) {
    _v.set(c.x, c.y, c.z).project(camera);
    if (_v.z > 1 || Math.abs(_v.x) > 1.05 || _v.y < -.9 || _v.y > 1) continue;
    const sx = (_v.x * .5 + .5) * W, sy = (-_v.y * .5 + .5) * Hh;
    if (sy < 150 && sx < 420 && W > 820) continue;
    if (sy < 190 && sx > W - 380 && W > 820) continue;
    if (placed.some((p) => Math.abs(p - sx) < 150)) continue;
    placed.push(sx);
    const lift = c.kind === 'storm' ? 40 : 56 + (used % 2) * 26;
    let el = labelEls[used];
    if (!el) { el = document.createElement('div'); el.className = 'lbl'; el.append(document.createElement('b'), document.createElement('i')); holder.appendChild(el); labelEls[used] = el; }
    el.className = 'lbl' + (c.kind === 'storm' ? ' storm' : '');
    el.firstChild.textContent = c.title; el.lastChild.textContent = c.sub;
    el.style.display = ''; el.style.transform = `translate(${sx}px, ${sy - lift - 34}px)`;
    el.style.paddingBottom = lift - 18 + 'px';
    S.label.push({ sx, sy, lift, title: c.title, sub: c.sub, kind: c.kind });
    used++;
  }
  for (let i = used; i < labelEls.length; i++) labelEls[i].style.display = 'none';
}

/* ----------------------------------------------------------------- camera */
const target = new THREE.Vector3(-2, 2, -10);
function updateCamera(time) {
  const idle = time - S.lastInput > 4;
  const yaw = S.yaw + (idle ? Math.sin(time * .09) * .12 : 0);
  const d = S.dist * (innerWidth < innerHeight ? 1.45 : 1);
  camera.position.set(target.x + Math.sin(yaw) * Math.cos(S.pitch) * d, target.y + Math.sin(S.pitch) * d, target.z + Math.cos(yaw) * Math.cos(S.pitch) * d);
  camera.lookAt(target);
}
const el = renderer.domElement;
let pts = new Map(), pinch = 0;
el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); S.lastInput = performance.now() / 1000; });
el.addEventListener('pointerup', (e) => { pts.delete(e.pointerId); pinch = 0; });
el.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); pinch = 0; });
el.addEventListener('pointermove', (e) => {
  const p = pts.get(e.pointerId); if (!p) return;
  S.lastInput = performance.now() / 1000;
  if (pts.size === 2) {
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    const [a, b] = [...pts.values()], dd = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (pinch) S.dist = clamp(S.dist * pinch / dd, 28, 110); pinch = dd; return;
  }
  S.yaw = clamp(S.yaw - (e.clientX - p[0]) * .005, -1.1, 1.1);
  S.pitch = clamp(S.pitch + (e.clientY - p[1]) * .004, .1, 1.0);
  p[0] = e.clientX; p[1] = e.clientY;
});
el.addEventListener('wheel', (e) => { e.preventDefault(); S.dist = clamp(S.dist * Math.exp(e.deltaY * .001), 28, 110); S.lastInput = performance.now() / 1000; }, { passive: false });

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  if (S.model) buildTimelineUI(S.model);
}
addEventListener('resize', resize);

/* --------------------------------------------------------- timeline + UI */
const scrub = $('scrub');
function syncPlay() { $('playBtn').textContent = S.playing ? '❚❚' : '▶'; }
function setFrac(f) { S.T = S.t0 + (S.t1 - S.t0) * clamp(f, 0, 1); S.dirty = true; scrub.value = Math.round(f * 1000); }
scrub.addEventListener('input', () => { S.playing = false; syncPlay(); setFrac(scrub.value / 1000); });
$('playBtn').addEventListener('click', () => {
  if (!S.playing && scrub.value >= 1000) setFrac(0);
  S.playing = !S.playing; syncPlay();
});
addEventListener('keydown', (e) => { if (e.code === 'Space' && e.target === document.body) { e.preventDefault(); $('playBtn').click(); } });

let toastT;
function toast(msg, err) {
  const t = $('toast'); t.textContent = msg; t.className = 'show' + (err ? ' err' : '');
  clearTimeout(toastT); toastT = setTimeout(() => { t.className = ''; }, err ? 6000 : 2800);
}

/* ----------------------------------------------------------------- data */
async function loadDemo() {
  const r = await fetch('demo.json'); if (!r.ok) throw new Error('demo.json: HTTP ' + r.status);
  return r.json();
}

async function loadGitHub(slug, token) {
  const base = 'https://api.github.com/repos/' + slug;
  const headers = { Accept: 'application/vnd.github+json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const get = async (u) => {
    const r = await fetch(u, { headers });
    if (!r.ok) {
      if (r.status === 404) throw new Error('Repository not found (or private — add a token)');
      if (r.status === 403 || r.status === 429) throw new Error('GitHub rate limit hit — add a token or use the demo');
      if (r.status === 401) throw new Error('Token rejected by GitHub');
      throw new Error('GitHub API error ' + r.status);
    }
    return r.json();
  };
  const list = await get(base + '/commits?per_page=' + (token ? 60 : 40));
  const maxDetail = token ? 60 : 30;
  const pick = list.slice(0, maxDetail);
  const out = new Array(pick.length);
  let next = 0, done = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (next < pick.length) {
      const i = next++;
      const d = await get(base + '/commits/' + pick[i].sha);
      out[i] = {
        sha: d.sha.slice(0, 7), date: d.commit.author.date,
        author: (d.author && d.author.login) || d.commit.author.name || 'unknown',
        message: (d.commit.message || '').split('\n')[0],
        files: (d.files || []).map((f) => ({ path: f.filename, add: f.additions || 0, del: f.deletions || 0 })),
      };
      toast(`Loading commits… ${++done}/${pick.length}`);
    }
  }));
  return { repo: slug, commits: out.filter((c) => c.files.length) };
}

async function show(loader, label) {
  $('loadBtn').disabled = $('demoBtn').disabled = true;
  try {
    const data = await loader();
    setModel(buildModel(data));
    toast(label);
  } catch (e) { console.error(e); toast(e.message || String(e), true); }
  finally { $('loadBtn').disabled = $('demoBtn').disabled = false; }
}
$('loader').addEventListener('submit', (e) => {
  e.preventDefault();
  const slug = $('repoInput').value.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/, '').replace(/\/$/, '');
  if (!/^[\w.-]+\/[\w.-]+$/.test(slug)) return toast('Enter a repo as owner/repo', true);
  show(() => loadGitHub(slug, $('tokenInput').value.trim()), 'Loaded ' + slug);
});
$('demoBtn').addEventListener('click', () => show(loadDemo, 'Demo data loaded'));

/* --------------------------------------------------------------- poster */
function roundRect(x, a, b, w, h, r) { x.beginPath(); x.roundRect ? x.roundRect(a, b, w, h, r) : x.rect(a, b, w, h); }
function downloadPNG() {
  const m = S.model; if (!m) return;
  updateLabels();
  renderer.render(scene, camera);
  const W = el.width, Hh = el.height, k = W / innerWidth;
  const c = document.createElement('canvas'); c.width = W; c.height = Hh;
  const x = c.getContext('2d');
  x.drawImage(el, 0, 0);
  x.scale(k, k);
  const w = innerWidth, h = innerHeight;
  const vg = x.createLinearGradient(0, h - 200, 0, h); vg.addColorStop(0, 'rgba(10,5,30,0)'); vg.addColorStop(1, 'rgba(10,5,30,.75)');
  x.fillStyle = vg; x.fillRect(0, h - 200, w, 200);
  x.shadowColor = 'rgba(10,4,30,.8)'; x.shadowBlur = 8; x.fillStyle = '#f1e9ff';
  x.font = '600 30px system-ui, sans-serif'; x.fillText('Commit Landscape', 28, 52);
  x.fillStyle = '#ffb457'; x.font = '17px system-ui, sans-serif'; x.fillText(m.name, 28, 78);
  x.fillStyle = '#e6dcff'; x.font = '14px system-ui, sans-serif';
  ['Files are hills. Hill height = code churn.', 'Forests are authors. Colors = contributors.', 'Storms = bug fixes. Old forests = stable code.'].forEach((t, i) => x.fillText(t, 28, 106 + i * 21));
  for (const l of S.label) {
    x.shadowBlur = 6; x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1;
    x.beginPath(); x.moveTo(l.sx, l.sy); x.lineTo(l.sx, l.sy - l.lift - 30); x.stroke();
    x.beginPath(); x.arc(l.sx, l.sy, 2.5, 0, 7); x.fillStyle = '#fff'; x.fill();
    x.font = '600 12px system-ui, sans-serif'; x.fillStyle = l.kind === 'storm' ? '#cfe0ff' : '#fff'; x.fillText(l.title, l.sx + 5, l.sy - l.lift - 20);
    x.font = '12px system-ui, sans-serif'; x.fillStyle = '#ffd9a0'; x.fillText(l.sub, l.sx + 5, l.sy - l.lift - 5);
  }
  x.shadowBlur = 0;
  // legend + stats
  const lg = m.authors.slice(0, 8), lh = 44 + lg.length * 24, ly = h - 110 - lh;
  x.fillStyle = 'rgba(18,14,42,.7)'; roundRect(x, 24, ly, 220, lh, 14); x.fill();
  x.fillStyle = '#f1e9ff'; x.font = '600 13px system-ui, sans-serif'; x.fillText('Authors', 38, ly + 26);
  const ul = $('legendList').children;
  lg.forEach((a, i) => {
    const yy = ly + 50 + i * 24;
    x.fillStyle = a.hex; x.beginPath(); x.arc(46, yy - 4, 7, 0, 7); x.fill();
    x.fillStyle = '#f1e9ff'; x.font = '14px system-ui, sans-serif'; x.fillText(a.name, 62, yy);
    const pct = ul[i] ? ul[i].lastChild.textContent : ''; x.fillStyle = '#b9aad6'; x.textAlign = 'right'; x.fillText(pct, 230, yy); x.textAlign = 'left';
  });
  const st = [['stFiles', 'files'], ['stCommits', 'commits'], ['stAuthors', 'authors'], ['stDays', 'days']];
  x.fillStyle = 'rgba(18,14,42,.7)'; roundRect(x, w - 190, h - 110 - 112, 166, 112, 14); x.fill();
  st.forEach(([id, l], i) => { const yy = h - 110 - 112 + 28 + i * 24; x.fillStyle = '#f1e9ff'; x.font = '600 16px system-ui, sans-serif'; x.textAlign = 'right'; x.fillText($(id).textContent, w - 110, yy); x.textAlign = 'left'; x.fillStyle = '#b9aad6'; x.font = '14px system-ui, sans-serif'; x.fillText(l, w - 100, yy); });
  // timeline
  x.fillStyle = 'rgba(18,14,42,.7)'; roundRect(x, 24, h - 92, w - 48, 70, 14); x.fill();
  const tx0 = 64, tx1 = w - 150, ty = h - 68, f = (S.T - S.t0) / (S.t1 - S.t0);
  const tg = x.createLinearGradient(tx0, 0, tx1, 0); tg.addColorStop(0, '#4f7bff'); tg.addColorStop(.35, '#6fd3ff'); tg.addColorStop(.7, '#ffc35a'); tg.addColorStop(1, '#ff9a4a');
  x.shadowColor = 'rgba(120,180,255,.8)'; x.shadowBlur = 12; x.fillStyle = tg; x.fillRect(tx0, ty - 2, tx1 - tx0, 4);
  x.fillStyle = '#9fb8ff'; for (const fx of m.fixes) x.fillRect(tx0 + (fx.t - m.t0) / m.span * (tx1 - tx0) - 1, ty - 8, 2, 7);
  x.shadowColor = 'rgba(255,190,80,.95)'; x.shadowBlur = 18; x.fillStyle = '#fff3c2'; x.beginPath(); x.arc(tx0 + f * (tx1 - tx0), ty, 9, 0, 7); x.fill();
  x.shadowBlur = 0; x.fillStyle = '#b9aad6'; x.font = '11px system-ui, sans-serif'; x.textAlign = 'center';
  for (let i = 0; i <= 6; i++) x.fillText(fmtShort(m.t0 + m.span * i / 6), tx0 + (tx1 - tx0) * i / 6, ty + 28);
  x.textAlign = 'right'; x.fillStyle = '#ffb457'; x.font = '600 14px system-ui, sans-serif'; x.fillText(fmtDate(S.T), w - 40, ty + 5);
  x.textAlign = 'left'; x.fillStyle = 'rgba(241,233,255,.6)'; x.font = '12px system-ui, sans-serif'; x.fillText('commit-landscape · Git × Data × Art', 28, h - 6);
  c.toBlob((b) => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(b);
    a.download = 'commit-landscape-' + m.name.replace(/[^\w.-]+/g, '_') + '.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  });
}
$('pngBtn').addEventListener('click', downloadPNG);

/* ----------------------------------------------------------------- loop */
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.1), time = clock.elapsedTime;
  if (S.playing) {
    const f = (S.T - S.t0) / (S.t1 - S.t0) + dt / 28;
    if (f >= 1) { setFrac(1); S.playing = false; syncPlay(); } else setFrac(f);
  }
  sky.material.uniforms.uTime.value = time; water.material.uniforms.uTime.value = time;
  ff.rotation.y = time * .01; ff.material.opacity = .55 + Math.sin(time * 2) * .25;
  tickModel(dt, false);
  updateStorms(dt, time);
  updateCamera(time);
  camera.updateMatrixWorld();
  updateLabels();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

resize();
window.__S = S;
show(loadDemo, 'Demo data loaded').then(() => { window.__ready = true; });
requestAnimationFrame(frame);
