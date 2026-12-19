// The Clockmender's Rings v0.5.0 — 3D clock-tower ring-alignment
// puzzle (Three.js 0.160.0, pinned CDN import map, no build step).
// Turn a geared stone tier one notch; its neighbours gear back.
// Bring every brass bell under the pointer arch within budget.
// Pure sim lives in physics.js; this file is scene, UI and feel.
import * as THREE from 'three';
import {
  VERSION, LEVELS, levelById, createState, applyMove, undo,
  rankFor, scoreFor, counterweightsFor, alignedCount, PRICES, chimeIn,
} from './physics.js';

const params = new URLSearchParams(location.search);
const unlockAll = params.get('unlock') === '1';
const SAVE_KEY = 'clockmenders-rings-save-v1';
let save = {
  unlocked: 1, best: {}, ranks: {}, counterweights: 0, bankedLevels: [],
  settings: { shake: true, flash: true, sound: true, volume: 0.8, muted: false },
};
try {
  const raw = localStorage.getItem(SAVE_KEY);
  if (raw) {
    const parsed = JSON.parse(raw);
    save = { ...save, ...parsed, settings: { ...save.settings, ...(parsed.settings || {}) } };
  }
} catch { /* private mode */ }
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode */ } };

const $ = (id) => document.getElementById(id);
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const TIER_NAMES = ['bottom', 'middle', 'top'];

// ---------------- audio (WebAudio synth, no assets) ----------------
let audioCtx = null, masterGain = null;
function ensureAudio() {
  if (audioCtx) { if (audioCtx.state === 'suspended') audioCtx.resume(); return; }
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.connect(audioCtx.destination);
    applyVolume();
  } catch { /* no audio */ }
}
function applyVolume() {
  if (!masterGain) return;
  const s = save.settings;
  masterGain.gain.value = (s.muted || !s.sound) ? 0 : s.volume * 0.9;
}
function tone(freq, dur, { type = 'sine', gain = 0.2, at = 0, slideTo = null } = {}) {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime + at;
  const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(masterGain);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}
function noiseBurst(dur, { freq = 1800, gain = 0.16, at = 0 } = {}) {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime + at;
  const len = Math.max(1, Math.floor(audioCtx.sampleRate * dur));
  const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = audioCtx.createBufferSource(); src.buffer = buf;
  const filter = audioCtx.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.value = freq; filter.Q.value = 1.1;
  const g = audioCtx.createGain(); g.gain.value = gain;
  src.connect(filter).connect(g).connect(masterGain);
  src.start(t0);
}
const sfx = {
  gear(dir) { // ratchet clicks + stone thunk, pitch by direction
    noiseBurst(0.07, { freq: dir > 0 ? 2100 : 1600, gain: 0.2 });
    noiseBurst(0.06, { freq: 2600, gain: 0.12, at: 0.13 });
    noiseBurst(0.09, { freq: 1900, gain: 0.16, at: 0.3 });
    tone(92, 0.22, { type: 'triangle', gain: 0.22, slideTo: 58 });
  },
  align() { tone(1318.5, 0.5, { gain: 0.07 }); tone(1975.5, 0.4, { gain: 0.035 }); },
  denial() { tone(138, 0.18, { type: 'square', gain: 0.07, slideTo: 104 }); },
  tick() { tone(880, 0.06, { gain: 0.045 }); },
  bell(freq, at = 0, gain = 0.16) { // inharmonic bell partials
    tone(freq, 2.4, { gain, at });
    tone(freq * 2.02, 1.5, { gain: gain * 0.5, at });
    tone(freq * 2.74, 0.9, { gain: gain * 0.28, at });
    tone(freq * 4.07, 0.5, { gain: gain * 0.14, at });
  },
  chime() { sfx.bell(1567.98, 0, 0.1); sfx.bell(2093, 0.12, 0.07); },
  decouple() { tone(392, 0.3, { type: 'triangle', gain: 0.14 }); tone(587.33, 0.36, { type: 'triangle', gain: 0.1, at: 0.09 }); },
  solve() {
    sfx.bell(523.25, 0, 0.18); sfx.bell(659.25, 0.22, 0.16);
    sfx.bell(783.99, 0.44, 0.18); sfx.bell(1046.5, 0.72, 0.13);
  },
};

// ---------------- renderer / scene ----------------
const wrap = $('canvas-wrap');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.14;
wrap.appendChild(renderer.domElement);
renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  toast('The lamplight guttered (graphics context lost) — reload to mend on.');
});

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x2a3448, 34, 92);
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 240);

const hemiLight = new THREE.HemisphereLight(0x93a7cc, 0x4a3a28, 0.85);
scene.add(hemiLight);
const moonLight = new THREE.DirectionalLight(0xc3d2f2, 1.9);
moonLight.position.set(-16, 24, 12);
moonLight.castShadow = true;
moonLight.shadow.mapSize.set(2048, 2048);
moonLight.shadow.camera.left = -17; moonLight.shadow.camera.right = 17;
moonLight.shadow.camera.top = 20; moonLight.shadow.camera.bottom = -6;
moonLight.shadow.camera.far = 70;
moonLight.shadow.bias = -0.0006;
scene.add(moonLight);
const lanternLight = new THREE.PointLight(0xffb45e, 120, 38, 1.9);
lanternLight.position.set(0, 10.9, 4.6);
scene.add(lanternLight);
const plazaGlow = new THREE.PointLight(0xff9c46, 46, 26, 1.9);
plazaGlow.position.set(6.4, 3.4, 6.4);
scene.add(plazaGlow);
// warm sunset rim from behind the rooftops + cool fill from the
// plaza side, so tiers and bells carry a lit edge against dusk
const rimLight = new THREE.DirectionalLight(0xffa860, 1.35);
rimLight.position.set(14, 9, -22);
scene.add(rimLight);
const fillLight = new THREE.DirectionalLight(0x8fa8cc, 0.38);
fillLight.position.set(-10, 6, 24);
scene.add(fillLight);

// ---------------- procedural textures ----------------
function canvasTexture(w, h, draw, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
let texSeed = 1234567;
const texRnd = () => { texSeed = (texSeed * 1103515245 + 12345) % 2147483648; return texSeed / 2147483648; };

const stoneTex = canvasTexture(512, 512, (g, w, h) => {
  g.fillStyle = '#6d7280'; g.fillRect(0, 0, w, h);
  const rows = 8, rh = h / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 4, off = (r % 2) * (w / cols / 2);
    for (let cI = -1; cI < cols + 1; cI++) {
      const x = cI * (w / cols) + off, y = r * rh;
      const toneV = 96 + Math.floor(texRnd() * 34);
      g.fillStyle = `rgb(${toneV},${toneV + 5},${toneV + 16})`;
      g.fillRect(x + 3, y + 3, w / cols - 6, rh - 6);
      g.fillStyle = 'rgba(255,244,214,0.10)';
      g.fillRect(x + 3, y + 3, w / cols - 6, 5);
      g.fillStyle = 'rgba(20,24,36,0.20)';
      g.fillRect(x + 3, y + rh - 9, w / cols - 6, 6);
    }
  }
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = texRnd() > 0.5 ? 'rgba(230,226,210,0.13)' : 'rgba(24,28,40,0.16)';
    g.fillRect(texRnd() * w, texRnd() * h, 2, 2);
  }
  for (let i = 0; i < 26; i++) { // verdigris weep stains
    g.fillStyle = 'rgba(63,125,116,0.10)';
    const x = texRnd() * w;
    g.fillRect(x, texRnd() * h * 0.6, 3 + texRnd() * 7, 40 + texRnd() * 130);
  }
}, 5, 1.6);

const cobbleTex = canvasTexture(512, 512, (g, w, h) => {
  g.fillStyle = '#262e3f'; g.fillRect(0, 0, w, h);
  const n = 7, cell = w / n;
  for (let r = 0; r < n; r++) for (let cI = 0; cI < n; cI++) {
    const cx = cI * cell + cell / 2 + (texRnd() - 0.5) * 8;
    const cy = r * cell + cell / 2 + (texRnd() - 0.5) * 8;
    const rad = cell * (0.4 + texRnd() * 0.07);
    const toneV = 48 + Math.floor(texRnd() * 20);
    const grad = g.createRadialGradient(cx - rad * 0.3, cy - rad * 0.35, rad * 0.15, cx, cy, rad);
    grad.addColorStop(0, `rgb(${toneV + 15},${toneV + 18},${toneV + 29})`);
    grad.addColorStop(1, `rgb(${toneV - 8},${toneV - 4},${toneV + 8})`);
    g.fillStyle = grad;
    g.beginPath(); g.ellipse(cx, cy, rad, rad * 0.86, texRnd() * 0.6, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 900; i++) {
    g.fillStyle = 'rgba(232,163,61,0.05)';
    g.fillRect(texRnd() * w, texRnd() * h, 2, 2);
  }
}, 26, 26);

const shingleTex = canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#38655e'; g.fillRect(0, 0, w, h);
  const rows = 9, rh = h / rows;
  for (let r = 0; r < rows; r++) {
    for (let cI = 0; cI < 6; cI++) {
      const x = cI * (w / 6) + (r % 2) * (w / 12), y = r * rh;
      const t = 52 + Math.floor(texRnd() * 26);
      g.fillStyle = `rgb(${t - 6},${t + 42},${t + 34})`;
      g.beginPath();
      g.moveTo(x, y); g.lineTo(x + w / 6 - 3, y);
      g.lineTo(x + w / 6 - 3, y + rh - 4);
      g.quadraticCurveTo(x + w / 12, y + rh + 5, x, y + rh - 4);
      g.closePath(); g.fill();
    }
  }
}, 6, 2);

const woodTex = canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#5d4230'; g.fillRect(0, 0, w, h);
  for (let p = 0; p < 5; p++) {
    const x = p * (w / 5);
    g.fillStyle = `rgb(${86 + Math.floor(texRnd() * 22)},${60 + Math.floor(texRnd() * 14)},${40 + Math.floor(texRnd() * 10)})`;
    g.fillRect(x + 2, 0, w / 5 - 4, h);
    for (let i = 0; i < 22; i++) {
      g.strokeStyle = 'rgba(46,30,18,0.35)'; g.lineWidth = 1;
      g.beginPath();
      const gx = x + 4 + texRnd() * (w / 5 - 8);
      g.moveTo(gx, 0); g.bezierCurveTo(gx + 3, h * 0.33, gx - 3, h * 0.66, gx, h);
      g.stroke();
    }
  }
}, 1, 1);

// pale plaster with dark timber framing; district wall colours
// multiply it, so the same houses relight per district
const plasterTex = canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#c9c2b4'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 1600; i++) {
    g.fillStyle = texRnd() > 0.5 ? 'rgba(255,250,235,0.10)' : 'rgba(70,64,54,0.10)';
    g.fillRect(texRnd() * w, texRnd() * h, 3, 3);
  }
  g.fillStyle = 'rgba(74,56,40,0.85)';
  g.fillRect(0, 0, 10, h); g.fillRect(w - 10, 0, 10, h);
  g.fillRect(w / 2 - 5, 0, 10, h);
  g.fillRect(0, 0, w, 10); g.fillRect(0, h / 2 - 5, w, 10); g.fillRect(0, h - 10, w, 10);
  g.save(); g.translate(w / 4, h / 4); g.rotate(0.7); g.fillRect(-5, -70, 10, 140); g.restore();
  g.save(); g.translate(3 * w / 4, 3 * h / 4); g.rotate(-0.7); g.fillRect(-5, -70, 10, 140); g.restore();
}, 1.4, 1.4);
// bell-window interior: warm heart, darkened arch edges, so the
// brass bell reads as silhouette instead of a blown white arch
const bellBackTex = canvasTexture(128, 192, (g, w, h) => {
  const grad = g.createRadialGradient(w / 2, h * 0.42, 8, w / 2, h * 0.5, w * 0.95);
  grad.addColorStop(0, '#ffd9a0');
  grad.addColorStop(0.45, '#e8a34d');
  grad.addColorStop(0.8, '#8a5426');
  grad.addColorStop(1, '#4a2c14');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(58,34,14,0.55)';
  g.fillRect(0, h - 14, w, 14);
}, 1, 1);
bellBackTex.wrapS = bellBackTex.wrapT = THREE.ClampToEdgeWrapping;

