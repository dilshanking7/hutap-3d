import * as THREE from 'three';

const canvas = document.getElementById('c');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
} catch (err) {
  document.body.innerHTML = '<div style="padding:20px;color:#fff">WebGL unavailable</div>';
  throw err;
}
const small = Math.min(innerWidth, innerHeight) < 700;
let ratio = Math.min(devicePixelRatio, small ? 0.75 : 0.9);
renderer.setPixelRatio(ratio);
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const daySky = new THREE.Color(0x8ec5e8), nightSky = new THREE.Color(0x0d1730);
scene.background = daySky.clone();
scene.fog = new THREE.Fog(scene.background.clone(), 35, 105);
const camera = new THREE.PerspectiveCamera(74, innerWidth / innerHeight, 0.1, 300);
scene.add(camera);
scene.add(new THREE.HemisphereLight(0xffffff, 0x55704a, 1.55));
const sun = new THREE.DirectionalLight(0xfff3da, 1.8);
sun.position.set(60, 100, 40);
scene.add(sun);

/* ---------- palette (original procedural blocks) ---------- */
const TYPES = [
  null,
  { n: 'grass',  c: 0x6aa84f },
  { n: 'dirt',   c: 0x8b5a3c },
  { n: 'stone',  c: 0x8d8d8d },
  { n: 'wood',   c: 0x6b4a2f },
  { n: 'leaf',   c: 0x3f7a3f },
  { n: 'plank',  c: 0xc79a63 },
  { n: 'glass',  c: 0x9fd8e8, transparent: true, opacity: 0.5 },
  { n: 'brick',  c: 0xa04536 },
  { n: 'sand',   c: 0xd8c89a },
  { n: 'water',  c: 0x3f8fc0, transparent: true, opacity: 0.65 },
  { n: 'green',  c: 0x2e8b6b },
  { n: 'white',  c: 0xf0efe3 },
  { n: 'bedrock',c: 0x3a3a3a }
];
function blockTexture(color, seed) {
  const cnv = document.createElement('canvas');
  cnv.width = cnv.height = 16;
  const ctx = cnv.getContext('2d');
  const base = new THREE.Color(color);
  const hx = c => '#' + c.getHexString();
  ctx.fillStyle = hx(base); ctx.fillRect(0, 0, 16, 16);
  let s = seed * 7919 + 13;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = hx(base.clone().multiplyScalar(rnd() > 0.5 ? 1.14 : 0.86));
    ctx.fillRect(Math.floor(rnd() * 16), Math.floor(rnd() * 16), 1, 1);
  }
  const t = new THREE.CanvasTexture(cnv);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const materials = TYPES.map((d, i) => d ? new THREE.MeshLambertMaterial({
  map: blockTexture(d.c, i), transparent: !!d.transparent,
  opacity: d.opacity || 1, depthWrite: !d.transparent
}) : null);
const boxGeo = new THREE.BoxGeometry(1, 1, 1);

