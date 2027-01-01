#!/usr/bin/env node
/**
 * bhai ye script 3d bloch sphere aur quantum wave lattice wala animated gif banata hai (assets/quantum-bloch-3d.gif)
 * koi bahar ka npm package nahi lagaya hai - pure node.js me floating-point 3d math + lzw gif encoder likha hai
 *
 * colors ekdum apne cosmic theme wale rakhe hai:
 *   cosmic black (#03040A), obsidian (#080B16), electric blue (#315EFB),
 *   quantum violet (#7957FF), plasma cyan (#21C7D9), nebula purple (#A855F7), pure white (#F5F7FC)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_PATH = path.resolve(__dirname, '..', 'assets', 'quantum-bloch-3d.gif');

const W = 680;
const H = 340;
const FRAMES = 40;
const DELAY_CS = 5; // har frame 50ms ka hai matlab 20 fps pe makkhan seamless loop chalega
const TRANSPARENT_IDX = 255; // pichle frame se jo pixel same rahega usko transparent mark karenge taaki file size chhota rahe

function buildCosmicPalette() {
  const pal = new Uint8Array(256 * 3);
  // 7 x 6 x 6 = 252 dark space shades ka custom palette banaya hai taaki dark glow smooth aaye
  const rLevels = [3, 9, 22, 50, 102, 172, 245];
  const gLevels = [4, 13, 36, 86, 162, 247];
  const bLevels = [10, 26, 64, 132, 202, 252];
  let idx = 0;
  for (let ir = 0; ir < 7; ir++) {
    for (let ig = 0; ig < 6; ig++) {
      for (let ib = 0; ib < 6; ib++) {
        pal[idx * 3 + 0] = rLevels[ir];
        pal[idx * 3 + 1] = gLevels[ig];
        pal[idx * 3 + 2] = bLevels[ib];
        idx++;
      }
    }
  }
  // aakhri ke slots me exact main shades aur 255 pe transparent delta key daal di
  const exact = [
    [3, 4, 10],
    [8, 11, 22],
    [33, 199, 217],
    [0, 0, 0], // 255 wala index delta transparency ke kaam aayega
  ];
  for (const [r, g, b] of exact) {
    pal[idx * 3 + 0] = r;
    pal[idx * 3 + 1] = g;
    pal[idx * 3 + 2] = b;
    idx++;
  }
  return { pal, rLevels, gLevels, bLevels };
}

const BAYER4 = [
   0,  8,  2, 10,
  12,  4, 14,  6,
   3, 11,  1,  9,
  15,  7, 13,  5,
].map((v) => v / 16 - 0.46875);

function findAxisIdx(val, levels, dither) {
  if (!Array.isArray(levels) || levels.length === 0) {
    throw new Error('findAxisIdx requires a non-empty levels array');
  }
  if (levels.length === 1) return 0;
  const safeVal = Number.isFinite(val) ? val : levels[0];
  const safeDither = Number.isFinite(dither) ? dither : 0;
  const v = Math.max(levels[0], Math.min(levels[levels.length - 1], safeVal));
  for (let i = 0; i < levels.length - 1; i++) {
    if (v <= levels[i + 1]) {
      const span = levels[i + 1] - levels[i];
      if (span <= 0) return i;
      const frac = (v - levels[i]) / span;
      return frac + safeDither >= 0.5 ? i + 1 : i;
    }
  }
  return levels.length - 1;
}

function lzwEncode(indices) {
  if (!indices || indices.length === 0) {
    throw new Error('lzwEncode requires at least one pixel index');
  }
  const minCodeSize = 8;
  const clearCode = 256;
  const eoiCode = 257;

  const bytes = [];
  let bitBuf = 0;
  let bitCount = 0;
  const subBlock = [];

  function flushSubBlock() {
    if (subBlock.length > 0) {
      bytes.push(subBlock.length, ...subBlock);
      subBlock.length = 0;
    }
  }
  function emitCode(code, size) {
    bitBuf |= code << bitCount;
    bitCount += size;
    while (bitCount >= 8) {
      subBlock.push(bitBuf & 0xff);
      if (subBlock.length === 255) flushSubBlock();
      bitBuf >>= 8;
      bitCount -= 8;
    }
  }

  let codeSize = minCodeSize + 1;
  let nextCode = 258;
  const trie = new Int32Array(4096 * 256).fill(-1);

  emitCode(clearCode, codeSize);

  if (indices[0] < 0 || indices[0] > 255) {
    throw new RangeError(`GIF palette index out of range at 0: ${indices[0]}`);
  }
  let prefix = indices[0] & 0xff;
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i] & 0xff;
    if (indices[i] < 0 || indices[i] > 255) {
      throw new RangeError(`GIF palette index out of range at ${i}: ${indices[i]}`);
    }
    const trieIdx = (prefix << 8) | k;
    const hit = trie[trieIdx];
    if (hit !== -1) {
      prefix = hit;
    } else {
      emitCode(prefix, codeSize);
      if (nextCode < 4096) {
        trie[trieIdx] = nextCode++;
        if (nextCode > (1 << codeSize) && codeSize < 12) {
          codeSize++;
        }
      } else {
        emitCode(clearCode, codeSize);
        trie.fill(-1);
        codeSize = minCodeSize + 1;
        nextCode = 258;
      }
      prefix = k;
    }
  }
  emitCode(prefix, codeSize);
  emitCode(eoiCode, codeSize);
  if (bitCount > 0) subBlock.push(bitBuf & 0xff);
  flushSubBlock();
  bytes.push(0);
  return Buffer.from([minCodeSize, ...bytes]);
}

function rot3D(x, y, z, rx, ry, rz) {
  const cy = Math.cos(rx), sy = Math.sin(rx);
  const y1 = y * cy - z * sy;
  const z1 = y * sy + z * cy;
  const cx = Math.cos(ry), sx = Math.sin(ry);
  const x2 = x * cx + z1 * sx;
  const z2 = -x * sx + z1 * cx;
  const cz = Math.cos(rz), sz = Math.sin(rz);
  return [x2 * cz - y1 * sz, x2 * sz + y1 * cz, z2];
}

function project(x, y, z, fov = 420, camDist = 4.2) {
  const s = fov / Math.max(0.4, camDist - z);
  return [W * 0.5 + x * s, H * 0.5 - y * s, s, z];
}

function splatGlow(buf, px, py, radius, r, g, b, intensity) {
  if (!(radius > 0) || !Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(intensity)) return;
  if (px < -radius || px > W + radius || py < -radius || py > H + radius) return;
  const x0 = Math.max(0, Math.floor(px - radius));
  const x1 = Math.min(W - 1, Math.ceil(px + radius));
  const y0 = Math.max(0, Math.floor(py - radius));
  const y1 = Math.min(H - 1, Math.ceil(py + radius));
  const invR2 = 1 / (radius * radius);
  for (let y = y0; y <= y1; y++) {
    const dy = y - py;
    const dy2 = dy * dy;
    const rowOff = y * W;
    for (let x = x0; x <= x1; x++) {
      const dx = x - px;
      const d2 = (dx * dx + dy2) * invR2;
      if (d2 < 1) {
        const w = (1 - d2) * (1 - d2) * intensity;
        const o = (rowOff + x) * 3;
        buf[o] += r * w;
        buf[o + 1] += g * w;
        buf[o + 2] += b * w;
      }
    }
  }
}

function drawGlowLine(buf, x0, y0, x1, y1, radius, r, g, b, intensity) {
  if (!(radius > 0) || !Number.isFinite(x0) || !Number.isFinite(y0) || !Number.isFinite(x1) || !Number.isFinite(y1)) return;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (!Number.isFinite(len) || len > 2400) return;
  const steps = Math.max(1, Math.ceil(len / Math.max(0.8, radius * 0.48)));
  const scale = intensity / Math.max(1, radius * 0.72);
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    splatGlow(buf, x0 + dx * u, y0 + dy * u, radius, r, g, b, scale);
  }
}

const STARS = Array.from({ length: 70 }, (_, i) => {
  const s1 = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  const s2 = Math.sin(i * 269.5 + 183.3) * 43758.5453;
  return {
    x: (s1 - Math.floor(s1)) * W,
    y: (s2 - Math.floor(s2)) * H,
    size: 1.15 + (i % 3) * 0.45,
    hue: i % 4,
  };
});

// piche ka space background aur glass bloch sphere ek hi baar precompute kar lete hai taaki lzw compression tagda baithe
function buildStaticBackdrop() {
  const bg = new Float32Array(W * H * 3);
  const sphereR = 96;
  const cx = W * 0.5;
  const cy = H * 0.5;

  for (let y = 0; y < H; y++) {
    const ny = (y - cy) / (H * 0.5);
    for (let x = 0; x < W; x++) {
      const nx = (x - cx) / (W * 0.5);
      const o = (y * W + x) * 3;

      const rad2 = nx * nx * 0.85 + ny * ny * 1.15;
      const vig = Math.max(0, 1 - rad2 * 0.65);

      const dBlue = (nx + 0.35) ** 2 + (ny - 0.1) ** 2;
      const dViolet = (nx - 0.38) ** 2 + (ny + 0.08) ** 2;
      const nebB = Math.exp(-dBlue * 2.8);
      const nebV = Math.exp(-dViolet * 2.8);

      let r = 3 + 6 * vig + nebB * 14 + nebV * 28;
      let g = 4 + 9 * vig + nebB * 26 + nebV * 15;
      let b = 10 + 20 * vig + nebB * 72 + nebV * 68;

      const dx = x - cx;
      const dy = y - cy;
      const dist2 = dx * dx + dy * dy;
      if (dist2 < sphereR * sphereR) {
        const nz = Math.sqrt(1 - dist2 / (sphereR * sphereR));
        const sx = dx / sphereR;
        const sy = -dy / sphereR;
        const fresnel = Math.pow(1 - nz, 2.7);
        const ndotl1 = Math.max(0, sx * -0.45 + sy * 0.55 + nz * 0.70);
        const spec1 = Math.pow(ndotl1, 20);
        const ndotl2 = Math.max(0, sx * 0.50 + sy * -0.50 + nz * 0.70);
        const spec2 = Math.pow(ndotl2, 16);

        r = r * 0.55 + fresnel * 62 + spec1 * 88 + spec2 * 126;
        g = g * 0.55 + fresnel * 165 + spec1 * 212 + spec2 * 74;
        b = b * 0.65 + fresnel * 245 + spec1 * 238 + spec2 * 248;
      } else {
        const dist = Math.sqrt(dist2);
        const halo = Math.exp(-(dist - sphereR) * 0.058);
        r += halo * 15;
        g += halo * 44;
        b += halo * 92;
      }

      bg[o] = r;
      bg[o + 1] = g;
      bg[o + 2] = b;
    }
  }

  for (const st of STARS) {
    const cols = [
      [245, 247, 252],
      [33, 199, 217],
      [121, 87, 255],
      [170, 180, 200],
    ][st.hue];
    splatGlow(bg, st.x, st.y, st.size, cols[0], cols[1], cols[2], 0.62);
  }
  return bg;
}

function renderFrame(frameIdx, staticBg, floatBuf) {
  const phase = (frameIdx / FRAMES) * Math.PI * 2;
  floatBuf.set(staticBg);

  // 1. niche wali 3d spacetime probability wave ki jaali (mesh)
  const gridNX = 24;
  const gridNZ = 10;
  const gridPts = [];
  for (let iz = 0; iz < gridNZ; iz++) {
    const row = [];
    const wz = -1.25 + (iz / (gridNZ - 1)) * 2.4;
    for (let ix = 0; ix < gridNX; ix++) {
      const wx = -3.3 + (ix / (gridNX - 1)) * 6.6;
      const r = Math.hypot(wx, wz);
      const wave = 0.23 * Math.cos(r * 3.4 - phase * 2) * Math.exp(-r * r * 0.16);
      const wy = -1.18 + wave;
      const [rx, ry, rz] = rot3D(wx, wy, wz, 0.26, 0, 0);
      row.push(project(rx, ry, rz));
    }
    gridPts.push(row);
  }

  for (let iz = 0; iz < gridNZ; iz++) {
    for (let ix = 0; ix < gridNX; ix++) {
      const p = gridPts[iz][ix];
      const depthFade = Math.max(0.14, Math.min(0.85, (p[3] + 2.0) / 3.4));
      if (ix + 1 < gridNX) {
        const p2 = gridPts[iz][ix + 1];
        drawGlowLine(floatBuf, p[0], p[1], p2[0], p2[1], 1.15, 49, 94, 251, 0.30 * depthFade);
      }
      if (iz + 1 < gridNZ) {
        const p3 = gridPts[iz + 1][ix];
        drawGlowLine(floatBuf, p[0], p[1], p3[0], p3[1], 1.05, 121, 87, 255, 0.24 * depthFade);
      }
    }
  }

  // 2. ghoomta hua 3d bloch sphere ka wireframe
  const R = 0.96;
  const tiltX = 0.34;
  const spinY = phase;

  for (const lat of [-0.55, 0, 0.55]) {
    const isEq = lat === 0;
    const rl = R * Math.cos(lat);
    const yl = R * Math.sin(lat);
    const segs = 60;
    let prev = null;
    for (let i = 0; i <= segs; i++) {
      const th = (i / segs) * Math.PI * 2;
      const [x, y, z] = rot3D(rl * Math.cos(th), yl, rl * Math.sin(th), tiltX, spinY, 0.12);
      const p = project(x, y, z);
      if (prev) {
        const front = z > 0 ? 1.0 : 0.28;
        const col = isEq ? [33, 199, 217] : [49, 94, 251];
        drawGlowLine(floatBuf, prev[0], prev[1], p[0], p[1], isEq ? 1.65 : 1.15, col[0], col[1], col[2], (isEq ? 0.85 : 0.45) * front);
      }
      prev = p;
    }
  }

  for (let m = 0; m < 3; m++) {
    const phi = (m / 3) * Math.PI;
    const segs = 60;
    let prev = null;
    for (let i = 0; i <= segs; i++) {
      const th = (i / segs) * Math.PI * 2;
      const [x, y, z] = rot3D(R * Math.sin(th) * Math.cos(phi), R * Math.cos(th), R * Math.sin(th) * Math.sin(phi), tiltX, spinY, 0.12);
      const p = project(x, y, z);
      if (prev) {
        const front = z > 0 ? 0.9 : 0.25;
        drawGlowLine(floatBuf, prev[0], prev[1], p[0], p[1], 1.18, 121, 87, 255, 0.48 * front);
      }
      prev = p;
    }
  }

  // upar niche wala |0> aur |1> polar axis
  {
    const [nx0, ny0, nz0] = rot3D(0, R * 1.24, 0, tiltX, spinY, 0.12);
    const [nx1, ny1, nz1] = rot3D(0, -R * 1.24, 0, tiltX, spinY, 0.12);
    const p0 = project(nx0, ny0, nz0);
    const p1 = project(nx1, ny1, nz1);
    drawGlowLine(floatBuf, p0[0], p0[1], p1[0], p1[1], 1.2, 170, 180, 200, 0.45);
    splatGlow(floatBuf, p0[0], p0[1], 5.2, 33, 199, 217, 1.1);
    splatGlow(floatBuf, p0[0], p0[1], 2.4, 245, 247, 252, 1.2);
    splatGlow(floatBuf, p1[0], p1[1], 4.6, 168, 85, 247, 0.95);
  }

  // 3. andar ghoomta hua glowing quantum state vector |psi(t)>
  {
    const theta = 0.72 + 0.28 * Math.sin(phase * 2);
    const phi = phase * 2;
    const [rx, ry, rz] = rot3D(
      R * Math.sin(theta) * Math.cos(phi),
      R * Math.cos(theta),
      R * Math.sin(theta) * Math.sin(phi),
      tiltX, spinY, 0.12
    );
    const pOrigin = project(0, 0, 0);
    const pTip = project(rx, ry, rz);

    splatGlow(floatBuf, pOrigin[0], pOrigin[1], 8.5, 49, 94, 251, 0.75);
    splatGlow(floatBuf, pOrigin[0], pOrigin[1], 3.8, 245, 247, 252, 1.4);

    drawGlowLine(floatBuf, pOrigin[0], pOrigin[1], pTip[0], pTip[1], 3.0, 33, 199, 217, 0.65);
    drawGlowLine(floatBuf, pOrigin[0], pOrigin[1], pTip[0], pTip[1], 1.45, 245, 247, 252, 1.25);

    splatGlow(floatBuf, pTip[0], pTip[1], 10.0, 33, 199, 217, 0.85);
    splatGlow(floatBuf, pTip[0], pTip[1], 4.0, 245, 247, 252, 1.6);
  }

  // 4. bahar ke gyroscopic rings aur unpe daudte hue entangled particles (comet trail ke saath)
  const orbits = [
    { radX: 1.58, radZ: 1.42, rx: 0.52, ry: phase, rz: -0.32, col: [33, 199, 217], speed: 2 },
    { radX: 1.88, radZ: 1.52, rx: -0.44, ry: -phase, rz: 0.38, col: [121, 87, 255], speed: -2 },
    { radX: 2.28, radZ: 1.18, rx: 0.18, ry: 0.3, rz: 0.08, col: [168, 85, 247], speed: 1 },
  ];

  const entangledTips = [];
  for (const orb of orbits) {
    const segs = 76;
    let prev = null;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const [x, y, z] = rot3D(orb.radX * Math.cos(a), 0, orb.radZ * Math.sin(a), orb.rx, orb.ry, orb.rz);
      const p = project(x, y, z);
      if (prev) {
        const front = z > 0 ? 0.95 : 0.32;
        drawGlowLine(floatBuf, prev[0], prev[1], p[0], p[1], 1.3, orb.col[0], orb.col[1], orb.col[2], 0.52 * front);
      }
      prev = p;
    }

    for (let tStep = 0; tStep < 12; tStep++) {
      const trailA = phase * orb.speed - tStep * 0.07;
      const [qx, qy, qz] = rot3D(orb.radX * Math.cos(trailA), 0, orb.radZ * Math.sin(trailA), orb.rx, orb.ry, orb.rz);
      const qp = project(qx, qy, qz);
      const fade = (1 - tStep / 12) ** 1.8;
      splatGlow(floatBuf, qp[0], qp[1], 5.2 * fade + 1.4, orb.col[0], orb.col[1], orb.col[2], 0.85 * fade);
      if (tStep === 0) {
        splatGlow(floatBuf, qp[0], qp[1], 3.0, 245, 247, 252, 1.45);
        entangledTips.push(qp);
      }
    }
  }

  if (entangledTips.length >= 3) {
    drawGlowLine(floatBuf, entangledTips[0][0], entangledTips[0][1], entangledTips[1][0], entangledTips[1][1], 1.05, 33, 199, 217, 0.28);
    drawGlowLine(floatBuf, entangledTips[1][0], entangledTips[1][1], entangledTips[2][0], entangledTips[2][1], 1.05, 168, 85, 247, 0.26);
  }
}

function generateGif() {
  const { pal, rLevels, gLevels, bLevels } = buildCosmicPalette();
  const staticBg = buildStaticBackdrop();
  const chunks = [];

  const header = Buffer.alloc(13);
  header.write('GIF89a', 0, 'ascii');
  header.writeUInt16LE(W, 6);
  header.writeUInt16LE(H, 8);
  header[10] = 0xf7;
  header[11] = 252;
  header[12] = 0;
  chunks.push(header, Buffer.from(pal));

  chunks.push(Buffer.from([
    0x21, 0xff, 0x0b,
    0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
    0x03, 0x01, 0x00, 0x00, 0x00,
  ]));

  const floatBuf = new Float32Array(W * H * 3);
  const currIndexed = new Uint8Array(W * H);
  const prevIndexed = new Uint8Array(W * H);
  const deltaFrame = new Uint8Array(W * H);

  for (let f = 0; f < FRAMES; f++) {
    renderFrame(f, staticBg, floatBuf);

    for (let y = 0; y < H; y++) {
      const bRow = (y & 3) * 4;
      for (let x = 0; x < W; x++) {
        const o = (y * W + x) * 3;
        // fixed pattern wala dither lagaya hai taaki background ke unchanged pixels agle frame me hilte hue na dikhe
        const lum = floatBuf[o] + floatBuf[o + 1] + floatBuf[o + 2];
        const dither = lum > 28 ? BAYER4[bRow + (x & 3)] * 0.65 : BAYER4[bRow + (x & 3)] * 0.25;
        const ir = findAxisIdx(floatBuf[o], rLevels, dither);
        const ig = findAxisIdx(floatBuf[o + 1], gLevels, dither);
        const ib = findAxisIdx(floatBuf[o + 2], bLevels, dither);
        const idx = (ir * 6 + ig) * 6 + ib;
        const p = y * W + x;
        currIndexed[p] = idx;
        if (f > 0 && idx === prevIndexed[p]) {
          deltaFrame[p] = TRANSPARENT_IDX;
        } else {
          deltaFrame[p] = idx;
          prevIndexed[p] = idx;
        }
      }
    }

    if (f === 0) prevIndexed.set(currIndexed);

    const useTrans = f > 0;
    const gce = Buffer.from([
      0x21, 0xf9, 0x04,
      useTrans ? 0x05 : 0x04, // pichla frame saaf mat karo, bas badle hue pixels upar se chipka do
      DELAY_CS & 0xff, (DELAY_CS >> 8) & 0xff,
      useTrans ? TRANSPARENT_IDX : 0x00,
      0x00,
    ]);

    const imgDesc = Buffer.alloc(10);
    imgDesc[0] = 0x2c;
    imgDesc.writeUInt16LE(0, 1);
    imgDesc.writeUInt16LE(0, 3);
    imgDesc.writeUInt16LE(W, 5);
    imgDesc.writeUInt16LE(H, 7);
    imgDesc[9] = 0x00;

    chunks.push(gce, imgDesc, lzwEncode(useTrans ? deltaFrame : currIndexed));
  }

  chunks.push(Buffer.from([0x3b]));

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  const finalBuf = Buffer.concat(chunks);
  fs.writeFileSync(OUT_PATH, finalBuf);
  console.log(`Rendered ${OUT_PATH} (${(finalBuf.length / 1024).toFixed(1)} KB, ${FRAMES} frames @ ${W}x${H})`);
}

generateGif();