// ---------------- materials ----------------
const MAT = {
  stone: new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.92, metalness: 0.02 }),
  stoneDark: new THREE.MeshStandardMaterial({ color: 0x565d6e, roughness: 0.95 }),
  trim: new THREE.MeshStandardMaterial({ color: 0x8b93a4, roughness: 0.85 }),
  verdigris: new THREE.MeshStandardMaterial({ color: 0x3f7d74, roughness: 0.55, metalness: 0.35 }),
  roof: new THREE.MeshStandardMaterial({ map: shingleTex, roughness: 0.8, metalness: 0.08 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xc79a4b, roughness: 0.34, metalness: 0.88 }),
  brassDark: new THREE.MeshStandardMaterial({ color: 0x8a6a30, roughness: 0.45, metalness: 0.85 }),
  iron: new THREE.MeshStandardMaterial({ color: 0x2e3442, roughness: 0.6, metalness: 0.6 }),
  wood: new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.9 }),
  cobble: new THREE.MeshStandardMaterial({ map: cobbleTex, roughness: 0.94 }),
  houseWall: new THREE.MeshStandardMaterial({ map: plasterTex, color: 0x7e8aa6, roughness: 0.95 }),
  houseWall2: new THREE.MeshStandardMaterial({ map: plasterTex, color: 0xa68a8c, roughness: 0.95 }),
  houseRoof: new THREE.MeshStandardMaterial({ color: 0x333c52, roughness: 0.9 }),
  houseRoof2: new THREE.MeshStandardMaterial({ color: 0x54383c, roughness: 0.9 }),
};
const bellMat = new THREE.MeshStandardMaterial({
  color: 0xd9a94f, roughness: 0.26, metalness: 0.92,
  emissive: 0x6a4210, emissiveIntensity: 0.22,
});
const windowLitMat = () => new THREE.MeshStandardMaterial({
  color: 0x3a2a16, emissive: 0xffa63e, emissiveIntensity: 1.15, roughness: 0.4,
});
const windowDarkMat = new THREE.MeshStandardMaterial({
  color: 0x141c2c, emissive: 0x1d2c48, emissiveIntensity: 0.5, roughness: 0.3, metalness: 0.3,
});

// ---------------- sky, moon, stars ----------------
{
  const skyGeo = new THREE.SphereGeometry(110, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uHorizon: { value: new THREE.Color(0.86, 0.52, 0.28) },
      uMid: { value: new THREE.Color(0.24, 0.34, 0.46) },
      uZenith: { value: new THREE.Color(0.07, 0.11, 0.22) },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vP;
      uniform vec3 uHorizon; uniform vec3 uMid; uniform vec3 uZenith;
      void main(){
        vec3 dir = normalize(vP);
        float t = clamp(dir.y, -0.12, 1.0);
        vec3 col = t < 0.34 ? mix(uHorizon, uMid, smoothstep(-0.04, 0.34, t))
                            : mix(uMid, uZenith, smoothstep(0.34, 0.9, t));
        // last of the sun, low behind the rooftops to the west
        float sun = pow(max(dot(dir, normalize(vec3(-0.45, 0.04, -0.89))), 0.0), 7.0);
        col += vec3(0.85, 0.42, 0.16) * sun * 0.38 * (1.0 - smoothstep(0.0, 0.42, t));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  var skyUniforms = skyMat.uniforms;
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  const starCount = 650;
  const pos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const y = 0.18 + Math.random() * 0.8;
    const r = Math.sqrt(Math.max(0, 1 - y * y)) * 104;
    pos.set([Math.cos(a) * r, y * 104, Math.sin(a) * r], i * 3);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  var starMat = new THREE.PointsMaterial({
    color: 0xdfe8ff, size: 0.55, sizeAttenuation: true,
    transparent: true, opacity: 0.85, fog: false, depthWrite: false,
  });
  scene.add(new THREE.Points(starGeo, starMat));

  const moon = new THREE.Mesh(
    new THREE.CircleGeometry(2.5, 40),
    new THREE.MeshBasicMaterial({ color: 0xf2ead2, fog: false }),
  );
  moon.position.set(-42, 31, -72); moon.lookAt(0, 8, 0);
  scene.add(moon);
  const haloTex = canvasTexture(128, 128, (g, w, h) => {
    const grad = g.createRadialGradient(64, 64, 8, 64, 64, 64);
    grad.addColorStop(0, 'rgba(242,234,210,0.55)');
    grad.addColorStop(1, 'rgba(242,234,210,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  });
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: haloTex, transparent: true, depthWrite: false, fog: false,
  }));
  halo.scale.set(15, 15, 1); halo.position.copy(moon.position);
  scene.add(halo);
}

// drifting dusk clouds: soft sprite banks catching the last light
const cloudGroup = new THREE.Group();
scene.add(cloudGroup);
{
  const cloudTex = canvasTexture(256, 128, (g, w, h) => {
    for (let i = 0; i < 26; i++) {
      const x = 30 + texRnd() * (w - 60), y = 40 + texRnd() * (h - 70);
      const r = 18 + texRnd() * 34;
      const grad = g.createRadialGradient(x, y, 2, x, y, r);
      grad.addColorStop(0, 'rgba(255,235,215,0.20)');
      grad.addColorStop(1, 'rgba(255,235,215,0)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  });
  cloudTex.wrapS = cloudTex.wrapT = THREE.ClampToEdgeWrapping;
  for (let i = 0; i < 13; i++) {
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({
      map: cloudTex, transparent: true, depthWrite: false, fog: false,
      color: i % 3 ? 0x9aa8c4 : 0xe8b48c, opacity: 0.5 + texRnd() * 0.3,
    }));
    const a = texRnd() * Math.PI * 2;
    spr.position.set(Math.sin(a) * 86, 24 + texRnd() * 26, Math.cos(a) * 86 - 14);
    const wdt = 34 + texRnd() * 34;
    spr.scale.set(wdt, wdt * 0.32, 1);
    cloudGroup.add(spr);
  }
}

// distant skyline ring: far rooftops and two church spires in fog,
// the layer between the plaza houses and the sky
{
  const farMat = new THREE.MeshStandardMaterial({ color: 0x39425a, roughness: 1 });
  const farRoof = new THREE.MeshStandardMaterial({ color: 0x2c3449, roughness: 1 });
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2 + (texRnd() - 0.5) * 0.1;
    if (Math.cos(a) > 0.62) continue;
    const R = 40 + texRnd() * 15;
    const w = 4.5 + texRnd() * 4, hgt = 4 + texRnd() * 5.5, d = 4 + texRnd() * 2;
    const g = new THREE.Group();
    const walls = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, d), farMat);
    walls.position.y = hgt / 2;
    g.add(walls);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.72, 1.8 + texRnd() * 1.6, 4), farRoof);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = hgt + roof.geometry.parameters.height / 2;
    g.add(roof);
    if (i % 13 === 4) { // a spire among the rooftops
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.9, 6.5, 8), farRoof);
      spire.position.y = hgt + 4.4;
      g.add(spire);
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.8, 0.08), MAT.brassDark);
      cross.position.y = hgt + 8.0;
      g.add(cross);
    }
    for (let k = 0; k < 3; k++) {
      if (texRnd() < 0.4) continue;
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.6), windowLitMat());
      win.material.emissiveIntensity = 0.8;
      win.position.set((texRnd() - 0.5) * (w - 1.4), 1 + texRnd() * (hgt - 2), d / 2 + 0.03);
      g.add(win);
    }
    g.position.set(Math.sin(a) * R, 0, Math.cos(a) * R);
    g.lookAt(0, 0, 0);
    scene.add(g);
  }
}