/* ---------- infinite deterministic world ---------- */
const CH = 16, VIEW = 2, SEA = 2, MINY = -64, MAXAY = 48;
const keyOf = (x, y, z) => x + '|' + y + '|' + z;
const edits = new Map();
const SAVE_KEY = 'bw2_edits_v1';
try {
  const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
  for (const k in raw) edits.set(k, raw[k]);
} catch (e) {}
function saveEdits() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(Object.fromEntries(edits))); } catch (e) {}
}
function hash(x, z) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function heightAt(x, z) {
  const n = Math.sin(x * 0.055) * Math.cos(z * 0.062) * 6
          + Math.sin((x + z) * 0.019) * 7
          + (hash(Math.floor(x / 8), Math.floor(z / 8)) - 0.5) * 4;
  return Math.max(0, Math.min(22, Math.round(6 + n)));
}
const HOMES = [
  { x: -10, z: -8, w: 9, d: 8 },
  { x: 10, z: -6, w: 8, d: 8 },
  { x: -4, z: 14, w: 9, d: 7 }
];
function blockAt(x, y, z) {
  if (y < MINY || y > MAXAY) return 0;
  const e = edits.get(keyOf(x, y, z));
  if (e !== undefined) return e;
  const h = heightAt(x, z);
  if (y > h) {
    if (h < SEA && y <= SEA) return 10;
    let leafy = false;
    for (let dx = -1; dx <= 1 && !leafy; dx++) for (let dz = -1; dz <= 1; dz++) {
      if (hash(x - dx, z - dz) > 0.9985) { leafy = true; break; }
    }
    if (leafy && y >= h + 3 && y <= h + 6) return 5;
    if (hash(x, z) > 0.9985 && y >= h + 1 && y <= h + 4) return 4;
    for (const o of HOMES) {
      if (x >= o.x && x < o.x + o.w && z >= o.z && z < o.z + o.d && y >= h + 1 && y <= h + 4) {
        const edge = x === o.x || x === o.x + o.w - 1 || z === o.z || z === o.z + o.d - 1;
        if (edge && !(z === o.z + o.d - 1 && x >= o.x + 3 && x <= o.x + 4 && y <= h + 3)) return 6;
        if (!edge && y === h + 4) return 8;
      }
    }
    return 0;
  }
  if (y === h) return hash(Math.floor(x / 16), Math.floor(z / 16)) > 0.78 ? 9 : 1;
  if (y >= h - 3) return 2;
  if (y === MINY) return 13;
  if (hash(x * 3 + y, z * 7 - y) < 0.012) return 0;
  return 3;
}
function setBlock(x, y, z, t) {
  const k = keyOf(x, y, z);
  if (t === blockAt(x, y, z)) edits.delete(k); else edits.set(k, t);
  saveEdits();
  markChunk(Math.floor(x / CH), Math.floor(z / CH));
}

