import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const canvas = document.getElementById('c');
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  document.getElementById('fallback').hidden = false;
  throw err;
}
const small = Math.min(innerWidth, innerHeight) < 700;
renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.0 : 1.25));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = false;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9ec6e2);
scene.fog = new THREE.Fog(0x9ec6e2, 360, 1000);

const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.5, 2500);
camera.position.set(120, 115, 160);


scene.add(new THREE.HemisphereLight(0xffffff, 0x60704f, 1.7));
const sun = new THREE.DirectionalLight(0xfff1d4, 2.3);
sun.position.set(140, 220, 90);
sun.castShadow = false;
sun.shadow.mapSize.set(512, 512);
sun.shadow.camera.left = -320; sun.shadow.camera.right = 320;
sun.shadow.camera.top = 320; sun.shadow.camera.bottom = -320;
sun.shadow.camera.far = 700;
sun.shadow.bias = -0.0006;
scene.add(sun);

/* ---------- textures ---------- */
function noiseTex(base, speck, size = 128) {
  const cnv = document.createElement('canvas');
  cnv.width = cnv.height = size;
  const ctx = cnv.getContext('2d');
  ctx.fillStyle = base; ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < size * 3; i++) {
    ctx.globalAlpha = 0.07 + Math.random() * 0.2;
    ctx.fillStyle = speck;
    ctx.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  ctx.globalAlpha = 1;
  const t = new THREE.CanvasTexture(cnv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const grassTex = noiseTex('#7d945e', '#c8d69a'); grassTex.repeat.set(70, 70);

const MAT = {
  grass: new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 }),
  asphalt: new THREE.MeshStandardMaterial({ color: 0x4a4f55, roughness: 1 }),
  concrete: new THREE.MeshStandardMaterial({ color: 0x9a9382, roughness: 1 }),
  dirt: new THREE.MeshStandardMaterial({ color: 0xa58b68, roughness: 1 }),
};
const solidCache = new Map();
const solid = (c, r = 0.9, m = 0) => {
  const key = c + '|' + r + '|' + m;
  if (!solidCache.has(key)) solidCache.set(key, new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }));
  return solidCache.get(key);
};
const wallMats = [0xf0e2c4, 0xe5d2ae, 0xdcc6a5, 0xe9dfcd, 0xbfd9c6, 0xd8c0a2, 0xf3ecdb].map(c => solid(c));

function box(w, h, d, x, y, z, mat, cast = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = cast; m.receiveShadow = true;
  scene.add(m);
  return m;
}
function cyl(rt, rb, h, x, y, z, mat, seg = 12) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  scene.add(m); return m;
}

/* ---------- ground and roads ---------- */
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), MAT.grass);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

function ribbon(points, width, material, y = 0.06) {
  const pos = [], uv = [], idx = [];
  let dist = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    let tx = next[0] - prev[0], tz = next[1] - prev[1];
    const len = Math.hypot(tx, tz) || 1;
    tx /= len; tz /= len;
    const nx = -tz, nz = tx;
    pos.push(p[0] + nx * width / 2, y, p[1] + nz * width / 2);
    pos.push(p[0] - nx * width / 2, y, p[1] - nz * width / 2);
    if (i > 0) dist += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    uv.push(0, dist / 12, 1, dist / 12);
    if (i > 0) {
      const a = (i - 1) * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, material);
  m.receiveShadow = true;
  scene.add(m);
  return m;
}

const roads = {};
roads.highway = ribbon([[8, -520], [8, -220], [5, -60], [8, 40], [13, 520]], 14, MAT.asphalt);
roads.khalari = ribbon([[-520, 3], [-180, 2], [-40, 1], [60, 1], [520, 4]], 11, MAT.asphalt, 0.07);
roads.lane = ribbon([[-28, -22], [-45, -50], [-96, -55], [-136, -78], [-153, -108]], 6.4, MAT.concrete, 0.08);
roads.masjid = ribbon([[-28, -22], [-38, -32], [-43, -41]], 5, MAT.concrete, 0.09);
roads.maidan = ribbon([[-100, -55], [-170, -52], [-238, -62]], 4.2, MAT.dirt, 0.07);
roads.south = ribbon([[10, 22], [6, 90], [-8, 145], [-18, 230]], 7.5, MAT.concrete, 0.08);
ribbon([[-60, 150], [-10, 149], [70, 152]], 3.2, MAT.dirt, 0.07);

for (let z = -420; z < 420; z += 15) {
  const x = 8 + Math.sin(z / 210) * 2.5;
  box(0.35, 0.03, 5, x, 0.12, z, solid(0xe8e2c8), false);
}