// ---------------- plaza & town ----------------
{
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(46, 56), MAT.cobble);
  plaza.rotation.x = -Math.PI / 2; plaza.receiveShadow = true;
  scene.add(plaza);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(5.1, 0.07, 8, 72), MAT.brassDark);
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.04;
  scene.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(4.55, 0.045, 8, 72), MAT.verdigris);
  ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.04;
  scene.add(ring2);

  // rain puddles catching the lantern light + stone benches
  const puddleMat = new THREE.MeshStandardMaterial({
    color: 0x46587a, roughness: 0.08, metalness: 0.7,
    emissive: 0xa86a30, emissiveIntensity: 0.22,
  });
  [[-4.6, 7.6, 1.5], [5.4, 8.4, 1.15], [-8.4, 0.6, 1.3], [8.8, -0.8, 1.0], [1.8, 10.6, 1.7]]
    .forEach(([x, z, r]) => {
      const puddle = new THREE.Mesh(new THREE.CircleGeometry(r, 26), puddleMat);
      puddle.rotation.x = -Math.PI / 2;
      puddle.position.set(x, 0.025, z);
      puddle.scale.y = 0.72;
      scene.add(puddle);
    });
  [[-6.2, 5.4, 0.7], [6.2, 5.4, -0.7]].forEach(([x, z, rot]) => {
    const bench = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 0.55), MAT.wood);
    seat.position.y = 0.52; seat.castShadow = true; seat.receiveShadow = true;
    bench.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.5, 0.1), MAT.wood);
    back.position.set(0, 0.95, -0.26); back.rotation.x = -0.16; back.castShadow = true;
    bench.add(back);
    [-0.78, 0.78].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.52, 0.5), MAT.iron);
      leg.position.set(lx, 0.26, 0);
      bench.add(leg);
    });
    bench.position.set(x, 0, z); bench.rotation.y = rot;
    scene.add(bench);
  });

  // low timber-framed houses ringing the plaza, kept out of the
  // front view corridor; gabled roofs, shuttered windows, doors
  var chimneyTops = [];
  const gableRoof = (w, hgt, d) => {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2 - 0.28, 0); shape.lineTo(w / 2 + 0.28, 0); shape.lineTo(0, hgt);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: d + 0.5, bevelEnabled: false });
    geo.translate(0, 0, -(d + 0.5) / 2);
    return geo;
  };
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + (texRnd() - 0.5) * 0.12;
    if (Math.cos(a) > 0.52) continue; // front corridor stays open
    const R = 19 + texRnd() * 8;
    const x = Math.sin(a) * R, z = Math.cos(a) * R;
    const w = 3.4 + texRnd() * 2.6, hgt = 2.8 + texRnd() * 2.6, d = 3.2 + texRnd() * 1.6;
    const house = new THREE.Group();
    const walls = new THREE.Mesh(
      new THREE.BoxGeometry(w, hgt, d),
      texRnd() > 0.5 ? MAT.houseWall : MAT.houseWall2,
    );
    walls.position.y = hgt / 2; walls.castShadow = true; walls.receiveShadow = true;
    house.add(walls);
    const roofH = 1.4 + texRnd() * 1.1;
    const roof = new THREE.Mesh(
      gableRoof(w, roofH, d),
      texRnd() > 0.5 ? MAT.houseRoof : MAT.houseRoof2,
    );
    roof.position.y = hgt - 0.04;
    roof.castShadow = true;
    house.add(roof);
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, d + 0.56), MAT.wood);
    ridge.position.y = hgt + roofH + 0.02;
    house.add(ridge);
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.44, 1.15, 0.44), MAT.stoneDark);
    chimney.position.set(w * 0.27, hgt + roofH * 0.72, 0);
    chimney.castShadow = true;
    house.add(chimney);
    const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.14, 0.58), MAT.trim);
    chimneyCap.position.set(w * 0.27, hgt + roofH * 0.72 + 0.62, 0);
    house.add(chimneyCap);
    // dormer poking through the front slope on taller houses
    if (hgt > 3.9) {
      const dormer = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.85, 0.7),
        texRnd() > 0.5 ? MAT.houseWall : MAT.houseWall2);
      dormer.position.set(-w * 0.22, hgt + roofH * 0.34, d / 2 - 0.28);
      house.add(dormer);
      const dormerRoof = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.5, 4),
        texRnd() > 0.5 ? MAT.houseRoof : MAT.houseRoof2);
      dormerRoof.rotation.y = Math.PI / 4;
      dormerRoof.position.set(-w * 0.22, hgt + roofH * 0.34 + 0.66, d / 2 - 0.28);
      house.add(dormerRoof);
      const dormerWin = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.55), windowLitMat());
      dormerWin.position.set(-w * 0.22, hgt + roofH * 0.34, d / 2 + 0.08);
      house.add(dormerWin);
    }
    // door with a stone step and a lantern hook
    const doorX = (texRnd() - 0.5) * (w - 1.6);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.78, 1.5, 0.08), MAT.wood);
    door.position.set(doorX, 0.75, d / 2 + 0.03);
    house.add(door);
    const doorArch = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 6, 14, Math.PI), MAT.trim);
    doorArch.position.set(doorX, 1.5, d / 2 + 0.05);
    house.add(doorArch);
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.14, 0.5), MAT.stoneDark);
    step.position.set(doorX, 0.07, d / 2 + 0.3);
    house.add(step);
    const winCount = 2 + Math.floor(texRnd() * 3);
    for (let k = 0; k < winCount; k++) {
      const wx = (texRnd() - 0.5) * (w - 1.3);
      const wy = 1.15 + texRnd() * (hgt - 1.9);
      if (Math.abs(wx - doorX) < 0.75 && wy < 2.1) continue;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.9, 0.07), MAT.trim);
      frame.position.set(wx, wy, d / 2 + 0.02);
      house.add(frame);
      const win = new THREE.Mesh(
        new THREE.PlaneGeometry(0.52, 0.76),
        texRnd() > 0.32 ? windowLitMat() : windowDarkMat,
      );
      win.position.set(wx, wy, d / 2 + 0.065);
      house.add(win);
      const mullV = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.76, 0.02), MAT.iron);
      mullV.position.set(wx, wy, d / 2 + 0.08);
      house.add(mullV);
      const mullH = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.045, 0.02), MAT.iron);
      mullH.position.set(wx, wy, d / 2 + 0.08);
      house.add(mullH);
      // shutters, verdigris or brick by house
      const shutterMat = texRnd() > 0.5 ? MAT.verdigris : MAT.houseRoof2;
      [-0.5, 0.5].forEach((off) => {
        const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.88, 0.05), shutterMat);
        shutter.position.set(wx + off, wy, d / 2 + 0.04);
        house.add(shutter);
      });
      const sill = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.09, 0.18), MAT.trim);
      sill.position.set(wx, wy - 0.5, d / 2 + 0.08);
      house.add(sill);
      if (texRnd() > 0.62) { // a little striped awning over the window
        const awning = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.05, 0.62),
          texRnd() > 0.5 ? MAT.verdigris : MAT.houseRoof2);
        awning.position.set(wx, wy + 0.62, d / 2 + 0.3);
        awning.rotation.x = -0.5;
        awning.castShadow = true;
        house.add(awning);
      }
    }
    house.position.set(x, 0, z);
    house.lookAt(0, 0, 0);
    scene.add(house);
    house.updateMatrixWorld(true);
    chimneyTops.push(chimneyCap.getWorldPosition(new THREE.Vector3()));
  }

  // barrels and crates at the plaza edge (Old Town dressing)
  var oldTownDressing = new THREE.Group();
  scene.add(oldTownDressing);
  const barrelGeo = new THREE.CylinderGeometry(0.42, 0.38, 0.95, 14);
  [[-6.8, 3.4], [-7.5, 2.6], [7.2, 2.9], [6.6, -4.6], [-6.4, -4.2]].forEach(([x, z], i) => {
    const barrel = new THREE.Mesh(barrelGeo, MAT.wood);
    barrel.position.set(x, 0.48, z); barrel.castShadow = true; barrel.receiveShadow = true;
    oldTownDressing.add(barrel);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.03, 6, 20), MAT.iron);
    hoop.rotation.x = Math.PI / 2; hoop.position.set(x, 0.72, z);
    oldTownDressing.add(hoop);
    if (i % 2 === 0) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 0.85), MAT.wood);
      crate.position.set(x + 0.95, 0.43, z + 0.3);
      crate.rotation.y = texRnd() * 0.8;
      crate.castShadow = true; crate.receiveShadow = true;
      oldTownDressing.add(crate);
    }
  });
}

// lamp posts
const lampGlassMats = [];
function lampPost(x, z) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 3.3, 10), MAT.iron);
  pole.position.y = 1.65; pole.castShadow = true; g.add(pole);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.045, 8, 16), MAT.brassDark);
  collar.rotation.x = Math.PI / 2; collar.position.y = 2.5; g.add(collar);
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x4a3418, emissive: 0xffb45e, emissiveIntensity: 2.4, roughness: 0.3,
  });
  lampGlassMats.push(glassMat);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.55, 6), glassMat);
  glass.position.y = 3.55; g.add(glass);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.34, 6), MAT.verdigris);
  cap.position.y = 4.0; cap.castShadow = true; g.add(cap);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), MAT.brass);
  finial.position.y = 4.24; g.add(finial);
  g.position.set(x, 0, z);
  scene.add(g);
  return g;
}
[[6.4, 6.4], [-6.4, 6.4], [8.6, -3.4], [-8.6, -3.4]].forEach(([x, z]) => lampPost(x, z));

// ---------------- districts: relighting + plaza dressing ----------------
// Each district relights the same plaza and swaps its dressing, so
// progress is visible in the world: Old Town slate dusk with barrels
// and crates; the Verdigris Quarter in copper-green gloaming with
// market stalls under verdigris awnings; the Lantern Steps in deep
// night strung with paper lanterns and stone step-lanterns.
const verdigrisDressing = new THREE.Group();
const lanternDressing = new THREE.Group();
scene.add(verdigrisDressing, lanternDressing);
{
  // Verdigris Quarter: market stalls + planters
  const awningTex = canvasTexture(256, 128, (g, w, h) => {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? '#3f7d74' : '#e8dcc0';
      g.fillRect(i * (w / 8), 0, w / 8, h);
    }
    g.fillStyle = 'rgba(30,40,38,0.18)';
    for (let i = 0; i < 8; i++) g.fillRect(i * (w / 8), 0, 3, h);
  }, 1, 1);
  const awningMat = new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.9, side: THREE.DoubleSide });
  const shrubMat = new THREE.MeshStandardMaterial({ color: 0x2e5d4a, roughness: 0.95 });
  function stall(x, z, rot) {
    const g = new THREE.Group();
    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.95, 1.15), MAT.wood);
    counter.position.y = 0.48; counter.castShadow = true; counter.receiveShadow = true;
    g.add(counter);
    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.1, 1.35), MAT.trim);
    counterTop.position.y = 1.0; counterTop.castShadow = true;
    g.add(counterTop);
    [[-1.18, -0.5], [1.18, -0.5], [-1.18, 0.5], [1.18, 0.5]].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.5, 8), MAT.iron);
      post.position.set(px, 1.25, pz); post.castShadow = true;
      g.add(post);
    });
    const awning = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.07, 1.75), awningMat);
    awning.position.y = 2.62; awning.rotation.x = -0.24; awning.castShadow = true;
    g.add(awning);
    const valance = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.34, 0.05), awningMat);
    valance.position.set(0, 2.32, 0.86);
    g.add(valance);
    // copper pots and jars on the counter
    for (let k = 0; k < 5; k++) {
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13 + (k % 3) * 0.035, 0.17, 0.3 + (k % 2) * 0.14, 12),
        k % 2 ? MAT.verdigris : MAT.brass,
      );
      pot.position.set(-0.95 + k * 0.47, 1.22, (k % 2 ? 0.22 : -0.18));
      pot.castShadow = true;
      g.add(pot);
    }
    g.position.set(x, 0, z); g.rotation.y = rot;
    verdigrisDressing.add(g);
  }
  stall(-7.4, 2.2, 0.85);
  stall(7.4, 2.2, -0.85);
  stall(-8.2, -3.6, 1.9);
  stall(8.2, -3.6, -1.9);
  // planters with clipped shrubs flanking the steps
  [[-5.6, 5.2], [5.6, 5.2], [-5.9, -1.2], [5.9, -1.2]].forEach(([x, z]) => {
    const planter = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.5, 0.72, 8), MAT.verdigris);
    planter.position.set(x, 0.36, z); planter.castShadow = true; planter.receiveShadow = true;
    verdigrisDressing.add(planter);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.06, 8, 24), MAT.brassDark);
    rim.rotation.x = Math.PI / 2; rim.position.set(x, 0.74, z);
    verdigrisDressing.add(rim);
    const shrub = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 1), shrubMat);
    shrub.position.set(x, 1.28, z); shrub.scale.y = 1.18; shrub.castShadow = true;
    verdigrisDressing.add(shrub);
  });
  // a verdigris fountain basin off to the left of the plaza
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.75, 0.62, 20), MAT.stone);
  basin.position.set(-9.6, 0.31, 5.6); basin.castShadow = true; basin.receiveShadow = true;
  verdigrisDressing.add(basin);
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(1.38, 24),
    new THREE.MeshStandardMaterial({ color: 0x2a5d5a, emissive: 0x1d4a48, emissiveIntensity: 0.55, roughness: 0.25, metalness: 0.35 }),
  );
  water.rotation.x = -Math.PI / 2; water.position.set(-9.6, 0.64, 5.6);
  verdigrisDressing.add(water);
  const fountainPost = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, 1.5, 10), MAT.verdigris);
  fountainPost.position.set(-9.6, 1.25, 5.6); fountainPost.castShadow = true;
  verdigrisDressing.add(fountainPost);
  const fountainBell = makeBell(0.85);
  fountainBell.position.set(-9.6, 2.15, 5.6);
  verdigrisDressing.add(fountainBell);
}
{
  // Lantern Steps: paper-lantern strings + stone step lanterns.
  // Strings run down the sides and across the back, never across
  // the pointer corridor in front of the bells.
  const paperMats = [0xffb45e, 0xf2d492, 0xe88a4d].map((c) => new THREE.MeshStandardMaterial({
    color: 0x4a3418, emissive: c, emissiveIntensity: 2.1, roughness: 0.6,
  }));
  paperMats.forEach((m) => lampGlassMats.push(m));
  const stringMat = new THREE.MeshBasicMaterial({ color: 0x1a2030 });
  function lanternString(from, to, count) {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
    const mid = a.clone().add(b).multiplyScalar(0.5); mid.y -= 1.15;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const rope = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.022, 5), stringMat);
    lanternDressing.add(rope);
    for (let k = 1; k <= count; k++) {
      const p = curve.getPoint(k / (count + 1));
      const drop = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.3, 5), stringMat);
      drop.position.set(p.x, p.y - 0.15, p.z);
      lanternDressing.add(drop);
      const lantern = new THREE.Mesh(
        new THREE.SphereGeometry(0.27, 14, 10), paperMats[k % paperMats.length],
      );
      lantern.scale.y = 0.82;
      lantern.position.set(p.x, p.y - 0.52, p.z);
      lanternDressing.add(lantern);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.08, 8), MAT.iron);
      cap.position.set(p.x, p.y - 0.28, p.z);
      lanternDressing.add(cap);
    }
  }
  lanternString([-6.4, 4.3, 6.4], [-8.6, 4.3, -3.4], 7);
  lanternString([6.4, 4.3, 6.4], [8.6, 4.3, -3.4], 7);
  lanternString([-8.6, 4.3, -3.4], [8.6, 4.3, -3.4], 11);
  lanternString([-4.15, 11.9, 3.35], [-8.6, 4.3, -3.4], 6);
  lanternString([4.15, 11.9, 3.35], [8.6, 4.3, -3.4], 6);
  // stone step lanterns flanking the plinth steps
  [[-4.9, 4.6], [4.9, 4.6], [-5.4, 0.4], [5.4, 0.4]].forEach(([x, z]) => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.3, 8), MAT.stoneDark);
    base.position.y = 0.15; base.castShadow = true; g.add(base);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.85, 8), MAT.stone);
    shaft.position.y = 0.72; shaft.castShadow = true; g.add(shaft);
    const chamberMat = new THREE.MeshStandardMaterial({
      color: 0x4a3418, emissive: 0xffb45e, emissiveIntensity: 2.3, roughness: 0.4,
    });
    lampGlassMats.push(chamberMat);
    const chamber = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.52, 0.52), chamberMat);
    chamber.position.y = 1.42; g.add(chamber);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.62), MAT.stoneDark);
    frame.position.y = 1.16; g.add(frame);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.42, 4), MAT.stoneDark);
    cap.rotation.y = Math.PI / 4; cap.position.y = 1.9; cap.castShadow = true; g.add(cap);
    const jewel = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), MAT.brass);
    jewel.position.y = 2.18; g.add(jewel);
    g.position.set(x, 0, z);
    lanternDressing.add(g);
  });
}

