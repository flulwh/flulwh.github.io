/*
 * flulwh's world — 一个低多边形黄昏小世界
 * 设计参考 brunosimon/folio-2025：低多边形越野车、暖色灯塔、手写标签与菜单面板。
 * 场景全部程序化生成，依赖本地 vendor/three.module.min.js（three r187）。
 */

import * as THREE from './vendor/three.module.min.js';

const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/* ---------- shared textures ---------- */

function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,250,235,1)');
  grad.addColorStop(0.22, 'rgba(255,214,140,0.72)');
  grad.addColorStop(0.55, 'rgba(255,160,90,0.22)');
  grad.addColorStop(1, 'rgba(255,140,80,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBoardTexture(lines, opts = {}) {
  const w = 1024;
  const h = opts.height || 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = opts.bg || '#241d2e';
  g.fillRect(0, 0, w, h);
  // faint paper grain
  for (let i = 0; i < 900; i += 1) {
    g.fillStyle = 'rgba(255,255,255,' + (Math.random() * 0.03).toFixed(3) + ')';
    g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
  g.strokeStyle = 'rgba(255,255,255,0.55)';
  g.lineWidth = 6;
  g.strokeRect(26, 26, w - 52, h - 52);
  g.strokeStyle = 'rgba(255,255,255,0.2)';
  g.lineWidth = 2;
  g.strokeRect(42, 42, w - 84, h - 84);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let y = opts.titleY || 150;
  g.fillStyle = '#ffffff';
  g.font = '500 ' + (opts.titleSize || 150) + 'px "Pally", "Segoe Print", "Comic Sans MS", cursive';
  g.fillText(opts.title || 'FOLIO', w / 2, y);
  y += (opts.titleSize || 150) * 0.62;
  if (opts.sub) {
    g.fillStyle = '#ffcf8a';
    g.font = '700 30px "Nunito", "Courier New", monospace';
    g.fillText(opts.sub, w / 2, y);
    y += 62;
  }
  if (lines && lines.length) {
    g.font = '700 38px "Nunito", "Courier New", monospace';
    lines.forEach((line, i) => {
      g.fillStyle = i === 0 ? '#ffb45a' : 'rgba(255,255,255,0.86)';
      g.fillText(line, w / 2, y + 26 + i * 52);
    });
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makePageTexture(side) {
  const w = 512;
  const h = 800;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#fff6e4');
  grad.addColorStop(1, '#f3dfc0');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(120,80,50,0.12)';
  for (let i = 0; i < 30; i += 1) g.fillRect(0, i * 30, w, 1);
  g.fillStyle = '#7c3b2a';
  g.textAlign = 'center';
  g.font = '500 92px "Pally", "Segoe Print", cursive';
  if (side === 'left') {
    g.fillText('FOLIO', w / 2, 170);
    g.font = '700 20px "Courier New", monospace';
    g.fillStyle = 'rgba(110,70,50,0.75)';
    g.fillText('A LOCAL-FIRST READER', w / 2, 226);
    g.fillStyle = 'rgba(110,70,50,0.4)';
    for (let i = 0; i < 9; i += 1) g.fillRect(88, 300 + i * 38, w - 176 - (i % 3) * 40, 6);
  } else {
    g.fillStyle = 'rgba(110,70,50,0.42)';
    for (let i = 0; i < 12; i += 1) g.fillRect(84, 150 + i * 38, w - 168 - (i % 3) * 46, 6);
    g.font = '700 20px "Courier New", monospace';
    g.fillStyle = 'rgba(110,70,50,0.6)';
    g.fillText('— 01 —', w / 2, h - 74);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/* ---------- world helpers ---------- */

function terrainHeight(r) {
  return 0;
}

function buildTerrain() {
  const rings = [0.01, 4.9, 6.2, 8, 10, 12, 14, 15.6, 16.8, 18.2, 20, 22.5, 25.5, 29, 34, 40, 48, 58, 70, 84];
  const seg = 72;
  const pos = [];
  const idx = [];
  const H = (r, th) => {
    if (r <= 16.8) return 0;
    const k = smoothstep(16.8, 26, r);
    let h = k * (1.5 + 1.1 * Math.sin(th * 3 + 0.7) + 0.8 * Math.sin(th * 6 + 2.0) + 0.45 * Math.sin(th * 11 + r * 0.25));
    if (r > 30) h += (r - 30) * 0.12 * (0.8 + 0.5 * Math.sin(th * 4 + 1.1));
    return Math.max(-0.25, h);
  };
  for (let i = 0; i < rings.length; i += 1) {
    const r = rings[i];
    for (let j = 0; j < seg; j += 1) {
      const a = (j / seg) * TAU;
      pos.push(Math.cos(a) * r, H(r, a), Math.sin(a) * r);
    }
  }
  for (let i = 0; i < rings.length - 1; i += 1) {
    for (let j = 0; j < seg; j += 1) {
      const a = i * seg + j;
      const b = i * seg + ((j + 1) % seg);
      const c = (i + 1) * seg + j;
      const d = (i + 1) * seg + ((j + 1) % seg);
      idx.push(a, c, b, b, c, d);
    }
  }
  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const flat = geo.toNonIndexed();
  geo.dispose();
  flat.computeVertexNormals();
  const p = flat.attributes.position;
  const colors = new Float32Array(p.count * 3);
  const clay = new THREE.Color(0xe17e59);
  const clayDark = new THREE.Color(0xcf6a58);
  const grass = new THREE.Color(0xc9a54c);
  const amber = new THREE.Color(0xd0944e);
  const mauve = new THREE.Color(0xa45b82);
  const terra = new THREE.Color(0xde7650);
  const tmp = new THREE.Color();
  for (let f = 0; f < p.count; f += 3) {
    const cx = (p.getX(f) + p.getX(f + 1) + p.getX(f + 2)) / 3;
    const cy = (p.getY(f) + p.getY(f + 1) + p.getY(f + 2)) / 3;
    const cz = (p.getZ(f) + p.getZ(f + 1) + p.getZ(f + 2)) / 3;
    const r = Math.hypot(cx, cz);
    const th = Math.atan2(cz, cx);
    const n = Math.sin(cx * 0.32 + 1.3) * Math.sin(cz * 0.27 + 0.6) + 0.55 * Math.sin(cx * 0.85 + cz * 0.62 + 2.0);
    if (r < 16.8) {
      tmp.copy(clay).lerp(grass, smoothstep(0.05, 0.75, n) * 0.75);
      if (n < -0.35) tmp.lerp(clayDark, smoothstep(-0.35, -0.8, n) * 0.6);
      tmp.offsetHSL(0, 0, Math.sin(cx * 3.1 + cz * 2.3) * 0.02);
    } else {
      const k = smoothstep(17, 30, r);
      tmp.copy(clay).lerp(amber, k * 0.7).lerp(mauve, smoothstep(0.2, 0.9, Math.sin(th * 3 + 0.4)) * 0.45);
      tmp.lerp(terra, smoothstep(0.1, 3.0, cy) * 0.35);
      tmp.offsetHSL(0, 0, (((f * 0.137) % 1) - 0.5) * 0.05);
    }
    for (let k = 0; k < 3; k += 1) {
      colors[(f + k) * 3] = tmp.r;
      colors[(f + k) * 3 + 1] = tmp.g;
      colors[(f + k) * 3 + 2] = tmp.b;
    }
  }
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0, flatShading: true });
  const mesh = new THREE.Mesh(flat, mat);
  mesh.receiveShadow = true;
  return { mesh, H };
}

function buildRibbon(curve, width, y, color, opts = {}) {
  const N = opts.samples || 360;
  const pos = [];
  const idx = [];
  for (let i = 0; i < N; i += 1) {
    const t = i / N;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t);
    const len = Math.hypot(tan.x, tan.z) || 1;
    const ox = (-tan.z / len) * (width / 2);
    const oz = (tan.x / len) * (width / 2);
    pos.push(p.x + ox, y, p.z + oz, p.x - ox, y, p.z - oz);
  }
  for (let i = 0; i < N; i += 1) {
    const a = i * 2;
    const b = a + 1;
    const c = ((i + 1) % N) * 2;
    const d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

/* ---------- vehicle ---------- */

function buildVehicle(mats) {
  const vehicle = new THREE.Group();
  const chassis = new THREE.Group();
  vehicle.add(chassis);

  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = chassis) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  // body
  add(new THREE.BoxGeometry(1.88, 0.58, 3.2), mats.body, 0, 0.98, 0);
  add(new THREE.BoxGeometry(1.72, 0.26, 0.98), mats.bodyLight, 0, 1.34, 1.06);
  add(new THREE.BoxGeometry(0.95, 0.12, 0.62), mats.dark, 0, 1.5, 1.06);
  // cabin + roof
  add(new THREE.BoxGeometry(1.56, 0.8, 1.5), mats.body, 0, 1.8, -0.28);
  add(new THREE.BoxGeometry(1.5, 0.16, 1.34), mats.body, 0, 2.24, -0.3);
  // windows
  add(new THREE.BoxGeometry(1.36, 0.62, 0.06), mats.glass, 0, 1.86, 0.485, -0.34, 0, 0);
  add(new THREE.BoxGeometry(0.05, 0.46, 0.6), mats.glass, 0.79, 1.94, 0.05);
  add(new THREE.BoxGeometry(0.05, 0.46, 0.6), mats.glass, -0.79, 1.94, 0.05);
  add(new THREE.BoxGeometry(0.05, 0.46, 0.5), mats.glass, 0.79, 1.94, -0.62);
  add(new THREE.BoxGeometry(0.05, 0.46, 0.5), mats.glass, -0.79, 1.94, -0.62);
  add(new THREE.BoxGeometry(1.3, 0.44, 0.05), mats.glass, 0, 1.94, -1.035);
  // fenders / steps
  [[0.97, 1.12], [-0.97, 1.12], [0.97, -1.12], [-0.97, -1.12]].forEach(([x, z]) => {
    add(new THREE.BoxGeometry(0.34, 0.3, 1.36), mats.dark, x, 1.12, z);
  });
  add(new THREE.BoxGeometry(0.18, 0.12, 1.36), mats.dark, 1.02, 0.7, 0);
  add(new THREE.BoxGeometry(0.18, 0.12, 1.36), mats.dark, -1.02, 0.7, 0);
  // bumpers, grille
  add(new THREE.BoxGeometry(2.02, 0.36, 0.34), mats.dark, 0, 0.92, 1.78);
  add(new THREE.BoxGeometry(1.6, 0.08, 0.08), mats.dark, 0, 1.16, 1.84);
  add(new THREE.BoxGeometry(1.1, 0.26, 0.06), mats.dark2, 0, 1.06, 1.61);
  add(new THREE.BoxGeometry(2.0, 0.26, 0.28), mats.dark, 0, 0.86, -1.68);
  // mirrors
  add(new THREE.BoxGeometry(0.22, 0.12, 0.12), mats.dark, 1.0, 1.9, 0.42);
  add(new THREE.BoxGeometry(0.22, 0.12, 0.12), mats.dark, -1.0, 1.9, 0.42);
  // headlights + light bar
  add(new THREE.BoxGeometry(0.42, 0.16, 0.08), mats.headlight, 0.64, 1.12, 1.63);
  add(new THREE.BoxGeometry(0.42, 0.16, 0.08), mats.headlight, -0.64, 1.12, 1.63);
  add(new THREE.BoxGeometry(0.74, 0.09, 0.06), mats.headlight, 0, 1.29, 1.64);
  // taillights
  add(new THREE.BoxGeometry(0.3, 0.14, 0.06), mats.tail, 0.68, 1.06, -1.61);
  add(new THREE.BoxGeometry(0.3, 0.14, 0.06), mats.tail, -0.68, 1.06, -1.61);
  // roof rack
  add(new THREE.BoxGeometry(0.08, 0.08, 1.5), mats.dark, 0.72, 2.42, -0.32);
  add(new THREE.BoxGeometry(0.08, 0.08, 1.5), mats.dark, -0.72, 2.42, -0.32);
  add(new THREE.BoxGeometry(1.5, 0.08, 0.08), mats.dark, 0, 2.42, 0.38);
  add(new THREE.BoxGeometry(1.5, 0.08, 0.08), mats.dark, 0, 2.42, -1.0);
  // four roof lamps
  [-0.51, -0.17, 0.17, 0.51].forEach((x) => {
    add(new THREE.BoxGeometry(0.26, 0.16, 0.12), mats.roofLight, x, 2.56, 0.42);
    add(new THREE.BoxGeometry(0.3, 0.06, 0.16), mats.dark, x, 2.46, 0.42);
  });
  // spare tire on rear
  const spare = add(new THREE.CylinderGeometry(0.42, 0.42, 0.2, 12), mats.tire, 0, 1.3, -1.66, Math.PI / 2, 0, 0);
  spare.castShadow = false;
  add(new THREE.CylinderGeometry(0.2, 0.2, 0.22, 10), mats.rim, 0, 1.3, -1.67, Math.PI / 2, 0, 0);
  // antenna
  add(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 4), mats.dark, -0.62, 2.78, -0.9);

  // wheels on vehicle root so they stay on the ground
  const wheels = [];
  const tireGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.42, 14, 1);
  const rimGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.44, 10, 1);
  const hubGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.46, 8, 1);
  const lugGeo = new THREE.BoxGeometry(0.44, 0.12, 0.17);
  const wheelPos = [
    [0.93, 0.52, 1.12, true],
    [-0.93, 0.52, 1.12, true],
    [0.93, 0.52, -1.12, false],
    [-0.93, 0.52, -1.12, false],
  ];
  wheelPos.forEach(([x, y, z, front]) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    pivot.rotation.order = 'YXZ';
    const tire = new THREE.Mesh(tireGeo, mats.tire);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    pivot.add(tire);
    const rim = new THREE.Mesh(rimGeo, mats.rim);
    rim.rotation.z = Math.PI / 2;
    pivot.add(rim);
    const hub = new THREE.Mesh(hubGeo, mats.hub);
    hub.rotation.z = Math.PI / 2;
    pivot.add(hub);
    for (let k = 0; k < 10; k += 1) {
      const a = (k / 10) * TAU;
      const lug = new THREE.Mesh(lugGeo, mats.tire);
      lug.position.set(0, Math.cos(a) * 0.51, Math.sin(a) * 0.51);
      lug.rotation.x = a;
      pivot.add(lug);
    }
    pivot.userData.front = front;
    vehicle.add(pivot);
    wheels.push(pivot);
  });

  return { vehicle, chassis, wheels };
}