/* ---------- river and bridge ---------- */
const waterMat = new THREE.MeshStandardMaterial({ color: 0x5aa7c8, roughness: 0.35, metalness: 0.1, transparent: true, opacity: 0.92 });
ribbon([[-520, 152], [-260, 149], [-20, 153], [220, 150], [520, 152]], 19, solid(0x8d8b70), 0.04);
const water = ribbon([[-520, 152], [-260, 149], [-20, 153], [220, 150], [520, 152]], 15, waterMat, 0.09);
box(13, 0.6, 34, -18, 0.9, 151, solid(0x9b9585));
[-24.5, -11.5].forEach(x => {
  box(0.4, 1.0, 34, x, 1.7, 151, solid(0xcfc7b4));
  for (let z = 137; z < 166; z += 5) box(0.3, 1.1, 0.3, x, 2.2, z, solid(0x8c8474));
});

/* ---------- houses ---------- */
const collisions = [];
function addHouse(x, z, w, d, h, mi, roof, gated) {
  const wall = wallMats[mi % wallMats.length];
  const t = 0.5, doorW = 3.0, doorH = 2.8;
  box(w, 0.35, d, x, 0.175, z, solid(0xb7a98f));
  box(w, h, t, x, h / 2 + 0.35, z - d / 2 + t / 2, wall);
  box(t, h, d, x - w / 2 + t / 2, h / 2 + 0.35, z, wall);
  box(t, h, d, x + w / 2 - t / 2, h / 2 + 0.35, z, wall);
  const seg = (w - doorW) / 2;
  box(seg, h, t, x - (doorW / 2 + seg / 2), h / 2 + 0.35, z + d / 2 - t / 2, wall);
  box(seg, h, t, x + (doorW / 2 + seg / 2), h / 2 + 0.35, z + d / 2 - t / 2, wall);
  if (h > doorH) box(doorW, h - doorH, t, x, doorH + 0.35 + (h - doorH) / 2, z + d / 2 - t / 2, wall);
  if (roof === 'tin') {
    const r = box(w + 0.9, 0.16, d + 0.9, x, h + 0.46, z, solid(0x7c8388, 0.7));
    r.rotation.z = 0.05;
  } else {
    box(w + 0.7, 0.28, d + 0.7, x, h + 0.49, z, solid(0xd8d1c1));
  }
  box(0.16, doorH, 0.16, x - doorW / 2, doorH / 2 + 0.35, z + d / 2 + 0.05, solid(0x6b4a35));
  box(0.16, doorH, 0.16, x + doorW / 2, doorH / 2 + 0.35, z + d / 2 + 0.05, solid(0x6b4a35));
  [-1, 1].forEach(s => {
    box(0.12, 1.1, 1.2, x + s * (w / 2 + 0.03), 2.8, z - d * 0.22, solid(0x5c7f90, 0.25));
    box(0.12, 1.1, 1.2, x + s * (w / 2 + 0.03), 2.8, z + d * 0.22, solid(0x5c7f90, 0.25));
  });
  if (gated) {
    const bx = w / 2 + 3.5, bz = d / 2 + 3.5, m = solid(0xd6ccb6);
    box(w + 7, 1.5, 0.5, x, 0.75, z - bz, m);
    box(0.5, 1.5, d + 7, x - bx, 0.75, z, m);
    box(0.5, 1.5, d + 7, x + bx, 0.75, z, m);
    box((w + 7) / 2 - 2, 1.5, 0.5, x - (bx / 2 + 1.6), 0.75, z + bz, m);
    box((w + 7) / 2 - 2, 1.5, 0.5, x + (bx / 2 + 1.6), 0.75, z + bz, m);
  }
  const hh = h + 0.6;
  collisions.push({ minX: x - w / 2 - 0.2, maxX: x + w / 2 + 0.2, minZ: z - d / 2 - 0.2, maxZ: z - d / 2 + t + 0.2, h: hh });
  collisions.push({ minX: x - w / 2 - 0.2, maxX: x - w / 2 + t + 0.2, minZ: z - d / 2, maxZ: z + d / 2, h: hh });
  collisions.push({ minX: x + w / 2 - t - 0.2, maxX: x + w / 2 + 0.2, minZ: z - d / 2, maxZ: z + d / 2, h: hh });
  collisions.push({ minX: x - w / 2 - 0.2, maxX: x - doorW / 2 + 0.2, minZ: z + d / 2 - t - 0.2, maxZ: z + d / 2 + 0.2, h: hh });
  collisions.push({ minX: x + doorW / 2 - 0.2, maxX: x + w / 2 + 0.2, minZ: z + d / 2 - t - 0.2, maxZ: z + d / 2 + 0.2, h: hh });
}