const DISTRICTS = {
  'The Old Town': {
    dressing: () => oldTownDressing,
    fog: 0x2a3448, horizon: [0.76, 0.49, 0.31], mid: [0.24, 0.34, 0.46], zenith: [0.07, 0.11, 0.22],
    hemiSky: 0x93a7cc, hemiGround: 0x4a3a28, hemi: 0.85,
    moon: 0xc3d2f2, moonI: 1.9, lantern: 0xffb45e, lanternI: 120, plaza: 0xff9c46, plazaI: 46,
    lampEmissive: 0xffb45e, exposure: 1.14, stars: 0.85,
    houseWall: 0x7e8aa6, houseWall2: 0xa68a8c, houseRoof: 0x333c52, houseRoof2: 0x54383c,
  },
  'The Verdigris Quarter': {
    dressing: () => verdigrisDressing,
    fog: 0x22383c, horizon: [0.57, 0.55, 0.35], mid: [0.16, 0.34, 0.36], zenith: [0.05, 0.13, 0.2],
    hemiSky: 0x8fc4b8, hemiGround: 0x3a4030, hemi: 0.8,
    moon: 0xb8e0d4, moonI: 1.65, lantern: 0xffc98a, lanternI: 105, plaza: 0x7fc4a8, plazaI: 40,
    lampEmissive: 0xffc98a, exposure: 1.1, stars: 0.7,
    houseWall: 0x74a29c, houseWall2: 0x8aa48a, houseRoof: 0x2c4a4c, houseRoof2: 0x3d5a50,
  },
  'The Lantern Steps': {
    dressing: () => lanternDressing,
    fog: 0x1c2236, horizon: [0.64, 0.39, 0.25], mid: [0.15, 0.2, 0.36], zenith: [0.03, 0.05, 0.14],
    hemiSky: 0x7286b8, hemiGround: 0x3d2c1e, hemi: 0.68,
    moon: 0xd4def8, moonI: 1.55, lantern: 0xffa64d, lanternI: 140, plaza: 0xff8f3d, plazaI: 58,
    lampEmissive: 0xffa64d, exposure: 1.18, stars: 1.0,
    houseWall: 0x6c7694, houseWall2: 0x8c7480, houseRoof: 0x2a3049, houseRoof2: 0x453036,
  },
};
let currentDistrict = 'The Old Town';
let lanternBase = 120, plazaBase = 46, starBase = 0.85;
function applyDistrict(name) {
  const d = DISTRICTS[name] || DISTRICTS['The Old Town'];
  currentDistrict = DISTRICTS[name] ? name : 'The Old Town';
  oldTownDressing.visible = d.dressing() === oldTownDressing;
  verdigrisDressing.visible = d.dressing() === verdigrisDressing;
  lanternDressing.visible = d.dressing() === lanternDressing;
  scene.fog.color.setHex(d.fog);
  skyUniforms.uHorizon.value.setRGB(...d.horizon);
  skyUniforms.uMid.value.setRGB(...d.mid);
  skyUniforms.uZenith.value.setRGB(...d.zenith);
  hemiLight.color.setHex(d.hemiSky);
  hemiLight.groundColor.setHex(d.hemiGround);
  hemiLight.intensity = d.hemi;
  moonLight.color.setHex(d.moon);
  moonLight.intensity = d.moonI;
  lanternLight.color.setHex(d.lantern);
  plazaGlow.color.setHex(d.plaza);
  lanternBase = d.lanternI; plazaBase = d.plazaI; starBase = d.stars;
  lampGlassMats.forEach((m) => { if (m.emissive) m.emissive.setHex(d.lampEmissive); });
  renderer.toneMappingExposure = d.exposure;
  MAT.houseWall.color.setHex(d.houseWall);
  MAT.houseWall2.color.setHex(d.houseWall2);
  MAT.houseRoof.color.setHex(d.houseRoof);
  MAT.houseRoof2.color.setHex(d.houseRoof2);
}
applyDistrict('The Old Town');

// ---------------- the tower ----------------
const TIER_R = [2.55, 2.2, 1.85];
const TIER_H = [3.1, 3.0, 2.9];
const TIER_Y = [1.0, 4.38, 7.66]; // bottom of each tier
const tierGroups = [];
const bellPivots = [];
const bellBackMats = [];
const hitMeshes = [];
const wornMarkers = [];

function archShape(w, h) {
  const s = new THREE.Shape();
  const r = w / 2;
  s.moveTo(-r, -h / 2);
  s.lineTo(-r, h / 2 - r);
  s.absarc(0, h / 2 - r, r, Math.PI, 0, true);
  s.lineTo(r, -h / 2);
  s.closePath();
  return new THREE.ShapeGeometry(s, 20);
}

function makeBell(scale = 1) {
  const pts = [];
  pts.push(new THREE.Vector2(0.02, 0));
  pts.push(new THREE.Vector2(0.16, -0.04));
  pts.push(new THREE.Vector2(0.19, -0.22));
  pts.push(new THREE.Vector2(0.23, -0.42));
  pts.push(new THREE.Vector2(0.32, -0.58));
  pts.push(new THREE.Vector2(0.38, -0.66));
  pts.push(new THREE.Vector2(0.34, -0.72));
  const bell = new THREE.Mesh(new THREE.LatheGeometry(pts, 26), bellMat);
  bell.scale.setScalar(scale);
  bell.castShadow = true;
  const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.09 * scale, 10, 8), MAT.iron);
  clapper.position.y = -0.74 * scale;
  const pivot = new THREE.Group();
  pivot.add(bell, clapper);
  const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.72 * scale, 0.11, 0.14), MAT.wood);
  yoke.position.y = 0.05;
  pivot.add(yoke);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.365 * scale, 0.035 * scale, 8, 26), MAT.brassDark);
  rim.rotation.x = Math.PI / 2; rim.position.y = -0.68 * scale;
  pivot.add(rim);
  const rope = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022 * scale, 0.022 * scale, 0.55 * scale, 6), MAT.wood);
  rope.position.set(0.3 * scale, -0.32 * scale, 0);
  pivot.add(rope);
  return pivot;
}