/* ---------- world builder ---------- */

function makeTree(mats, rand, scale = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 1.5, 6, 1), mats.trunk);
  trunk.position.y = 0.75;
  trunk.castShadow = true;
  g.add(trunk);
  const colors = [0x7b4bc9, 0xa45ad6, 0xc46b9d, 0x6a55c4, 0xe07d94];
  const n = 2 + Math.floor(rand() * 2);
  for (let i = 0; i < n; i += 1) {
    const mat = new THREE.MeshStandardMaterial({
      color: colors[Math.floor(rand() * colors.length)],
      roughness: 0.85,
      flatShading: true,
    });
    const canopy = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), mat);
    canopy.position.set((rand() - 0.5) * 0.5, 1.9 + i * 0.72, (rand() - 0.5) * 0.5);
    canopy.scale.set(0.95 + rand() * 0.5, 0.8 + rand() * 0.35, 0.95 + rand() * 0.5);
    canopy.rotation.set(rand() * 1.5, rand() * 3, rand() * 1.5);
    canopy.castShadow = true;
    g.add(canopy);
  }
  g.scale.setScalar(scale);
  return g;
}

function makeLantern(mats, glowTex, scale = 1) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.2, 6, 1), mats.post);
  pole.position.y = 1.1;
  pole.castShadow = true;
  g.add(pole);
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.38), mats.lantern);
  box.position.y = 2.36;
  g.add(box);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.26, 4), mats.post);
  cap.position.y = 2.71;
  cap.rotation.y = Math.PI / 4;
  g.add(cap);
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.5), mats.post);
  base.position.y = 2.1;
  g.add(base);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0xffc070, transparent: true, opacity: 0.7,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  halo.position.y = 2.36;
  halo.scale.set(2.4, 2.4, 1);
  g.add(halo);
  g.scale.setScalar(scale);
  return { group: g, halo };
}