let seed = 20261130;
function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }

for (let i = 0; i < 46; i++) {
  const x = -28 - rnd() * 205;
  const z = -12 - rnd() * 130;
  if (Math.hypot(x + 42, z + 36) < 34) continue;
  if (Math.hypot(x + 152, z + 118) < 42) continue;
  if (z > -62 && z < -48 && x < -40 && x > -165) continue;
  addHouse(x, z, 10 + rnd() * 8, 9 + rnd() * 6, 4.2 + rnd() * 4,
    Math.floor(rnd() * wallMats.length), rnd() > 0.5 ? 'tin' : 'flat', rnd() > 0.55);
}
for (let i = 0; i < 12; i++) {
  const x = -75 + rnd() * 155;
  const z = 45 + rnd() * 85;
  addHouse(x, z, 10 + rnd() * 7, 9 + rnd() * 5, 4 + rnd() * 3.5,
    Math.floor(rnd() * wallMats.length), rnd() > 0.6 ? 'tin' : 'flat', false);
}

/* ---------- trees and poles ---------- */
function tree(x, z, s = 1) {
  cyl(0.28 * s, 0.38 * s, 3 * s, x, 1.5 * s, z, solid(0x6f5238));
  const g1 = new THREE.Mesh(new THREE.SphereGeometry(2.1 * s, 10, 8), solid(0x4f7c46));
  g1.position.set(x, 4.3 * s, z); g1.castShadow = true; scene.add(g1);
  const g2 = new THREE.Mesh(new THREE.SphereGeometry(1.5 * s, 10, 8), solid(0x639459));
  g2.position.set(x + 0.8 * s, 5.2 * s, z - 0.4 * s); g2.castShadow = true; scene.add(g2);
}
const poleTops = [];
function pole(x, z) {
  cyl(0.16, 0.2, 8, x, 4, z, solid(0x8c887d));
  box(2.8, 0.16, 0.16, x, 7.3, z, solid(0x7b776c));
  poleTops.push(new THREE.Vector3(x, 7.5, z));
}
for (let z = -300; z <= 300; z += 55) { pole(23, z); tree(30, z + 18, 0.9); }
for (let x = -250; x <= 250; x += 65) pole(x, 14);
for (let x = -230; x <= -40; x += 45) tree(x, -30 - rnd() * 12, 0.8 + rnd() * 0.5);
const wireMat = new THREE.LineBasicMaterial({ color: 0x4b4b48 });
function wires(list) {
  for (let i = 1; i < list.length; i++) {
    const a = list[i - 1], b = list[i];
    const mid = a.clone().lerp(b, 0.5); mid.y -= 0.9;
    const g = new THREE.BufferGeometry().setFromPoints([a, mid, b]);
    scene.add(new THREE.Line(g, wireMat));
  }
}
wires(poleTops.filter(p => p.z !== 14));
wires(poleTops.filter(p => p.z === 14));

