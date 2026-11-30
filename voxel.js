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
let ratio = Math.min(devicePixelRatio, small ? 0.9 : 1.1);
renderer.setPixelRatio(ratio);
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const daySky = new THREE.Color(0x8ec5e8), nightSky = new THREE.Color(0x0d1730);
scene.background = daySky.clone();
scene.fog = new THREE.Fog(scene.background.clone(), 45, 125);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 400);
scene.add(new THREE.HemisphereLight(0xffffff, 0x55704a, 1.5));
const sun = new THREE.DirectionalLight(0xfff3da, 1.9);
sun.position.set(60, 100, 40);
scene.add(sun);

/* block palette (original procedural colors — no copyrighted assets) */
const TYPES = [
  null,
  { n: 'grass',  c: 0x6aa84f },
  { n: 'dirt',   c: 0x8b5a3c },
  { n: 'stone',  c: 0x8d8d8d },
  { n: 'wood',   c: 0x6b4a2f },
  { n: 'leaf',   c: 0x3f7a3f },
  { n: 'plank',  c: 0xc79a63 },
  { n: 'glass',  c: 0x9fd8e8, transparent: true, opacity: 0.45 },
  { n: 'brick',  c: 0xa04536 },
  { n: 'sand',   c: 0xd8c89a },
  { n: 'water',  c: 0x3f8fc0, transparent: true, opacity: 0.65 },
  { n: 'green',  c: 0x2e8b6b },
  { n: 'white',  c: 0xf0efe3 }
];
function blockTexture(color, seed) {
  const cnv = document.createElement('canvas');
  cnv.width = cnv.height = 16;
  const ctx = cnv.getContext('2d');
  const base = new THREE.Color(color);
  const hex = v => '#' + v.getHexString();
  ctx.fillStyle = hex(base); ctx.fillRect(0, 0, 16, 16);
  let s = seed * 7919 + 13;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 70; i++) {
    const k = rnd() > 0.5 ? 1.16 : 0.84;
    ctx.fillStyle = hex(base.clone().multiplyScalar(k));
    ctx.fillRect(Math.floor(rnd() * 16), Math.floor(rnd() * 16), 1, 1);
  }
  const t = new THREE.CanvasTexture(cnv);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const materials = TYPES.map((d, i) => d ? new THREE.MeshLambertMaterial({
  map: blockTexture(d.c, i),
  transparent: !!d.transparent, opacity: d.opacity || 1,
  depthWrite: !d.transparent
}) : null);
const boxGeo = new THREE.BoxGeometry(1, 1, 1);

/* world */
const blocks = new Map();
const kOf = (x, y, z) => x + '|' + y + '|' + z;
function setBlock(x, y, z, t) {
  const k = kOf(x, y, z);
  if (t === 0) blocks.delete(k); else blocks.set(k, t);
}
function heightAt(x, z) {
  const h = 3 + Math.sin(x * 0.17) * 1.3 + Math.cos(z * 0.14) * 1.1 + Math.sin((x + z) * 0.08) * 1.1;
  return Math.max(2, Math.min(7, Math.round(h)));
}
for (let x = -24; x < 24; x++) {
  for (let z = -24; z < 24; z++) {
    const road = Math.abs(x) <= 2 || Math.abs(z) <= 2;
    const pond = x >= 12 && x <= 20 && z >= 10 && z <= 18;
    const h = road ? 3 : (pond ? 2 : heightAt(x, z));
    for (let y = h - 2; y <= h; y++) {
      let t = y === h ? 1 : (y === h - 1 ? 2 : 3);
      if (road && y === h) t = 9;
      if (pond && y === h) t = 10;
      setBlock(x, y, z, t);
    }
  }
}
function plot(x0, z0, w, d, base) {
  for (let x = x0 - 1; x <= x0 + w; x++) for (let z = z0 - 1; z <= z0 + d; z++) {
    for (let y = base + 1; y <= base + 7; y++) setBlock(x, y, z, 0);
    setBlock(x, base, z, 9);
  }
}
function house(x0, z0, w, d, wall, roof) {
  const b = 4;
  plot(x0, z0, w, d, b);
  for (let y = b + 1; y <= b + 4; y++) {
    for (let x = x0; x < x0 + w; x++) { setBlock(x, y, z0, wall); setBlock(x, y, z0 + d - 1, wall); }
    for (let z = z0; z < z0 + d; z++) { setBlock(x0, y, z, wall); setBlock(x0 + w - 1, y, z, wall); }
  }
  for (let y = b + 1; y <= b + 3; y++) { setBlock(x0 + 2, y, z0 + d - 1, 0); setBlock(x0 + 3, y, z0 + d - 1, 0); }
  for (let x = x0; x < x0 + w; x++) for (let z = z0; z < z0 + d; z++) setBlock(x, b + 5, z, roof);
}
house(-20, -16, 10, 9, 6, 8);
house(-20, 6, 10, 9, 12, 8);
house(6, -20, 11, 9, 6, 4);
house(14, -8, 9, 9, 12, 8);
house(-10, 14, 10, 8, 6, 8);
// little green building + tower
plot(-16, -4, 9, 8, 4);
for (let y = 5; y <= 8; y++) for (let x = -16; x <= -8; x++) { setBlock(x, y, -4, 11); setBlock(x, y, 3, 11); }
for (let z = -4; z <= 3; z++) for (let y = 5; y <= 8; y++) { setBlock(-16, y, z, 11); setBlock(-8, y, z, 11); }
for (let x = -16; x <= -8; x++) for (let z = -4; z <= 3; z++) setBlock(x, 9, z, 11);
for (let y = 5; y <= 12; y++) setBlock(-15, y, -3, 12);
// gate posts
for (let y = 4; y <= 7; y++) { setBlock(-4, y, 4, 4); setBlock(4, y, 4, 4); }

