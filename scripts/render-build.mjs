/* Build-scrub frames, rendered rather than filmed.
 *
 * Draws a 23-storey residential tower assembling itself — site, core, floor by floor, then
 * glazing and lit windows — and writes the WebP stills that index.html's "Buy as it rises"
 * section scrubs with scroll. 23 floors because that is what LuckInn Ivy has.
 *
 * Three.js in headless Chrome (SwiftShader), one deterministic render per frame: frame i is a
 * pure function of i, so the scrub reverses exactly. No footage, no licence, no stock building
 * standing in for the client's — the tower is drawn, and reads as drawn.
 *
 *   node scripts/render-build.mjs            # 120 frames
 *   node scripts/render-build.mjs 8          # a quick look
 *
 * Needs network access the first time (three.js from unpkg) and sharp.
 */
import puppeteer from 'puppeteer';
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import sharp from 'sharp';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const OUT = join(ROOT, 'brand_assets', 'build-frames');
const N = Number(process.argv[2]) || 120;
const W = 660, H = 880;        // the frame the section renders
const SS = 1.6;                // supersample, then downscale with sharp
const SYS_CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const PAGE = (w, h) => `<!doctype html><html><head><meta charset="utf-8">
<style>html,body{margin:0;background:#0F0F12}canvas{display:block}</style>
<script type="importmap">{"imports":{"three":"https://unpkg.com/three@0.169.0/build/three.module.js"}}</script>
</head><body>
<script type="module">
import * as THREE from 'three';

const W = ${w}, H = ${h};
const FLOORS = 23, FH = 3.0, SIDE = 18, HALF = SIDE / 2;

const PAL = {
  night:   0x0F0F12,
  slab:    0xBFB49A,   // warm concrete, the palette's stone
  core:    0x8C836F,
  column:  0xA99D84,
  glass:   0x2A2F33,
  lit:     0xE8DCA8,   // the logo's champagne, for windows that are on
  steel:   0x6E6655,
  ground:  0x17171B,
};

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(PAL.night);
scene.fog = new THREE.Fog(PAL.night, 120, 320);

const camera = new THREE.PerspectiveCamera(32, W / H, 1, 600);

/* ---- light: one warm key low in the west, a cool fill, and a dim ambient ---- */
const key = new THREE.DirectionalLight(0xFFE3B0, 2.3);
key.position.set(-60, 70, 48);
scene.add(key);
const fill = new THREE.DirectionalLight(0x8FA6C4, 0.55);
fill.position.set(55, 30, -40);
scene.add(fill);
scene.add(new THREE.HemisphereLight(0x5A5648, 0x0C0C0F, 0.55));

/* ---- ground ---- */
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(170, 64),
  new THREE.MeshStandardMaterial({ color: PAL.ground, roughness: 1, metalness: 0 }));
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

// site hoarding: a thin ring that marks the plot from the first frame
const hoard = new THREE.Mesh(
  new THREE.TorusGeometry(HALF * 1.9, 0.18, 6, 72),
  new THREE.MeshStandardMaterial({ color: PAL.steel, roughness: .8 }));
hoard.rotation.x = -Math.PI / 2; hoard.position.y = 1.1;
scene.add(hoard);

const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .78, metalness: .04, ...o });
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);

/* ---- foundation + core: the first things to exist ---- */
const base = box(SIDE + 3, 1.2, SIDE + 3, mat(PAL.slab));
base.position.y = 0.6; scene.add(base);

const core = box(6, FLOORS * FH, 7, mat(PAL.core));
core.geometry.translate(0, FLOORS * FH / 2, 0);   // grow from the ground up
core.position.set(-1, 1.2, 0);
scene.add(core);

/* ---- floors ---- */
const floors = [];
for (let i = 0; i < FLOORS; i++) {
  const g = new THREE.Group();
  const y = 1.2 + i * FH;
  // each floor owns its materials: a shared one would let the topmost unbuilt floor fade
  // the whole tower out as it animates in
  const slabMat = mat(PAL.slab), colMat = mat(PAL.column);
  const glassMat = new THREE.MeshStandardMaterial({ color: PAL.glass, roughness: .18, metalness: .55, transparent: true, opacity: .8 });

  const slab = box(SIDE, 0.34, SIDE, slabMat);
  slab.position.y = FH - 0.17;
  g.add(slab);

  // balcony band on two faces — the building's one signature, as in their own tower
  const balc = box(SIDE + 3.2, 0.22, 2.4, slabMat);
  balc.position.set(0, FH - 0.2, HALF + 1.0); g.add(balc);
  const balc2 = balc.clone(); balc2.position.z = -(HALF + 1.0); g.add(balc2);
  const rail = box(SIDE + 3.2, 0.9, 0.08, glassMat);
  rail.position.set(0, FH + 0.3, HALF + 2.1); g.add(rail);
  const rail2 = rail.clone(); rail2.position.z = -(HALF + 2.1); g.add(rail2);

  // columns
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) {
    const c = box(0.7, FH, 0.7, colMat);
    c.position.set(sx * (HALF - 1.2), FH / 2, sz * (HALF - 1.2));
    g.add(c);
  }

  // glazing: four panels a face, each able to light up on its own
  const panes = [];
  for (const face of [1, -1]) for (let k = -2; k <= 2; k++) {
    const p = box(2.9, FH - 0.9, 0.12, glassMat.clone());
    p.position.set(k * 3.3, FH / 2 + 0.1, face * (HALF - 0.1));
    g.add(p); panes.push(p);
  }
  for (const face of [1, -1]) for (let k = -2; k <= 2; k++) {
    const p = box(0.12, FH - 0.9, 2.9, glassMat.clone());
    p.position.set(face * (HALF - 0.1), FH / 2 + 0.1, k * 3.3);
    g.add(p); panes.push(p);
  }

  g.position.y = y;
  // a little over half the homes light up; the rest stay dark, as a real tower does
  const lit = panes.map((_, k) => ((i * 13 + k * 7) % 17) < 7);
  g.userData = { panes, y, lit, body: [slabMat, colMat], glassMat };
  scene.add(g);
  floors.push(g);
}

/* ---- tower crane ---- */
const crane = new THREE.Group();
const craneMat = mat(PAL.steel, { roughness: .6, metalness: .3 });
const mast = box(1.1, 1, 1.1, craneMat);
mast.geometry.translate(0, 0.5, 0);
crane.add(mast);
const jibPivot = new THREE.Group();
const jib = box(34, 0.7, 0.7, craneMat);
jib.position.x = 11; jibPivot.add(jib);
const counter = box(0.7, 2.4, 0.7, craneMat);
counter.position.set(-6, -1.4, 0); jibPivot.add(counter);
const hook = box(0.22, 6, 0.22, craneMat);
hook.position.set(17, -3.2, 0); jibPivot.add(hook);
crane.add(jibPivot);
crane.position.set(HALF + 13, 1.2, -4);
scene.add(crane);

/* ---- the build, as a pure function of p ---- */
const clamp01 = (v) => Math.min(Math.max(v, 0), 1);
const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };

const LIT = new THREE.Color(PAL.lit);
const P = { site: 0.05, core: 0.16, frame: 0.74, glaze: 0.90 };

function setProgress(p) {
  p = clamp01(p);

  // site
  const sIn = smooth(p / P.site);
  base.scale.set(0.2 + 0.8 * sIn, Math.max(sIn, 0.001), 0.2 + 0.8 * sIn);
  hoard.scale.setScalar(0.6 + 0.4 * sIn);

  // floors, one after another over the framing stretch
  const fSpan = (p - P.core) / (P.frame - P.core) * FLOORS;

  // the core is slipformed ahead of the frame, two storeys up on the floor that is landing
  core.scale.y = Math.max(clamp01((fSpan + 2.5) / FLOORS), 0.001);
  floors.forEach((g, i) => {
    const t = smooth(fSpan - i);              // 0 → not yet, 1 → landed
    g.visible = t > 0.001;
    g.scale.setScalar(0.88 + 0.12 * t);
    g.position.y = g.userData.y + (1 - t) * 7;
    const op = clamp01(t * 1.3);
    g.userData.body.forEach((m) => { m.transparent = op < 0.999; m.opacity = op; });
    g.userData.glassMat.opacity = op * 0.8;

    // glazing arrives after the frame is topped out, bottom floors first
    const gz = smooth(((p - P.frame) / (P.glaze - P.frame)) * FLOORS * 1.25 - i);
    g.userData.panes.forEach((pane, k) => {
      pane.visible = gz > 0.02;
      pane.material.opacity = gz * 0.9;
      // then the lights come on, scattered, over the last stretch
      const on = g.userData.lit[k]
        ? clamp01((p - P.glaze) / (1 - P.glaze) * 1.7 - ((i * 5 + k * 3) % 13) / 13)
        : 0;
      pane.material.color.setHex(PAL.glass).lerp(LIT, on * 0.5);
      pane.material.emissive.setHex(PAL.lit);
      pane.material.emissiveIntensity = on * 0.4;
    });
  });

  // the crane keeps its nose above the work, then swings clear at handover
  const built = clamp01((p - P.core) / (P.frame - P.core));
  const mastH = 10 + built * (FLOORS * FH + 6);
  mast.scale.y = mastH;
  jibPivot.position.y = mastH;
  jibPivot.rotation.y = -0.6 + p * 2.4;
  crane.visible = p > P.site * 0.8;
  const leave = smooth((p - 0.96) / 0.04);
  crane.position.x = HALF + 13 + leave * 26;
  crane.traverse((m) => { if (m.material) { m.material.transparent = true; m.material.opacity = 1 - leave; } });

  // camera: a slow rise and a quarter turn, so the tower is read in the round
  // a slow quarter turn, with the distance tracking the height already built — the tower
  // keeps filling the frame as it grows instead of starting tiny and ending tiny, and the
  // topped-out building still sits whole in the last frame, which is the point of the section
  const top = 1.2 + clamp01(fSpan / FLOORS) * FLOORS * FH;
  const a = -0.62 + p * 0.78;
  const dist = Math.max(80, (top + 14) * 1.85);
  camera.position.set(Math.sin(a) * dist, 6 + top * 0.45, Math.cos(a) * dist);
  camera.lookAt(0, top * 0.46, 0);
}

window.__frame = async (i, n) => {
  setProgress(n === 1 ? 1 : i / (n - 1));
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL('image/png').split(',')[1];
};
window.__ready = true;
</script></body></html>`;

const main = async () => {
  await mkdir(OUT, { recursive: true });
  const launch = {
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  };
  if (existsSync(SYS_CHROME)) launch.executablePath = SYS_CHROME;
  const browser = await puppeteer.launch(launch);
  const page = await browser.newPage();
  const w = Math.round(W * SS), h = Math.round(H * SS);
  await page.setViewport({ width: w, height: h });
  page.on('pageerror', (e) => { throw e; });
  await page.setContent(PAGE(w, h), { waitUntil: 'networkidle0' });
  await page.waitForFunction('window.__ready === true', { timeout: 60000 });

  const t0 = Date.now();
  for (let i = 0; i < N; i++) {
    const b64 = await page.evaluate((i, n) => window.__frame(i, n), i, N);
    const name = `frame-${String(i).padStart(3, '0')}.webp`;
    await sharp(Buffer.from(b64, 'base64')).resize(W, H).webp({ quality: 74, effort: 5 }).toFile(join(OUT, name));
    if (i % 10 === 0 || i === N - 1) console.log(`  ${name}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  await browser.close();
  console.log(`Done: ${N} frames (${W}x${H}) in brand_assets/build-frames/`);
};

main().catch((e) => { console.error(e.message || e); process.exit(1); });