/* ---------- masjid ---------- */
const MO = { x: -42, z: -36 };
box(42, 0.12, 32, MO.x + 2, 0.08, MO.z + 6, solid(0xcfc7b3), false);
box(30, 0.5, 22, MO.x, 0.25, MO.z, solid(0xb8ae96));
box(24, 0.06, 16, MO.x, 0.55, MO.z, solid(0x1f7b5c), false);
const mw = solid(0xf2efe3), mt = 0.6, mdW = 3.4, mdH = 3.2;
box(28, 7, mt, MO.x, 4, MO.z - 10 + mt / 2, mw);
box(mt, 7, 20, MO.x - 14 + mt / 2, 4, MO.z, mw);
box(mt, 7, 20, MO.x + 14 - mt / 2, 4, MO.z, mw);
const mseg = (28 - mdW) / 2;
box(mseg, 7, mt, MO.x - (mdW / 2 + mseg / 2), 4, MO.z + 10 - mt / 2, mw);
box(mseg, 7, mt, MO.x + (mdW / 2 + mseg / 2), 4, MO.z + 10 - mt / 2, mw);
box(mdW, 7 - mdH, mt, MO.x, mdH + 0.35 + (7 - mdH) / 2, MO.z + 10 - mt / 2, mw);
box(28.6, 0.45, 20.6, MO.x, 7.55, MO.z, solid(0x2e8b6b));
box(29, 0.35, 21, MO.x, 7.95, MO.z, solid(0xe2ddd0));
const dome = new THREE.Mesh(new THREE.SphereGeometry(4.1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), solid(0x2e8b6b, 0.6));
dome.position.set(MO.x, 8.1, MO.z); dome.castShadow = true; scene.add(dome);
cyl(0.5, 0.5, 1.6, MO.x, 12.1, MO.z, solid(0xd9c66a));
cyl(1.7, 1.9, 14, MO.x + 11, 7.5, MO.z - 8, solid(0xf2efe3));
cyl(2.2, 2.2, 0.4, MO.x + 11, 14.6, MO.z - 8, solid(0x2e8b6b));
const spire = new THREE.Mesh(new THREE.ConeGeometry(1.9, 3, 14), solid(0x2e8b6b));
spire.position.set(MO.x + 11, 16.2, MO.z - 8); spire.castShadow = true; scene.add(spire);
box(6, 0.06, 14, MO.x, 0.16, MO.z + 12, solid(0x1f7b5c), false);
box(0.5, 3.2, 0.5, MO.x - 14, 1.6, MO.z + 14, solid(0xeee7d5));
box(0.5, 3.2, 0.5, MO.x + 14, 1.6, MO.z + 14, solid(0xeee7d5));
collisions.push({ minX: MO.x - 15, maxX: MO.x + 15, minZ: MO.z - 11, maxZ: MO.z - 9.2, h: 8.5 });
collisions.push({ minX: MO.x - 15, maxX: MO.x - 13.2, minZ: MO.z - 11, maxZ: MO.z + 11, h: 8.5 });
collisions.push({ minX: MO.x + 13.2, maxX: MO.x + 15, minZ: MO.z - 11, maxZ: MO.z + 11, h: 8.5 });
collisions.push({ minX: MO.x - 15, maxX: MO.x - mdW / 2, minZ: MO.z + 9.2, maxZ: MO.z + 11, h: 8.5 });
collisions.push({ minX: MO.x + mdW / 2, maxX: MO.x + 15, minZ: MO.z + 9.2, maxZ: MO.z + 11, h: 8.5 });