function buildTier(i) {
  const r = TIER_R[i], h = TIER_H[i], y0 = TIER_Y[i];
  const group = new THREE.Group();
  group.position.y = y0;

  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 0.965, r, h, 40, 1), MAT.stone,
  );
  body.position.y = h / 2;
  body.castShadow = true; body.receiveShadow = true;
  body.userData.tier = i;
  group.add(body);
  hitMeshes.push(body);

  // gear teeth around the tier foot — the ring the neighbours mesh with
  const toothGeo = new THREE.BoxGeometry(0.3, 0.34, 0.24);
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    const tooth = new THREE.Mesh(toothGeo, k % 6 === 0 ? MAT.verdigris : (k % 2 ? MAT.brassDark : MAT.iron));
    tooth.position.set(Math.sin(a) * (r + 0.1), 0.2, Math.cos(a) * (r + 0.1));
    tooth.rotation.y = a;
    tooth.castShadow = true;
    group.add(tooth);
  }
  const gearRing = new THREE.Mesh(
    new THREE.CylinderGeometry(r + 0.06, r + 0.12, 0.3, 40), MAT.iron,
  );
  gearRing.position.y = 0.2; gearRing.castShadow = true;
  group.add(gearRing);

  // worn-tooth marker (shown only on the marked tier): a chipped
  // rust tooth with a brass warning pin, riding the gear ring so
  // the damage turns with the tier it belongs to.
  const worn = new THREE.Group();
  const chip = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.2, 0.3),
    new THREE.MeshStandardMaterial({ color: 0x9a4a38, roughness: 0.95 }),
  );
  chip.position.set(0, 0.34, r + 0.14); chip.rotation.z = 0.5; chip.rotation.x = -0.3;
  worn.add(chip);
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.5, 8), MAT.brass);
  pin.position.set(0, 0.62, r + 0.14); pin.rotation.x = 0.35;
  worn.add(pin);
  const pinHead = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 9), MAT.brass);
  pinHead.position.set(0, 0.86, r + 0.05);
  worn.add(pinHead);
  // rust pennant on the pin: reads from across the plaza even
  // when the chipped tooth itself has turned away
  const flagShape = new THREE.Shape();
  flagShape.moveTo(0, 0); flagShape.lineTo(0.62, -0.13); flagShape.lineTo(0, -0.3);
  flagShape.closePath();
  const flag = new THREE.Mesh(
    new THREE.ShapeGeometry(flagShape),
    new THREE.MeshStandardMaterial({ color: 0xa8543f, roughness: 0.9, side: THREE.DoubleSide }),
  );
  flag.position.set(0.03, 0.88, r + 0.05);
  worn.add(flag);
  worn.userData.flag = flag;
  worn.visible = false;
  group.add(worn);
  wornMarkers.push(worn);

  // cornice with dentils at the tier crown
  const cornice = new THREE.Mesh(
    new THREE.CylinderGeometry(r + 0.24, r + 0.1, 0.3, 40), MAT.trim,
  );
  cornice.position.y = h - 0.08; cornice.castShadow = true; cornice.receiveShadow = true;
  group.add(cornice);
  const dentilGeo = new THREE.BoxGeometry(0.17, 0.2, 0.17);
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * Math.PI * 2;
    const dentil = new THREE.Mesh(dentilGeo, MAT.stoneDark);
    dentil.position.set(Math.sin(a) * (r + 0.13), h - 0.32, Math.cos(a) * (r + 0.13));
    dentil.rotation.y = a;
    group.add(dentil);
  }
  const brassBand = new THREE.Mesh(
    new THREE.TorusGeometry(r + 0.25, 0.045, 8, 56), MAT.brass,
  );
  brassBand.rotation.x = Math.PI / 2; brassBand.position.y = h + 0.06;
  group.add(brassBand);

  // six arched windows; angle 0 carries the brass bell
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const isBell = k === 0;
    const winGroup = new THREE.Group();
    const rr = r - (1 - 0.965) * r * 0.5 + 0.03;
    winGroup.position.set(Math.sin(a) * rr, h * 0.56, Math.cos(a) * rr);
    winGroup.rotation.y = a;
    const fw = isBell ? 1.06 : 0.72, fh = isBell ? 1.78 : 1.3;
    const frame = new THREE.Mesh(
      archShape(fw, fh), isBell ? MAT.brass : MAT.trim,
    );
    frame.position.z = 0.01;
    winGroup.add(frame);
    let backMat;
    if (isBell) {
      backMat = new THREE.MeshStandardMaterial({
        map: bellBackTex, color: 0x8a6a4a, emissive: 0xffa63e,
        emissiveMap: bellBackTex, emissiveIntensity: 0.8, roughness: 0.5,
      });
      bellBackMats.push(backMat);
    } else {
      backMat = (k + i) % 3 === 2 ? windowDarkMat : windowLitMat();
      if (backMat.emissiveIntensity) backMat.emissiveIntensity = 0.85;
    }
    const back = new THREE.Mesh(archShape(fw - 0.17, fh - 0.17), backMat);
    back.position.z = 0.045;
    winGroup.add(back);
    if (isBell) {
      const pivot = makeBell(1.52);
      pivot.position.set(0, fh / 2 - 0.14, 0.3);
      // keystone + pilasters frame the bell arch like dressed stone
      const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.16), MAT.trim);
      keystone.position.set(0, fh / 2 + 0.02, 0.08);
      winGroup.add(keystone);
      [-1, 1].forEach((sd) => {
        const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.17, fh - 0.3, 0.14), MAT.trim);
        pilaster.position.set(sd * (fw / 2 + 0.05), -0.12, 0.05);
        winGroup.add(pilaster);
        const capital = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.14, 0.2), MAT.brassDark);
        capital.position.set(sd * (fw / 2 + 0.05), fh / 2 - 0.42, 0.06);
        winGroup.add(capital);
      });
      winGroup.add(pivot);
      bellPivots.push(pivot);
      // sill + hanging sign bracket
      const sill = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.13, 0.34), MAT.trim);
      sill.position.set(0, -fh / 2 - 0.05, 0.1); sill.castShadow = true;
      winGroup.add(sill);
    } else {
      const mullV = new THREE.Mesh(new THREE.BoxGeometry(0.05, fh - 0.24, 0.03), MAT.iron);
      mullV.position.z = 0.07; winGroup.add(mullV);
      const mullH = new THREE.Mesh(new THREE.BoxGeometry(fw - 0.24, 0.05, 0.03), MAT.iron);
      mullH.position.set(0, -0.08, 0.07); winGroup.add(mullH);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 0.26), MAT.trim);
      sill.position.set(0, -fh / 2 - 0.04, 0.08);
      winGroup.add(sill);
    }
    group.add(winGroup);
  }

  // vertical ribs between windows
  for (let k = 0; k < 6; k++) {
    const a = ((k + 0.5) / 6) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.2, h - 0.85, 0.16), MAT.stoneDark);
    rib.position.set(Math.sin(a) * (r + 0.02), h / 2, Math.cos(a) * (r + 0.02));
    rib.rotation.y = a;
    rib.castShadow = true;
    group.add(rib);
  }

  scene.add(group);
  tierGroups.push(group);
  return group;
}
for (let i = 0; i < 3; i++) buildTier(i);

// roof + weathervane ride the top tier
{
  const top = tierGroups[2], h = TIER_H[2];
  const eave = new THREE.Mesh(
    new THREE.CylinderGeometry(TIER_R[2] + 0.42, TIER_R[2] + 0.24, 0.26, 40), MAT.verdigris,
  );
  eave.position.y = h + 0.16; eave.castShadow = true;
  top.add(eave);
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(TIER_R[2] + 0.34, 2.7, 40), MAT.roof,
  );
  roof.position.y = h + 0.28 + 1.35; roof.castShadow = true;
  top.add(roof);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), MAT.brass);
  finial.position.y = h + 3.08;
  top.add(finial);
  const vane = new THREE.Group();
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.95, 8), MAT.brassDark);
  rod.position.y = 0.42; vane.add(rod);
  const arrow = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.05, 0.05), MAT.brass);
  arrow.position.y = 0.82; vane.add(arrow);
  const arrowHead = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.34, 4), MAT.brass);
  arrowHead.rotation.z = -Math.PI / 2; arrowHead.position.set(0.68, 0.82, 0);
  vane.add(arrowHead);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.3, 0.04), MAT.verdigris);
  tail.position.set(-0.62, 0.82, 0); vane.add(tail);
  vane.position.y = h + 3.12;
  top.add(vane);
}

// fixed plinth, steps and door (the one part that never turns)
{
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(3.35, 3.6, 1.0, 8), MAT.stone,
  );
  plinth.position.y = 0.5; plinth.castShadow = true; plinth.receiveShadow = true;
  scene.add(plinth);
  const step1 = new THREE.Mesh(new THREE.CylinderGeometry(4.25, 4.45, 0.34, 8), MAT.stoneDark);
  step1.position.y = 0.17; step1.receiveShadow = true; step1.castShadow = true;
  scene.add(step1);
  const doorFrame = new THREE.Mesh(archShape(1.15, 1.85), MAT.trim);
  doorFrame.position.set(0, 0.92, 3.44);
  scene.add(doorFrame);
  const door = new THREE.Mesh(archShape(0.94, 1.68), MAT.wood);
  door.position.set(0, 0.88, 3.5);
  scene.add(door);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), MAT.brass);
  knob.position.set(0.3, 0.85, 3.58);
  scene.add(knob);
}

// ---------------- pointer arch (fixed gantry) ----------------
const archWoodMat = new THREE.MeshStandardMaterial({
  map: woodTex, color: 0x8f7460, roughness: 0.88,
});
const tickMats = [];
const tickGlows = [];
let archLantern;
{
  const arch = new THREE.Group();
  const postGeo = new THREE.CylinderGeometry(0.17, 0.22, 12.1, 12);
  [-4.15, 4.15].forEach((x) => {
    const post = new THREE.Mesh(postGeo, archWoodMat);
    post.position.set(x, 6.05, 3.35); post.castShadow = true;
    arch.add(post);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.62, 0.5, 8), MAT.stoneDark);
    foot.position.set(x, 0.25, 3.35); foot.castShadow = true;
    arch.add(foot);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 8, 18), MAT.brass);
    collar.rotation.x = Math.PI / 2; collar.position.set(x, 8.6, 3.35);
    arch.add(collar);
    [2.6, 5.4].forEach((by) => {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.045, 8, 18), MAT.iron);
      band.rotation.x = Math.PI / 2; band.position.set(x, by, 3.35);
      arch.add(band);
    });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), MAT.brass);
    ball.position.set(x, 12.32, 3.35);
    arch.add(ball);
  });
  const beam = new THREE.Mesh(new THREE.BoxGeometry(8.9, 0.34, 0.3), archWoodMat);
  beam.position.set(0, 12.05, 3.35); beam.castShadow = true;
  arch.add(beam);
  const beamTrim = new THREE.Mesh(new THREE.BoxGeometry(8.9, 0.09, 0.36), MAT.brassDark);
  beamTrim.position.set(0, 11.84, 3.35);
  arch.add(beamTrim);
  // diagonal braces
  [-1, 1].forEach((s) => {
    const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.5, 8), MAT.iron);
    brace.position.set(s * 3.55, 11.05, 3.35);
    brace.rotation.z = s * 0.72;
    arch.add(brace);
  });
  // hanging lantern at the centre of the arch
  archLantern = new THREE.Group();
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.75, 6), MAT.iron);
  chain.position.y = -0.37; archLantern.add(chain);
  const lampGlassMat = new THREE.MeshStandardMaterial({
    color: 0x4a3418, emissive: 0xffb45e, emissiveIntensity: 2.8, roughness: 0.3,
  });
  lampGlassMats.push(lampGlassMat);
  const lampGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.38, 0.68, 6), lampGlassMat);
  lampGlass.position.y = -1.12; archLantern.add(lampGlass);
  const lampCap = new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.4, 6), MAT.verdigris);
  lampCap.position.y = -0.62; archLantern.add(lampCap);
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.26, 0.14, 6), MAT.brassDark);
  lampBase.position.y = -1.52; archLantern.add(lampBase);
  archLantern.position.set(0, 11.88, 3.35);
  arch.add(archLantern);
  // centre pointer arrow under the lantern
  const pointer = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.55, 4), MAT.brass);
  pointer.rotation.x = Math.PI; pointer.rotation.y = Math.PI / 4;
  pointer.position.set(0, 10.02, 3.35);
  arch.add(pointer);

  // one brass tick per tier, marking where its bell must stand:
  // a chevron on an iron backplate, arms reaching from both posts
  const glowTex = canvasTexture(128, 128, (g, w, h) => {
    const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,190,100,0.85)');
    grad.addColorStop(0.4, 'rgba(255,166,62,0.35)');
    grad.addColorStop(1, 'rgba(255,166,62,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  });
  glowTex.wrapS = glowTex.wrapT = THREE.ClampToEdgeWrapping;
  for (let i = 0; i < 3; i++) {
    const bellY = TIER_Y[i] + TIER_H[i] * 0.56;
    const tickY = bellY + 1.3;
    [-1, 1].forEach((sd) => {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 4.0, 8), MAT.brassDark);
      arm.rotation.z = Math.PI / 2;
      arm.position.set(sd * 2.12, tickY, 3.35);
      arch.add(arm);
      const joint = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), MAT.brass);
      joint.position.set(sd * 4.15, tickY, 3.35);
      arch.add(joint);
    });
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.07, 24), MAT.iron);
    plate.rotation.x = Math.PI / 2;
    plate.position.set(0, tickY, 3.3);
    arch.add(plate);
    const plateRim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 8, 28), MAT.brass);
    plateRim.position.set(0, tickY, 3.36);
    arch.add(plateRim);
    const tickMat = new THREE.MeshStandardMaterial({
      color: 0xa87c34, emissive: 0xffa63e, emissiveIntensity: 0.14,
      roughness: 0.35, metalness: 0.85,
    });
    tickMats.push(tickMat);
    const tick = new THREE.Mesh(new THREE.ConeGeometry(0.23, 0.6, 4), tickMat);
    tick.rotation.x = Math.PI; tick.rotation.y = Math.PI / 4;
    tick.position.set(0, tickY - 0.06, 3.42);
    arch.add(tick);
    const drop = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.62, 6), MAT.brassDark);
    drop.position.set(0, bellY + 0.72, 3.35);
    arch.add(drop);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, transparent: true, opacity: 0, depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    glow.scale.set(1.7, 1.7, 1);
    glow.position.set(0, tickY - 0.1, 3.55);
    arch.add(glow);
    tickGlows.push(glow);
  }
  scene.add(arch);
}