/* ---------- chunk streaming with LOD ---------- */
const chunks = new Map();
let pickables = [];
function refreshPickables() {
  pickables = [];
  for (const c of chunks.values()) if (c.group) c.group.traverse(o => {
    if (o.isMesh && !o.userData.impostor) pickables.push(o);
  });
}
function disposeChunk(c) {
  if (!c || !c.group) return;
  scene.remove(c.group);
  c.group.traverse(o => {
    if (!o.isMesh) return;
    o.geometry.dispose();
    if (o.userData.impostor) {
      if (o.material.map) o.material.map.dispose();
      o.material.dispose();
    } else if (o.dispose) o.dispose();
  });
}
const dummy = new THREE.Object3D();
function instancedFor(entries) {
  const byType = new Map();
  for (const [x, y, z, t] of entries) {
    if (!byType.has(t)) byType.set(t, []);
    byType.get(t).push([x, y, z]);
  }
  const out = [];
  for (const [t, list] of byType) {
    const im = new THREE.InstancedMesh(boxGeo, materials[t], list.length);
    const keys = new Array(list.length);
    list.forEach(([x, y, z], i) => {
      dummy.position.set(x + 0.5, y + 0.5, z + 0.5);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
      keys[i] = keyOf(x, y, z);
    });
    im.instanceMatrix.needsUpdate = true;
    im.userData.keys = keys;
    out.push(im);
  }
  return out;
}
function impostorFor(cx, cz) {
  const cnv = document.createElement('canvas');
  cnv.width = cnv.height = 16;
  const ctx = cnv.getContext('2d');
  let sum = 0;
  for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) {
    const x = cx * CH + i, z = cz * CH + j;
    const h = heightAt(x, z), t = blockAt(x, h, z);
    sum += h;
    ctx.fillStyle = '#' + new THREE.Color(TYPES[t] ? TYPES[t].c : 0x888888).getHexString();
    ctx.fillRect(i, j, 1, 1);
  }
  const tex = new THREE.CanvasTexture(cnv);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(CH, CH),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(cx * CH + CH / 2, sum / 256 + 0.7, cz * CH + CH / 2);
  mesh.userData.impostor = true;
  return mesh;
}
function buildChunk(cx, cz, lod) {
  const group = new THREE.Group();
  if (lod === 1) group.add(impostorFor(cx, cz));
  else {
    const entries = [];
    for (let i = 0; i < CH; i++) for (let j = 0; j < CH; j++) {
      const x = cx * CH + i, z = cz * CH + j, h = heightAt(x, z);
      if (lod === 2) {
        const t = blockAt(x, h, z);
        if (t) entries.push([x, h, z, t]);
      } else {
        const lo = Math.max(MINY, h - 4), hi = Math.min(MAXAY, h + 6);
        for (let y = lo; y <= hi; y++) {
          const t = blockAt(x, y, z);
          if (!t) continue;
          if (t === 10) continue;
          const air = v => !v || v === 10 || v === 7;
          const exposed = air(blockAt(x + 1, y, z)) || air(blockAt(x - 1, y, z)) ||
                          air(blockAt(x, y + 1, z)) || air(blockAt(x, y - 1, z)) ||
                          air(blockAt(x, y, z + 1)) || air(blockAt(x, y, z - 1));
          if (exposed) entries.push([x, y, z, t]);
        }
      }
    }
    instancedFor(entries).forEach(m => group.add(m));
  }
  scene.add(group);
  return { group, lod, cx, cz };
}
let pcx = 999, pcz = 999, pending = [];
function desired(cx, cz) {
  const d = Math.max(Math.abs(cx - pcx), Math.abs(cz - pcz));
  if (d > VIEW) return 0;
  if (d <= 1) return 3;
  return 1;
}
function surfaceY(x, z) {
  for (let y = MAXAY; y >= MINY; y--) {
    const t = blockAt(x, y, z);
    if (t && t !== 10 && t !== 7) return y + 1;
  }
  return 2;
}
function markChunk(cx, cz) {
  const lod = desired(cx, cz);
  if (lod) pending.unshift({ cx, cz, lod });
}
function updateChunks() {
  const ncx = Math.floor(player.x / CH), ncz = Math.floor(player.z / CH);
  if (ncx !== pcx || ncz !== pcz) { pcx = ncx; pcz = ncz; pending = []; }
  for (let dx = -VIEW; dx <= VIEW; dx++) for (let dz = -VIEW; dz <= VIEW; dz++) {
    const cx = pcx + dx, cz = pcz + dz, k = cx + ',' + cz, lod = desired(cx, cz);
    const c = chunks.get(k);
    if (!c || c.lod !== lod) pending.push({ cx, cz, lod });
  }
  for (const [k, c] of chunks) {
    if (desired(c.cx, c.cz) === 0) { disposeChunk(c); chunks.delete(k); refreshPickables(); }
  }
  let built = 0;
  while (pending.length && built < 3) {
    const job = pending.shift();
    if (!job.lod) continue;
    const k = job.cx + ',' + job.cz, old = chunks.get(k);
    if (old && old.lod === job.lod) continue;
    if (old) disposeChunk(old);
    chunks.set(k, buildChunk(job.cx, job.cz, job.lod));
    refreshPickables();
    built++;
  }
}