/* ---------- Ahsan Home ---------- */
const AH = { x: -152, z: -118 };
let gateClosed = true;
box(50, 0.14, 44, AH.x, 0.07, AH.z, solid(0xc8c5ad), false);
const fence = solid(0xd9d1bd);
box(50, 2.2, 0.55, AH.x, 1.1, AH.z - 22, fence);
box(0.55, 2.2, 44, AH.x - 25, 1.1, AH.z, fence);
box(0.55, 2.2, 44, AH.x + 25, 1.1, AH.z, fence);
box(19, 2.2, 0.55, AH.x - 15.5, 1.1, AH.z + 22, fence);
box(19, 2.2, 0.55, AH.x + 15.5, 1.1, AH.z + 22, fence);
[[-26, -23], [26, -23], [-26, 23], [26, 23], [-6, 23], [6, 23]].forEach(([dx, dz]) => {
  box(1.1, 3.2, 1.1, AH.x + dx, 1.6, AH.z + dz, solid(0xe8e0cd));
});
// compound walls with a real gate opening
collisions.push({ minX: AH.x - 25, maxX: AH.x + 25, minZ: AH.z - 22.4, maxZ: AH.z - 21.4, h: 2.8 });
collisions.push({ minX: AH.x - 25.4, maxX: AH.x - 24.4, minZ: AH.z - 22, maxZ: AH.z + 22, h: 2.8 });
collisions.push({ minX: AH.x + 24.4, maxX: AH.x + 25.4, minZ: AH.z - 22, maxZ: AH.z + 22, h: 2.8 });
collisions.push({ minX: AH.x - 25, maxX: AH.x - 6.2, minZ: AH.z + 21.4, maxZ: AH.z + 22.4, h: 2.8 });
collisions.push({ minX: AH.x + 6.2, maxX: AH.x + 25, minZ: AH.z + 21.4, maxZ: AH.z + 22.4, h: 2.8 });
// two swinging iron gate leaves
const iron = solid(0x1f2428, 0.5, 0.5);
function gbox(parent, w, h, d, x, y, z, m) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z); mesh.castShadow = true; parent.add(mesh); return mesh;
}
const hingeL = new THREE.Group(), hingeR = new THREE.Group();
hingeL.position.set(AH.x - 6.2, 0, AH.z + 22);
hingeR.position.set(AH.x + 6.2, 0, AH.z + 22);
scene.add(hingeL); scene.add(hingeR);
function gateLeaf(parent, dir) {
  gbox(parent, 0.7, 4.2, 0.7, 0, 2.1, 0, iron);
  for (let i = 0; i < 4; i++) {
    const gx = dir * (0.7 + i * 1.5);
    gbox(parent, 0.16, 3.6, 0.16, gx, 2.0, 0, iron);
    [1.3, 2.4, 3.2].forEach((gy, k) =>
      gbox(parent, 0.34, 0.34, 0.1, gx, gy, 0.06, solid([0xc9563f, 0x4a86b8, 0xe6e0cf][k], 0.4)));
  }
  gbox(parent, 6.2, 0.3, 0.3, dir * 3.1, 3.9, 0, iron);
  gbox(parent, 6.2, 0.25, 0.25, dir * 3.1, 0.4, 0, iron);
}
gateLeaf(hingeL, 1); gateLeaf(hingeR, -1);
// bigger mint house + rooms
addHouse(AH.x - 8, AH.z - 8, 24, 18, 7.2, 4, 'flat', false);
addHouse(AH.x + 14, AH.z - 11, 14, 12, 5.2, 3, 'tin', false);
addHouse(AH.x + 10, AH.z + 9, 12, 10, 4.6, 6, 'flat', false);
// red truck outside
box(6.4, 2.8, 2.5, AH.x + 9, 2.0, AH.z + 30, solid(0xc0392b, 0.6));
box(3.0, 2.3, 2.4, AH.x + 3.3, 1.85, AH.z + 30, solid(0xd44a37, 0.6));
box(2.6, 1.0, 2.2, AH.x + 2.9, 2.7, AH.z + 30, solid(0x8fb7c4, 0.2, 0.2));
[-1, 1].forEach(s => [-1, 1].forEach(t => {
  const w = cyl(0.75, 0.75, 0.4, AH.x + 4.5 + s * 3.3, 0.75, AH.z + 30 + t * 1.3, solid(0x242424), 14);
  w.rotation.x = Math.PI / 2;
}));
// blue tarp shop
[[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([dx, dz]) =>
  box(0.18, 3, 0.18, AH.x + 22 + dx * 3, 1.5, AH.z + 20 + dz * 2.4, solid(0x8d8779)));
box(6.6, 0.12, 5.4, AH.x + 22, 3.1, AH.z + 20, solid(0x2a6fb0, 0.8));
box(5.5, 0.9, 1.2, AH.x + 22, 0.5, AH.z + 20, solid(0xa8875f));
// flags
[[AH.x - 16, AH.z + 24, 0x2e8b57], [AH.x - 13, AH.z + 26, 0xe7c53b], [AH.x + 17, AH.z + 25, 0x3b6fc4]].forEach(([x, z, c]) => {
  cyl(0.1, 0.12, 9, x, 4.5, z, solid(0xddd8c8));
  const f = box(2.4, 1.3, 0.05, x + 1.2, 8, z, solid(c, 0.9));
  f.rotation.y = 0.1;
});
tree(AH.x - 30, AH.z - 4, 1.5);
tree(AH.x - 24, AH.z + 12, 1.1);


/* ---------- maidan ---------- */
const MD = { x: -238, z: -60 };
const field = new THREE.Mesh(new THREE.PlaneGeometry(150, 105), new THREE.MeshStandardMaterial({ map: grassTex, color: 0xb9d39a, roughness: 1 }));
field.rotation.x = -Math.PI / 2; field.position.set(MD.x, 0.04, MD.z); field.receiveShadow = true; scene.add(field);
for (let i = 0; i < 16; i++) tree(MD.x - 68 + rnd() * 136, MD.z - 48 + rnd() * 96, 0.6 + rnd() * 0.5);
box(4, 2.4, 3, MD.x + 30, 1.2, MD.z + 18, solid(0xe4d7b6));
box(4.4, 0.14, 3.4, MD.x + 30, 2.5, MD.z + 18, solid(0x3577ad));
box(0.2, 3, 0.2, MD.x - 24, 1.5, MD.z - 12, solid(0xe4e0d2));
box(0.2, 3, 0.2, MD.x + 24, 1.5, MD.z - 12, solid(0xe4e0d2));
box(48, 0.16, 0.16, MD.x, 3, MD.z - 12, solid(0xe4e0d2));

/* ---------- player character ---------- */
function part(geo, mat, parent, x, y, z, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow; m.receiveShadow = shadow;
  parent.add(m);
  return m;
}
const skin  = solid(0xd8a07a, 0.85);
const shirt = solid(0x2f6f9e, 0.85);
const pants = solid(0x39424d, 0.9);
const shoe  = solid(0x22262a, 0.9);
const hair  = solid(0x2b211c, 0.9);

const character = new THREE.Group();
scene.add(character);
const body = new THREE.Group();
character.add(body);
part(new THREE.BoxGeometry(1.1, 1.5, 0.65), shirt, body, 0, 2.2, 0);
part(new THREE.CylinderGeometry(0.16, 0.16, 0.25, 10), skin, body, 0, 2.92, 0);
part(new THREE.SphereGeometry(0.48, 16, 12), skin, body, 0, 3.3, 0);
part(new THREE.SphereGeometry(0.5, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), hair, body, 0, 3.46, 0);

const arms = [];
for (const s of [-1, 1]) {
  const pivot = new THREE.Group();
  pivot.position.set(s * 0.72, 2.75, 0);
  body.add(pivot);
  part(new THREE.CylinderGeometry(0.16, 0.14, 0.95, 10), shirt, pivot, 0, -0.48, 0);
  const elbow = new THREE.Group();
  elbow.position.y = -0.95;
  pivot.add(elbow);
  part(new THREE.CylinderGeometry(0.13, 0.12, 0.85, 10), skin, elbow, 0, -0.42, 0);
  arms.push({ pivot, elbow });
}
const legs = [];
for (const s of [-1, 1]) {
  const pivot = new THREE.Group();
  pivot.position.set(s * 0.3, 1.45, 0);
  body.add(pivot);
  part(new THREE.CylinderGeometry(0.2, 0.17, 0.95, 10), pants, pivot, 0, -0.45, 0);
  part(new THREE.CylinderGeometry(0.16, 0.15, 0.85, 10), pants, pivot, 0, -0.95, 0);
  part(new THREE.BoxGeometry(0.38, 0.2, 0.65), shoe, pivot, 0, -1.33, -0.12);
  legs.push(pivot);
}

// Always-visible outline: third person me deewar ke peeche bhi insaan chhupa nahi.
const ghostMat = new THREE.MeshBasicMaterial({
  color: 0x123844, transparent: true, opacity: 0.42,
  depthTest: false, depthWrite: false
});
const ghost = new THREE.Group();
ghost.renderOrder = 999;
scene.add(ghost);
part(new THREE.BoxGeometry(1.22, 1.62, 0.78), ghostMat, ghost, 0, 2.2, 0, false);
part(new THREE.SphereGeometry(0.52, 12, 10), ghostMat, ghost, 0, 3.3, 0, false);
[-1, 1].forEach(s => {
  const g = new THREE.Group(); g.position.set(s * 0.72, 2.75, 0); ghost.add(g);
  part(new THREE.CylinderGeometry(0.21, 0.19, 2.2, 8), ghostMat, g, 0, -1.1, 0, false);
});
[-1, 1].forEach(s => {
  const g = new THREE.Group(); g.position.set(s * 0.3, 1.45, 0); ghost.add(g);
  part(new THREE.CylinderGeometry(0.25, 0.21, 2.2, 8), ghostMat, g, 0, -1.1, 0, false);
});
ghost.visible = false;
character.scale.setScalar(0.45);
ghost.scale.setScalar(0.45);
const blob = new THREE.Mesh(
  new THREE.CircleGeometry(0.85, 18),
  new THREE.MeshBasicMaterial({ color: 0x1b241d, transparent: true, opacity: 0.28, depthWrite: false })
);
blob.rotation.x = -Math.PI / 2;
scene.add(blob);

/* ---------- collision ---------- */
function blocked(x, z) {
  if (Math.abs(x) > 480 || Math.abs(z) > 480) return true;
  if (z > 143 && z < 161 && !(x > -27 && x < -9)) return true;
  if (gateClosed && x > AH.x - 6.5 && x < AH.x + 6.5 && z > AH.z + 21.3 && z < AH.z + 22.7) return true;
  for (const c of collisions) {
    if (x > c.minX - 0.35 && x < c.maxX + 0.35 && z > c.minZ - 0.35 && z < c.maxZ + 0.35) return true;
  }
  return false;
}

/* ---------- merged static chunks + distance culling ---------- */
const buckets = new Map();
for (const obj of [...scene.children]) {
  if (!obj.isMesh || obj === character || obj === ghost) continue;
  if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
  const bb = obj.geometry.boundingBox;
  if (bb.max.x - bb.min.x > 90 || bb.max.z - bb.min.z > 90) continue;
  const cx = Math.floor(obj.position.x / 60), cz = Math.floor(obj.position.z / 60);
  const key = cx + ':' + cz;
  if (!buckets.has(key)) {
    const g = new THREE.Group();
    g.userData.center = new THREE.Vector3(cx * 60 + 30, 0, cz * 60 + 30);
    g.userData.geos = new Map();
    scene.add(g);
    buckets.set(key, g);
  }
  const bucket = buckets.get(key);
  obj.updateMatrixWorld(true);
  const geo = obj.geometry.clone();
  geo.applyMatrix4(obj.matrixWorld);
  const matId = obj.material.uuid;
  if (!bucket.userData.geos.has(matId)) bucket.userData.geos.set(matId, { mat: obj.material, list: [] });
  bucket.userData.geos.get(matId).list.push(geo);
  scene.remove(obj);
}
for (const g of buckets.values()) {
  for (const { mat, list } of g.userData.geos.values()) {
    let merged = null;
    try { merged = mergeGeometries(list, false); } catch (err) { merged = null; }
    if (merged) {
      g.add(new THREE.Mesh(merged, mat));
      list.forEach(geo => geo.dispose());
    } else {
      list.forEach(geo => g.add(new THREE.Mesh(geo, mat)));
    }
  }
  delete g.userData.geos;
}
function updateCulling(px, pz) {
  const R2 = 150 * 150;
  for (const g of buckets.values()) {
    const dx = g.userData.center.x - px, dz = g.userData.center.z - pz;
    g.visible = dx * dx + dz * dz < R2;
  }
}

/* ---------- state + input ---------- */
const player = { x: -18, z: -12, y: 0, vy: 0, yaw: 0, view: 'third', dist: 10, run: false };
let camYaw = 0, camPitch = 0.35;
let animT = 0, grounded = true;
const keys = Object.create(null);
let dragging = false, lastX = 0, lastY = 0;

function resetPlayer() {
  player.x = -18; player.z = -12; player.y = 0; player.vy = 0;
  player.dist = 10; camYaw = 0; camPitch = 0.35; grounded = true;
}
function setView(v) {
  player.view = v === 'first' ? 'first' : 'third';
  character.visible = player.view === 'third';
  if (player.view === 'first') ghost.visible = false;
}

canvas.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; lastY = e.clientY; });
window.addEventListener('pointerup', () => { dragging = false; });
window.addEventListener('pointermove', e => {
  if (!dragging) return;
  camYaw -= (e.clientX - lastX) * 0.005;
  camPitch = Math.max(-1.5, Math.min(1.5, camPitch - (e.clientY - lastY) * 0.005));
  lastX = e.clientX; lastY = e.clientY;
});
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  player.dist = Math.max(4, Math.min(28, player.dist + e.deltaY * 0.01));
}, { passive: false });
canvas.addEventListener('dblclick', () => setView(player.view === 'third' ? 'first' : 'third'));