/* keep only surface blocks (fully surrounded blocks are never visible) */
function cullHidden() {
  const hidden = [];
  for (const [k] of blocks) {
    const [x, y, z] = k.split('|').map(Number);
    const exposed = [[x + 1, y, z], [x - 1, y, z], [x, y, z + 1], [x, y, z - 1], [x, y + 1, z]]
      .some(([a, b, c]) => !blocks.has(kOf(a, b, c)));
    if (!exposed) hidden.push(k);
  }
  hidden.forEach(k => blocks.delete(k));
}
cullHidden();

/* saved edits */
const SAVE_KEY = 'bw_edits_v1';
let edits = {};
try { edits = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'); } catch (e) { edits = {}; }
for (const k in edits) {
  const [x, y, z] = k.split('|').map(Number);
  setBlock(x, y, z, edits[k]);
}
function saveEdits() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(edits)); } catch (e) {} }

/* instanced meshes */
let meshes = [];
const dummy = new THREE.Object3D();
function rebuild() {
  for (const m of meshes) { scene.remove(m); m.dispose(); }
  meshes = [];
  const byType = new Map();
  for (const [k, t] of blocks) { if (!byType.has(t)) byType.set(t, []); byType.get(t).push(k); }
  for (const [t, keys] of byType) {
    if (!materials[t]) continue;
    const im = new THREE.InstancedMesh(boxGeo, materials[t], keys.length);
    keys.forEach((k, i) => {
      const [x, y, z] = k.split('|').map(Number);
      dummy.position.set(x + 0.5, y + 0.5, z + 0.5);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
    im.userData.keys = keys;
    im.userData.type = t;
    scene.add(im);
    meshes.push(im);
  }
}
rebuild();

const highlight = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02)),
  new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false })
);
highlight.visible = false;
highlight.renderOrder = 999;
scene.add(highlight);

/* hotbar */
const HOT = [1, 2, 3, 4, 6, 8, 9, 11, 12];
let selected = 0;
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
}
drawHotbar();

/* player + input */
const player = { x: 0, y: 6, z: 8, vy: 0, yaw: 0, pitch: -0.45, view: 'first' };
const keys = Object.create(null);
let dragging = false, lastX = 0, lastY = 0, grounded = false, needPick = true;
const ray = new THREE.Raycaster();
let target = null;

