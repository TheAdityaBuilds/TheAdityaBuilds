#!/usr/bin/env node
/**
 * bhai ye master script aditya pandey ke github profile ke saare 22 animated svgs banata hai
 * saara raw icon aur 3d base64 data ../scripts/asset-data.json se utha ke ../assets/ me dump karta hai
 *
 * github pe bina fate chalne ke rules:
 *   - saare icons ke vector paths aur 3d renders base64 data-uri me andar hi embedded hai (github `img-src data:` csp pass)
 *   - pure smil animations (<animate>, <animateTransform>, <animateMotion>) lagaye hai, zero javascript
 *   - xml entities proper escaped hai taaki kisi browser me parsing error na aaye
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = path.resolve(__dirname, '..', 'assets');
const ASSET_DATA_PATH = path.join(__dirname, 'asset-data.json');

function loadAssetData(dataPath) {
  if (!fs.existsSync(dataPath)) {
    throw new Error(`Missing required asset metadata file: ${dataPath}`);
  }
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
  } catch (err) {
    throw new Error(`Failed to parse ${dataPath}: ${err.message}`);
  }
  if (!parsed || typeof parsed !== 'object' || !parsed.icons || typeof parsed.icons !== 'object' || !parsed.embeds || typeof parsed.embeds !== 'object') {
    throw new Error(`Invalid asset-data.json schema in ${dataPath}: expected "icons" and "embeds" objects`);
  }
  return parsed;
}

const DATA = loadAssetData(ASSET_DATA_PATH);

function requireEmbed(key) {
  const b64 = DATA.embeds[key];
  if (typeof b64 !== 'string' || b64.trim().length === 0) {
    throw new Error(`Missing or empty base64 embed "${key}" in ${ASSET_DATA_PATH}`);
  }
  return b64;
}

const usedSvgIdCounts = new Map();
function uniqueSvgId(prefix, raw) {
  const base = String(raw || '').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'item';
  const key = `${prefix}-${base}`;
  const seen = usedSvgIdCounts.get(key) || 0;
  usedSvgIdCounts.set(key, seen + 1);
  return seen === 0 ? key : `${key}-${seen}`;
}

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// nextjs, github, express wagairah ka official color kala (#000000) hota hai, dark bg pe gayab na ho isliye bright override mara hai
function visibleIconColor(key, fallbackHex) {
  const overrides = {
    nextjs: '#F5F7FC',
    express: '#F5F7FC',
    github: '#F5F7FC',
    netlify: '#21C7D9',
    c: '#9DCBFF',
    cplusplus: '#5C9DFF',
    mysql: '#54B6E8',
    postgresql: '#699BF7',
    opencv: '#8C7AE6',
    linux: '#F8D347',
  };
  return overrides[key] || fallbackHex || '#21C7D9';
}

function renderIconGlyph(iconKey, x, y, size = 18, colorOverride = null) {
  const ic = DATA.icons[iconKey] || DATA.icons.neural;
  if (!ic || typeof ic.path !== 'string' || ic.path.length === 0) {
    return '';
  }
  const col = colorOverride || visibleIconColor(iconKey, ic.hex);
  const scale = (size / 24).toFixed(4);
  return `<g transform="translate(${x.toFixed(1)}, ${y.toFixed(1)}) scale(${scale})"><path d="${esc(ic.path)}" fill="${esc(col)}"/></g>`;
}

// har card me kaam aane wale common cosmic gradients, border aur glow filters
function commonDefs(prefix) {
  return `
    <radialGradient id="${prefix}-bg" cx="50%" cy="45%" r="72%">
      <stop offset="0%" stop-color="#0D132C"/>
      <stop offset="55%" stop-color="#080B16"/>
      <stop offset="100%" stop-color="#03040A"/>
    </radialGradient>
    <radialGradient id="${prefix}-neb-b" cx="22%" cy="35%" r="48%">
      <stop offset="0%" stop-color="#315EFB" stop-opacity="0.20"/>
      <stop offset="100%" stop-color="#03040A" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${prefix}-neb-v" cx="78%" cy="62%" r="48%">
      <stop offset="0%" stop-color="#7957FF" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#03040A" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="${prefix}-border" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#21C7D9" stop-opacity="0.45"/>
      <stop offset="50%" stop-color="#315EFB" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#7957FF" stop-opacity="0.45"/>
    </linearGradient>
    <linearGradient id="${prefix}-rule" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#315EFB" stop-opacity="0"/>
      <stop offset="50%" stop-color="#21C7D9" stop-opacity="0.85"/>
      <stop offset="100%" stop-color="#7957FF" stop-opacity="0"/>
    </linearGradient>
    <filter id="${prefix}-glow" x="-35%" y="-35%" width="170%" height="170%">
      <feGaussianBlur stdDeviation="3.5" result="b"/>
      <feMerge>
        <feMergeNode in="b"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>`;
}

function hudBrackets(w, h, pad = 20, len = 18, color = '#21C7D9', opacity = 0.45) {
  return `
  <g stroke="${color}" stroke-opacity="${opacity}" stroke-width="1.4" fill="none">
    <path d="M ${pad} ${pad + len} L ${pad} ${pad} L ${pad + len} ${pad}"/>
    <path d="M ${w - pad - len} ${pad} L ${w - pad} ${pad} L ${w - pad} ${pad + len}"/>
    <path d="M ${pad} ${h - pad - len} L ${pad} ${h - pad} L ${pad + len} ${h - pad}"/>
    <path d="M ${w - pad - len} ${h - pad} L ${w - pad} ${h - pad} L ${w - pad} ${h - pad - len}"/>
  </g>`;
}

// ============================================================================
// 1. HERO SECTION - asli 3d cosmic core ke upar live animated orbital rings aur naam
// ============================================================================
function buildHeroSVG() {
  const W = 1200, H = 620;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="hero-title hero-desc">
  <title id="hero-title">Aditya Pandey — Engineering Intelligence. Architecting Possibilities.</title>
  <desc id="hero-desc">Cinematic 3D cosmic computational core with animated orbital rings and professional introduction for Aditya Pandey, B.Tech CSE (AI and ML) student at Sharda University, Agra.</desc>
  <defs>
    ${commonDefs('h')}
    <linearGradient id="h-vignette-top" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#03040A" stop-opacity="0.78"/>
      <stop offset="18%" stop-color="#03040A" stop-opacity="0.12"/>
      <stop offset="56%" stop-color="#03040A" stop-opacity="0.18"/>
      <stop offset="78%" stop-color="#03040A" stop-opacity="0.86"/>
      <stop offset="100%" stop-color="#03040A" stop-opacity="0.97"/>
    </linearGradient>
    <linearGradient id="h-name-grad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#F5F7FC"/>
      <stop offset="45%" stop-color="#FFFFFF"/>
      <stop offset="75%" stop-color="#9BE8F5"/>
      <stop offset="100%" stop-color="#C4B5FD"/>
      <animate attributeName="x1" values="-20%;20%;-20%" dur="9s" repeatCount="indefinite"/>
    </linearGradient>
    <clipPath id="h-clip">
      <rect x="0" y="0" width="${W}" height="${H}" rx="20"/>
    </clipPath>
  </defs>

  <g clip-path="url(#h-clip)">
    <rect width="${W}" height="${H}" fill="#03040A"/>
    <!-- piche asli path-traced 3d cosmic core ka render laga hua hai -->
    <image href="data:image/jpeg;base64,${requireEmbed('hero')}" x="0" y="-28" width="${W}" height="620" preserveAspectRatio="xMidYMid slice"/>

    <!-- 3d rings ke charo taraf ghoomte hue live photon dots -->
    <g transform="translate(600, 255)">
      <g transform="rotate(-14)">
        <ellipse rx="355" ry="118" fill="none" stroke="#21C7D9" stroke-opacity="0.22" stroke-width="1.2" stroke-dasharray="6 14"/>
        <circle r="4.5" fill="#21C7D9" filter="url(#h-glow)">
          <animateMotion dur="11s" repeatCount="indefinite" path="M -355 0 A 355 118 0 1 1 355 0 A 355 118 0 1 1 -355 0"/>
        </circle>
      </g>
      <g transform="rotate(19)">
        <ellipse rx="290" ry="96" fill="none" stroke="#7957FF" stroke-opacity="0.24" stroke-width="1.2" stroke-dasharray="4 12"/>
        <circle r="4" fill="#A855F7" filter="url(#h-glow)">
          <animateMotion dur="14s" repeatCount="indefinite" path="M 290 0 A 290 96 0 1 0 -290 0 A 290 96 0 1 0 290 0"/>
        </circle>
      </g>
    </g>

    <!-- hawa me dheere dheere upar-niche tairte quantum particles -->
    <g>
      <circle cx="155" cy="148" r="2.1" fill="#21C7D9" opacity="0.75">
        <animate attributeName="cy" values="148;132;148" dur="6.5s" repeatCount="indefinite"/>
        <animate attributeName="opacity" values="0.35;0.95;0.35" dur="6.5s" repeatCount="indefinite"/>
      </circle>
      <circle cx="1035" cy="175" r="2.3" fill="#7957FF" opacity="0.8">
        <animate attributeName="cy" values="175;158;175" dur="7.2s" repeatCount="indefinite"/>
        <animate attributeName="opacity" values="0.3;0.9;0.3" dur="7.2s" repeatCount="indefinite"/>
      </circle>
      <circle cx="240" cy="325" r="1.8" fill="#F5F7FC" opacity="0.7">
        <animate attributeName="opacity" values="0.2;0.85;0.2" dur="4.8s" repeatCount="indefinite"/>
      </circle>
      <circle cx="965" cy="310" r="1.9" fill="#21C7D9" opacity="0.7">
        <animate attributeName="opacity" values="0.25;0.9;0.25" dur="5.4s" repeatCount="indefinite"/>
      </circle>
    </g>

    <!-- niche dark gradient shade taaki naam ekdum saaf chamke -->
    <rect width="${W}" height="${H}" fill="url(#h-vignette-top)"/>

    <!-- sabse upar wali hud status strip -->
    <g font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11.5" letter-spacing="3.5">
      <circle cx="52" cy="40" r="3.8" fill="#21C7D9" filter="url(#h-glow)">
        <animate attributeName="opacity" values="0.45;1;0.45" dur="2.6s" repeatCount="indefinite"/>
      </circle>
      <text x="68" y="44" fill="#AAB4C8">QUANTUM &amp; AI ARCHITECTURE // DIGITAL UNIVERSE</text>
      <text x="1148" y="44" text-anchor="end" fill="#21C7D9" opacity="0.9">SYS.ONLINE · AGRA, IN</text>
    </g>

    <!-- main bada naam -->
    <text x="600" y="458" text-anchor="middle" fill="url(#h-name-grad)" font-family="'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif" font-size="64" font-weight="800" letter-spacing="11">
      ADITYA PANDEY
    </text>

    <!-- naam ke niche chamakti patli divider line -->
    <rect x="290" y="478" width="620" height="1.6" fill="url(#h-rule)"/>

    <!-- main tagline -->
    <text x="600" y="514" text-anchor="middle" fill="#F5F7FC" font-family="'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif" font-size="21" font-weight="500" letter-spacing="2.4">
      &quot;Engineering Intelligence. Architecting Possibilities.&quot;
    </text>

    <!-- chhota aur crisp intro -->
    <text x="600" y="552" text-anchor="middle" fill="#AAB4C8" font-family="'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif" font-size="14.5" letter-spacing="0.5">
      B.Tech CSE (AI &amp; ML) student, technology enthusiast, and builder exploring
    </text>
    <text x="600" y="574" text-anchor="middle" fill="#AAB4C8" font-family="'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif" font-size="14.5" letter-spacing="0.5">
      artificial intelligence, full-stack engineering, and ambitious technological ideas.
    </text>

    ${hudBrackets(W, H, 20, 22, '#21C7D9', 0.5)}
    <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="20" fill="none" stroke="url(#h-border)" stroke-width="1.5"/>
  </g>
</svg>`;
}

// ============================================================================
// 2. QUANTUM TELEMETRY SVG - circuit gates, probability wave aur lattice wala panel
// ============================================================================
function buildQuantumTelemetrySVG() {
  const W = 1200, H = 270;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="qt-title qt-desc">
  <title id="qt-title">Quantum Circuit Geometry, Probability Amplitude Waves, and Computational Lattice</title>
  <desc id="qt-desc">Artistic mathematical visualization inspired by quantum circuit gates, wave interference, and entangled computational lattices.</desc>
  <defs>
    ${commonDefs('qt')}
    <linearGradient id="qt-wave1" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#315EFB" stop-opacity="0"/>
      <stop offset="30%" stop-color="#21C7D9" stop-opacity="0.95"/>
      <stop offset="70%" stop-color="#7957FF" stop-opacity="0.95"/>
      <stop offset="100%" stop-color="#A855F7" stop-opacity="0"/>
    </linearGradient>
  </defs>

  <rect width="${W}" height="${H}" rx="16" fill="url(#qt-bg)"/>
  <rect width="${W}" height="${H}" rx="16" fill="url(#qt-neb-b)"/>
  <rect width="${W}" height="${H}" rx="16" fill="url(#qt-neb-v)"/>

  <!-- upar ka section label -->
  <text x="36" y="34" fill="#21C7D9" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11.5" letter-spacing="3">
    QUANTUM GEOMETRY // CIRCUIT · WAVEFORM · LATTICE
  </text>
  <text x="1164" y="34" text-anchor="end" fill="#AAB4C8" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11" letter-spacing="1.5">
    ARTISTIC MATHEMATICAL VISUALIZATION · |ψ⟩ = α|0⟩ + β|1⟩
  </text>
  <line x1="36" y1="48" x2="1164" y2="48" stroke="#315EFB" stroke-opacity="0.22" stroke-width="1"/>

  <!-- pehla dabba: quantum circuit gates -->
  <g transform="translate(36, 68)">
    <rect width="368" height="174" rx="12" fill="#080B16" fill-opacity="0.78" stroke="#315EFB" stroke-opacity="0.28"/>
    <text x="20" y="26" fill="#F5F7FC" font-family="ui-monospace, monospace" font-size="12" font-weight="600" letter-spacing="1.5">01 · UNITARY CIRCUIT TOPOLOGY</text>

    <!-- teeno qubit ki taarein -->
    <g font-family="ui-monospace, monospace" font-size="12" fill="#AAB4C8">
      <text x="18" y="64">|q₀⟩</text>
      <text x="18" y="104">|q₁⟩</text>
      <text x="18" y="144">|q₂⟩</text>
    </g>
    <g stroke="#AAB4C8" stroke-opacity="0.32" stroke-width="1.3">
      <line x1="56" y1="60" x2="346" y2="60"/>
      <line x1="56" y1="100" x2="346" y2="100"/>
      <line x1="56" y1="140" x2="346" y2="140"/>
    </g>

    <!-- taar pe aage daudta hua quantum signal pulse -->
    <circle cx="58" cy="60" r="3.5" fill="#21C7D9" filter="url(#qt-glow)">
      <animate attributeName="cx" values="58;344" dur="3.8s" repeatCount="indefinite"/>
    </circle>
    <circle cx="58" cy="100" r="3.5" fill="#7957FF" filter="url(#qt-glow)">
      <animate attributeName="cx" values="58;344" dur="3.8s" begin="0.6s" repeatCount="indefinite"/>
    </circle>

    <!-- circuit ke logic gates -->
    <g font-family="ui-monospace, monospace" font-size="13" font-weight="700" text-anchor="middle">
      <rect x="82" y="44" width="32" height="32" rx="6" fill="#080B16" stroke="#21C7D9" stroke-width="1.5"/>
      <text x="98" y="65" fill="#21C7D9">H</text>

      <!-- q0 se q1 pe cnot entanglement link -->
      <line x1="154" y1="60" x2="154" y2="100" stroke="#7957FF" stroke-width="1.8"/>
      <circle cx="154" cy="60" r="4.5" fill="#7957FF"/>
      <circle cx="154" cy="100" r="10" fill="#080B16" stroke="#7957FF" stroke-width="1.6"/>
      <line x1="148" y1="100" x2="160" y2="100" stroke="#7957FF" stroke-width="1.4"/>
      <line x1="154" y1="94" x2="154" y2="106" stroke="#7957FF" stroke-width="1.4"/>

      <!-- q1 pe phase rotation gate -->
      <rect x="196" y="84" width="36" height="32" rx="6" fill="#080B16" stroke="#A855F7" stroke-width="1.5"/>
      <text x="214" y="105" fill="#A855F7">Rφ</text>

      <!-- q1 se q2 pe controlled-z gate -->
      <line x1="264" y1="100" x2="264" y2="140" stroke="#21C7D9" stroke-width="1.8"/>
      <circle cx="264" cy="100" r="4.5" fill="#21C7D9"/>
      <rect x="248" y="124" width="32" height="32" rx="6" fill="#080B16" stroke="#21C7D9" stroke-width="1.5"/>
      <text x="264" y="145" fill="#21C7D9">Z</text>

      <!-- aakhri measurement block -->
      <rect x="304" y="44" width="32" height="32" rx="6" fill="#080B16" stroke="#315EFB" stroke-width="1.5"/>
      <text x="320" y="65" fill="#F5F7FC">M</text>
    </g>
  </g>

  <!-- dusra dabba: wave interference animation -->
  <g transform="translate(420, 68)">
    <rect width="360" height="174" rx="12" fill="#080B16" fill-opacity="0.78" stroke="#7957FF" stroke-opacity="0.28"/>
    <text x="20" y="26" fill="#F5F7FC" font-family="ui-monospace, monospace" font-size="12" font-weight="600" letter-spacing="1.5">02 · PROBABILITY AMPLITUDE FIELD</text>
    <line x1="20" y1="102" x2="340" y2="102" stroke="#AAB4C8" stroke-opacity="0.2" stroke-dasharray="3 5"/>

    <path d="M 20 102 Q 60 44 100 102 T 180 102 T 260 102 T 340 102" fill="none" stroke="url(#qt-wave1)" stroke-width="2.4" filter="url(#qt-glow)">
      <animate attributeName="d" values="M 20 102 Q 60 44 100 102 T 180 102 T 260 102 T 340 102;M 20 102 Q 60 160 100 102 T 180 102 T 260 102 T 340 102;M 20 102 Q 60 44 100 102 T 180 102 T 260 102 T 340 102" dur="5.2s" repeatCount="indefinite"/>
    </path>
    <path d="M 20 102 Q 60 148 100 102 T 180 102 T 260 102 T 340 102" fill="none" stroke="#A855F7" stroke-opacity="0.65" stroke-width="1.6">
      <animate attributeName="d" values="M 20 102 Q 60 148 100 102 T 180 102 T 260 102 T 340 102;M 20 102 Q 60 56 100 102 T 180 102 T 260 102 T 340 102;M 20 102 Q 60 148 100 102 T 180 102 T 260 102 T 340 102" dur="5.2s" repeatCount="indefinite"/>
    </path>
    <text x="180" y="158" text-anchor="middle" fill="#AAB4C8" font-family="ui-monospace, monospace" font-size="11" letter-spacing="1.8">
      P(x) = |ψ₁(x) + ψ₂(x)|² · COHERENT PHASE
    </text>
  </g>

  <!-- teesra dabba: ghoomta hua lattice aur saaf disclaimer ki ye artistic visual hai -->
  <g transform="translate(796, 68)">
    <rect width="368" height="174" rx="12" fill="#080B16" fill-opacity="0.78" stroke="#21C7D9" stroke-opacity="0.28"/>
    <text x="20" y="26" fill="#F5F7FC" font-family="ui-monospace, monospace" font-size="12" font-weight="600" letter-spacing="1.5">03 · ENTANGLED LATTICE &amp; CONTEXT</text>

    <!-- ghoomne wala hexagon lattice icon -->
    <g transform="translate(74, 102)">
      <g stroke="#21C7D9" stroke-opacity="0.45" stroke-width="1.1" fill="none">
        <polygon points="0,-38 33,-19 33,19 0,38 -33,19 -33,-19"/>
        <polygon points="0,-22 19,-11 19,11 0,22 -19,11 -19,-11" stroke="#7957FF" stroke-opacity="0.7"/>
        <line x1="0" y1="-38" x2="0" y2="38"/>
        <line x1="-33" y1="-19" x2="33" y2="19"/>
        <line x1="33" y1="-19" x2="-33" y2="19"/>
        <animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="32s" repeatCount="indefinite"/>
      </g>
      <circle r="4.5" fill="#F5F7FC" filter="url(#qt-glow)"/>
    </g>

    <g font-family="'Segoe UI', -apple-system, sans-serif" font-size="12.5" fill="#AAB4C8">
      <text x="136" y="68" fill="#F5F7FC" font-weight="600">Computational Aesthetic Study</text>
      <text x="136" y="92">Artistic visualizations inspired by</text>
      <text x="136" y="111">Bloch geometry, linear algebra, and</text>
      <text x="136" y="130">emerging computing paradigms —</text>
      <text x="136" y="149" fill="#21C7D9" font-size="11.5">not a claim of quantum hardware R&amp;D.</text>
    </g>
  </g>

  <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="16" fill="none" stroke="url(#qt-border)" stroke-width="1.3"/>
</svg>`;
}

// ============================================================================
// 3. ABOUT ME - digital identity, degree, college aur focus areas wala card
// ============================================================================
function buildAboutSVG() {
  const W = 1200, H = 310;
  const pillars = [
    ['Artificial Intelligence', '#21C7D9'],
    ['Machine Learning', '#315EFB'],
    ['Full-Stack Development', '#7957FF'],
    ['Computer Vision', '#21C7D9'],
    ['Software Engineering', '#A855F7'],
    ['Cloud & Emerging Tech', '#315EFB'],
  ];

  const pillarBoxes = pillars.map(([label, col], idx) => {
    const colIdx = idx % 3;
    const rowIdx = Math.floor(idx / 3);
    const x = 492 + colIdx * 224;
    const y = 188 + rowIdx * 48;
    return `
    <g transform="translate(${x}, ${y})">
      <rect width="210" height="36" rx="8" fill="#03040A" fill-opacity="0.75" stroke="${col}" stroke-opacity="0.42" stroke-width="1.1"/>
      <circle cx="16" cy="18" r="3.5" fill="${col}"/>
      <text x="30" y="22.5" fill="#F5F7FC" font-family="'Segoe UI', -apple-system, sans-serif" font-size="13" font-weight="500">${esc(label)}</text>
    </g>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="ab-title ab-desc">
  <title id="ab-title">About Aditya Pandey — Digital Identity</title>
  <desc id="ab-desc">Editorial profile of Aditya Pandey, B.Tech CSE (Artificial Intelligence and Machine Learning) student at Sharda University, Agra.</desc>
  <defs>${commonDefs('ab')}</defs>

  <rect width="${W}" height="${H}" rx="18" fill="url(#ab-bg)"/>
  <rect width="${W}" height="${H}" rx="18" fill="url(#ab-neb-b)"/>
  <rect width="${W}" height="${H}" rx="18" fill="url(#ab-neb-v)"/>

  <!-- left side me naam, btech branch, college aur live portfolio -->
  <g transform="translate(44, 42)">
    <text x="0" y="14" fill="#21C7D9" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11.5" letter-spacing="3.5">
      02 // DIGITAL IDENTITY
    </text>
    <text x="0" y="62" fill="#F5F7FC" font-family="'Segoe UI', -apple-system, sans-serif" font-size="34" font-weight="800" letter-spacing="2">
      ADITYA PANDEY
    </text>
    <rect x="0" y="78" width="140" height="2" fill="#21C7D9"/>

    <g transform="translate(0, 108)" font-family="'Segoe UI', -apple-system, sans-serif">
      <text x="0" y="0" fill="#AAB4C8" font-family="ui-monospace, monospace" font-size="11" letter-spacing="2">ACADEMIC DISCIPLINE</text>
      <text x="0" y="22" fill="#F5F7FC" font-size="15.5" font-weight="600">B.Tech in Computer Science &amp; Engineering</text>
      <text x="0" y="43" fill="#9BE8F5" font-size="14">Artificial Intelligence &amp; Machine Learning</text>

      <text x="0" y="72" fill="#AAB4C8" font-family="ui-monospace, monospace" font-size="10.5" letter-spacing="2">INSTITUTION &amp; PORTFOLIO</text>
      <text x="0" y="93" fill="#F5F7FC" font-size="15" font-weight="600">Sharda University, Agra</text>
      <text x="0" y="114" fill="#21C7D9" font-family="ui-monospace, monospace" font-size="12.5">aboutaditya.lovable.app &#8599;</text>
    </g>
  </g>

  <!-- beech ki khadi divider line -->
  <line x1="456" y1="40" x2="456" y2="270" stroke="#315EFB" stroke-opacity="0.28" stroke-width="1.2"/>

  <!-- right side me editorial intro aur 6 main interest domains -->
  <g transform="translate(492, 42)">
    <text x="0" y="14" fill="#AAB4C8" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11.5" letter-spacing="3">
      ARCHITECTURAL PERSPECTIVE
    </text>
    <text x="0" y="48" fill="#F5F7FC" font-family="'Segoe UI', -apple-system, sans-serif" font-size="16" font-weight="400">
      Focused on the intersection of intelligent computation and scalable software systems —
    </text>
    <text x="0" y="72" fill="#F5F7FC" font-family="'Segoe UI', -apple-system, sans-serif" font-size="16" font-weight="400">
      translating mathematical models, computer vision pipelines, and modern web architectures
    </text>
    <text x="0" y="96" fill="#F5F7FC" font-family="'Segoe UI', -apple-system, sans-serif" font-size="16" font-weight="400">
      into purposeful, well-engineered digital products.
    </text>
    <text x="0" y="132" fill="#21C7D9" font-family="ui-monospace, monospace" font-size="11" letter-spacing="2.5">
      CORE DOMAINS OF FOCUS
    </text>
  </g>

  ${pillarBoxes}
  ${hudBrackets(W, H, 16, 16, '#315EFB', 0.4)}
  <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="18" fill="none" stroke="url(#ab-border)" stroke-width="1.4"/>
</svg>`;
}

// ============================================================================
// 4. TECHNOLOGY CONSTELLATION - 7 cluster wala neural map official vector icons ke saath
// ============================================================================
function buildConstellationSVG() {
  const W = 1200, H = 820;

  const clusters = [
    {
      id: 'prog', code: '01', title: 'PROGRAMMING', color: '#315EFB',
      x: 40, y: 84, w: 340, h: 210, hubX: 380, hubY: 189,
      items: [
        { label: 'C', icon: 'c' },
        { label: 'C++', icon: 'cplusplus' },
        { label: 'Python', icon: 'python' },
        { label: 'JavaScript', icon: 'javascript' },
      ],
    },
    {
      id: 'aiml', code: '02', title: 'AI & MACHINE LEARNING', color: '#21C7D9',
      x: 420, y: 74, w: 360, h: 235, hubX: 600, hubY: 309,
      items: [
        { label: 'PyTorch', icon: 'pytorch' },
        { label: 'Computer Vision', icon: 'opencv' },
        { label: 'Machine Learning', icon: 'neural' },
        { label: 'Deep Learning', icon: 'neural' },
        { label: 'AI Integration', icon: 'neural' },
      ],
    },
    {
      id: 'front', code: '03', title: 'FRONTEND ENGINEERING', color: '#7957FF',
      x: 820, y: 84, w: 340, h: 245, hubX: 820, hubY: 206,
      items: [
        { label: 'HTML5', icon: 'html5' },
        { label: 'CSS3', icon: 'css' },
        { label: 'JavaScript', icon: 'javascript' },
        { label: 'React', icon: 'react' },
        { label: 'Next.js', icon: 'nextjs' },
        { label: 'Tailwind CSS', icon: 'tailwindcss' },
      ],
    },
    {
      id: 'back', code: '04', title: 'BACKEND ENGINEERING', color: '#21C7D9',
      x: 40, y: 338, w: 340, h: 185, hubX: 380, hubY: 430,
      items: [
        { label: 'Node.js', icon: 'nodejs' },
        { label: 'Express.js', icon: 'express' },
        { label: 'REST APIs', icon: 'rest' },
      ],
    },
    {
      id: 'cloud', code: '07', title: 'CLOUD & DEPLOYMENT', color: '#A855F7',
      x: 820, y: 368, w: 340, h: 185, hubX: 820, hubY: 460,
      items: [
        { label: 'Netlify', icon: 'netlify' },
        { label: 'Cloud Platforms', icon: 'cloud' },
        { label: 'CI/CD Fundamentals', icon: 'cicd' },
      ],
    },
    {
      id: 'db', code: '05', title: 'DATABASES', color: '#315EFB',
      x: 40, y: 568, w: 340, h: 205, hubX: 380, hubY: 660,
      items: [
        { label: 'PostgreSQL', icon: 'postgresql' },
        { label: 'MySQL', icon: 'mysql' },
        { label: 'MongoDB', icon: 'mongodb' },
      ],
    },
    {
      id: 'tools', code: '06', title: 'DEVELOPMENT TOOLS', color: '#7957FF',
      x: 430, y: 568, w: 730, h: 205, hubX: 600, hubY: 568,
      cols: 3,
      items: [
        { label: 'Git', icon: 'git' },
        { label: 'GitHub', icon: 'github' },
        { label: 'VS Code', icon: 'vscode' },
        { label: 'Linux', icon: 'linux' },
        { label: 'Postman', icon: 'postman' },
      ],
    },
  ];

  const coreX = 600, coreY = 438;

  // beech wale tech core se saato clusters tak jaane wali curved lines aur unpe chalti light pulses
  const pathsSVG = clusters.map((c, idx) => {
    const mx = (coreX + c.hubX) * 0.5;
    const my = (coreY + c.hubY) * 0.5 + (idx % 2 === 0 ? -18 : 18);
    const d = `M ${coreX} ${coreY} Q ${mx} ${my} ${c.hubX} ${c.hubY}`;
    return `
    <path d="${d}" fill="none" stroke="${c.color}" stroke-opacity="0.34" stroke-width="1.6"/>
    <circle r="3.2" fill="${c.color}" filter="url(#tc-glow)">
      <animateMotion dur="${(4.5 + idx * 0.7).toFixed(1)}s" repeatCount="indefinite" path="${d}"/>
    </circle>`;
  }).join('');

  // aapas me jude hue clusters ke beech halki dotted connection lines
  const crossArcs = [
    ['M 380 165 Q 400 150 420 165', '#21C7D9'],
    ['M 780 175 Q 800 160 820 175', '#7957FF'],
    ['M 210 294 L 210 338', '#315EFB'],
    ['M 210 523 L 210 568', '#21C7D9'],
    ['M 990 329 L 990 368', '#A855F7'],
    ['M 820 500 Q 790 540 760 568', '#7957FF'],
  ].map(([d, col]) => `<path d="${d}" fill="none" stroke="${col}" stroke-opacity="0.28" stroke-width="1.3" stroke-dasharray="4 6"/>`).join('');

  const clusterCards = clusters.map((c) => {
    const numCols = c.cols || 2;
    const padX = 16;
    const gapX = 12;
    const cellW = Math.floor((c.w - padX * 2 - gapX * (numCols - 1)) / numCols);
    const cellH = 40;

    const nodes = c.items.map((it, idx) => {
      const col = idx % numCols;
      const row = Math.floor(idx / numCols);
      const isLastOddInTwoCol = numCols === 2 && idx === c.items.length - 1 && c.items.length % 2 === 1;
      const boxW = isLastOddInTwoCol ? (cellW * 2 + gapX) : cellW;
      const nx = c.x + padX + col * (cellW + gapX);
      const ny = c.y + 56 + row * (cellH + 10);
      return `
      <g>
        <rect x="${nx}" y="${ny}" width="${boxW}" height="${cellH}" rx="8" fill="#03040A" fill-opacity="0.82" stroke="${c.color}" stroke-opacity="0.35" stroke-width="1.1"/>
        ${renderIconGlyph(it.icon, nx + 11, ny + 11, 18)}
        <text x="${nx + 36}" y="${ny + 24.5}" fill="#F5F7FC" font-family="'Segoe UI', -apple-system, sans-serif" font-size="13" font-weight="500">${esc(it.label)}</text>
      </g>`;
    }).join('');

    return `
    <g>
      <rect x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" rx="14" fill="#080B16" fill-opacity="0.86" stroke="${c.color}" stroke-opacity="0.45" stroke-width="1.3"/>
      <circle cx="${c.x + 20}" cy="${c.y + 26}" r="4" fill="${c.color}" filter="url(#tc-glow)"/>
      <text x="${c.x + 34}" y="${c.y + 30}" fill="${c.color}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11.5" font-weight="700" letter-spacing="2.2">${c.code} · ${esc(c.title)}</text>
      <line x1="${c.x + 16}" y1="${c.y + 43}" x2="${c.x + c.w - 16}" y2="${c.y + 43}" stroke="${c.color}" stroke-opacity="0.2" stroke-width="1"/>
      <circle cx="${c.hubX}" cy="${c.hubY}" r="4.5" fill="${c.color}" filter="url(#tc-glow)"/>
      ${nodes}
    </g>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="tc-title tc-desc">
  <title id="tc-title">Technology Constellation — Engineering Stack Map</title>
  <desc id="tc-desc">Seven interconnected technology clusters: Programming, AI and Machine Learning, Frontend Engineering, Backend Engineering, Databases, Development Tools, and Cloud and Deployment.</desc>
  <defs>${commonDefs('tc')}</defs>

  <rect width="${W}" height="${H}" rx="18" fill="url(#tc-bg)"/>
  <rect width="${W}" height="${H}" rx="18" fill="url(#tc-neb-b)"/>
  <rect width="${W}" height="${H}" rx="18" fill="url(#tc-neb-v)"/>

  <!-- center ke piche ghoomte hue bade orbital circles -->
  <g transform="translate(${coreX}, ${coreY})" fill="none">
    <circle r="105" stroke="#21C7D9" stroke-opacity="0.16" stroke-width="1" stroke-dasharray="3 8">
      <animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="42s" repeatCount="indefinite"/>
    </circle>
    <circle r="185" stroke="#315EFB" stroke-opacity="0.11" stroke-width="1"/>
    <circle r="290" stroke="#7957FF" stroke-opacity="0.09" stroke-width="1" stroke-dasharray="6 14"/>
  </g>

  <!-- upar ka main section title -->
  <text x="42" y="42" fill="#21C7D9" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="12" letter-spacing="3.5">
    03 // TECHNOLOGY CONSTELLATION
  </text>
  <text x="1158" y="42" text-anchor="end" fill="#AAB4C8" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11" letter-spacing="2">
    VERIFIED ACTIVE STACK &amp; EXPLORATION CLUSTERS
  </text>

  <!-- saari neural connection lines -->
  ${crossArcs}
  ${pathsSVG}

  <!-- beech wala main aditya tech core hub -->
  <g transform="translate(${coreX}, ${coreY})">
    <circle r="68" fill="#080B16" stroke="#21C7D9" stroke-opacity="0.65" stroke-width="1.6"/>
    <circle r="54" fill="none" stroke="#7957FF" stroke-opacity="0.45" stroke-width="1.1" stroke-dasharray="5 6">
      <animateTransform attributeName="transform" type="rotate" from="360" to="0" dur="24s" repeatCount="indefinite"/>
    </circle>
    <circle cx="0" cy="-22" r="5" fill="#21C7D9" filter="url(#tc-glow)"/>
    <text x="0" y="2" text-anchor="middle" fill="#F5F7FC" font-family="ui-monospace, monospace" font-size="11.5" font-weight="700" letter-spacing="2">ADITYA</text>
    <text x="0" y="19" text-anchor="middle" fill="#21C7D9" font-family="ui-monospace, monospace" font-size="9.5" letter-spacing="1.8">TECH CORE</text>
  </g>

  <!-- saato tech cluster ke dabbe -->
  ${clusterCards}

  <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="18" fill="none" stroke="url(#tc-border)" stroke-width="1.4"/>
</svg>`;
}

// ============================================================================
// 5. 3D PROJECT CARDS - agrauni, chatverse aur nexus ai ke showcase cards
// ============================================================================
function buildProjectCardSVG({ slug, indexCode, title, category, status, statusColor, summaryLines, pillars, stack }) {
  const W = 1200, H = 390;
  const imgB64 = requireEmbed(slug);

  const summarySVG = summaryLines.map((line, i) =>
    `<text x="644" y="${138 + i * 22}" fill="#AAB4C8" font-family="'Segoe UI', -apple-system, sans-serif" font-size="14.5">${esc(line)}</text>`
  ).join('');

  const pillarsSVG = pillars.map((p, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const px = 644 + col * 262;
    const py = 204 + row * 44;
    return `
    <g transform="translate(${px}, ${py})">
      <rect width="250" height="34" rx="7" fill="#03040A" fill-opacity="0.78" stroke="${statusColor}" stroke-opacity="0.32" stroke-width="1"/>
      <circle cx="15" cy="17" r="3.2" fill="${statusColor}"/>
      <text x="28" y="21.5" fill="#F5F7FC" font-family="'Segoe UI', -apple-system, sans-serif" font-size="12.5" font-weight="500">${esc(p)}</text>
    </g>`;
  }).join('');

  let curX = 644;
  const stackSVG = stack.map(({ label, icon }) => {
    const pillW = Math.round(42 + label.length * 6.8);
    const el = `
    <g transform="translate(${curX}, 318)">
      <rect width="${pillW}" height="32" rx="16" fill="#080B16" stroke="#315EFB" stroke-opacity="0.48" stroke-width="1.1"/>
      ${renderIconGlyph(icon, 10, 8, 16)}
      <text x="32" y="20.5" fill="#F5F7FC" font-family="ui-monospace, monospace" font-size="11">${esc(label)}</text>
    </g>`;
    curX += pillW + 8;
    return el;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="p-${slug}-t p-${slug}-d">
  <title id="p-${slug}-t">${esc(title)} — ${esc(category)}</title>
  <desc id="p-${slug}-d">${esc(summaryLines.join(' '))}</desc>
  <defs>
    ${commonDefs('p-' + slug)}
    <clipPath id="vp-${slug}">
      <rect x="28" y="31" width="580" height="328" rx="14"/>
    </clipPath>
  </defs>

  <rect width="${W}" height="${H}" rx="18" fill="url(#p-${slug}-bg)"/>
  <rect width="${W}" height="${H}" rx="18" fill="url(#p-${slug}-neb-b)"/>
  <rect width="${W}" height="${H}" rx="18" fill="url(#p-${slug}-neb-v)"/>

  <!-- left side me asli 3d render wala viewport -->
  <g clip-path="url(#vp-${slug})">
    <image href="data:image/jpeg;base64,${imgB64}" x="28" y="31" width="580" height="328" preserveAspectRatio="xMidYMid slice"/>
    <!-- upar se niche chalti halki scan laser line -->
    <rect x="28" y="31" width="580" height="2" fill="${statusColor}" opacity="0.38">
      <animate attributeName="y" values="31;357;31" dur="9s" repeatCount="indefinite"/>
    </rect>
  </g>
  <rect x="28" y="31" width="580" height="328" rx="14" fill="none" stroke="${statusColor}" stroke-opacity="0.48" stroke-width="1.4"/>

  <!-- viewport ke charo kono pe aiming brackets -->
  <g stroke="#F5F7FC" stroke-opacity="0.6" stroke-width="1.5" fill="none">
    <path d="M 40 55 L 40 43 L 52 43"/>
    <path d="M 584 43 L 596 43 L 596 55"/>
    <path d="M 40 335 L 40 347 L 52 347"/>
    <path d="M 584 347 L 596 347 L 596 335"/>
  </g>
  <rect x="56" y="314" width="166" height="22" rx="5" fill="#03040A" fill-opacity="0.82" stroke="${statusColor}" stroke-opacity="0.45"/>
  <text x="68" y="329" fill="${statusColor}" font-family="ui-monospace, monospace" font-size="10.5" letter-spacing="1.6">3D LAB RENDER // ${indexCode}</text>

  <!-- right side me project ki poori tech details -->
  <text x="644" y="52" fill="${statusColor}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11" letter-spacing="1.8">
    PROJECT ${indexCode} // ${esc(category)}
  </text>

  <!-- project status wala blinking badge -->
  <g transform="translate(950, 34)">
    <rect width="218" height="26" rx="13" fill="#03040A" stroke="${statusColor}" stroke-opacity="0.55" stroke-width="1.1"/>
    <circle cx="15" cy="13" r="3.5" fill="${statusColor}">
      <animate attributeName="opacity" values="0.4;1;0.4" dur="2.4s" repeatCount="indefinite"/>
    </circle>
    <text x="28" y="17" fill="#F5F7FC" font-family="ui-monospace, monospace" font-size="10" letter-spacing="1.1">${esc(status)}</text>
  </g>

  <text x="644" y="96" fill="#F5F7FC" font-family="'Segoe UI', -apple-system, sans-serif" font-size="36" font-weight="800" letter-spacing="3">
    ${esc(title)}
  </text>
  <line x1="644" y1="110" x2="1164" y2="110" stroke="${statusColor}" stroke-opacity="0.28" stroke-width="1.2"/>

  ${summarySVG}
  ${pillarsSVG}

  <text x="644" y="308" fill="#AAB4C8" font-family="ui-monospace, monospace" font-size="10.5" letter-spacing="2.2">
    CORE ARCHITECTURE &amp; STACK
  </text>
  ${stackSVG}

  <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="18" fill="none" stroke="url(#p-${slug}-border)" stroke-width="1.4"/>
</svg>`;
}

// ============================================================================
// 6. SECTION HEADERS - alag alag sections ke upar lagne wale sleek patle headers
// ============================================================================
function buildSectionHeaderSVG(code, title, subtitle, accent = '#21C7D9') {
  const W = 1200, H = 84;
  const id = uniqueSvgId('sh', code);
  const safeAccent = esc(accent);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(title)} — ${esc(subtitle)}">
  <defs>${commonDefs(id)}</defs>
  <rect width="${W}" height="${H}" rx="14" fill="url(#${id}-bg)" stroke="${safeAccent}" stroke-opacity="0.32" stroke-width="1.2"/>
  <circle cx="36" cy="42" r="4.5" fill="${safeAccent}" filter="url(#${id}-glow)">
    <animate attributeName="opacity" values="0.45;1;0.45" dur="2.8s" repeatCount="indefinite"/>
  </circle>
  <text x="54" y="36" fill="${safeAccent}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11" letter-spacing="3.2">${esc(code)}</text>
  <text x="54" y="59" fill="#F5F7FC" font-family="'Segoe UI', -apple-system, sans-serif" font-size="20" font-weight="700" letter-spacing="2">${esc(title)}</text>
  <text x="1164" y="47" text-anchor="end" fill="#AAB4C8" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11.5" letter-spacing="1.8">${esc(subtitle)}</text>
</svg>`;
}

// ============================================================================
// 7. MILESTONES - sirf asli aur verified academic/community/project milestones
// ============================================================================
function buildMilestonesSVG() {
  const W = 1200, H = 330;
  const nodes = [
    {
      x: 165, y: 162, col: '#21C7D9', tag: 'ACADEMIC PURSUIT',
      title: 'B.Tech CSE (AI & ML)',
      line1: 'Sharda University, Agra',
      line2: 'Specialization in AI & ML Systems',
    },
    {
      x: 455, y: 132, col: '#315EFB', tag: 'DEVELOPER COMMUNITY',
      title: 'GDG On Campus Member',
      line1: 'Sharda University Agra Chapter',
      line2: 'Workshops, Study Jams & Hackathons',
    },
    {
      x: 745, y: 168, col: '#7957FF', tag: 'TECHNICAL SYSTEMS',
      title: 'Flagship Architectures',
      line1: 'AGRAUNI · CHATVERSE · NEXUS AI',
      line2: 'Computer Vision, Spatial Web & AI',
    },
    {
      x: 1035, y: 136, col: '#A855F7', tag: 'ENGINEERING HORIZON',
      title: 'Full-Stack & Applied AI',
      line1: 'End-to-End Product Engineering',
      line2: 'PyTorch, Next.js, Node & Cloud',
    },
  ];

  const trajPath = 'M 80 180 C 260 140, 350 118, 455 132 C 580 148, 640 176, 745 168 C 870 158, 945 130, 1120 140';

  const stations = nodes.map((n, idx) => `
    <g transform="translate(${n.x}, ${n.y})">
      <circle r="22" fill="#080B16" stroke="${n.col}" stroke-opacity="0.55" stroke-width="1.4"/>
      <circle r="7" fill="${n.col}" filter="url(#ms-glow)"/>
      <line x1="0" y1="22" x2="0" y2="54" stroke="${n.col}" stroke-opacity="0.5" stroke-width="1.2"/>
    </g>
    <g transform="translate(${n.x - 125}, ${n.y + 54})">
      <rect width="250" height="92" rx="11" fill="#080B16" fill-opacity="0.9" stroke="${n.col}" stroke-opacity="0.4" stroke-width="1.2"/>
      <text x="16" y="22" fill="${n.col}" font-family="ui-monospace, monospace" font-size="10" font-weight="700" letter-spacing="2">0${idx + 1} · ${esc(n.tag)}</text>
      <text x="16" y="44" fill="#F5F7FC" font-family="'Segoe UI', -apple-system, sans-serif" font-size="14.5" font-weight="700">${esc(n.title)}</text>
      <text x="16" y="64" fill="#AAB4C8" font-family="'Segoe UI', -apple-system, sans-serif" font-size="12.5">${esc(n.line1)}</text>
      <text x="16" y="81" fill="#AAB4C8" font-family="'Segoe UI', -apple-system, sans-serif" font-size="12">${esc(n.line2)}</text>
    </g>`).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="ms-title ms-desc">
  <title id="ms-title">Verified Milestones and Engineering Trajectory</title>
  <desc id="ms-desc">Orbital milestone map covering academic foundation in B.Tech CSE AI and ML, GDG On Campus membership, and flagship project architectures.</desc>
  <defs>${commonDefs('ms')}</defs>

  <rect width="${W}" height="${H}" rx="18" fill="url(#ms-bg)"/>
  <rect width="${W}" height="${H}" rx="18" fill="url(#ms-neb-b)"/>
  <rect width="${W}" height="${H}" rx="18" fill="url(#ms-neb-v)"/>

  <text x="42" y="42" fill="#21C7D9" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="12" letter-spacing="3.5">
    07 // MILESTONES &amp; VERIFIED TRAJECTORY
  </text>
  <text x="1158" y="42" text-anchor="end" fill="#AAB4C8" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11" letter-spacing="2">
    AUTHENTIC ACADEMIC, COMMUNITY &amp; PROJECT MARKERS
  </text>

  <!-- charo milestones ko jodne wali lehrati orbital line -->
  <path d="${trajPath}" fill="none" stroke="#315EFB" stroke-opacity="0.45" stroke-width="2.2"/>
  <path d="${trajPath}" fill="none" stroke="#21C7D9" stroke-opacity="0.35" stroke-width="1" stroke-dasharray="6 10"/>
  <circle r="4.5" fill="#F5F7FC" filter="url(#ms-glow)">
    <animateMotion dur="9s" repeatCount="indefinite" path="${trajPath}"/>
  </circle>

  ${stations}
  <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="18" fill="none" stroke="url(#ms-border)" stroke-width="1.4"/>
</svg>`;
}

// ============================================================================
// 8. DEVELOPER COMMUNITY - gdg on campus sharda university agra wala card
// ============================================================================
function buildCommunitySVG() {
  const W = 1200, H = 265;
  const focus = [
    ['Developer Workshops', '#21C7D9'],
    ['Study Jams', '#315EFB'],
    ['Hackathons', '#7957FF'],
    ['Web Technologies', '#21C7D9'],
    ['AI & Machine Learning', '#A855F7'],
    ['Google Developer Tech', '#315EFB'],
  ];

  const chips = focus.map(([name, col], i) => {
    const c = i % 3;
    const r = Math.floor(i / 3);
    const x = 510 + c * 218;
    const y = 144 + r * 48;
    return `
    <g transform="translate(${x}, ${y})">
      <rect width="204" height="36" rx="8" fill="#03040A" fill-opacity="0.82" stroke="${col}" stroke-opacity="0.45" stroke-width="1.1"/>
      <circle cx="16" cy="18" r="3.5" fill="${col}"/>
      <text x="30" y="22.5" fill="#F5F7FC" font-family="'Segoe UI', -apple-system, sans-serif" font-size="13" font-weight="500">${esc(name)}</text>
    </g>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="cm-title cm-desc">
  <title id="cm-title">Developer Community — GDG On Campus Sharda University Agra</title>
  <desc id="cm-desc">Community Member at GDG On Campus Sharda University Agra, engaging in workshops, study jams, hackathons, web technologies, AI and ML, and Google developer technologies.</desc>
  <defs>${commonDefs('cm')}</defs>

  <rect width="${W}" height="${H}" rx="18" fill="url(#cm-bg)"/>
  <rect width="${W}" height="${H}" rx="18" fill="url(#cm-neb-b)"/>
  <rect width="${W}" height="${H}" rx="18" fill="url(#cm-neb-v)"/>

  <!-- left side me gdg chapter ka naam aur role -->
  <g transform="translate(44, 38)">
    <text x="0" y="14" fill="#21C7D9" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11.5" letter-spacing="3.5">
      08 // DEVELOPER COMMUNITY &amp; COLLABORATION
    </text>

    <!-- code brackets wala custom geometric logo -->
    <g transform="translate(38, 108)">
      <circle r="38" fill="#080B16" stroke="#315EFB" stroke-opacity="0.5" stroke-width="1.4"/>
      <path d="M -8 -14 L -22 0 L -8 14" fill="none" stroke="#21C7D9" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M 8 -14 L 22 0 L 8 14" fill="none" stroke="#7957FF" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
      <circle r="3" fill="#F5F7FC"/>
    </g>

    <g transform="translate(96, 76)">
      <text x="0" y="0" fill="#F5F7FC" font-family="'Segoe UI', -apple-system, sans-serif" font-size="24" font-weight="800" letter-spacing="0.8">
        GDG On Campus
      </text>
      <text x="0" y="26" fill="#9BE8F5" font-family="'Segoe UI', -apple-system, sans-serif" font-size="16" font-weight="600">
        Sharda University, Agra
      </text>
      <rect x="0" y="42" width="172" height="28" rx="14" fill="#080B16" stroke="#21C7D9" stroke-opacity="0.55" stroke-width="1.1"/>
      <circle cx="16" cy="56" r="3.5" fill="#21C7D9"/>
      <text x="28" y="60.5" fill="#F5F7FC" font-family="ui-monospace, monospace" font-size="11" letter-spacing="1.2">COMMUNITY MEMBER</text>
    </g>
  </g>

  <line x1="474" y1="36" x2="474" y2="229" stroke="#315EFB" stroke-opacity="0.28" stroke-width="1.2"/>

  <g transform="translate(510, 48)">
    <text x="0" y="0" fill="#AAB4C8" font-family="ui-monospace, monospace" font-size="11" letter-spacing="2.5">COLLABORATIVE FOCUS AREAS</text>
    <text x="0" y="26" fill="#F5F7FC" font-family="'Segoe UI', -apple-system, sans-serif" font-size="14">
      Active peer learning, technical exploration, and collaborative engineering
    </text>
    <text x="0" y="47" fill="#AAB4C8" font-family="'Segoe UI', -apple-system, sans-serif" font-size="13.5">
      across developer workshops, hackathons, web platforms, and applied AI:
    </text>
  </g>

  ${chips}
  <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="18" fill="none" stroke="url(#cm-border)" stroke-width="1.4"/>
</svg>`;
}

// ============================================================================
// 9. ENGINEERING PHILOSOPHY - bada cinematic quote composition
// ============================================================================
function buildPhilosophySVG() {
  const W = 1200, H = 290;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="ph-title ph-desc">
  <title id="ph-title">Engineering Philosophy</title>
  <desc id="ph-desc">Technology is not merely the art of making things work; it is the discipline of imagining what does not yet exist and engineering its possibility.</desc>
  <defs>${commonDefs('ph')}</defs>

  <rect width="${W}" height="${H}" rx="18" fill="url(#ph-bg)"/>
  <rect width="${W}" height="${H}" rx="18" fill="url(#ph-neb-b)"/>
  <rect width="${W}" height="${H}" rx="18" fill="url(#ph-neb-v)"/>

  <!-- piche halke orbital curve arcs -->
  <path d="M 140 245 Q 600 35 1060 245" fill="none" stroke="#315EFB" stroke-opacity="0.16" stroke-width="1.2"/>
  <path d="M 220 260 Q 600 85 980 260" fill="none" stroke="#7957FF" stroke-opacity="0.14" stroke-width="1" stroke-dasharray="5 9"/>

  <text x="600" y="54" text-anchor="middle" fill="#21C7D9" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11.5" letter-spacing="4.5">
    09 // ENGINEERING PHILOSOPHY
  </text>

  <rect x="440" y="72" width="320" height="1.4" fill="url(#ph-rule)"/>

  <!-- beech me main quote khule whitespace ke saath -->
  <text x="600" y="134" text-anchor="middle" fill="#F5F7FC" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="24" letter-spacing="0.6">
    &#8220;Technology is not merely the art of making things work;
  </text>
  <text x="600" y="172" text-anchor="middle" fill="#F5F7FC" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="24" letter-spacing="0.6">
    it is the discipline of imagining what does not yet exist
  </text>
  <text x="600" y="210" text-anchor="middle" fill="#9BE8F5" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="24" letter-spacing="0.6">
    and engineering its possibility.&#8221;
  </text>

  <rect x="480" y="238" width="240" height="1.4" fill="url(#ph-rule)"/>
  <circle cx="600" cy="238.7" r="3.5" fill="#21C7D9" filter="url(#ph-glow)">
    <animate attributeName="cx" values="510;690;510" dur="8s" repeatCount="indefinite"/>
  </circle>

  ${hudBrackets(W, H, 22, 18, '#7957FF', 0.42)}
  <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="18" fill="none" stroke="url(#ph-border)" stroke-width="1.4"/>
</svg>`;
}

// ============================================================================
// 10. CURRENTLY EXPLORING - abhi kin topics pe padhai aur kaam chal raha hai
// ============================================================================
function buildExploringSVG() {
  const W = 1200, H = 310;
  const topics = [
    { code: 'EXP-01', title: 'Artificial Intelligence', desc: 'Intelligent agents, model integration & reasoning pipelines', col: '#21C7D9' },
    { code: 'EXP-02', title: 'Machine Learning', desc: 'Deep learning workflows & PyTorch model experimentation', col: '#315EFB' },
    { code: 'EXP-03', title: 'Full-Stack Architecture', desc: 'Scalable Next.js, React, Node.js & modern API design', col: '#7957FF' },
    { code: 'EXP-04', title: 'Computer Vision', desc: 'Visual perception, spatial sensing & real-time inference', col: '#21C7D9' },
    { code: 'EXP-05', title: 'Advanced Software Engineering', desc: 'Clean system boundaries, modularity & resilient tooling', col: '#A855F7' },
    { code: 'EXP-06', title: 'Emerging Computing Paradigms', desc: 'Next-generation cloud, spatial & computational systems', col: '#315EFB' },
  ];

  const cards = topics.map((t, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const x = 40 + col * 380;
    const y = 84 + row * 104;
    return `
    <g transform="translate(${x}, ${y})">
      <rect width="360" height="88" rx="12" fill="#080B16" fill-opacity="0.88" stroke="${t.col}" stroke-opacity="0.4" stroke-width="1.2"/>
      <text x="18" y="24" fill="${t.col}" font-family="ui-monospace, monospace" font-size="10.5" font-weight="700" letter-spacing="2">${t.code} // LEARNING VECTOR</text>
      <circle cx="338" cy="20" r="3.5" fill="${t.col}">
        <animate attributeName="opacity" values="0.35;1;0.35" dur="${(2.2 + idx * 0.35).toFixed(1)}s" repeatCount="indefinite"/>
      </circle>
      <text x="18" y="49" fill="#F5F7FC" font-family="'Segoe UI', -apple-system, sans-serif" font-size="16" font-weight="700">${esc(t.title)}</text>
      <text x="18" y="71" fill="#AAB4C8" font-family="'Segoe UI', -apple-system, sans-serif" font-size="12.5">${esc(t.desc)}</text>
    </g>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="ex-title ex-desc">
  <title id="ex-title">Currently Exploring — Ongoing Learning Interests</title>
  <desc id="ex-desc">Ongoing learning horizons across Artificial Intelligence, Machine Learning, Full-Stack Architecture, Computer Vision, Advanced Software Engineering, and Emerging Computing Paradigms.</desc>
  <defs>${commonDefs('ex')}</defs>

  <rect width="${W}" height="${H}" rx="18" fill="url(#ex-bg)"/>
  <rect width="${W}" height="${H}" rx="18" fill="url(#ex-neb-b)"/>
  <rect width="${W}" height="${H}" rx="18" fill="url(#ex-neb-v)"/>

  <text x="42" y="44" fill="#21C7D9" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="12" letter-spacing="3.5">
    10 // CURRENTLY EXPLORING
  </text>
  <text x="1158" y="44" text-anchor="end" fill="#AAB4C8" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11" letter-spacing="2">
    ONGOING LEARNING TRAJECTORIES &amp; ACTIVE STUDY
  </text>
  <line x1="40" y1="60" x2="1160" y2="60" stroke="#315EFB" stroke-opacity="0.24" stroke-width="1"/>

  ${cards}
  <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="18" fill="none" stroke="url(#ex-border)" stroke-width="1.4"/>
</svg>`;
}

// ============================================================================
// 11. SOCIAL BUTTONS - official icons aur obsidian glass finish wale buttons
// ============================================================================
function buildSocialButtonSVG({ label, sublabel, accent, iconPath, width = 224 }) {
  const W = width, H = 54;
  const id = uniqueSvgId('sb', label);
  const safeAccent = esc(accent);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(label)} — ${esc(sublabel)}">
  <defs>
    <linearGradient id="${id}-bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0D132C"/>
      <stop offset="100%" stop-color="#080B16"/>
    </linearGradient>
  </defs>
  <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="12" fill="url(#${id}-bg)" stroke="${safeAccent}" stroke-opacity="0.52" stroke-width="1.3"/>
  <rect x="12" y="11" width="32" height="32" rx="8" fill="#03040A" stroke="${safeAccent}" stroke-opacity="0.35" stroke-width="1"/>
  <g transform="translate(19, 18) scale(0.75)">
    <path d="${esc(iconPath)}" fill="#F5F7FC"/>
  </g>
  <text x="56" y="24" fill="${safeAccent}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="9.5" letter-spacing="2">${esc(sublabel)}</text>
  <text x="56" y="40" fill="#F5F7FC" font-family="'Segoe UI', -apple-system, sans-serif" font-size="14" font-weight="700" letter-spacing="0.4">${esc(label)}</text>
  <circle cx="${W - 20}" cy="27" r="3.2" fill="${safeAccent}">
    <animate attributeName="opacity" values="0.35;1;0.35" dur="2.6s" repeatCount="indefinite"/>
  </circle>
</svg>`;
}

function buildHeroPortfolioPillSVG() {
  const W = 430, H = 46;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Explore Live Portfolio — aboutaditya.lovable.app">
  <defs>
    <linearGradient id="hp-bg" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#080B16"/>
      <stop offset="50%" stop-color="#0E1535"/>
      <stop offset="100%" stop-color="#080B16"/>
    </linearGradient>
    <linearGradient id="hp-border" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#21C7D9" stop-opacity="0.7"/>
      <stop offset="50%" stop-color="#315EFB" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="#7957FF" stop-opacity="0.7"/>
    </linearGradient>
  </defs>
  <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="23" fill="url(#hp-bg)" stroke="url(#hp-border)" stroke-width="1.4"/>
  <circle cx="24" cy="23" r="4" fill="#21C7D9">
    <animate attributeName="opacity" values="0.35;1;0.35" dur="2.2s" repeatCount="indefinite"/>
  </circle>
  <text x="40" y="27" fill="#AAB4C8" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11" letter-spacing="2">LIVE PORTFOLIO //</text>
  <text x="192" y="27.5" fill="#F5F7FC" font-family="'Segoe UI', -apple-system, sans-serif" font-size="13.5" font-weight="700" letter-spacing="0.5">aboutaditya.lovable.app</text>
  <text x="402" y="27.5" text-anchor="middle" fill="#21C7D9" font-family="'Segoe UI', sans-serif" font-size="15" font-weight="700">&#8599;</text>
</svg>`;
}

// ============================================================================
// 12. CINEMATIC FOOTER - planet horizon eclipse aur end-credits wala closing line
// ============================================================================
function buildFooterSVG() {
  const W = 1200, H = 240;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="ft-title ft-desc">
  <title id="ft-title">The Universe Is Not The Limit. It Is The Beginning.</title>
  <desc id="ft-desc">Cinematic orbital horizon footer for Aditya Pandey's GitHub profile.</desc>
  <defs>
    ${commonDefs('ft')}
    <radialGradient id="ft-limb" cx="50%" cy="115%" r="65%">
      <stop offset="0%" stop-color="#315EFB" stop-opacity="0.45"/>
      <stop offset="48%" stop-color="#21C7D9" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#03040A" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <rect width="${W}" height="${H}" rx="18" fill="#03040A"/>
  <rect width="${W}" height="${H}" rx="18" fill="url(#ft-limb)"/>

  <!-- chamakta hua planet horizon curve -->
  <path d="M -80 235 Q 600 95 1280 235" fill="#03040A" stroke="url(#ft-rule)" stroke-width="2.2" filter="url(#ft-glow)"/>

  <!-- halka sa ghoomta hua orbital satellite dot -->
  <g transform="translate(600, 176)">
    <ellipse rx="340" ry="32" fill="none" stroke="#7957FF" stroke-opacity="0.35" stroke-width="1.1" stroke-dasharray="4 10"/>
    <circle r="3.8" fill="#21C7D9" filter="url(#ft-glow)">
      <animateMotion dur="12s" repeatCount="indefinite" path="M -340 0 A 340 32 0 1 1 340 0 A 340 32 0 1 1 -340 0"/>
    </circle>
  </g>

  <!-- sci-fi film ke end scene jaisa closing dialogue -->
  <text x="600" y="88" text-anchor="middle" fill="#F5F7FC" font-family="'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif" font-size="21" font-weight="700" letter-spacing="6.5" filter="url(#ft-glow)">
    THE UNIVERSE IS NOT THE LIMIT. IT IS THE BEGINNING.
  </text>

  <text x="600" y="122" text-anchor="middle" fill="#AAB4C8" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11" letter-spacing="3.5">
    ADITYA PANDEY  ·  ENGINEERED FOR THE FUTURE
  </text>

  <!-- sabse niche wali saaf final line -->
  <rect x="220" y="218" width="760" height="1.4" fill="url(#ft-rule)"/>
  <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="18" fill="none" stroke="url(#ft-border)" stroke-width="1.3"/>
</svg>`;
}

// chalo ab saare taiyaar svgs ko assets folder me write kar dete hai
fs.mkdirSync(ASSETS_DIR, { recursive: true });

const outputs = {
  'hero.svg': buildHeroSVG(),
  'quantum-telemetry.svg': buildQuantumTelemetrySVG(),
  'about-identity.svg': buildAboutSVG(),
  'tech-constellation.svg': buildConstellationSVG(),
  'sec-telemetry.svg': buildSectionHeaderSVG(
    '04 // LIVE ENGINEERING UNIVERSE',
    'GITHUB ANALYTICS & REPOSITORY TELEMETRY',
    'REAL-TIME METRICS · ZERO FABRICATION',
    '#21C7D9'
  ),
  'sec-projects.svg': buildSectionHeaderSVG(
    '05 // 3D PROJECT SHOWCASE',
    'ENGINEERING LABORATORY',
    'FLAGSHIP ARCHITECTURES & 3D VISUALS',
    '#7957FF'
  ),
  'project-agrauni.svg': buildProjectCardSVG({
    slug: 'agrauni',
    indexCode: '01',
    title: 'AGRAUNI',
    category: 'CV & 3D GEOSPATIAL',
    status: 'CONCEPT & ARCHITECTURE',
    statusColor: '#21C7D9',
    summaryLines: [
      'Transforms everyday smartphones into intelligent spatial sensors by fusing',
      'AI-powered computer vision, open API data streams, and 3D geospatial mapping.',
    ],
    pillars: [
      'AI-Powered Computer Vision',
      'Open API Integrations',
      'Smartphone-as-Sensor Concept',
      '3D Geospatial Architecture',
    ],
    stack: [
      { label: 'Python', icon: 'python' },
      { label: 'PyTorch', icon: 'pytorch' },
      { label: 'OpenCV', icon: 'opencv' },
      { label: 'REST APIs', icon: 'rest' },
      { label: 'JavaScript', icon: 'javascript' },
    ],
  }),
  'project-chatverse.svg': buildProjectCardSVG({
    slug: 'chatverse',
    indexCode: '02',
    title: 'CHATVERSE',
    category: 'PRIVACY-FIRST COMMUNICATION',
    status: 'ARCHITECTURE & PROTOTYPE',
    statusColor: '#7957FF',
    summaryLines: [
      'Next-generation real-time messaging and short-form vertical media platform',
      'engineered around privacy-conscious communication and fluid web ergonomics.',
    ],
    pillars: [
      'WhatsApp-Style Messaging Concept',
      'Reels-Inspired Content Experience',
      'Privacy-Focused Architecture',
      'Next.js & Modern Web Stack',
    ],
    stack: [
      { label: 'Next.js', icon: 'nextjs' },
      { label: 'React', icon: 'react' },
      { label: 'Tailwind', icon: 'tailwindcss' },
      { label: 'Node.js', icon: 'nodejs' },
      { label: 'MongoDB', icon: 'mongodb' },
    ],
  }),
  'project-nexus.svg': buildProjectCardSVG({
    slug: 'nexus',
    indexCode: '03',
    title: 'NEXUS AI',
    category: 'AI ECOSYSTEM & CLOUD',
    status: 'ACTIVE ARCHITECTURE',
    statusColor: '#315EFB',
    summaryLines: [
      'Unified artificial intelligence and full-stack engineering ecosystem uniting',
      'modular ML pipelines, collaborative developer workflows, and cloud delivery.',
    ],
    pillars: [
      'Modular AI/ML Ecosystem',
      'Full-Stack Web Engineering',
      'Cloud & DevOps Workflows',
      'Collaborative Tech Development',
    ],
    stack: [
      { label: 'Python', icon: 'python' },
      { label: 'PyTorch', icon: 'pytorch' },
      { label: 'Next.js', icon: 'nextjs' },
      { label: 'PostgreSQL', icon: 'postgresql' },
      { label: 'CI/CD', icon: 'cicd' },
    ],
  }),
  'sec-matrix.svg': buildSectionHeaderSVG(
    '06 // THE CONTRIBUTION MATRIX',
    'TEMPORAL CONSISTENCY & COMMIT TELEMETRY',
    'LIVE STREAK · ACTIVITY GRAPH · ANNUAL MATRIX',
    '#315EFB'
  ),
  'milestones-orbital.svg': buildMilestonesSVG(),
  'community-gdg.svg': buildCommunitySVG(),
  'philosophy.svg': buildPhilosophySVG(),
  'exploring-panel.svg': buildExploringSVG(),
  'sec-connect.svg': buildSectionHeaderSVG(
    '11 // CONNECTIVITY INTERFACE',
    'ESTABLISH TRANSMISSION',
    'VERIFIED CHANNELS & COLLABORATION',
    '#21C7D9'
  ),
  'btn-github.svg': buildSocialButtonSVG({
    label: 'GitHub',
    sublabel: 'REPOSITORIES',
    accent: '#21C7D9',
    iconPath: DATA.icons.github.path,
  }),
  'btn-linkedin.svg': buildSocialButtonSVG({
    label: 'LinkedIn',
    sublabel: 'NETWORK',
    accent: '#315EFB',
    iconPath: 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z',
  }),
  'btn-instagram.svg': buildSocialButtonSVG({
    label: 'Instagram',
    sublabel: 'SOCIAL FEED',
    accent: '#A855F7',
    iconPath: 'M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 1 0 0 12.324 6.162 6.162 0 0 0 0-12.324zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.406-11.845a1.44 1.44 0 1 0 0 2.881 1.44 1.44 0 0 0 0-2.881z',
  }),
  'btn-email.svg': buildSocialButtonSVG({
    label: 'Direct Email',
    sublabel: 'INQUIRIES',
    accent: '#7957FF',
    iconPath: 'M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4.2l-8 5-8-5V6l8 5 8-5v2.2z',
  }),
  'btn-website.svg': buildSocialButtonSVG({
    label: 'aboutaditya.lovable.app',
    sublabel: 'LIVE PORTFOLIO',
    accent: '#7957FF',
    width: 286,
    iconPath: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm6.93 6h-2.95a15.65 15.65 0 0 0-1.38-3.56A8.03 8.03 0 0 1 18.93 8zM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96zM4.26 14C4.1 13.36 4 12.69 4 12s.1-1.36.26-2h3.38c-.08.66-.14 1.32-.14 2s.06 1.34.14 2H4.26zm.81 2h2.95c.32 1.25.78 2.45 1.38 3.56A7.987 7.987 0 0 1 5.07 16zm2.95-8H5.07a7.987 7.987 0 0 1 4.33-3.56A15.65 15.65 0 0 0 8.02 8zM12 19.96c-.83-1.2-1.48-2.53-1.91-3.96h3.82c-.43 1.43-1.08 2.76-1.91 3.96zM14.34 14H9.66c-.09-.66-.16-1.32-.16-2s.07-1.35.16-2h4.68c.09.65.16 1.32.16 2s-.07 1.34-.16 2zm.26 5.56c.6-1.11 1.06-2.31 1.38-3.56h2.95a8.03 8.03 0 0 1-4.33 3.56zM16.36 14c.08-.66.14-1.32.14-2s-.06-1.34-.14-2h3.38c.16.64.26 1.31.26 2s-.1 1.36-.26 2h-3.38z',
  }),
  'btn-hero-portfolio.svg': buildHeroPortfolioPillSVG(),
  'footer.svg': buildFooterSVG(),
};

// agar purana draft quantum.svg pada ho to uda do taaki assets folder saaf rahe
const oldQuantum = path.join(ASSETS_DIR, 'quantum.svg');
if (fs.existsSync(oldQuantum)) fs.unlinkSync(oldQuantum);

for (const [filename, content] of Object.entries(outputs)) {
  const full = path.join(ASSETS_DIR, filename);
  fs.writeFileSync(full, content, 'utf8');
  console.log(`Generated ${filename} (${(Buffer.byteLength(content) / 1024).toFixed(1)} KB)`);
}