window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  if (e.code === 'KeyV') setView(player.view === 'third' ? 'first' : 'third');
  if (e.code === 'KeyR') resetPlayer();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

/* ---------- animation + movement ---------- */
function animateCharacter(dt, moving) {
  animT += dt * (player.run ? 13 : 7.5);
  const swing = moving ? Math.sin(animT) * (player.run ? 0.95 : 0.55) : 0;
  legs[0].rotation.x = swing;
  legs[1].rotation.x = -swing;
  arms[0].pivot.rotation.x = -swing * 0.75;
  arms[1].pivot.rotation.x = swing * 0.75;
  const bend = 0.3 + (player.run ? 0.9 : 0.15) + (moving ? Math.abs(swing) * 0.25 : 0);
  arms[0].elbow.rotation.x = -bend;
  arms[1].elbow.rotation.x = -bend;
  if (!grounded) {
    legs[0].rotation.x = -0.65; legs[1].rotation.x = 0.35;
    arms[0].pivot.rotation.x = -1.25; arms[1].pivot.rotation.x = -1.25;
    arms[0].elbow.rotation.x = -0.4; arms[1].elbow.rotation.x = -0.4;
  }
  const bob = moving
    ? Math.abs(Math.sin(animT)) * (player.run ? 0.16 : 0.08)
    : Math.abs(Math.sin(performance.now() * 0.0022)) * 0.02;
  body.position.y = bob + Math.max(0, player.y) * 0.06;
  character.position.set(player.x, player.y, player.z);
  character.rotation.y = player.yaw;
  ghost.position.copy(character.position);
  ghost.rotation.copy(character.rotation);
}