/* ---------- player ---------- */
const HOT = [1, 2, 3, 4, 6, 8, 9, 11, 12, 13];
let selected = 0;
const handGroup = new THREE.Group();
camera.add(handGroup);
const hand = new THREE.Mesh(boxGeo, materials[HOT[0]].clone());
hand.scale.setScalar(0.3);
hand.position.set(0.42, -0.42, -1.0);
hand.rotation.set(0.3, 0.4, 0.12);
handGroup.add(hand);
const arm = new THREE.Mesh(boxGeo, new THREE.MeshStandardMaterial({ color: 0xd8a07a }));
arm.scale.set(0.16, 0.4, 0.16);
arm.position.set(0.2, -0.68, -0.72);
arm.rotation.z = 0.25;
handGroup.add(arm);
const handEdge = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02)),
  new THREE.LineBasicMaterial({ color: 0x1b1b1b, transparent: true, opacity: 0.5 })
);
handEdge.scale.setScalar(0.3);
handEdge.position.copy(hand.position);
handEdge.rotation.copy(hand.rotation);
handGroup.add(handEdge);
const hotbar = document.getElementById('hotbar');
function drawHotbar() {
  hotbar.innerHTML = '';
  HOT.forEach((t, i) => {
    const d = document.createElement('div');
    d.className = 'slot' + (i === selected ? ' on' : '');
    d.style.background = '#' + new THREE.Color(TYPES[t].c).getHexString();
    d.textContent = String(i + 1);
    hotbar.appendChild(d);
  });
  if (hand.material) hand.material.dispose();
  hand.material = materials[HOT[selected]].clone();
  hand.material.emissive.setHex(0x2a2a2a);
}
drawHotbar();
const player = { x: 8, y: surfaceY(8, 8), z: 8, vy: 0, yaw: 0, pitch: -0.22, view: 'first' };
const keys = Object.create(null);
let dragging = false, lastX = 0, lastY = 0, grounded = true, needPick = true;
let movingNow = false, walkT = 0;
const ray = new THREE.Raycaster();
let target = null;

/* ================== MOBILE / TOUCH CONTROLS ================== */
const joyEl = document.getElementById('joy');
const joyKnob = document.getElementById('joy-knob');
const camToggle = document.getElementById('camtoggle');
const mobileHint = document.getElementById('mobile-hint');

// ---- virtual joystick state ----
const joy = { active: false, x: 0, y: 0 }; // x = right, y = up (y=-1 -> forward)
let joyPointerId = null;
function onJoyStart(e) {
  e.preventDefault();
  joyPointerId = e.pointerId;
  setJoy(e.changedTouches && e.changedTouches[0] || e.touches && e.touches[0] || e);
}
function onJoyMove(e) {
  e.preventDefault();
  if (e.pointerId !== joyPointerId) return;
  setJoy(e.changedTouches && e.changedTouches[0] || e.touches && e.touches[0] || e);
}
function onJoyEnd(e) {
  e.preventDefault();
  if (e.pointerId !== joyPointerId) return;
  joy.active = false; joy.x = joy.y = 0; joyPointerId = null;
}
function setJoy(t) {
  const rc = 26, cx = joyEl.clientWidth / 2, cy = joyEl.clientHeight / 2;
  const dx = t.clientX - cx, dy = t.clientY - cy;
  const d = Math.hypot(dx, dy);
  if (d > rc) {
    joy.x = dx / d; joy.y = dy / d;
  } else if (d > 1) {
    joy.x = dx / d; joy.y = dy / d;
  } else {
    joy.x = 0; joy.y = 0;
  }
  const k = Math.min(1, d / rc);
  knobEl.style.transform = `translate(${joy.x * 24 * k}px, ${joy.y * 24 * k}px)`;
}
joyEl.addEventListener('touchstart', onJoyStart, { passive: false });
joyEl.addEventListener('touchmove', onJoyMove, { passive: false });
joyEl.addEventListener('touchend', onJoyEnd, { passive: false });
joyEl.addEventListener('touchcancel', onJoyEnd, { passive: false });