export async function mountWorld(canvas, options = {}) {
  const host = canvas.parentElement || canvas;
  const reduceMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const fallback = () => {
    host.classList.add('no-webgl');
    return {
      fallback: true,
      setEntered() {},
      setMenuOpen() {},
      resetView() {},
      destroy() {},
    };
  };

  if (typeof window.WebGLRenderingContext === 'undefined') return fallback();

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: (window.devicePixelRatio || 1) < 1.5,
      alpha: true,
      powerPreference: 'high-performance',
    });
  } catch (err) {
    return fallback();
  }
  if (!renderer || !renderer.getContext()) return fallback();

  try {
    if (document.fonts && document.fonts.ready) {
      await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1400))]);
    }
  } catch (err) { /* fonts are optional */ }

  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = !reduceMotion;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xe08b84, 46, 104);

  const camera = new THREE.PerspectiveCamera(46, 1, 0.3, 320);
  camera.position.set(18, 12, 18);

  const glowTex = makeGlowTexture();
  const rand = rng(20261218);

  /* ---------- sky / sun ---------- */
  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(8.5, 28),
    new THREE.MeshBasicMaterial({ color: 0xffe2a8, fog: false, transparent: true, opacity: 0.96 })
  );
  sun.position.set(-74, 21, -62);
  sun.lookAt(0, 6, 0);
  scene.add(sun);
  const sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0xffb97a, transparent: true, opacity: 0.8,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  sunHalo.position.copy(sun.position);
  sunHalo.scale.set(62, 62, 1);
  scene.add(sunHalo);

  /* ---------- terrain ---------- */
  const terrain = buildTerrain();
  scene.add(terrain.mesh);
  const H = terrain.H;

  /* ---------- road ---------- */
  const curvePoints = [];
  const CP = 12;
  for (let i = 0; i < CP; i += 1) {
    const a = (i / CP) * TAU;
    const r = 12.7 + 1.55 * Math.sin(a * 3 + 0.4) + 0.45 * Math.sin(a * 5 + 1.1);
    curvePoints.push(new THREE.Vector3(Math.cos(a) * r, 0.05, Math.sin(a) * r));
  }
  const curve = new THREE.CatmullRomCurve3(curvePoints, true, 'catmullrom', 0.5);
  curve.arcLengthDivisions = 800;
  const roadLength = curve.getLength();
  scene.add(buildRibbon(curve, 3.9, 0.026, 0xbf5f58));
  scene.add(buildRibbon(curve, 2.7, 0.046, 0xf3b28e));
  // center dashes
  const dashCount = Math.floor(roadLength / 2.1);
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xffdfc0 });
  const dashMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.15, 0.02, 0.72), dashMat, dashCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < dashCount; i += 1) {
    const t = i / dashCount;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    dummy.position.set(p.x, 0.062, p.z);
    dummy.quaternion.setFromUnitVectors(FORWARD, tan);
    dummy.updateMatrix();
    dashMesh.setMatrixAt(i, dummy.matrix);
  }
  scene.add(dashMesh);

  // sampled road points for placement tests
  const roadSamples = curve.getSpacedPoints(220);
  const distToRoad = (x, z) => {
    let min = Infinity;
    for (let i = 0; i < roadSamples.length; i += 1) {
      const dx = roadSamples[i].x - x;
      const dz = roadSamples[i].z - z;
      const d = dx * dx + dz * dz;
      if (d < min) min = d;
    }
    return Math.sqrt(min);
  };

  /* ---------- pond ---------- */
  const pond = new THREE.Mesh(
    new THREE.CircleGeometry(4.7, 30),
    new THREE.MeshStandardMaterial({ color: 0x506fd6, roughness: 0.16, metalness: 0.35 })
  );
  pond.rotation.x = -Math.PI / 2;
  pond.position.y = 0.035;
  pond.receiveShadow = true;
  scene.add(pond);
  const pondRim = new THREE.Mesh(
    new THREE.RingGeometry(4.7, 5.25, 30),
    new THREE.MeshStandardMaterial({ color: 0xdca473, roughness: 0.9, flatShading: true })
  );
  pondRim.rotation.x = -Math.PI / 2;
  pondRim.position.y = 0.03;
  scene.add(pondRim);
  const padMat = new THREE.MeshStandardMaterial({ color: 0x7cc47a, roughness: 0.8, flatShading: true });
  [[1.6, 1.2, 0.5], [-2.3, -1.1, 0.38], [0.4, -2.8, 0.44], [-1.1, 2.6, 0.34], [2.9, -2.2, 0.3]].forEach(([x, z, s]) => {
    const pad = new THREE.Mesh(new THREE.CircleGeometry(s, 7), padMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(x, 0.065, z);
    scene.add(pad);
  });

  /* ---------- materials ---------- */
  const mats = {
    body: new THREE.MeshStandardMaterial({ color: 0xdd5334, roughness: 0.55, metalness: 0.08 }),
    bodyLight: new THREE.MeshStandardMaterial({ color: 0xe96b3f, roughness: 0.52, metalness: 0.06 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x3b2c3a, roughness: 0.8, metalness: 0.05, flatShading: true }),
    dark2: new THREE.MeshStandardMaterial({ color: 0x271f2e, roughness: 0.75, metalness: 0.1 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x2a2638, roughness: 0.22, metalness: 0.55 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x241f2a, roughness: 0.95 }),
    rim: new THREE.MeshStandardMaterial({ color: 0xe88a46, roughness: 0.5, metalness: 0.2, flatShading: true }),
    hub: new THREE.MeshStandardMaterial({ color: 0xffcf9a, roughness: 0.45, metalness: 0.3 }),
    headlight: new THREE.MeshStandardMaterial({ color: 0xfff3d0, emissive: 0xffdd9a, emissiveIntensity: 2.6, roughness: 0.3 }),
    tail: new THREE.MeshStandardMaterial({ color: 0xff5a44, emissive: 0xff3a22, emissiveIntensity: 1.8 }),
    roofLight: new THREE.MeshStandardMaterial({ color: 0xffe3a0, emissive: 0xffc45a, emissiveIntensity: 2.4 }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x5b3b55, roughness: 0.9, flatShading: true }),
    post: new THREE.MeshStandardMaterial({ color: 0x3d2c4a, roughness: 0.85, flatShading: true }),
    lantern: new THREE.MeshStandardMaterial({ color: 0xffc66b, emissive: 0xffa63c, emissiveIntensity: 2.2, roughness: 0.5 }),
  };

  /* ---------- vehicle ---------- */
  const { vehicle, chassis, wheels } = buildVehicle(mats);
  vehicle.position.copy(curve.getPointAt(0.06));
  scene.add(vehicle);

  // headlight spot
  const spot = new THREE.SpotLight(0xffe0a8, 150, 26, 0.55, 0.65, 1.5);
  spot.position.set(0, 1.15, 1.85);
  spot.target.position.set(0, -0.1, 9);
  vehicle.add(spot);
  vehicle.add(spot.target);

  // headlight + roof lamp halos
  const addSprite = (parent, x, y, z, scale, color, opacity) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color, transparent: true, opacity,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    sp.position.set(x, y, z);
    sp.scale.set(scale, scale, 1);
    parent.add(sp);
    return sp;
  };
  addSprite(chassis, 0.64, 1.12, 1.7, 1.7, 0xffd490, 0.85);
  addSprite(chassis, -0.64, 1.12, 1.7, 1.7, 0xffd490, 0.85);
  const roofGlow = addSprite(chassis, 0, 2.56, 0.5, 1.4, 0xffcf7a, 0.55);
  [-0.51, -0.17, 0.17, 0.51].forEach((x) => addSprite(chassis, x, 2.56, 0.5, 0.55, 0xffd27a, 0.7));

  /* ---------- instanced grass ---------- */
  const grassGeo = new THREE.ConeGeometry(0.15, 0.75, 4, 1);
  grassGeo.translate(0, 0.375, 0);
  const grassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, flatShading: true });
  const GRASS_MAX = 1150;
  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, GRASS_MAX);
  grassMesh.frustumCulled = false;
  const grassPalette = [0xe1b64f, 0xcf9f3e, 0xf0a44e, 0xb9a54a, 0xd9c06a, 0xd0843f].map((h) => new THREE.Color(h));
  const tmpColor = new THREE.Color();
  let gi = 0;
  let tries = 0;
  while (gi < GRASS_MAX && tries < 9000) {
    tries += 1;
    const a = rand() * TAU;
    const r = 5.4 + Math.pow(rand(), 0.62) * 30;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (distToRoad(x, z) < 2.45) continue;
    const s = 0.55 + rand() * 0.95;
    dummy.position.set(x, H(r, a), z);
    dummy.rotation.set(0, rand() * TAU, (rand() - 0.5) * 0.18);
    dummy.scale.set(s, s * (0.7 + rand() * 0.7 + (r > 18 ? 0.35 : 0)), s);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(gi, dummy.matrix);
    tmpColor.copy(grassPalette[Math.floor(rand() * grassPalette.length)]);
    tmpColor.offsetHSL((rand() - 0.5) * 0.02, 0, (rand() - 0.5) * 0.07);
    grassMesh.setColorAt(gi, tmpColor);
    gi += 1;
  }
  grassMesh.count = gi;
  grassMesh.instanceColor.needsUpdate = true;
  scene.add(grassMesh);

  /* ---------- rocks, trees, lanterns, mountains, clouds ---------- */
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x8a5a88, roughness: 0.9, flatShading: true });
  const rockGeo = new THREE.DodecahedronGeometry(0.6, 0);
  for (let i = 0; i < 16; i += 1) {
    const a = rand() * TAU;
    const r = i < 4 ? 5.4 + rand() * 1.4 : 17.5 + rand() * 14;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (distToRoad(x, z) < 2.6) continue;
    const rock = new THREE.Mesh(rockGeo, rockMat);
    rock.position.set(x, H(r, a) + 0.15, z);
    rock.scale.set(0.5 + rand() * 0.9, 0.4 + rand() * 0.7, 0.5 + rand() * 0.9);
    rock.rotation.set(rand() * 2, rand() * 3, rand() * 2);
    rock.castShadow = true;
    scene.add(rock);
  }
  for (let i = 0; i < 24; i += 1) {
    const a = (i / 24) * TAU + (rand() - 0.5) * 0.24;
    const r = 19.5 + rand() * 11;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (distToRoad(x, z) < 3.2) continue;
    const tree = makeTree(mats, rand, 0.85 + rand() * 0.9);
    tree.position.set(x, H(r, a) - 0.1, z);
    tree.rotation.y = rand() * TAU;
    scene.add(tree);
  }
  // outer mountains
  const mountainColors = [0x7a4a8e, 0x8e548f, 0xa15a86, 0x6e4a96];
  for (let i = 0; i < 18; i += 1) {
    const a = (i / 18) * TAU + (rand() - 0.5) * 0.3;
    const r = 46 + rand() * 26;
    const h = 9 + rand() * 14;
    const m = new THREE.Mesh(
      new THREE.ConeGeometry(6 + rand() * 6, h, 5, 1),
      new THREE.MeshStandardMaterial({
        color: mountainColors[Math.floor(rand() * mountainColors.length)],
        roughness: 1, flatShading: true,
      })
    );
    m.position.set(Math.cos(a) * r, H(r, a) + h / 2 - 1.5, Math.sin(a) * r);
    m.rotation.y = rand() * TAU;
    scene.add(m);
  }
  // clouds
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xf6cdd9, roughness: 1, flatShading: true });
  for (let i = 0; i < 7; i += 1) {
    const a = rand() * TAU;
    const r = 42 + rand() * 24;
    const cg = new THREE.Group();
    for (let k = 0; k < 3; k += 1) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(2.2, 0), cloudMat);
      puff.position.set((k - 1) * 2.4, rand() * 0.6, (rand() - 0.5) * 1.6);
      puff.scale.set(1.4, 0.55, 1.0);
      cg.add(puff);
    }
    cg.position.set(Math.cos(a) * r, 19 + rand() * 9, Math.sin(a) * r);
    scene.add(cg);
  }

  // lanterns (some with real point lights)
  const lanternPositions = [0.55, 1.95, 3.15, 4.25, 5.35];
  lanternPositions.forEach((a, i) => {
    const r = 16.6;
    const l = makeLantern(mats, glowTex, 0.95);
    l.group.position.set(Math.cos(a) * r, H(r, a), Math.sin(a) * r);
    l.group.rotation.y = -a + Math.PI / 2;
    scene.add(l.group);
    l.halo.userData.baseOpacity = 0.7;
    if (i === 0 || i === 2 || i === 4) {
      const pl = new THREE.PointLight(0xffb45a, 26, 11, 2);
      pl.position.set(l.group.position.x, 2.4, l.group.position.z);
      scene.add(pl);
    }
  });

  /* ---------- landmarks ---------- */
  const placeRing = (group, a, r, yOff = 0) => {
    group.position.set(Math.cos(a) * r, H(r, a) + yOff, Math.sin(a) * r);
    group.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
  };

  // 1) open book "FOLIO"
  const bookGroup = new THREE.Group();
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.45, 0.8, 8, 1), new THREE.MeshStandardMaterial({ color: 0x7a4c9e, roughness: 0.85, flatShading: true }));
  plinth.position.y = 0.4;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  bookGroup.add(plinth);
  const coverMat = new THREE.MeshStandardMaterial({ color: 0xc9784a, roughness: 0.7, metalness: 0.1 });
  const cover = new THREE.Mesh(new THREE.BoxGeometry(3.1, 2.5, 0.12), coverMat);
  cover.position.set(0, 1.95, -0.14);
  cover.castShadow = true;
  bookGroup.add(cover);
  const leftPage = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 2.24, 0.08),
    new THREE.MeshStandardMaterial({ map: makePageTexture('left'), roughness: 0.86, emissive: 0xffe3b8, emissiveIntensity: 0.14 })
  );
  leftPage.position.set(-0.68, 1.95, 0);
  leftPage.rotation.z = 0.07;
  leftPage.castShadow = true;
  bookGroup.add(leftPage);
  const rightPage = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 2.24, 0.08),
    new THREE.MeshStandardMaterial({ map: makePageTexture('right'), roughness: 0.86, emissive: 0xffe3b8, emissiveIntensity: 0.14 })
  );
  rightPage.position.set(0.68, 1.95, 0);
  rightPage.rotation.z = -0.07;
  rightPage.castShadow = true;
  bookGroup.add(rightPage);
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.28, 0.12), new THREE.MeshStandardMaterial({ color: 0x8f3f2a, roughness: 0.7 }));
  spine.position.set(0, 1.95, 0.01);
  bookGroup.add(spine);
  // title board above book
  const titleTex = makeBoardTexture([], { title: 'FOLIO', sub: 'LOCAL-FIRST READER', height: 384, titleSize: 140, titleY: 140 });
  const titleBoard = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 1.1), new THREE.MeshBasicMaterial({ map: titleTex }));
  titleBoard.position.set(0, 4.15, 0.05);
  bookGroup.add(titleBoard);
  [0.99, -0.99].forEach((x) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.5, 0.09), mats.post);
    p.position.set(x, 3.4, 0.0);
    bookGroup.add(p);
  });
  placeRing(bookGroup, 0.95, 18.3);
  scene.add(bookGroup);
  addSprite(bookGroup, 0, 4.15, 0.1, 3.2, 0xffc27a, 0.35);
  const bookLight = new THREE.PointLight(0xffd6a0, 16, 10, 2);
  bookLight.position.set(bookGroup.position.x - Math.cos(0.95) * 1.2, 2.2, bookGroup.position.z - Math.sin(0.95) * 1.2);
  scene.add(bookLight);

  // 2) project board
  const boardGroup = new THREE.Group();
  const boardTex = makeBoardTexture(
    ['01 FOLIO — READER', '02 NAUTILUS — PANEL', '03 LIQUID SSH — TOOLS'],
    { title: 'PROJECTS', sub: 'SELECTED REPOS ON GITHUB', height: 620, titleSize: 150, titleY: 150 }
  );
  const board = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 2.9), new THREE.MeshBasicMaterial({ map: boardTex }));
  board.position.set(0, 3.45, 0.06);
  boardGroup.add(board);
  const back = new THREE.Mesh(new THREE.BoxGeometry(4.9, 3.0, 0.12), new THREE.MeshStandardMaterial({ color: 0x352741, roughness: 0.9 }));
  back.position.set(0, 3.45, -0.04);
  back.castShadow = true;
  boardGroup.add(back);
  [-1.75, 1.75].forEach((x) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.2, 0.18), mats.post);
    post.position.set(x, 1.6, -0.05);
    post.castShadow = true;
    boardGroup.add(post);
  });
  placeRing(boardGroup, 2.45, 18.6);
  scene.add(boardGroup);

  // 3) beacon tower
  const beacon = new THREE.Group();
  const towerMat = new THREE.MeshStandardMaterial({ color: 0x6a4295, roughness: 0.85, flatShading: true });
  const towerMat2 = new THREE.MeshStandardMaterial({ color: 0x8a5ab5, roughness: 0.85, flatShading: true });
  const t1 = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.6, 0.6, 8, 1), towerMat);
  t1.position.y = 0.3;
  const t2 = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 1.1, 3.6, 8, 1), towerMat2);
  t2.position.y = 2.4;
  const t3 = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.72, 0.45, 8, 1), towerMat);
  t3.position.y = 4.42;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.25, 1.3, 8, 1), towerMat);
  cap.position.y = 5.95;
  [t1, t2, t3, cap].forEach((m) => { m.castShadow = true; m.receiveShadow = true; beacon.add(m); });
  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.46, 0),
    new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffb54a, emissiveIntensity: 2.6, roughness: 0.3, flatShading: true })
  );
  crystal.position.y = 5.1;
  beacon.add(crystal);
  const beaconHalo = addSprite(beacon, 0, 5.1, 0, 4.2, 0xffc070, 0.6);
  placeRing(beacon, 4.35, 18.2);
  scene.add(beacon);
  const beaconLight = new THREE.PointLight(0xffb45a, 34, 18, 2);
  beaconLight.position.set(beacon.position.x, 5.2, beacon.position.z);
  scene.add(beaconLight);

  // 4) camp site (tents + campfire)
  const camp = new THREE.Group();
  const tentMatA = new THREE.MeshStandardMaterial({ color: 0xf0c06a, roughness: 0.9, flatShading: true });
  const tentMatB = new THREE.MeshStandardMaterial({ color: 0xb95f8f, roughness: 0.9, flatShading: true });
  const tentA = new THREE.Mesh(new THREE.ConeGeometry(1.35, 1.7, 4, 1), tentMatA);
  tentA.position.set(-1.25, 0.85, -0.2);
  tentA.rotation.y = Math.PI / 4;
  tentA.castShadow = true;
  const tentB = new THREE.Mesh(new THREE.ConeGeometry(1.05, 1.35, 4, 1), tentMatB);
  tentB.position.set(0.9, 0.68, -0.9);
  tentB.rotation.y = Math.PI / 4;
  tentB.castShadow = true;
  camp.add(tentA, tentB);
  const flameMat = new THREE.MeshStandardMaterial({ color: 0xffc46b, emissive: 0xff8a2a, emissiveIntensity: 2.6, roughness: 0.4, flatShading: true });
  const flameA = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.62, 5, 1), flameMat);
  flameA.position.set(0.1, 0.42, 1.0);
  const flameB = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.4, 5, 1), new THREE.MeshStandardMaterial({ color: 0xffe6a0, emissive: 0xffc14a, emissiveIntensity: 3, roughness: 0.4, flatShading: true }));
  flameB.position.set(0.1, 0.46, 1.06);
  const logMat = new THREE.MeshStandardMaterial({ color: 0x5a3a4a, roughness: 0.95, flatShading: true });
  for (let i = 0; i < 4; i += 1) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.7, 5), logMat);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = (i / 4) * Math.PI;
    log.position.set(0.1 + Math.cos((i / 4) * TAU) * 0.24, 0.08, 1.0 + Math.sin((i / 4) * TAU) * 0.24);
    camp.add(log);
  }
  camp.add(flameA, flameB);
  addSprite(camp, 0.1, 0.55, 1.02, 1.6, 0xffa64a, 0.7);
  placeRing(camp, 5.5, 18.3);
  scene.add(camp);
  const campLight = new THREE.PointLight(0xff9a45, 18, 9, 2);
  campLight.position.set(camp.position.x, 1.0, camp.position.z);
  scene.add(campLight);
  const flames = [flameA, flameB];

  /* ---------- dust / fireflies ---------- */
  const dustCount = 240;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i += 1) {
    const a = rand() * TAU;
    const r = 4 + rand() * 36;
    dustPos[i * 3] = Math.cos(a) * r;
    dustPos[i * 3 + 1] = 0.6 + rand() * 9;
    dustPos[i * 3 + 2] = Math.sin(a) * r;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
    color: 0xffe1b0, size: 0.17, sizeAttenuation: true, transparent: true, opacity: 0.6,
    depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  scene.add(dust);

  /* ---------- lights ---------- */
  const hemi = new THREE.HemisphereLight(0xc6a8ff, 0xff8a5c, 1.25);
  scene.add(hemi);
  const sunLight = new THREE.DirectionalLight(0xffb885, 2.4);
  sunLight.position.set(-26, 30, -18);
  sunLight.castShadow = !reduceMotion;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.left = -26;
  sunLight.shadow.camera.right = 26;
  sunLight.shadow.camera.top = 26;
  sunLight.shadow.camera.bottom = -26;
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = 90;
  sunLight.shadow.bias = -0.0006;
  sunLight.shadow.normalBias = 0.04;
  scene.add(sunLight);
  scene.add(sunLight.target);

  /* ---------- state & loop ---------- */
  let entered = false;
  let menuOpen = false;
  let followMix = reduceMotion ? 0 : 0;
  let menuMix = reduceMotion ? 0 : 0;
  let progress = 0.06;
  let wheelSpin = 0;
  let steer = 0;
  let yaw = 0;
  let heightFactor = 1;
  let zoom = 1;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let time = 0;
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3(0, 1.2, 0);
  const desiredPos = new THREE.Vector3();
  const desiredLook = new THREE.Vector3();
  const tmpV = new THREE.Vector3();
  const tmpV2 = new THREE.Vector3();
  let firstFrame = true;
  let raf = 0;
  let lastT = 0;
  let width = 1;
  let height = 1;

  const resize = () => {
    const rect = host.getBoundingClientRect();
    width = Math.max(1, Math.round(rect.width || window.innerWidth));
    height = Math.max(1, Math.round(rect.height || window.innerHeight));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (reduceMotion) renderer.render(scene, camera);
  };

  const orbitPos = (out, radius, h) => {
    const a = 0.72 + time * 0.032;
    out.set(Math.cos(a) * radius, h, Math.sin(a) * radius);
    return out;
  };

  const updateCamera = (dt, snap = false) => {
    const ovR = lerp(26, 31, menuMix);
    const ovH = lerp(11.5, 16, menuMix);
    orbitPos(desiredPos, ovR, ovH);
    desiredLook.set(0, 1.25, 0);

    if (followMix > 0.001) {
      const p = vehicle.position;
      const tan = tmpV.copy(curve.getTangentAt(progress)).setY(0).normalize();
      const behind = tmpV2.copy(tan).negate().applyAxisAngle(UP, yaw);
      const fx = p.x + behind.x * 8.6 * zoom;
      const fy = p.y + 4.25 * heightFactor;
      const fz = p.z + behind.z * 8.6 * zoom;
      const lx = p.x + tan.x * 2.1;
      const ly = p.y + 1.32;
      const lz = p.z + tan.z * 2.1;
      desiredPos.lerp(tmpV.set(fx, fy, fz), followMix);
      desiredLook.lerp(tmpV2.set(lx, ly, lz), followMix);
    }

    if (snap || firstFrame) {
      camPos.copy(desiredPos);
      camLook.copy(desiredLook);
      firstFrame = false;
    } else {
      const k = 1 - Math.exp(-dt * (enterBlend > 0.001 ? 3.6 : 4.2));
      camPos.lerp(desiredPos, k);
      camLook.lerp(desiredLook, k);
    }
    camera.position.copy(camPos);
    camera.lookAt(camLook);
  };

  let enterBlend = 0;

  const poseVehicle = () => {
    const p = curve.getPointAt(progress);
    const tan = curve.getTangentAt(progress).setY(0).normalize();
    vehicle.position.copy(p);
    vehicle.quaternion.setFromUnitVectors(FORWARD, tan);
  };

  const update = (dt) => {
    time += dt;
    const targetFollow = entered && !menuOpen ? 1 : 0;
    enterBlend = targetFollow;
    followMix = reduceMotion ? 0 : lerp(followMix, targetFollow, 1 - Math.exp(-dt * 1.5));
    menuMix = reduceMotion ? 0 : lerp(menuMix, menuOpen ? 1 : 0, 1 - Math.exp(-dt * 2.6));

    // drive
    const speed = 5.2 * (menuOpen ? 0.2 : entered ? 1 : 0.55);
    const step = (speed * dt) / roadLength;
    progress = (progress + step) % 1;
    poseVehicle();

    // wheels & body
    wheelSpin += (speed * dt) / 0.52;
    const ahead = curve.getTangentAt((progress + 0.014) % 1);
    const tanNow = curve.getTangentAt(progress);
    const cross = tanNow.x * ahead.z - tanNow.z * ahead.x;
    steer = lerp(steer, clamp(-cross * 4.4, -0.42, 0.42), 1 - Math.exp(-dt * 5));
    wheels.forEach((w) => {
      w.rotation.x = wheelSpin;
      w.rotation.y = w.userData.front ? steer : 0;
    });
    if (!reduceMotion) {
      chassis.position.y = 0.03 * Math.sin(time * 7.2) + 0.014 * Math.sin(time * 11.3 + 1.1);
      chassis.rotation.z = -steer * 0.16;
      chassis.rotation.x = 0.012 * Math.sin(time * 5.4 + 0.5);
    } else {
      chassis.position.y = 0;
      chassis.rotation.z = 0;
      chassis.rotation.x = 0;
    }

    // ambient motion
    if (!reduceMotion) {
      dust.rotation.y += dt * 0.014;
      crystal.rotation.y += dt * 1.6;
      crystal.position.y = 5.1 + Math.sin(time * 1.8) * 0.12;
      roofGlow.material.opacity = 0.5 + 0.08 * Math.sin(time * 9.1);
      beaconHalo.material.opacity = 0.55 + 0.08 * Math.sin(time * 2.2);
      flames.forEach((f, i) => {
        const base = i === 0 ? 0.62 : 0.4;
        f.scale.y = 1 + 0.16 * Math.sin(time * (8 + i * 2.3) + i);
        f.position.y = (i === 0 ? 0.42 : 0.46) + 0.02 * Math.sin(time * 10 + i);
      });
      campLight.intensity = 18 + 4 * Math.sin(time * 10.5);
      sunHalo.material.opacity = 0.78 + 0.04 * Math.sin(time * 0.8);

      // gentle auto-centering of user yaw
      if (!dragging && followMix > 0.5) {
        yaw *= Math.exp(-dt * 0.55);
        heightFactor = lerp(heightFactor, 1, 1 - Math.exp(-dt * 0.4));
      }
    }

    updateCamera(dt);
  };

  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    if (document.hidden) { lastT = now; return; }
    const dt = Math.min(0.05, lastT ? (now - lastT) / 1000 : 0.016);
    lastT = now;
    if (dt <= 0) return;
    update(dt);
    renderer.render(scene, camera);
  };

  /* ---------- controls ---------- */
  const onPointerDown = (e) => {
    if (!entered || menuOpen) return;
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    host.classList.add('is-dragging');
  };
  const onPointerMove = (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    yaw -= dx * 0.0052;
    heightFactor = clamp(heightFactor + dy * 0.0032, 0.72, 1.45);
  };
  const onPointerUp = (e) => {
    dragging = false;
    host.classList.remove('is-dragging');
    try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* noop */ }
  };
  const onWheel = (e) => {
    if (!entered || menuOpen) return;
    e.preventDefault();
    zoom = clamp(zoom + e.deltaY * 0.0011, 0.68, 1.5);
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  const onResize = () => resize();
  window.addEventListener('resize', onResize);
  let ro = null;
  if ('ResizeObserver' in window) {
    ro = new ResizeObserver(() => resize());
    ro.observe(host);
  }

  // initial pose: put vehicle at a nice spot on the road
  progress = 0.045;
  poseVehicle();
  resize();
  update(0.016);
  updateCamera(0.016, true);
  if (reduceMotion) {
    renderer.render(scene, camera);
  } else {
    lastT = 0;
    raf = requestAnimationFrame(frame);
  }

  return {
    fallback: false,
    setEntered(v) {
      entered = Boolean(v);
      if (reduceMotion) {
        followMix = 0;
        renderer.render(scene, camera);
      }
    },
    setMenuOpen(v) {
      menuOpen = Boolean(v);
      if (reduceMotion) renderer.render(scene, camera);
    },
    resetView() {
      yaw = 0;
      heightFactor = 1;
      zoom = 1;
    },
    destroy() {
      cancelAnimationFrame(raf);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      if (ro) ro.disconnect();
      renderer.dispose();
    },
  };
}