// hover ring + direction arrow
const hoverRing = new THREE.Mesh(
  new THREE.TorusGeometry(1, 0.05, 8, 64),
  new THREE.MeshStandardMaterial({
    color: 0xd9b264, emissive: 0xe8a33d, emissiveIntensity: 0.9, roughness: 0.4,
  }),
);
hoverRing.rotation.x = Math.PI / 2;
hoverRing.visible = false;
scene.add(hoverRing);
const hoverArrow = new THREE.Group();
{
  const arc = new THREE.Mesh(
    new THREE.TorusGeometry(1, 0.055, 8, 44, 1.5),
    hoverRing.material,
  );
  arc.rotation.x = Math.PI / 2;
  hoverArrow.add(arc);
  // three chevrons riding the arc, the last one biggest: the
  // direction reads at a glance, never as a plain ring
  [0.35, 0.85, 1.42].forEach((ang, k) => {
    const size = 0.17 + k * 0.07;
    const head = new THREE.Mesh(new THREE.ConeGeometry(size, size * 2.6, 10), hoverRing.material);
    head.position.set(Math.cos(ang), 0, -Math.sin(ang));
    head.rotation.order = 'YXZ';
    head.rotation.y = Math.PI + ang; // cone axis along the arc tangent
    head.rotation.x = Math.PI / 2;
    hoverArrow.add(head);
  });
  hoverArrow.visible = false;
  scene.add(hoverArrow);
}

// ---------------- particles (dust & brass sparks) ----------------
const P_COUNT = 360;
const pPos = new Float32Array(P_COUNT * 3);
const pCol = new Float32Array(P_COUNT * 3);
const pVel = new Float32Array(P_COUNT * 3);
const pLife = new Float32Array(P_COUNT);
let pCursor = 0;
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
const dotTex = canvasTexture(64, 64, (g, w, h) => {
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
});
dotTex.wrapS = dotTex.wrapT = THREE.ClampToEdgeWrapping;
const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({
  size: 0.17, vertexColors: true, transparent: true, opacity: 0.95,
  depthWrite: false, map: dotTex,
}));
particles.frustumCulled = false;
scene.add(particles);
for (let i = 0; i < P_COUNT; i++) pPos[i * 3 + 1] = -50;
function spawnParticles(x, y, z, count, color, spread = 1.6, up = 1.6) {
  const c = new THREE.Color(color);
  for (let n = 0; n < count; n++) {
    const i = pCursor; pCursor = (pCursor + 1) % P_COUNT;
    pPos.set([x + (Math.random() - 0.5) * 0.7, y + (Math.random() - 0.5) * 0.4,
              z + (Math.random() - 0.5) * 0.7], i * 3);
    pVel.set([(Math.random() - 0.5) * spread, Math.random() * up,
              (Math.random() - 0.5) * spread + 0.7], i * 3);
    const jitter = 0.75 + Math.random() * 0.45;
    pCol.set([c.r * jitter, c.g * jitter, c.b * jitter], i * 3);
    pLife[i] = 0.7 + Math.random() * 0.8;
  }
}
function updateParticles(dt) {
  for (let i = 0; i < P_COUNT; i++) {
    if (pLife[i] <= 0) continue;
    pLife[i] -= dt;
    if (pLife[i] <= 0) { pPos[i * 3 + 1] = -50; continue; }
    pVel[i * 3 + 1] -= 2.6 * dt;
    pPos[i * 3] += pVel[i * 3] * dt;
    pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt;
    pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
  }
  pGeo.attributes.position.needsUpdate = true;
  pGeo.attributes.color.needsUpdate = true;
}

// ambient life: warm motes drifting in the lantern light and
// woodsmoke curling from the house chimneys
const moteCount = 130;
const motePos = new Float32Array(moteCount * 3);
for (let i = 0; i < moteCount; i++) {
  const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 9;
  motePos.set([Math.cos(a) * r, 0.4 + Math.random() * 8.5, Math.sin(a) * r], i * 3);
}
const moteGeo = new THREE.BufferGeometry();
moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({
  color: 0xffc98a, size: 0.11, transparent: true, opacity: 0.5,
  depthWrite: false, map: dotTex,
}));
motes.frustumCulled = false;
scene.add(motes);

const smokePerChimney = 7;
const smokeCount = Math.max(1, chimneyTops.length) * smokePerChimney;
const smokePos = new Float32Array(smokeCount * 3);
const smokeSeed = new Float32Array(smokeCount);
for (let i = 0; i < smokeCount; i++) smokeSeed[i] = Math.random();
const smokeGeo = new THREE.BufferGeometry();
smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
const smoke = new THREE.Points(smokeGeo, new THREE.PointsMaterial({
  color: 0xaeb8ca, size: 1.25, transparent: true, opacity: 0.13,
  depthWrite: false, map: dotTex,
}));
smoke.frustumCulled = false;
scene.add(smoke);
function updateAmbient(dt) {
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] += Math.sin(elapsed * 0.4 + i * 1.7) * dt * 0.22;
    motePos[i * 3 + 1] += Math.sin(elapsed * 0.55 + i * 2.3) * dt * 0.16;
    motePos[i * 3 + 2] += Math.cos(elapsed * 0.34 + i) * dt * 0.22;
  }
  moteGeo.attributes.position.needsUpdate = true;
  chimneyTops.forEach((top, c) => {
    for (let k = 0; k < smokePerChimney; k++) {
      const i = c * smokePerChimney + k;
      const life = (elapsed * 0.14 + smokeSeed[i] + k / smokePerChimney) % 1;
      smokePos[i * 3] = top.x + life * 2.4 + Math.sin(life * 9 + c) * 0.3;
      smokePos[i * 3 + 1] = top.y + 0.2 + life * 3.4;
      smokePos[i * 3 + 2] = top.z + life * 0.8;
    }
  });
  smokeGeo.attributes.position.needsUpdate = true;
  cloudGroup.rotation.y += dt * 0.0035;
  if (hoverArrow.visible) {
    const pulse = 1 + Math.sin(elapsed * 6) * 0.035;
    hoverRing.material.emissiveIntensity = 0.95 + Math.sin(elapsed * 6) * 0.35;
    hoverArrow.children.forEach((child, k) => {
      if (k > 0) child.scale.setScalar(pulse);
    });
  }
  wornMarkers.forEach((m) => {
    if (m.visible && m.userData.flag) {
      m.userData.flag.rotation.y = Math.sin(elapsed * 5.2) * 0.45;
    }
  });
  tickGlows.forEach((glow, i) => {
    if (glow.material.opacity > 0.6) {
      const base = 1.7 + Math.sin(elapsed * 4 + i * 1.4) * 0.18;
      glow.scale.set(base, base, 1);
    }
  });
}

// ---------------- game state & UI ----------------
let mode = 'menu';            // menu | play
let paused = false;
let level = LEVELS[0];
let state = createState(level, { counterweights: save.counterweights });
let angles = level.scramble.map((o) => o * Math.PI / 3);
let anim = null;              // { t, dur, from:[], to:[], onDone }
let hoveredTier = -1;
let decoupleArmed = false;
let hoverDir = 1;
let swingT = 99;              // bell-swing clock; large = still
let trauma = 0;
let toastTimer = null;
let completeTimer = null;

function toast(msg, ms = 2600) {
  $('toast-text').textContent = msg;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), ms);
}

function showScreen(name) {
  for (const s of ['menu', 'how', 'settings', 'pause', 'complete']) {
    $('screen-' + s).classList.toggle('open', s === name);
  }
  const inPlay = mode === 'play';
  $('hud').classList.toggle('hidden', !inPlay);
  $('ledger').classList.toggle('hidden', !inPlay);
  $('tier-bar').classList.toggle('hidden', !inPlay);
  $('controls-line').classList.toggle('hidden', !inPlay);
}

const DISTRICT_TAG = {
  'The Old Town': ' · slate dusk',
  'The Verdigris Quarter': ' · copper-green gloaming',
  'The Lantern Steps': ' · deep night, paper lanterns',
};
function buildLevelCards() {
  const box = $('level-cards');
  box.innerHTML = '';
  let lastDistrict = null;
  for (const l of LEVELS) {
    if (l.district !== lastDistrict) {
      lastDistrict = l.district;
      const label = document.createElement('p');
      label.className = 'district-label';
      label.textContent = l.district + DISTRICT_TAG[l.district];
      label.dataset.district = l.district;
      box.appendChild(label);
    }
    const locked = !unlockAll && l.id > save.unlocked;
    const card = document.createElement('button');
    card.className = 'level-card';
    card.type = 'button';
    card.disabled = locked;
    const rank = save.ranks[l.id];
    const best = save.best[l.id];
    card.innerHTML =
      `<span class="numeral">${ROMAN[l.id - 1]}</span>` +
      `<span class="card-main"><span class="card-name">${l.name}</span>` +
      `<span class="card-sub">${locked ? 'Locked — ring the tower before it'
        : `par ${l.par}/${l.budget}${best ? ` · best ${best}` : ''}` +
          `${l.weightsOpen ? ' · ⚙' : ''}${l.chimeEvery ? ` ♪${l.chimeEvery}` : ''}` +
          `${l.wornTier !== null ? ` · worn ${['bot', 'mid', 'top'][l.wornTier]}` : ''}`}</span></span>` +
      `<span class="card-rank${rank ? '' : ' empty'}">${rank || (locked ? '—' : '·')}</span>`;
    card.addEventListener('click', () => { ensureAudio(); sfx.tick(); startLevel(l.id); });
    card.addEventListener('mouseenter', () => applyDistrict(l.district));
    card.addEventListener('focus', () => applyDistrict(l.district));
    box.appendChild(card);
  }
  const rung = Object.keys(save.ranks).length;
  $('menu-tally').textContent =
    `${rung} of ${LEVELS.length} towers ring true · ${save.counterweights} counterweights in the mender's pouch`;
}

function updateHUD() {
  $('hud-level').textContent = `Tower ${ROMAN[level.id - 1]} — ${level.name.replace(/^The /, '')}`;
  $('hud-turns').textContent = `${state.turns} turn${state.turns === 1 ? '' : 's'} · par ${level.par}`;
  $('hud-weights-n').textContent = state.counterweights;
  $('hint').textContent = level.hint;
  document.querySelector('.ledger-title').textContent =
    level.district + ' — clockmender\'s ledger';
  const pips = $('budget-pips');
  pips.innerHTML = '';
  for (let i = 0; i < level.budget; i++) {
    const pip = document.createElement('span');
    pip.className = 'pip' + (i < state.turns ? ' spent' : '') + (i === level.par - 1 ? ' par' : '');
    pips.appendChild(pip);
  }
  // aligned bells: tick + window glow; the top tick flares when
  // the next turn will trigger the chime slip (telegraph).
  const slipNext = chimeIn(level, state.turns) === 1 && state.status === 'playing';
  state.offsets.forEach((o, i) => {
    const aligned = o === 0;
    tickMats[i].emissiveIntensity = aligned ? 2.2 : (i === 2 && slipNext ? 1.5 : 0.14);
    tickGlows[i].material.opacity = aligned ? 0.85 : (i === 2 && slipNext ? 0.45 : 0);
    bellBackMats[i].emissiveIntensity = aligned ? 1.95 : 0.8;
  });
  wornMarkers.forEach((m, i) => { m.visible = level.wornTier === i; });
  document.querySelectorAll('.turn-btn').forEach((btn) => {
    const wornBtn = Number(btn.dataset.tier) === level.wornTier;
    btn.classList.toggle('worn', wornBtn);
    btn.title = wornBtn
      ? `Worn tooth — the ${TIER_NAMES[level.wornTier]} tier will not turn back`
      : '';
  });
  updateLedgerChips();
}