// ---- screen (look / tap place / long-press break) ----
const lastScreenX = { v: 0 }, lastScreenY = { v: 0 };
let screenActive = false, screenMoved = false, touchPhase = null;
let longPressed = false, longTimer = null;
function startLongPress() {
  clearLongPress();
  longPressed = false;
  longTimer = setTimeout(() => { longPressed = true; doBreak(); }, 650);
}
function clearLongPress() {
  if (longTimer) { clearTimeout(longTimer); longTimer = null; }
  longPressed = false;
}
function zoneOf(e) {
  let el = e.target;
  while (el) {
    if (el === joyEl) return 'joy';
    if (el === hotbar) return 'hotbar';
    if (el.classList && el.classList.contains('slot')) return 'hotbar';
    el = el.parentElement;
  }
  return 'screen';
}
function onTouchStart(e) {
  e.preventDefault();
  const t = e.changedTouches && e.changedTouches[0] || e.touches && e.touches[0] || e;
  if (!t) return;
  const zone = zoneOf(e);
  touchPhase = zone;
  if (zone === 'joy') {
    onJoyStart(e);
  } else if (zone === 'hotbar') {
    selectHotbar(e);
  } else {
    screenActive = true; screenMoved = false;
    lastScreenX.v = t.clientX; lastScreenY.v = t.clientY;
    startLongPress();
  }
}
function onTouchMove(e) {
  e.preventDefault();
  const t = e.changedTouches && e.changedTouches[0] || e.touches && e.touches[0] || e;
  if (!t) return;
  const zone = zoneOf(e);
  if (zone === 'joy') { onJoyMove(e); }
  else if (zone === 'screen') {
    if (!screenActive) return;
    const dx = t.clientX - lastScreenX.v;
    const dy = t.clientY - lastScreenY.v;
    if (Math.hypot(dx, dy) > 8) screenMoved = true;
    player.yaw -= dx * 0.004;
    player.pitch = Math.max(-1.4, Math.min(1.4, player.pitch - dy * 0.004));
    needPick = true;
    lastScreenX.v = t.clientX; lastScreenY.v = t.clientY;
    clearLongPress();
  }
}
function onTouchEnd(e) {
  e.preventDefault();
  const zone = touchPhase;
  touchPhase = null;
  if (zone === 'joy') { onJoyEnd(e); }
  else if (zone === 'screen') {
    if (screenActive) {
      clearLongPress();
      if (!screenMoved && !longPressed) doPlace();
      screenActive = false;
    }
  }
}
function selectHotbar(e) {
  const t = e.target;
  let idx = -1;
  while (t && t !== hotbar) {
    if (t.classList && t.classList.contains('slot')) {
      idx = Array.prototype.indexOf.call(hotbar.children, t);
      break;
    }
    t = t.parentElement;
  }
  if (idx >= 0) { selected = idx; drawHotbar(); }
}
function doPlace() {
  const t = pick();
  if (!t) return;
  const ny = t.y + 1;
  if (ny > MINY && ny <= MAXAY && !collides(t.x + 0.5, ny, t.z + 0.5)) {
    edit(keyOf(t.x, ny, t.z), HOT[selected], true);
  }
}
function doBreak() {
  const t = pick();
  if (t) edit(t.k, 0, true);
}

// ---- camera toggle (first / third person) ----
let camView = 'first';
function toggleCamView() {
  camView = camView === 'first' ? 'third' : 'first';
  player.view = camView;
  const label = camToggle.querySelector('.cam-label');
  if (label) label.textContent = camView === 'first' ? '1st' : '3rd';
  updateCamera();
}
camToggle.addEventListener('click', toggleCamView);

/* ================== ORIGINAL CONTROLS (desktop) ================== */
function move(dt) {
  const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) - joy.y;  // joy.y=-1 (up) -> +1 forward
  const s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + joy.x;  // joy.x=+1 (right) -> +1 right
  movingNow = !!(f || s);
  if (movingNow) walkT += dt * 10;
  let dx = 0, dz = 0;
  if (f || s) {
    const len = Math.hypot(f, s);
    dx = (-Math.sin(player.yaw) * f + Math.cos(player.yaw) * s) / len;
    dz = (-Math.cos(player.yaw) * f - Math.sin(player.yaw) * s) / len;
  }
  const speed = (keys.ShiftLeft || keys.ShiftRight ? 8 : 4.6) * dt;
  if (dx && !collides(player.x + dx * speed, player.y, player.z)) player.x += dx * speed;
  if (dz && !collides(player.x, player.y, player.z + dz * speed)) player.z += dz * speed;
  if (keys.Space && grounded) { player.vy = 8.4; grounded = false; }
  player.vy -= 22 * dt;
  const moveY = player.vy * dt;
  const steps = Math.max(1, Math.ceil(Math.abs(moveY) / 0.25));
  for (let i = 0; i < steps; i++) {
    const ny = player.y + moveY / steps;
    if (collides(player.x, ny, player.z)) {
      if (player.vy < 0) grounded = true;
      player.vy = 0;
      break;
    }
    player.y = ny;
    grounded = false;
  }
}
const highlight = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02)),
  new THREE.LineBasicMaterial({ color: 0x101820, transparent: true, opacity: 0.55 })
);
highlight.visible = false; highlight.renderOrder = 999; highlight.scale.setScalar(0.99);
scene.add(highlight);

