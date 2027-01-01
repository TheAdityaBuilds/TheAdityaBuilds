#!/usr/bin/env node
/**
 * bhai ye script teeno main projects ke 24-bit hdr 3d renders (960x520 png) banata hai:
 *   1. assets/project-agrauni-3d.png   (3d city digital twin, lidar dots aur phone wala cv sensor)
 *   2. assets/project-chatverse-3d.png (hawa me tairte smoked-glass cards, crypto shield aur signal waves)
 *   3. assets/project-nexus-3d.png     (multi-layer 3d neural network core aur cloud compute pillars)
 *
 * koi external npm library nahi chahiye - seedha node ke built-in `node:zlib` se asli png encode ho raha hai
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = path.resolve(__dirname, '..', 'assets');

const W = 960;
const H = 520;

// png ke chunks verify karne ke liye standard crc32 table
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const body = Buffer.concat([typeBuf, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function validateFloatBuffer(floatBuf, caller) {
  const expected = W * H * 3;
  if (!floatBuf || typeof floatBuf.length !== 'number' || floatBuf.length < expected) {
    throw new RangeError(`${caller} expected Float32Array of length >= ${expected}, got ${floatBuf ? floatBuf.length : 0}`);
  }
}

// chamakne wale highlights ke upar asli camera lens jaisa soft hdr bloom marne ke liye
function applyOpticalBloom(floatBuf) {
  validateFloatBuffer(floatBuf, 'applyOpticalBloom');
  const bright = new Float32Array(W * H * 3);
  const temp = new Float32Array(W * H * 3);
  for (let i = 0; i < W * H * 3; i += 3) {
    const r = floatBuf[i], g = floatBuf[i + 1], b = floatBuf[i + 2];
    const lum = Math.max(r, g, b);
    if (lum > 95) {
      const k = (lum - 95) / (lum + 40);
      bright[i] = r * k;
      bright[i + 1] = g * k;
      bright[i + 2] = b * k;
    }
  }
  const rad = 14;
  const weights = new Float32Array(rad * 2 + 1);
  let wSum = 0;
  for (let i = -rad; i <= rad; i++) {
    const w = Math.exp(-(i * i) / (2 * 6.5 * 6.5));
    weights[i + rad] = w;
    wSum += w;
  }
  for (let i = 0; i < weights.length; i++) weights[i] /= wSum;

  // pehle aada (horizontal) blur maaro
  for (let y = 0; y < H; y++) {
    const row = y * W;
    for (let x = 0; x < W; x++) {
      let sr = 0, sg = 0, sb = 0;
      for (let k = -rad; k <= rad; k++) {
        const xx = Math.max(0, Math.min(W - 1, x + k));
        const o = (row + xx) * 3;
        const w = weights[k + rad];
        sr += bright[o] * w;
        sg += bright[o + 1] * w;
        sb += bright[o + 2] * w;
      }
      const d = (row + x) * 3;
      temp[d] = sr; temp[d + 1] = sg; temp[d + 2] = sb;
    }
  }
  // ab khada (vertical) blur maarke main buffer me jod do
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let sr = 0, sg = 0, sb = 0;
      for (let k = -rad; k <= rad; k++) {
        const yy = Math.max(0, Math.min(H - 1, y + k));
        const o = (yy * W + x) * 3;
        const w = weights[k + rad];
        sr += temp[o] * w;
        sg += temp[o + 1] * w;
        sb += temp[o + 2] * w;
      }
      const d = (y * W + x) * 3;
      floatBuf[d] += sr * 0.85;
      floatBuf[d + 1] += sg * 0.85;
      floatBuf[d + 2] += sb * 0.85;
    }
  }
}

function encodePNG(floatBuf) {
  validateFloatBuffer(floatBuf, 'encodePNG');
  applyOpticalBloom(floatBuf);
  // float hdr colors ko 8-bit rgb me laate waqt halka tpdf dither daala hai taaki dark space me gande rings na dikhe
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    const rowStart = y * (1 + W * 3);
    raw[rowStart] = 1; // png ka sub filter lagaya hai taaki compression badiya ho
    let pr = 0, pg = 0, pb = 0;
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 3;
      // halka sa math wala noise dither [-0.65, +0.65] ke beech
      const h1 = Math.sin((x * 12.9898 + y * 78.233) + 0.5) * 43758.5453;
      const h2 = Math.sin((x * 39.3467 + y * 11.135) + 1.7) * 43758.5453;
      const tpdf = ((h1 - Math.floor(h1)) - (h2 - Math.floor(h2))) * 0.7;

      const mapChan = (v) => {
        const xVal = Math.max(0, v) / 255;
        const mapped = (xVal * (2.51 * xVal + 0.03)) / (xVal * (2.43 * xVal + 0.59) + 0.14);
        const mix = xVal < 0.12 ? xVal : 0.35 * Math.min(1, xVal) + 0.65 * Math.min(1, mapped);
        return Math.max(0, Math.min(255, Math.round(mix * 255 + tpdf)));
      };
      const r = mapChan(floatBuf[o]);
      const g = mapChan(floatBuf[o + 1]);
      const b = mapChan(floatBuf[o + 2]);
      const dst = rowStart + 1 + x * 3;
      raw[dst] = (r - pr) & 0xff;
      raw[dst + 1] = (g - pg) & 0xff;
      raw[dst + 2] = (b - pb) & 0xff;
      pr = r; pg = g; pb = b;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8;  // 8-bit channel depth
  ihdr[9] = 2;  // color type 2 ka matlab full rgb truecolor
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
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

function project(x, y, z, fov = 560, camDist = 4.6, cyOffset = 0) {
  const denom = Math.max(0.35, camDist - z);
  const s = fov / denom;
  return [W * 0.5 + x * s, H * 0.5 + cyOffset - y * s, s, z];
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
        const t = 1 - d2;
        const w = t * t * intensity;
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
  const steps = Math.max(1, Math.ceil(len / Math.max(0.75, radius * 0.42)));
  const scale = intensity / Math.max(1, radius * 0.68);
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    splatGlow(buf, x0 + dx * u, y0 + dy * u, radius, r, g, b, scale);
  }
}

// 4 kone wale 2d quad ke andar smoked glass wali semi-transparent shading bharne ka jugaad
function fillGlassQuad(buf, pts, tintR, tintG, tintB, alpha) {
  if (!Array.isArray(pts) || pts.length !== 4 || pts.some((p) => !p || !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) return;
  const safeAlpha = Math.max(0, Math.min(1, Number.isFinite(alpha) ? alpha : 0));
  if (safeAlpha === 0) return;
  let minX = W - 1, maxX = 0, minY = H - 1, maxY = 0;
  for (const [x, y] of pts) {
    if (x < minX) minX = Math.max(0, Math.floor(x));
    if (x > maxX) maxX = Math.min(W - 1, Math.ceil(x));
    if (y < minY) minY = Math.max(0, Math.floor(y));
    if (y > maxY) maxY = Math.min(H - 1, Math.ceil(y));
  }
  // check karo pixel quad ke andar pad raha hai ya bahar
  const sign = (p1, p2, x, y) => (p2[0] - p1[0]) * (y - p1[1]) - (p2[1] - p1[1]) * (x - p1[0]);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const s0 = sign(pts[0], pts[1], x, y);
      const s1 = sign(pts[1], pts[2], x, y);
      const s2 = sign(pts[2], pts[3], x, y);
      const s3 = sign(pts[3], pts[0], x, y);
      if ((s0 >= 0 && s1 >= 0 && s2 >= 0 && s3 >= 0) || (s0 <= 0 && s1 <= 0 && s2 <= 0 && s3 <= 0)) {
        // kinare ke paas thoda extra kanch jaisa chamak (edge rim) dene ke liye distance nikal rahe hai
        let minEdgeDist = 1e9;
        for (let i = 0; i < 4; i++) {
          const a = pts[i], b = pts[(i + 1) & 3];
          const elen = Math.max(1e-3, Math.hypot(b[0] - a[0], b[1] - a[1]));
          const d = Math.abs(sign(a, b, x, y)) / elen;
          if (d < minEdgeDist) minEdgeDist = d;
        }
        const edgeRim = Math.exp(-minEdgeDist * 0.09);
        // tircha kanch ka reflection sheen
        const sheen = 0.55 + 0.45 * Math.sin((x * 0.012 - y * 0.016));
        const aEff = safeAlpha * (0.65 + 0.55 * edgeRim) * (0.75 + 0.25 * sheen);
        const o = (y * W + x) * 3;
        buf[o] = buf[o] * (1 - safeAlpha * 0.55) + tintR * aEff;
        buf[o + 1] = buf[o + 1] * (1 - safeAlpha * 0.55) + tintG * aEff;
        buf[o + 2] = buf[o + 2] * (1 - safeAlpha * 0.55) + tintB * aEff;
      }
    }
  }
}

function fillCosmicBackdrop(buf, c1, c2, floorY = 0.68) {
  buf.fill(0);
  const cx = W * 0.5;
  const cy = H * 0.48;
  for (let y = 0; y < H; y++) {
    const ny = (y - cy) / (H * 0.5);
    const isFloor = y > H * floorY;
    const floorT = isFloor ? (y - H * floorY) / (H * (1 - floorY)) : 0;
    for (let x = 0; x < W; x++) {
      const nx = (x - cx) / (W * 0.5);
      const o = (y * W + x) * 3;

      const d1 = (nx + 0.28) ** 2 + (ny + 0.08) ** 2;
      const d2 = (nx - 0.30) ** 2 + (ny - 0.06) ** 2;
      const dCenter = nx * nx * 0.8 + ny * ny * 1.1;

      const n1 = Math.exp(-d1 * 2.4);
      const n2 = Math.exp(-d2 * 2.5);
      const core = Math.exp(-dCenter * 1.9);

      let r = 3 + core * 8 + n1 * c1[0] + n2 * c2[0];
      let g = 4 + core * 11 + n1 * c1[1] + n2 * c2[1];
      let b = 10 + core * 24 + n1 * c1[2] + n2 * c2[2];

      // floor aur aasman ke beech smooth blend taaki beech me nakli si seedhi line na dikhe
      const floorBlend = 1 / (1 + Math.exp(-(y - H * floorY) * 0.065));
      if (floorBlend > 0.005) {
        const fres = (1 - Math.max(0, floorT)) * Math.exp(-nx * nx * 1.6);
        const fr = r * 0.72 + fres * (c1[0] * 0.45 + c2[0] * 0.45);
        const fg = g * 0.72 + fres * (c1[1] * 0.45 + c2[1] * 0.45);
        const fb = b * 0.76 + fres * (c1[2] * 0.45 + c2[2] * 0.45);
        r = r * (1 - floorBlend) + fr * floorBlend;
        g = g * (1 - floorBlend) + fg * floorBlend;
        b = b * (1 - floorBlend) + fb * floorBlend;
      }

      buf[o] = r;
      buf[o + 1] = g;
      buf[o + 2] = b;
    }
  }

  // piche hawa me halka-fulka sitaro aur quantum particles ka bokeh
  for (let i = 0; i < 85; i++) {
    const h1 = Math.sin(i * 197.3 + 41.9) * 43758.5453;
    const h2 = Math.sin(i * 313.7 + 119.1) * 43758.5453;
    const sx = (h1 - Math.floor(h1)) * W;
    const sy = (h2 - Math.floor(h2)) * H * 0.75;
    const col = i % 3 === 0 ? [33, 199, 217] : i % 3 === 1 ? [121, 87, 255] : [230, 236, 250];
    splatGlow(buf, sx, sy, 1.2 + (i % 4) * 0.55, col[0], col[1], col[2], 0.48);
  }
}

// ============================================================================
// 1. AGRAUNI - 3d city digital twin, smartphone sensor slab aur cv scan beams
// ============================================================================
function renderAgrauni() {
  const buf = new Float32Array(W * H * 3);
  fillCosmicBackdrop(buf, [12, 42, 92], [24, 18, 76], 0.72);

  const rx = 0.44, ry = -0.38, rz = 0.0;
  const P = (x, y, z) => project(...rot3D(x, y, z, rx, ry, rz), 590, 4.7, 26);

  // 1a. niche rakha hua obsidian smartphone sensor slab
  const pw = 1.48, pd = 0.78, py = -0.98, pThick = 0.09;
  const topCorners = [
    [-pw, py, -pd], [pw, py, -pd], [pw, py, pd], [-pw, py, pd],
  ].map(([x, y, z]) => P(x, y, z));
  const botCorners = [
    [-pw, py - pThick, -pd], [pw, py - pThick, -pd], [pw, py - pThick, pd], [-pw, py - pThick, pd],
  ].map(([x, y, z]) => P(x, y, z));

  fillGlassQuad(buf, topCorners, 18, 36, 78, 0.75);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) & 3;
    drawGlowLine(buf, topCorners[i][0], topCorners[i][1], topCorners[j][0], topCorners[j][1], 1.8, 33, 199, 217, 0.9);
    drawGlowLine(buf, botCorners[i][0], botCorners[i][1], botCorners[j][0], botCorners[j][1], 1.3, 49, 94, 251, 0.55);
    drawGlowLine(buf, topCorners[i][0], topCorners[i][1], botCorners[i][0], botCorners[i][1], 1.4, 33, 199, 217, 0.65);
  }

  // phone ke upar chamakta hua camera sensor lens
  const lensCenter = P(-0.85, py + 0.01, -0.32);
  splatGlow(buf, lensCenter[0], lensCenter[1], 22, 33, 199, 217, 0.85);
  splatGlow(buf, lensCenter[0], lensCenter[1], 7, 245, 247, 252, 1.5);

  for (const rL of [0.16, 0.28]) {
    let prev = null;
    for (let s = 0; s <= 36; s++) {
      const a = (s / 36) * Math.PI * 2;
      const lp = P(-0.85 + rL * Math.cos(a), py + 0.01, -0.32 + rL * Math.sin(a));
      if (prev) drawGlowLine(buf, prev[0], prev[1], lp[0], lp[1], 1.3, 33, 199, 217, 0.8);
      prev = lp;
    }
  }

  // sensor lens se upar hologram ki taraf nikalne wali cv scan beams
  const frustumTargets = [
    [-1.85, 0.45, -1.25], [1.85, 0.45, -1.25], [1.85, 0.45, 1.25], [-1.85, 0.45, 1.25],
  ];
  for (const ft of frustumTargets) {
    const tp = P(...ft);
    drawGlowLine(buf, lensCenter[0], lensCenter[1], tp[0], tp[1], 2.2, 33, 199, 217, 0.28);
  }

  // 1b. hawa me tairta hua 3d terrain map mesh
  const NX = 28, NZ = 18;
  const terrainHeight = (wx, wz) => {
    const h1 = 0.26 * Math.exp(-((wx - 0.35) ** 2 + (wz + 0.15) ** 2) * 1.4);
    const h2 = 0.18 * Math.exp(-((wx + 0.85) ** 2 + (wz - 0.35) ** 2) * 2.1);
    const ridge = 0.08 * Math.sin(wx * 2.6) * Math.cos(wz * 2.4);
    return -0.42 + h1 + h2 + ridge;
  };

  const tGrid = [];
  for (let iz = 0; iz < NZ; iz++) {
    const row = [];
    const wz = -1.25 + (iz / (NZ - 1)) * 2.5;
    for (let ix = 0; ix < NX; ix++) {
      const wx = -1.95 + (ix / (NX - 1)) * 3.9;
      const wy = terrainHeight(wx, wz);
      row.push({ wx, wy, wz, p: P(wx, wy, wz) });
    }
    tGrid.push(row);
  }

  for (let iz = 0; iz < NZ; iz++) {
    for (let ix = 0; ix < NX; ix++) {
      const cur = tGrid[iz][ix];
      const elev = (cur.wy + 0.5) * 1.8;
      const rCol = Math.round(33 + elev * 40);
      const gCol = Math.round(135 + elev * 64);
      const bCol = 248;
      if (ix + 1 < NX) {
        const nxt = tGrid[iz][ix + 1];
        drawGlowLine(buf, cur.p[0], cur.p[1], nxt.p[0], nxt.p[1], 1.1, rCol, gCol, bCol, 0.38);
      }
      if (iz + 1 < NZ) {
        const nxt = tGrid[iz + 1][ix];
        drawGlowLine(buf, cur.p[0], cur.p[1], nxt.p[0], nxt.p[1], 1.05, 49, 94, 251, 0.32);
      }
    }
  }

  // 1c. terrain ke upar khade holographic 3d buildings aur towers
  const buildings = [
    { x: 0.25, z: -0.10, w: 0.22, d: 0.22, h: 0.92, accent: [33, 199, 217], target: true },
    { x: 0.62, z: 0.18, w: 0.18, d: 0.20, h: 0.68, accent: [49, 94, 251], target: false },
    { x: -0.15, z: 0.22, w: 0.24, d: 0.18, h: 0.74, accent: [33, 199, 217], target: false },
    { x: -0.58, z: -0.18, w: 0.20, d: 0.20, h: 0.58, accent: [121, 87, 255], target: true },
    { x: 0.05, z: -0.55, w: 0.19, d: 0.19, h: 0.62, accent: [49, 94, 251], target: false },
    { x: 0.98, z: -0.32, w: 0.17, d: 0.17, h: 0.52, accent: [33, 199, 217], target: false },
    { x: -1.02, z: 0.32, w: 0.21, d: 0.17, h: 0.48, accent: [49, 94, 251], target: false },
    { x: 0.48, z: 0.62, w: 0.16, d: 0.16, h: 0.44, accent: [121, 87, 255], target: false },
    { x: -0.35, z: -0.68, w: 0.16, d: 0.18, h: 0.42, accent: [33, 199, 217], target: false },
    { x: 1.25, z: 0.25, w: 0.18, d: 0.16, h: 0.39, accent: [49, 94, 251], target: true },
  ];

  for (const b of buildings) {
    const y0 = terrainHeight(b.x, b.z);
    const y1 = y0 + b.h;
    const hw = b.w * 0.5, hd = b.d * 0.5;
    const bBot = [
      [b.x - hw, y0, b.z - hd], [b.x + hw, y0, b.z - hd],
      [b.x + hw, y0, b.z + hd], [b.x - hw, y0, b.z + hd],
    ].map((c) => P(...c));
    const bTop = [
      [b.x - hw, y1, b.z - hd], [b.x + hw, y1, b.z - hd],
      [b.x + hw, y1, b.z + hd], [b.x - hw, y1, b.z + hd],
    ].map((c) => P(...c));

    // building ki chhat aur samne ki deewar me halka hologram glass bhar do
    fillGlassQuad(buf, bTop, b.accent[0], b.accent[1], b.accent[2], 0.30);
    fillGlassQuad(buf, [bBot[2], bBot[3], bTop[3], bTop[2]], b.accent[0], b.accent[1], b.accent[2], 0.18);

    const [cr, cg, cb] = b.accent;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) & 3;
      drawGlowLine(buf, bTop[i][0], bTop[i][1], bTop[j][0], bTop[j][1], 1.45, cr, cg, cb, 0.92);
      drawGlowLine(buf, bBot[i][0], bBot[i][1], bBot[j][0], bBot[j][1], 1.1, cr, cg, cb, 0.45);
      drawGlowLine(buf, bBot[i][0], bBot[i][1], bTop[i][0], bTop[i][1], 1.3, cr, cg, cb, 0.78);
    }

    // tower ke andar floor-by-floor lines dikhane ke liye
    const floors = Math.floor(b.h / 0.16);
    for (let f = 1; f < floors; f++) {
      const yf = y0 + (f / floors) * b.h;
      const fc = [
        [b.x - hw, yf, b.z - hd], [b.x + hw, yf, b.z - hd],
        [b.x + hw, yf, b.z + hd], [b.x - hw, yf, b.z + hd],
      ].map((c) => P(...c));
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) & 3;
        drawGlowLine(buf, fc[i][0], fc[i][1], fc[j][0], fc[j][1], 0.9, cr, cg, cb, 0.28);
      }
    }

    // jin buildings pe cv detection lock hua hai unke upar glowing target box aur beacon lagao
    if (b.target) {
      const pad = 0.08;
      const rTop = y1 + 0.18;
      const beacon = P(b.x, rTop + 0.16, b.z);
      const roofCenter = P(b.x, y1, b.z);
      drawGlowLine(buf, roofCenter[0], roofCenter[1], beacon[0], beacon[1], 1.4, 33, 199, 217, 0.95);
      splatGlow(buf, beacon[0], beacon[1], 8.5, 33, 199, 217, 0.95);
      splatGlow(buf, beacon[0], beacon[1], 3.2, 245, 247, 252, 1.5);

      // tower ke crown ke upar floating white cv detection frame
      const cPts = [
        [b.x - hw - pad, rTop, b.z - hd - pad],
        [b.x + hw + pad, rTop, b.z - hd - pad],
        [b.x + hw + pad, rTop, b.z + hd + pad],
        [b.x - hw - pad, rTop, b.z + hd + pad],
      ].map((c) => P(...c));
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) & 3;
        drawGlowLine(buf, cPts[i][0], cPts[i][1], cPts[j][0], cPts[j][1], 1.4, 245, 247, 252, 0.72);
      }
    }
  }

  // 1d. aas-paas bikhre hue lidar point-cloud dots
  for (let i = 0; i < 380; i++) {
    const u1 = Math.sin(i * 91.7 + 17.3) * 43758.5453;
    const u2 = Math.sin(i * 157.9 + 53.1) * 43758.5453;
    const u3 = Math.sin(i * 233.1 + 89.7) * 43758.5453;
    const wx = ((u1 - Math.floor(u1)) - 0.5) * 3.7;
    const wz = ((u2 - Math.floor(u2)) - 0.5) * 2.3;
    const wy = terrainHeight(wx, wz) + (u3 - Math.floor(u3)) * 0.78;
    const pt = P(wx, wy, wz);
    const col = i % 3 === 0 ? [33, 199, 217] : i % 3 === 1 ? [49, 94, 251] : [168, 85, 247];
    splatGlow(buf, pt[0], pt[1], 1.8, col[0], col[1], col[2], 0.62);
  }

  // poore city hologram ko gherta hua bahar ka orbital scan ring
  let prevOrb = null;
  for (let s = 0; s <= 90; s++) {
    const a = (s / 90) * Math.PI * 2;
    const op = P(2.15 * Math.cos(a), 0.18 + 0.15 * Math.sin(a * 2), 1.42 * Math.sin(a));
    if (prevOrb) drawGlowLine(buf, prevOrb[0], prevOrb[1], op[0], op[1], 1.35, 33, 199, 217, 0.52);
    prevOrb = op;
  }

  const out = path.join(ASSETS_DIR, 'project-agrauni-3d.png');
  fs.writeFileSync(out, encodePNG(buf));
  console.log(`Rendered ${out}`);
}

// ============================================================================
// 2. CHATVERSE - smoked-glass spatial ui cards, crypto shield aur signal waves
// ============================================================================
function renderChatverse() {
  const buf = new Float32Array(W * H * 3);
  fillCosmicBackdrop(buf, [34, 16, 86], [10, 48, 88], 0.76);

  const P = (x, y, z) => project(...rot3D(x, y, z, 0.14, -0.18, 0.0), 590, 4.6, 8);

  // piche se aage ki order me 5 glass spatial cards set kar rahe hai
  const panes = [
    // sabse piche left wala chat stream card
    { cx: -1.85, cy: 0.08, cz: -0.65, w: 0.92, h: 1.18, ry: 0.34, tint: [49, 94, 251], rim: [33, 199, 217], kind: 'stream' },
    // sabse piche right wala encryption card
    { cx: 1.92, cy: 0.10, cz: -0.58, w: 0.94, h: 1.18, ry: -0.34, tint: [121, 87, 255], rim: [168, 85, 247], kind: 'crypto' },
    // mid-left wala messaging card
    { cx: -1.02, cy: 0.02, cz: 0.08, w: 0.90, h: 1.36, ry: 0.22, tint: [30, 52, 120], rim: [33, 199, 217], kind: 'chat' },
    // mid-right wala vertical reels media card
    { cx: 1.04, cy: 0.02, cz: 0.12, w: 0.88, h: 1.38, ry: -0.22, tint: [64, 32, 130], rim: [168, 85, 247], kind: 'reels' },
    // beech wala sabse bada main reels + privacy stage card
    { cx: 0.0, cy: 0.06, cz: 0.56, w: 1.02, h: 1.62, ry: 0.04, tint: [24, 44, 108], rim: [33, 199, 217], kind: 'hero' },
  ];

  // main stage ke piche bada sa 3d wireframe privacy shield gola
  {
    const R = 1.62;
    for (let m = 0; m < 6; m++) {
      const phi = (m / 6) * Math.PI;
      let prev = null;
      for (let s = 0; s <= 48; s++) {
        const th = (s / 48) * Math.PI * 2;
        const p = P(R * Math.sin(th) * Math.cos(phi), R * Math.cos(th) * 0.82, -0.75 + R * Math.sin(th) * Math.sin(phi) * 0.5);
        if (prev) drawGlowLine(buf, prev[0], prev[1], p[0], p[1], 1.05, 121, 87, 255, 0.22);
        prev = p;
      }
    }
  }

  // kisi bhi glass card ke local (u, v) point ko seedha 3d screen pe map karne wala helper
  const panePoint = (pane, u, v, zOff = 0) => {
    const cy = Math.cos(pane.ry), sy = Math.sin(pane.ry);
    const wx = pane.cx + u * cy + zOff * sy;
    const wy = pane.cy + v;
    const wz = pane.cz - u * sy + zOff * cy;
    return P(wx, wy, wz);
  };

  for (const pane of panes) {
    const hw = pane.w * 0.5;
    const hh = pane.h * 0.5;
    const corners = [
      panePoint(pane, -hw, hh),
      panePoint(pane, hw, hh),
      panePoint(pane, hw, -hh),
      panePoint(pane, -hw, -hh),
    ];

    fillGlassQuad(buf, corners, pane.tint[0], pane.tint[1], pane.tint[2], 0.52);

    // glass card ke charo taraf chamakti hui border lines
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) & 3;
      drawGlowLine(buf, corners[i][0], corners[i][1], corners[j][0], corners[j][1], 1.75, pane.rim[0], pane.rim[1], pane.rim[2], 0.92);
    }

    // har card ke andar abstract ui elements (bina kisi kachra text ke)
    if (pane.kind === 'hero') {
      // beech wale card me glowing reels ring aur core node
      let prevRing = null;
      for (let s = 0; s <= 48; s++) {
        const a = (s / 48) * Math.PI * 2;
        const rp = panePoint(pane, 0.28 * Math.cos(a), 0.22 + 0.28 * Math.sin(a), 0.02);
        if (prevRing) drawGlowLine(buf, prevRing[0], prevRing[1], rp[0], rp[1], 1.65, 33, 199, 217, 0.95);
        prevRing = rp;
      }
      const coreP = panePoint(pane, 0, 0.22, 0.04);
      splatGlow(buf, coreP[0], coreP[1], 16, 121, 87, 255, 0.85);
      splatGlow(buf, coreP[0], coreP[1], 5, 245, 247, 252, 1.45);

      // ring ke niche audio waveform bars
      for (let b = -7; b <= 7; b++) {
        const u = b * 0.048;
        const amp = 0.05 + 0.11 * Math.exp(-(b * b) * 0.08) * (0.6 + 0.4 * Math.cos(b * 1.3));
        const pA = panePoint(pane, u, -0.30 - amp, 0.02);
        const pB = panePoint(pane, u, -0.30 + amp, 0.02);
        drawGlowLine(buf, pA[0], pA[1], pB[0], pB[1], 1.8, 33, 199, 217, 0.88);
      }
    } else if (pane.kind === 'chat' || pane.kind === 'stream') {
      // left wale cards me glowing chat bubbles aur sender dots
      const rows = [-0.36, -0.06, 0.24, 0.46];
      rows.forEach((rv, idx) => {
        const alignRight = idx % 2 === 1;
        const u0 = alignRight ? -0.08 : -0.32;
        const u1 = alignRight ? 0.32 : 0.16;
        const pA = panePoint(pane, u0, rv, 0.02);
        const pB = panePoint(pane, u1, rv, 0.02);
        const col = alignRight ? [121, 87, 255] : [33, 199, 217];
        drawGlowLine(buf, pA[0], pA[1], pB[0], pB[1], 3.8, col[0], col[1], col[2], 0.68);
        const dot = panePoint(pane, alignRight ? 0.36 : -0.36, rv, 0.02);
        splatGlow(buf, dot[0], dot[1], 4.5, 245, 247, 252, 0.95);
      });
    } else {
      // right wale cards me media wave aur chhota hexagon security badge
      let prevW = null;
      for (let s = 0; s <= 32; s++) {
        const u = -0.32 + (s / 32) * 0.64;
        const v = 0.14 * Math.sin(s * 0.45) + 0.05;
        const wp = panePoint(pane, u, v, 0.02);
        if (prevW) drawGlowLine(buf, prevW[0], prevW[1], wp[0], wp[1], 1.7, 168, 85, 247, 0.9);
        prevW = wp;
      }
      // 6 kone wala security hexagon
      for (let k = 0; k < 6; k++) {
        const a1 = (k / 6) * Math.PI * 2;
        const a2 = ((k + 1) / 6) * Math.PI * 2;
        const q1 = panePoint(pane, 0.18 * Math.cos(a1), -0.32 + 0.18 * Math.sin(a1), 0.02);
        const q2 = panePoint(pane, 0.18 * Math.cos(a2), -0.32 + 0.18 * Math.sin(a2), 0.02);
        drawGlowLine(buf, q1[0], q1[1], q2[0], q2[1], 1.35, 33, 199, 217, 0.8);
      }
    }
  }

  // pancho cards ke aar-paar jaati hui encrypted fiber-optic light line
  const streamAnchors = [
    [-1.85, -0.1, -0.60], [-1.02, 0.12, 0.14], [0.0, 0.22, 0.62], [1.04, -0.08, 0.16], [1.92, 0.15, -0.52],
  ];
  for (let i = 0; i < streamAnchors.length - 1; i++) {
    const A = streamAnchors[i], B = streamAnchors[i + 1];
    let prev = null;
    for (let s = 0; s <= 40; s++) {
      const t = s / 40;
      const arcY = Math.sin(t * Math.PI) * 0.24 * (i % 2 === 0 ? 1 : -1);
      const wx = A[0] + (B[0] - A[0]) * t;
      const wy = A[1] + (B[1] - A[1]) * t + arcY;
      const wz = A[2] + (B[2] - A[2]) * t + 0.15 * Math.sin(t * Math.PI);
      const p = P(wx, wy, wz);
      if (prev) {
        drawGlowLine(buf, prev[0], prev[1], p[0], p[1], 2.0, 33, 199, 217, 0.72);
        drawGlowLine(buf, prev[0], prev[1], p[0], p[1], 1.0, 245, 247, 252, 0.65);
      }
      if (s === 20) {
        splatGlow(buf, p[0], p[1], 7.5, 168, 85, 247, 0.95);
        splatGlow(buf, p[0], p[1], 3.0, 245, 247, 252, 1.4);
      }
      prev = p;
    }
  }

  const out = path.join(ASSETS_DIR, 'project-chatverse-3d.png');
  fs.writeFileSync(out, encodePNG(buf));
  console.log(`Rendered ${out}`);
}

// ============================================================================
// 3. NEXUS AI - 3d neural network core aur charo taraf cloud compute monoliths
// ============================================================================
function renderNexusAI() {
  const buf = new Float32Array(W * H * 3);
  fillCosmicBackdrop(buf, [18, 34, 96], [42, 16, 88], 0.70);

  const P = (x, y, z) => project(...rot3D(x, y, z, 0.25, -0.32, 0.0), 530, 5.45, -14);

  // 3a. zameen pe bane hue gol power aur ci/cd pipeline rings
  const floorY = -1.02;
  for (const [rad, col, inten] of [
    [0.95, [33, 199, 217], 0.65],
    [1.65, [49, 94, 251], 0.55],
    [2.35, [121, 87, 255], 0.45],
  ]) {
    let prev = null;
    for (let s = 0; s <= 84; s++) {
      const a = (s / 84) * Math.PI * 2;
      const fp = P(rad * Math.cos(a), floorY, rad * Math.sin(a));
      if (prev) drawGlowLine(buf, prev[0], prev[1], fp[0], fp[1], 1.4, col[0], col[1], col[2], inten);
      prev = fp;
    }
  }

  // 3b. circle me khade 6 bade cloud/devops server monolith pillars
  const numMonoliths = 6;
  const monolithTops = [];
  for (let m = 0; m < numMonoliths; m++) {
    const ang = (m / numMonoliths) * Math.PI * 2 + 0.38;
    const mx = 2.08 * Math.cos(ang);
    const mz = 1.68 * Math.sin(ang);
    const mh = 1.25 + (m % 2) * 0.24;
    const mw = 0.20, md = 0.20;
    const y0 = floorY;
    const y1 = y0 + mh;

    const bot = [
      [mx - mw, y0, mz - md], [mx + mw, y0, mz - md],
      [mx + mw, y0, mz + md], [mx - mw, y0, mz + md],
    ].map((c) => P(...c));
    const top = [
      [mx - mw, y1, mz - md], [mx + mw, y1, mz - md],
      [mx + mw, y1, mz + md], [mx - mw, y1, mz + md],
    ].map((c) => P(...c));

    fillGlassQuad(buf, top, 24, 52, 118, 0.55);
    fillGlassQuad(buf, [bot[2], bot[3], top[3], top[2]], 14, 24, 58, 0.62);

    const accent = m % 2 === 0 ? [33, 199, 217] : [121, 87, 255];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) & 3;
      drawGlowLine(buf, top[i][0], top[i][1], top[j][0], top[j][1], 1.4, accent[0], accent[1], accent[2], 0.88);
      drawGlowLine(buf, bot[i][0], bot[i][1], top[i][0], top[i][1], 1.35, 49, 94, 251, 0.72);
    }

    // har monolith pillar ke beech me khadi glowing plasma line
    const spineBot = P(mx, y0 + 0.1, mz);
    const spineTop = P(mx, y1, mz);
    drawGlowLine(buf, spineBot[0], spineBot[1], spineTop[0], spineTop[1], 2.1, accent[0], accent[1], accent[2], 0.85);
    splatGlow(buf, spineTop[0], spineTop[1], 7.5, accent[0], accent[1], accent[2], 0.95);
    monolithTops.push([mx, y1, mz]);
  }

  // 3c. beech wala 3-layer 3d neural network jaal
  const neuralNodes = [];
  const shells = [
    { r: 0.48, count: 10, col: [33, 199, 217] },
    { r: 0.92, count: 18, col: [49, 94, 251] },
    { r: 1.32, count: 24, col: [168, 85, 247] },
  ];

  // fibonacci sphere math taaki saare 3d neural nodes barabar faasle pe baithe
  const golden = Math.PI * (3 - Math.sqrt(5));
  shells.forEach((sh, sIdx) => {
    const layer = [];
    for (let i = 0; i < sh.count; i++) {
      const ny = 1 - (i / (sh.count - 1)) * 2;
      const rad = Math.sqrt(1 - ny * ny);
      const th = golden * i + sIdx * 0.9;
      const wx = sh.r * rad * Math.cos(th);
      const wy = 0.08 + sh.r * ny * 0.82;
      const wz = sh.r * rad * Math.sin(th);
      layer.push({ wx, wy, wz, p: P(wx, wy, wz), col: sh.col });
    }
    neuralNodes.push(layer);
  });

  // neural layers ko aapas me aur andar wali layer se jodne wali lines
  for (let l = 0; l < neuralNodes.length; l++) {
    const curr = neuralNodes[l];
    for (let i = 0; i < curr.length; i++) {
      // usi layer ke aas-paas wale padosi nodes se jodo
      for (let j = i + 1; j < curr.length; j++) {
        const d = Math.hypot(curr[i].wx - curr[j].wx, curr[i].wy - curr[j].wy, curr[i].wz - curr[j].wz);
        if (d < (l === 0 ? 0.62 : l === 1 ? 0.85 : 1.02)) {
          const c = curr[i].col;
          drawGlowLine(buf, curr[i].p[0], curr[i].p[1], curr[j].p[0], curr[j].p[1], 1.05, c[0], c[1], c[2], 0.36);
        }
      }
      // andar wali chhoti shell ke sabse paas wale node se bhi link maro
      if (l > 0) {
        const prevL = neuralNodes[l - 1];
        let best = null, bestD = 1e9;
        for (const pn of prevL) {
          const d = Math.hypot(curr[i].wx - pn.wx, curr[i].wy - pn.wy, curr[i].wz - pn.wz);
          if (d < bestD) { bestD = d; best = pn; }
        }
        if (best) {
          drawGlowLine(buf, curr[i].p[0], curr[i].p[1], best.p[0], best.p[1], 1.25, 33, 199, 217, 0.48);
        }
      }
    }
  }

  // bahar ke saare 6 cloud pillars ko seedha central neural core se connect karo
  for (const [mx, my, mz] of monolithTops) {
    const mp = P(mx, my, mz);
    const cp = P(0, 0.08, 0);
    drawGlowLine(buf, mp[0], mp[1], cp[0], cp[1], 1.6, 33, 199, 217, 0.35);
  }

  // ab saare neural nodes aur beech ka main chamakta hua ai core draw kar do
  for (const layer of neuralNodes) {
    for (const n of layer) {
      splatGlow(buf, n.p[0], n.p[1], 5.8, n.col[0], n.col[1], n.col[2], 0.92);
      splatGlow(buf, n.p[0], n.p[1], 2.3, 245, 247, 252, 1.25);
    }
  }

  const core = P(0, 0.08, 0);
  splatGlow(buf, core[0], core[1], 56, 49, 94, 251, 0.65);
  splatGlow(buf, core[0], core[1], 26, 33, 199, 217, 0.95);
  splatGlow(buf, core[0], core[1], 10, 245, 247, 252, 1.75);

  // core ke theek niche obsidian floor pe chamakta reflection
  const floorCore = P(0, floorY, 0);
  splatGlow(buf, floorCore[0], floorCore[1], 44, 33, 199, 217, 0.35);

  const out = path.join(ASSETS_DIR, 'project-nexus-3d.png');
  fs.writeFileSync(out, encodePNG(buf));
  console.log(`Rendered ${out}`);
}

fs.mkdirSync(ASSETS_DIR, { recursive: true });
renderAgrauni();
renderChatverse();
renderNexusAI();