function solidAt(x, y, z) {
  const t = blocks.get(kOf(Math.floor(x), Math.floor(y), Math.floor(z)));
  return t !== undefined && t !== 0 && t !== 10 && t !== 7;
}
function collides(x, y, z) {
  const r = 0.3, h = 1.8;
  for (let bx = Math.floor(x - r); bx <= Math.floor(x + r); bx++)
    for (let bz = Math.floor(z - r); bz <= Math.floor(z + r); bz++)
      for (let by = Math.floor(y + 0.1); by <= Math.floor(y + h); by++)
        if (solidAt(bx, by, bz)) return true;
  return false;
}
function pick() {
  ray.setFromCamera(new THREE.Vector2(0, 0), camera);
  const hits = ray.intersectObjects(meshes, false);
  for (const h of hits) {
    if (h.distance > 5.5) break;
    const k = h.object.userData.keys[h.instanceId];
    if (!k) continue;
    const [x, y, z] = k.split('|').map(Number);
    return { x, y, z, t: h.object.userData.type, k, normal: h.face ? h.face.normal : null };
  }
  return null;
}
function edit(k, t) {
  const [ex, ey, ez] = k.split('|').map(Number);
  if (t === 0 && ey > 0 && !blocks.has(kOf(ex, ey - 1, ez))) setBlock(ex, ey - 1, ez, 2);
  setBlock(ex, ey, ez, t);
  edits[k] = t;
  saveEdits();
  rebuild();
  needPick = true;
}
canvas.addEventListener('pointerdown', e => {
  dragging = true; lastX = e.clientX; lastY = e.clientY;
  target = pick();
  if (!target) return;
  if (e.button === 0) edit(target.k, 0);
  if (e.button === 2) {
    const n = target.normal;
    const nx = target.x + Math.round(n.x), ny = target.y + Math.round(n.y), nz = target.z + Math.round(n.z);
    if (nx > -33 && nx < 32 && ny >= 0 && ny < 14 && nz > -33 && nz < 32) {
      if (!collides(nx + 0.5, ny, nz + 0.5) || !(player.x > nx && player.x < nx + 1 && player.z > nz && player.z < nz + 1)) {
        edit(kOf(nx, ny, nz), HOT[selected]);
      }
    }
  }
});
canvas.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('pointerup', () => { dragging = false; });
window.addEventListener('pointermove', e => {
  if (!dragging) return;
  player.yaw -= (e.clientX - lastX) * 0.004;
  player.pitch = Math.max(-1.5, Math.min(1.5, player.pitch - (e.clientY - lastY) * 0.004));
  lastX = e.clientX; lastY = e.clientY;
  needPick = true;
});
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  selected = (selected + (e.deltaY > 0 ? 1 : 8)) % HOT.length;
  drawHotbar();
}, { passive: false });
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code.startsWith('Digit')) {
    const n = Number(e.code.slice(5));
    if (n >= 1 && n <= HOT.length) { selected = n - 1; drawHotbar(); }
  }
  if (e.code === 'KeyV') player.view = player.view === 'first' ? 'third' : 'first';
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

/* movement + camera */
function move(dt) {
  const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
  const s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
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
  const ny = player.y + player.vy * dt;
  if (collides(player.x, ny, player.z)) {
    if (player.vy < 0) grounded = true;
    player.vy = 0;
  } else {
    player.y = ny;
    grounded = false;
  }
}
function updateCamera() {
  if (player.view === 'first') {
    camera.position.set(player.x, player.y + 1.6, player.z);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(player.pitch, player.yaw, 0);
  } else {
    const d = 5.5;
    camera.position.set(
      player.x + Math.sin(player.yaw) * Math.cos(player.pitch) * d,
      player.y + 1.9 + Math.sin(player.pitch) * d,
      player.z + Math.cos(player.yaw) * Math.cos(player.pitch) * d
    );
    camera.lookAt(player.x, player.y + 1.3, player.z);
  }
  if (needPick) { target = pick(); needPick = false; }
  if (target) {
    highlight.position.set(target.x + 0.5, target.y + 0.5, target.z + 0.5);
    highlight.visible = true;
  } else highlight.visible = false;
}

/* loop */
let last = performance.now(), clock = 0, acc = 0, frames = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  move(dt);
  updateCamera();
  clock += dt * 0.03;
  const day = (Math.sin(clock) + 1) / 2;
  scene.background.copy(nightSky).lerp(daySky, day);
  scene.fog.color.copy(scene.background);
  sun.intensity = 0.45 + day * 1.5;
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
  scene, camera, blocks, player, get view() { return player.view; },
  get target() { return target; }, get selected() { return HOT[selected]; },
  setBlock, rebuild, teleport(x, y, z) { player.x = x; player.y = y; player.z = z; player.vy = 0; }
};