function movePlayer(dt) {
  const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const moving = f !== 0 || s !== 0;
  player.run = !!(keys.ShiftLeft || keys.ShiftRight);
  let dx = 0, dz = 0;
  if (moving) {
    const len = Math.hypot(f, s);
    dx = (-Math.sin(camYaw) * f + Math.cos(camYaw) * s) / len;
    dz = (-Math.cos(camYaw) * f - Math.sin(camYaw) * s) / len;
    player.yaw = Math.atan2(-dx, -dz);
  }
  const speed = (player.run ? 16 : 8) * dt;
  if (dx || dz) {
    if (!blocked(player.x + dx * speed, player.z)) player.x += dx * speed;
    if (!blocked(player.x, player.z + dz * speed)) player.z += dz * speed;
  }
  if (keys.Space && grounded) { player.vy = 9.5; grounded = false; }
  if (!grounded) {
    player.vy -= 24 * dt;
    player.y += player.vy * dt;
    if (player.y <= 0) { player.y = 0; player.vy = 0; grounded = true; }
  }
  animateCharacter(dt, moving);
}

function updateCamera() {
  if (player.view === 'first') {
    const fpPitch = Math.max(-1.5, Math.min(1.5, camPitch - 0.35));
    camera.position.set(player.x, player.y + 1.55, player.z);
    const dir = new THREE.Vector3(
      -Math.sin(camYaw) * Math.cos(fpPitch),
      Math.sin(fpPitch),
      -Math.cos(camYaw) * Math.cos(fpPitch)
    );
    camera.lookAt(camera.position.clone().add(dir));
    return;
  }
  let d = player.dist;
  const ux = Math.sin(camYaw) * Math.cos(camPitch);
  const uz = Math.cos(camYaw) * Math.cos(camPitch);
  const clear = dist => {
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      if (blocked(player.x + ux * dist * t, player.z + uz * dist * t)) return false;
    }
    return true;
  };
  while (d > 1.0 && !clear(d)) d -= 0.5;
  if (!clear(d)) {
    let roof = 3;
    for (const c of collisions) {
      if (player.x > c.minX - 1 && player.x < c.maxX + 1 && player.z > c.minZ - 1 && player.z < c.maxZ + 1) {
        roof = Math.max(roof, c.h || 3);
      }
    }
    camera.position.set(player.x, player.y + roof + 5, player.z + 0.01);
    camera.lookAt(player.x, player.y + 1.45, player.z);
    ghost.visible = true;
    return;
  }
  const h = Math.max(player.y + 1.1, player.y + 1.6 + Math.sin(camPitch) * d);
  camera.position.set(player.x + ux * d, h, player.z + uz * d);
  camera.lookAt(player.x, player.y + 1.45, player.z);
  ghost.visible = d < player.dist - 0.3;
}