// Ledger chips unseal one system at a time, as each is taught:
// counterweights at Tower IV, the chime at VII, the worn tooth
// at X. Before its tower a chip stays a sealed "?" page.
function updateLedgerChips() {
  const w = $('chip-weights'), c = $('chip-chime'), t = $('chip-worn');
  if (!level.weightsOpen) {
    w.textContent = '? Counterweights';
    w.className = 'chip sealed';
  } else if (state.decoupledUsed) {
    w.textContent = '⚙ Freed turn spent';
    w.className = 'chip spent';
  } else if (decoupleArmed) {
    w.textContent = '⚙ Freed turn armed — pick a tier';
    w.className = 'chip armed';
  } else {
    w.textContent = `⚙ Free one turn · ${PRICES.decouple} counterweights (Q)`;
    w.className = 'chip open';
  }
  if (level.id < 7) {
    c.textContent = '? Chime schedule';
    c.className = 'chip sealed';
  } else if (level.chimeEvery) {
    const n = chimeIn(level, state.turns);
    c.textContent = n === 1
      ? '♪ Chime on your next turn — top slips clockwise'
      : `♪ Chime in ${n} turns · top slips clockwise`;
    c.className = 'chip open' + (n === 1 ? ' urgent' : '');
  } else {
    c.textContent = '♪ No chime on this tower';
    c.className = 'chip open quiet';
  }
  if (level.id < 10) {
    t.textContent = '? Worn tooth';
    t.className = 'chip sealed';
  } else if (level.wornTier !== null) {
    t.textContent = `Worn tooth · ${TIER_NAMES[level.wornTier]} tier clockwise only`;
    t.className = 'chip open worn-chip';
  } else {
    t.textContent = 'No worn tooth here';
    t.className = 'chip open quiet';
  }
  $('ledger-note').textContent = !level.weightsOpen
    ? 'Sealed pages — the guild opens them on later towers.'
    : level.id < 7
      ? 'One freed turn per tower. Undo or restart refunds the spend.'
      : level.id < 10
        ? 'The chime slip lands after your turn — count it in.'
        : 'Worn teeth refuse by name and cost nothing.';
  const db = $('btn-decouple');
  db.classList.toggle('armed', decoupleArmed);
  db.classList.toggle('spent', state.decoupledUsed);
  $('decouple-label').textContent = !level.weightsOpen ? 'Sealed'
    : state.decoupledUsed ? 'Spent'
    : decoupleArmed ? 'Armed!' : `Free turn ${PRICES.decouple}⚙`;
}

function toggleDecouple() {
  ensureAudio();
  if (mode !== 'play' || paused) return;
  if (!level.weightsOpen) {
    toast(`Counterweights: spare turns bank here; spend ${PRICES.decouple} to free one turn from the gearing. The guild seals this page until Tower IV.`, 3600);
    sfx.tick(); return;
  }
  if (state.decoupledUsed) {
    toast('The freed turn is spent — one per tower. Undo or restart to mend differently.', 3000);
    sfx.denial(); return;
  }
  if (!decoupleArmed && state.counterweights < PRICES.decouple) {
    toast(`Not enough counterweights — freeing a turn costs ${PRICES.decouple}, the pouch holds ${state.counterweights}. Ring earlier towers under budget to bank more.`, 3600);
    sfx.denial(); return;
  }
  decoupleArmed = !decoupleArmed;
  sfx.tick();
  toast(decoupleArmed
    ? `Counterweights hung: your next turn is freed from the gearing (${PRICES.decouple} spent when it lands). Q to stand down.`
    : 'Counterweights stood down — the gearing holds as usual.', 2800);
  updateHUD();
}

function animateAngles(to, dur = 0.48, onDone = null) {
  anim = { t: 0, dur, from: [...angles], to: [...to], onDone };
}
const shortestTo = (offset, current) => {
  const target = offset * Math.PI / 3;
  let delta = (target - current) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return current + delta;
};

function startLevel(id) {
  level = levelById(id);
  applyDistrict(level.district);
  mode = 'play';
  paused = false;
  clearTimeout(completeTimer);
  state = createState(level, { counterweights: save.counterweights });
  decoupleArmed = false;
  animateAngles(level.scramble.map((o, i) => shortestTo(o, angles[i])), 0.7);
  $('over-banner').classList.add('hidden');
  showScreen(null);
  updateHUD();
}

function goMenu() {
  mode = 'menu';
  paused = false;
  clearTimeout(completeTimer);
  $('over-banner').classList.add('hidden');
  buildLevelCards();
  showScreen('menu');
}

const DENIALS = {
  'already-rung': 'The bells already ring true.',
  'budget-spent': 'The turns are spent — undo (U) or wind it back (Backspace).',
  'worn-tooth': 'A worn tooth: this tier will not turn back.',
  'not-enough-counterweights': `Not enough counterweights — freeing a turn costs ${PRICES.decouple}.`,
  'sealed-weights': 'The counterweight page is sealed until Tower IV.',
  'decouple-spent': 'The freed turn is spent — one per tower.',
  'no-such-tier': 'There is no such tier on this tower.',
  'nothing-to-undo': 'Nothing to undo — the tower stands as it was wound.',
};

function tryTurn(tier, dir) {
  ensureAudio();
  if (mode !== 'play') return;
  if (paused) { toast('The gears rest — resume to mend (P).'); sfx.denial(); return; }
  if (anim) return; // gears still turning; the tap is simply early
  const before = alignedCount(state.offsets);
  const result = applyMove(level, state, tier, dir, { decouple: decoupleArmed });
  if (!result.ok) {
    toast(DENIALS[result.reason] || 'The gears refuse.', 4200);
    sfx.denial();
    if (save.settings.shake) trauma = Math.max(trauma, 0.14);
    return;
  }
  state = result.state;
  const wasDecoupled = result.events.decoupled;
  decoupleArmed = false;
  const delta = [0, 0, 0];
  delta[tier] += dir;
  if (!wasDecoupled) {
    if (tier > 0) delta[tier - 1] -= dir;
    if (tier < 2) delta[tier + 1] -= dir;
  }
  if (result.events.chimeSlip) delta[2] += 1;
  const to = angles.map((a, i) => a + delta[i] * Math.PI / 3);
  sfx.gear(dir);
  if (wasDecoupled) {
    sfx.decouple();
    toast('The counterweights hold — the neighbours never felt that turn.', 2400);
  }
  if (result.events.chimeSlip) {
    sfx.chime();
    spawnParticles(0, TIER_Y[2] + TIER_H[2] * 0.56, TIER_R[2] + 0.7, 26, 0xf2d492, 2.2, 2.0);
    if (state.status !== 'won') {
      toast('The chime slips the top tier one notch clockwise.', 2600);
    }
  }
  if (save.settings.shake) trauma = Math.max(trauma, 0.1);
  const bellY = TIER_Y[tier] + TIER_H[tier] * 0.56;
  spawnParticles(0, bellY, TIER_R[tier] + 0.5, 16, 0xd9b264);
  spawnParticles(0, TIER_Y[tier] + 0.25, TIER_R[tier] + 0.3, 12, 0x9aa2b2, 2.2, 0.9);
  updateHUD();
  animateAngles(to, 0.48, () => {
    const after = alignedCount(state.offsets);
    if (state.status === 'won') onWin();
    else if (after > before) { sfx.align(); swingT = Math.min(swingT, 0.6); }
    if (state.status === 'over') {
      toast('The turns are spent and the bells stand unaligned.', 3400);
      $('over-banner').classList.remove('hidden');
    }
  });
}

function onWin() {
  swingT = 0;
  sfx.solve();
  if (save.settings.shake) trauma = Math.max(trauma, 0.3);
  for (let i = 0; i < 3; i++) {
    spawnParticles(0, TIER_Y[i] + TIER_H[i] * 0.56, TIER_R[i] + 0.7, 34, 0xffb45e, 2.6, 2.4);
  }
  const rank = rankFor(level, state.turns);
  const score = scoreFor(level, state.turns);
  let banked = 0;
  save.counterweights = state.counterweights; // spend lands for good
  if (!save.bankedLevels.includes(level.id)) {
    banked = counterweightsFor(level, state.turns, state.spent);
    save.counterweights += banked;
    save.bankedLevels.push(level.id);
  }
  if (!save.best[level.id] || state.turns < save.best[level.id]) {
    save.best[level.id] = state.turns;
  }
  const rankOrder = { S: 3, A: 2, B: 1 };
  if (!save.ranks[level.id] || rankOrder[rank] > rankOrder[save.ranks[level.id]]) {
    save.ranks[level.id] = rank;
  }
  save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, level.id + 1));
  state.counterweights = save.counterweights; // pouch shows the banked total
  persist();
  updateHUD();
  $('complete-rank').textContent = rank;
  $('complete-title').textContent = level.name;
  $('complete-detail').textContent =
    `Rung true in ${state.turns} turns (par ${level.par}) · score ${score}` +
    (banked ? ` · ${banked} counterweight${banked === 1 ? '' : 's'} banked` : '') +
    (state.spent ? ` · ${state.spent} spent freeing a turn` : '') +
    (state.turns <= level.par ? ' · a mender’s touch.' : '.');
  const isLast = level.id >= LEVELS.length;
  $('btn-next').textContent = isLast ? 'Return to the plaza' : 'Next tower';
  $('btn-complete-menu').style.display = isLast ? 'none' : '';
  completeTimer = setTimeout(() => showScreen('complete'), 1150);
}

function tryUndo() {
  ensureAudio();
  if (mode !== 'play' || anim) return;
  if (paused) { toast('The gears rest — resume to mend (P).'); return; }
  const result = undo(state);
  if (!result.ok) { toast(DENIALS[result.reason]); sfx.denial(); return; }
  state = result.state;
  decoupleArmed = false;
  $('over-banner').classList.add('hidden');
  sfx.gear(-1);
  animateAngles(state.offsets.map((o, i) => shortestTo(o, angles[i])), 0.4);
  updateHUD();
}

function tryRestart() {
  ensureAudio();
  if (mode !== 'play' || anim) return;
  state = createState(level, { counterweights: save.counterweights });
  decoupleArmed = false;
  $('over-banner').classList.add('hidden');
  sfx.gear(-1);
  animateAngles(level.scramble.map((o, i) => shortestTo(o, angles[i])), 0.55);
  updateHUD();
  toast('Wound back to the first notch — free of charge.', 1800);
}