const particles = [];
function burst(x, y, z, t) {
  const col = TYPES[t] ? TYPES[t].c : 0xffffff;
  for (let i = 0; i < 7; i++) {
    const m = new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true }));
    m.scale.setScalar(0.1 + Math.random() * 0.12);
    m.position.set(x + 0.5, y + 0.5, z + 0.5);
    scene.add(m);
    particles.push({ m, vx: (Math.random() - 0.5) * 4, vy: 2 + Math.random() * 3, vz: (Math.random() - 0.5) * 4, life: 0.6 });
  }
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt; p.vy -= 12 * dt;
    p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
    p.m.material.opacity = Math.max(0, p.life / 0.6);
    p.m.rotation.x += dt * 5;
    if (p.life <= 0) { scene.remove(p.m); p.m.material.dispose(); particles.splice(i, 1); }
  }
}
let actx = null;
function blip(freq, dur) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'square'; o.frequency.value = freq; g.gain.value = 0.045;
    o.connect(g); g.connect(actx.destination); o.start();
    g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
    o.stop(actx.currentTime + dur);
  } catch (e) {}
}
function updateCamera() {
  if (player.view === 'first') {
    camera.position.set(player.x, player.y + 1.6 + (movingNow ? Math.sin(walkT) * 0.045 : 0), player.z);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(player.pitch, player.yaw, 0);
  } else {
    const d = 5.8;
    camera.position.set(
      player.x + Math.sin(player.yaw) * Math.cos(player.pitch) * d,
      player.y + 1.9 + Math.sin(player.pitch) * d,
      player.z + Math.cos(player.yaw) * Math.cos(player.pitch) * d
    );
    camera.lookAt(player.x, player.y + 1.3, player.z);
  }
  handGroup.visible = player.view === 'first';
  handGroup.position.y = (movingNow ? Math.sin(walkT) * 0.025 : Math.sin(performance.now() * 0.002) * 0.008);
  handGroup.rotation.z = movingNow ? Math.sin(walkT * 0.5) * 0.06 : 0;
  if (needPick) { target = pick(); needPick = false; }
  highlight.visible = !!target && Math.hypot(camera.position.x - target.x - 0.5, camera.position.y - target.y - 0.5, camera.position.z - target.z - 0.5) > 1.4;
  if (target) highlight.position.set(target.x + 0.5, target.y + 0.5, target.z + 0.5);
}

/* ---------- loop ---------- */
let last = performance.now(), clock = 0, acc = 0, frames = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  move(dt);
  updateChunks();
  updateCamera();
  updateParticles(dt);
  clock += dt * 0.03;
  const day = (Math.sin(clock) + 1) / 2;
  scene.background.copy(nightSky).lerp(daySky, day);
  scene.fog.color.copy(scene.background);
  sun.intensity = 0.45 + day * 1.35;
  acc += dt; frames++;
  if (frames >= 45) {
    const avg = acc / frames;
    if (avg > 0.028 && ratio > 0.45) { ratio = Math.max(0.45, ratio - 0.12); renderer.setPixelRatio(ratio); }
    acc = 0; frames = 0;
  }
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
window.BW = {
  scene, camera, edits, player, get chunks() { return chunks.size; },
  get view() { return player.view; }, get target() { return target; }, get locked() { return locked; },
  get selected() { return HOT[selected]; }, blockAt, setBlock,
  teleport(x, z) { player.x = x; player.z = z; player.y = surfaceY(x, z); player.vy = 0; }
};