/* ---------- loop ---------- */
let last = performance.now();
let dynRatio = Math.min(devicePixelRatio, small ? 1.0 : 1.25);
let fpsAcc = 0, fpsCount = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  const nearGate = Math.hypot(player.x - AH.x, player.z - (AH.z + 22)) < 10;
  gateClosed = !nearGate;
  hingeL.rotation.y += ((nearGate ? -Math.PI / 2 : 0) - hingeL.rotation.y) * Math.min(1, dt * 5);
  hingeR.rotation.y += ((nearGate ? Math.PI / 2 : 0) - hingeR.rotation.y) * Math.min(1, dt * 5);
  blob.position.set(player.x, player.y + 0.03, player.z);
  updateCulling(player.x, player.z);
  fpsAcc += dt; fpsCount++;
  if (fpsCount >= 45) {
    const avg = fpsAcc / fpsCount;
    if (avg > 0.028 && dynRatio > 0.65) { dynRatio = Math.max(0.65, dynRatio - 0.15); renderer.setPixelRatio(dynRatio); }
    else if (avg < 0.019 && dynRatio < Math.min(devicePixelRatio, small ? 1.0 : 1.25)) { dynRatio += 0.1; renderer.setPixelRatio(dynRatio); }
    fpsAcc = 0; fpsCount = 0;
  }
  movePlayer(dt);
  updateCamera();
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(dynRatio);
  renderer.setSize(innerWidth, innerHeight);
});
addEventListener('pagehide', () => {
  scene.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
      if (m.map) m.map.dispose();
      m.dispose();
    });
  });
  renderer.dispose();
});

window.HUTAP = {
  scene, camera, roads, collisions, character, blocked,
  setView, resetPlayer,
  teleport(x, z) { player.x = x; player.z = z; player.y = 0; player.vy = 0; grounded = true; },
  get view() { return player.view; },
  get position() { return { x: player.x, y: player.y, z: player.z }; },
  get gateClosed() { return gateClosed; },
  get gateAngle() { return hingeL.rotation.y; }
};