// ---------------- input ----------------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
function pickTier(event) {
  pointer.x = (event.clientX / innerWidth) * 2 - 1;
  pointer.y = -(event.clientY / innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(hitMeshes, false);
  return hits.length ? hits[0].object.userData.tier : -1;
}
function setHover(tier, dir) {
  hoveredTier = tier;
  hoverDir = dir;
  document.querySelectorAll('.tier-group').forEach((el) => {
    el.classList.toggle('hovered', Number(el.dataset.tier) === tier);
  });
  if (tier < 0 || mode !== 'play') {
    hoverRing.visible = false;
    hoverArrow.visible = false;
    renderer.domElement.style.cursor = '';
    return;
  }
  const r = TIER_R[tier] + 0.42;
  const y = TIER_Y[tier] + TIER_H[tier] * 0.56;
  hoverRing.scale.set(r, r, 1);
  hoverRing.position.set(0, TIER_Y[tier] + 0.22, 0);
  hoverRing.visible = true;
  hoverArrow.scale.set(r, 1, r * (dir > 0 ? 1 : -1));
  hoverArrow.position.set(0, y + 1.05, 0);
  hoverArrow.rotation.y = dir > 0 ? -1.95 : 1.95;
  hoverArrow.visible = true;
  renderer.domElement.style.cursor = 'pointer';
}
renderer.domElement.addEventListener('pointermove', (e) => {
  if (mode !== 'play') return;
  setHover(pickTier(e), e.shiftKey ? -1 : 1);
});
renderer.domElement.addEventListener('pointerdown', (e) => {
  ensureAudio();
  if (mode !== 'play') return;
  const tier = pickTier(e);
  if (tier >= 0) tryTurn(tier, e.shiftKey ? -1 : 1);
});

document.querySelectorAll('.tier-btn, .turn-btn').forEach((btn) => {
  btn.addEventListener('click', () => tryTurn(Number(btn.dataset.tier), Number(btn.dataset.dir)));
  btn.addEventListener('mouseenter', () => setHover(Number(btn.dataset.tier), Number(btn.dataset.dir)));
  btn.addEventListener('mouseleave', () => setHover(-1, 1));
});
$('btn-undo').addEventListener('click', tryUndo);
$('btn-restart').addEventListener('click', tryRestart);
$('btn-over-undo').addEventListener('click', tryUndo);
$('btn-over-restart').addEventListener('click', tryRestart);

$('chip-weights').addEventListener('click', toggleDecouple);
$('btn-decouple').addEventListener('click', toggleDecouple);
$('chip-chime').addEventListener('click', () => {
  ensureAudio(); sfx.tick();
  toast(level.id < 7
    ? 'Chime schedule: on marked towers, every Nth turn the top tier slips one extra notch — telegraphed before it bites. Sealed until Tower VII.'
    : level.chimeEvery
      ? `Chime schedule: every ${level.chimeEvery}th turn the top tier slips one notch clockwise, after your turn. Next slip in ${chimeIn(level, state.turns)} turn(s).`
      : 'No chime schedule on this tower — the top tier moves only when the gearing tells it to.', 3600);
});
$('chip-worn').addEventListener('click', () => {
  ensureAudio(); sfx.tick();
  toast(level.id < 10
    ? 'Worn tooth: on marked towers one named tier cannot turn counter-clockwise. Sealed until Tower X.'
    : level.wornTier !== null
      ? `Worn tooth: the ${TIER_NAMES[level.wornTier]} tier will not turn counter-clockwise — send it the long way round, or free a turn with counterweights.`
      : 'No worn tooth on this tower — every tier turns both ways.', 3600);
});

function setPaused(on) {
  if (mode !== 'play') return;
  paused = on;
  showScreen(on ? 'pause' : null);
}
$('btn-pause').addEventListener('click', () => { ensureAudio(); sfx.tick(); setPaused(true); });
$('btn-resume').addEventListener('click', () => { sfx.tick(); setPaused(false); });
$('btn-pause-restart').addEventListener('click', () => { setPaused(false); tryRestart(); });
$('btn-pause-menu').addEventListener('click', () => { sfx.tick(); goMenu(); });

function toggleMute() {
  save.settings.muted = !save.settings.muted;
  persist(); applyVolume();
  $('btn-mute-hud').textContent = save.settings.muted ? '✕' : '♪';
  toast(save.settings.muted ? 'The plaza falls quiet.' : 'Bells and gears, audible again.', 1500);
}
$('btn-mute-hud').addEventListener('click', () => { ensureAudio(); toggleMute(); });

$('btn-play').addEventListener('click', () => {
  ensureAudio(); sfx.tick();
  const next = LEVELS.find((l) => !save.ranks[l.id]) || LEVELS[0];
  startLevel(unlockAll ? 1 : Math.min(next.id, save.unlocked));
});
$('btn-how').addEventListener('click', () => { ensureAudio(); sfx.tick(); showScreen('how'); });
$('btn-how-back').addEventListener('click', () => { sfx.tick(); showScreen(mode === 'play' ? null : 'menu'); });
let settingsReturn = 'menu';
$('btn-settings').addEventListener('click', () => {
  ensureAudio(); sfx.tick(); settingsReturn = 'menu'; showScreen('settings');
});
$('btn-settings-back').addEventListener('click', () => {
  sfx.tick(); showScreen(settingsReturn === 'play' ? null : 'menu');
});
$('btn-next').addEventListener('click', () => {
  sfx.tick();
  if (level.id >= LEVELS.length) goMenu();
  else startLevel(level.id + 1);
});
$('btn-replay').addEventListener('click', () => { sfx.tick(); startLevel(level.id); });
$('btn-complete-menu').addEventListener('click', () => { sfx.tick(); goMenu(); });

// settings wiring
function syncSettingsUI() {
  $('set-shake').checked = save.settings.shake;
  $('set-flash').checked = save.settings.flash;
  $('set-sound').checked = save.settings.sound;
  $('set-volume').value = Math.round(save.settings.volume * 100);
  $('btn-mute-hud').textContent = save.settings.muted ? '✕' : '♪';
}
$('set-shake').addEventListener('change', (e) => { save.settings.shake = e.target.checked; persist(); });
$('set-flash').addEventListener('change', (e) => { save.settings.flash = e.target.checked; persist(); });
$('set-sound').addEventListener('change', (e) => {
  ensureAudio(); save.settings.sound = e.target.checked; persist(); applyVolume(); sfx.tick();
});
$('set-volume').addEventListener('input', (e) => {
  ensureAudio(); save.settings.volume = Number(e.target.value) / 100; persist(); applyVolume();
});
document.querySelectorAll('button').forEach((btn) => {
  btn.addEventListener('mouseenter', () => { if (audioCtx) sfx.tick(); });
});

addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const code = e.code;
  if (code === 'KeyM') { ensureAudio(); toggleMute(); return; }
  if (mode !== 'play') {
    if (code === 'Escape') showScreen('menu');
    return;
  }
  ensureAudio();
  if (code === 'Digit1') tryTurn(0, 1);
  else if (code === 'Digit2') tryTurn(1, 1);
  else if (code === 'Digit3') tryTurn(2, 1);
  else if (code === 'KeyA') tryTurn(0, -1);
  else if (code === 'KeyS') tryTurn(1, -1);
  else if (code === 'KeyD') tryTurn(2, -1);
  else if (code === 'Backspace') { e.preventDefault(); tryRestart(); }
  else if (code === 'KeyU') tryUndo();
  else if (code === 'KeyQ') toggleDecouple();
  else if (code === 'KeyP' || code === 'Escape') setPaused(!paused);
});

// ---------------- camera & loop ----------------
let camTargetX = -2.6; // menu: tower stands right of the panel
function layoutCamera() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', layoutCamera);
layoutCamera();

const clock = new THREE.Clock();
let elapsed = 0;
const frameTimes = [];
let fpsAvg = 0;
function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
function frame() {
  requestAnimationFrame(frame);
  const rawDt = clock.getDelta();
  const dt = Math.min(rawDt, 0.05);
  elapsed += dt;
  if (rawDt > 0 && rawDt < 1) {
    frameTimes.push(rawDt);
    if (frameTimes.length > 180) frameTimes.shift();
    fpsAvg = frameTimes.length / frameTimes.reduce((a, b) => a + b, 0);
  }

  if (anim) {
    anim.t += dt;
    const k = easeInOutCubic(Math.min(1, anim.t / anim.dur));
    angles = anim.from.map((f, i) => f + (anim.to[i] - f) * k);
    if (anim.t >= anim.dur) {
      const done = anim.onDone;
      anim = null;
      if (done) done();
    }
  }
  tierGroups.forEach((g, i) => { g.rotation.y = angles[i]; });

  // bell swing: strong on solve, a breath of sway at rest
  swingT += dt;
  const swingAmp = swingT < 3.2 ? 0.5 * Math.exp(-swingT * 1.15) : 0;
  bellPivots.forEach((pivot, i) => {
    pivot.rotation.z = Math.sin(elapsed * (5.2 + i * 0.7) + i * 1.3) * swingAmp
      + Math.sin(elapsed * 0.9 + i * 2.1) * 0.018;
  });

  // lantern sway + flicker (flashing toggle stills both)
  const flicker = save.settings.flash
    ? 1 + Math.sin(elapsed * 11.3) * 0.05 + Math.sin(elapsed * 23.7) * 0.035 : 1;
  lanternLight.intensity = lanternBase * flicker;
  plazaGlow.intensity = plazaBase * flicker;
  lampGlassMats.forEach((m) => { m.emissiveIntensity = 2.5 * flicker; });
  archLantern.rotation.z = save.settings.flash ? Math.sin(elapsed * 0.8) * 0.045 : 0;
  archLantern.rotation.x = save.settings.flash ? Math.sin(elapsed * 0.63 + 1) * 0.03 : 0;
  starMat.opacity = starBase * (save.settings.flash ? 0.92 + Math.sin(elapsed * 0.7) * 0.14 : 1);

  updateParticles(dt);
  updateAmbient(dt);

  // camera: desktop-first framing, portrait pulls back, never clips
  const aspect = innerWidth / innerHeight;
  const dist = aspect < 0.75 ? 29.5 : aspect < 1.15 ? 25.5 : 21.5;
  const wantX = mode === 'menu' && aspect >= 1.15 ? -2.7 : 0;
  camTargetX += (wantX - camTargetX) * Math.min(1, dt * 2.4);
  trauma = Math.max(0, trauma - dt * 1.7);
  const shakeAmp = save.settings.shake ? trauma * trauma * 0.55 : 0;
  const swayX = mode === 'menu' ? Math.sin(elapsed * 0.16) * 0.55 : Math.sin(elapsed * 0.11) * 0.16;
  camera.position.set(
    camTargetX + swayX + (Math.random() - 0.5) * shakeAmp,
    (aspect < 0.75 ? 8.3 : 7.6) + (Math.random() - 0.5) * shakeAmp,
    dist,
  );
  camera.lookAt(camTargetX, aspect < 0.75 ? 6.35 : 5.85, 0);

  renderer.render(scene, camera);
}

// ---------------- boot & test hook ----------------
syncSettingsUI();
buildLevelCards();
tierGroups.forEach((g, i) => { g.rotation.y = angles[i]; });
const startParam = params.get('level');
if (startParam) {
  const id = Math.max(1, Math.min(LEVELS.length, Number(startParam) || 1));
  startLevel(id);
  angles = level.scramble.map((o) => o * Math.PI / 3);
  anim = null;
} else {
  showScreen('menu');
  updateHUD();
}
frame();

window.__rings = {
  version: VERSION,
  fps: () => Math.round(fpsAvg * 10) / 10,
  drawCalls: () => renderer.info.render.calls,
  animating: () => !!anim,
  state: () => ({
    level: level.id,
    mode,
    paused,
    status: state.status,
    offsets: [...state.offsets],
    turns: state.turns,
    par: level.par,
    budget: level.budget,
    aligned: alignedCount(state.offsets),
    counterweights: state.counterweights,
    spent: state.spent,
    decoupledUsed: state.decoupledUsed,
    decoupleArmed,
    weightsOpen: level.weightsOpen,
    chimeEvery: level.chimeEvery,
    chimeIn: chimeIn(level, state.turns),
    wornTier: level.wornTier,
    rank: state.status === 'won' ? rankFor(level, state.turns) : null,
    hoveredTier,
    district: currentDistrict,
  }),
  start: (id) => startLevel(id),
  turn: (tier, dir) => tryTurn(tier, dir),
};
