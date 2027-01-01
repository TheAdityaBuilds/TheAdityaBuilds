#!/usr/bin/env node
/**
 * Profile README and SVG asset verification suite.
 * Checks:
 *   1. README.md structure, balanced HTML tags, unresolved placeholders, <img> alt text, and <a> href safety.
 *   2. Existence and non-zero size of local assets referenced by README.md.
 *   3. SVG XML 1.0 entity validity, closing tags, and GitHub CSP compliance.
 *   4. Live remote telemetry endpoints (skippable via --skip-network or --offline).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const README_PATH = path.join(ROOT, 'README.md');
const ASSETS_DIR = path.join(ROOT, 'assets');
const SKIP_NETWORK = process.argv.includes('--skip-network') || process.argv.includes('--offline');

let passes = 0;
let failures = 0;
function pass(msg) { console.log(`  [PASS] ${msg}`); passes++; }
function fail(msg) { console.error(`  [FAIL] ${msg}`); failures++; }

async function main() {
  console.log('=== 1. README.md Structure & Accessibility Audit ===');
  if (!fs.existsSync(README_PATH)) {
    fail(`Missing README.md at ${README_PATH}`);
    console.error(`\nVALIDATION FAILED WITH ${failures} ISSUE(S).`);
    process.exit(1);
  }
  const rawReadme = fs.readFileSync(README_PATH, 'utf8');
  const activeReadme = rawReadme.replace(/<!--[\s\S]*?-->/g, '');

  const placeholderFailuresBefore = failures;
  for (const token of ['YOUR_GITHUB_USERNAME', 'YOUR_LINKEDIN_USERNAME']) {
    if (activeReadme.includes(token)) {
      fail(`Unresolved template placeholder "${token}" found in active README.md`);
    }
  }
  if (failures === placeholderFailuresBefore) {
    pass('No unresolved template placeholders in active README.md');
  }

  const tagFailuresBefore = failures;
  for (const bad of ['<script', '<style', '<iframe', '<svg']) {
    if (activeReadme.toLowerCase().includes(bad)) {
      fail(`Forbidden inline tag "${bad}" found in README.md`);
    }
  }
  if (failures === tagFailuresBefore) {
    pass('No forbidden inline tags (<script>, <style>, <iframe>, inline <svg>) in README.md');
  }

  for (const tag of ['div', 'details', 'summary', 'p', 'a', 'sub']) {
    const opens = (activeReadme.match(new RegExp(`<${tag}(\\s|>)`, 'gi')) || []).length;
    const closes = (activeReadme.match(new RegExp(`</${tag}>`, 'gi')) || []).length;
    if (opens !== closes) {
      fail(`Unbalanced <${tag}> tags: ${opens} open vs ${closes} close`);
    } else {
      pass(`Balanced <${tag}> tags (${opens}/${closes})`);
    }
  }

  const imgTags = [...activeReadme.matchAll(/<img\s+[^>]*>/gi)].map((m) => m[0]);
  const localSrcs = [];
  const remoteSrcs = [];

  const imgFailuresBefore = failures;
  for (const tag of imgTags) {
    const srcMatch = tag.match(/\bsrc=(?:"([^"]+)"|'([^']+)')/i);
    const altMatch = tag.match(/\balt=(?:"([^"]+)"|'([^']+)')/i);
    const src = srcMatch ? (srcMatch[1] || srcMatch[2] || '').trim() : '';
    const alt = altMatch ? (altMatch[1] || altMatch[2] || '').trim() : '';
    if (!src) fail(`<img> missing src: ${tag}`);
    if (alt.length < 5) fail(`<img> missing descriptive alt attribute: ${tag}`);
    if (/^https?:\/\//i.test(src)) remoteSrcs.push(src);
    else if (src && !src.startsWith('data:')) localSrcs.push(src);
  }
  if (failures === imgFailuresBefore) {
    pass(`All ${imgTags.length} active <img> elements contain valid src and descriptive alt text`);
  }

  const anchorTags = [...activeReadme.matchAll(/<a\s+[^>]*>/gi)].map((m) => m[0]);
  const linkFailuresBefore = failures;
  for (const tag of anchorTags) {
    const hrefMatch = tag.match(/\bhref=(?:"([^"]+)"|'([^']+)')/i);
    const href = hrefMatch ? (hrefMatch[1] || hrefMatch[2] || '').trim() : '';
    if (!href) {
      fail(`<a> missing href: ${tag}`);
    } else if (/^javascript:/i.test(href)) {
      fail(`<a> uses forbidden javascript: URI: ${tag}`);
    } else if (href.startsWith('./')) {
      const target = path.resolve(ROOT, href);
      if (!fs.existsSync(target)) {
        fail(`<a> points to missing local path: ${href}`);
      }
    }
  }
  if (failures === linkFailuresBefore) {
    pass(`All ${anchorTags.length} active <a> links contain valid, safe href targets`);
  }

  console.log('\n=== 2. Local Asset Integrity Audit ===');
  for (const rel of localSrcs) {
    const full = path.resolve(ROOT, rel);
    if (!fs.existsSync(full)) {
      fail(`Missing local asset referenced in README.md: ${rel}`);
    } else {
      const sz = fs.statSync(full).size;
      if (sz === 0) fail(`Empty file: ${rel}`);
      else pass(`${rel} exists (${(sz / 1024).toFixed(1)} KB)`);
    }
  }

  console.log('\n=== 3. SVG XML & GitHub Content-Security-Policy Audit ===');
  if (!fs.existsSync(ASSETS_DIR)) {
    fail(`Missing assets directory at ${ASSETS_DIR}`);
  } else {
    const svgFiles = fs.readdirSync(ASSETS_DIR).filter((f) => f.endsWith('.svg'));
    const htmlOnlyEntities = /&(nbsp|ldquo|rdquo|lsquo|rsquo|mdash|ndash|copy|bull|middot);/i;

    const svgFailuresBefore = failures;
    for (const file of svgFiles) {
      const content = fs.readFileSync(path.join(ASSETS_DIR, file), 'utf8');
      if (!content.includes('xmlns="http://www.w3.org/2000/svg"')) {
        fail(`${file}: missing SVG xmlns`);
      }
      if (!content.includes('viewBox="')) {
        fail(`${file}: missing viewBox`);
      }
      if (!/<\/svg>\s*$/i.test(content)) {
        fail(`${file}: missing closing </svg> tag`);
      }
      if (/<script|<foreignObject/i.test(content)) {
        fail(`${file}: contains forbidden <script> or <foreignObject>`);
      }
      if (/javascript:/i.test(content)) {
        fail(`${file}: contains forbidden javascript: URI`);
      }
      if (/<image[^>]+(?:xlink:)?href=["']https?:/i.test(content)) {
        fail(`${file}: contains external HTTP <image> blocked by GitHub SVG CSP`);
      }
      const entMatch = content.match(htmlOnlyEntities);
      if (entMatch) {
        fail(`${file}: contains HTML-only entity ${entMatch[0]} (invalid in strict XML 1.0)`);
      }
      const noComments = content.replace(/<!--[\s\S]*?-->/g, '');
      const badAmp = noComments.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);/g, '');
      if (badAmp.includes('&')) {
        fail(`${file}: contains unescaped '&' character`);
      }
    }
    if (svgFiles.length === 0) {
      fail('No SVG files found in assets/');
    } else if (failures === svgFailuresBefore) {
      pass(`All ${svgFiles.length} SVG files passed XML 1.0 entity, xmlns, viewBox, and GitHub CSP checks`);
    }
  }

  console.log('\n=== 4. Live Remote Telemetry Endpoint Audit ===');
  if (SKIP_NETWORK) {
    pass(`Skipped ${remoteSrcs.length} remote telemetry endpoint checks (--skip-network)`);
  } else {
    for (const url of remoteSrcs) {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
        const ct = res.headers.get('content-type') || '';
        if (!res.ok) {
          fail(`HTTP ${res.status} on ${url}`);
        } else if (!ct.includes('image/svg+xml') && !ct.includes('image/')) {
          fail(`Unexpected Content-Type "${ct}" on ${url}`);
        } else {
          pass(`HTTP ${res.status} [${ct}] -> ${url.split('?')[0]}`);
        }
      } catch (err) {
        fail(`Network error on ${url}: ${err.message}`);
      }
    }
  }

  console.log('\n=========================================');
  if (failures > 0) {
    console.error(`VALIDATION FAILED WITH ${failures} ISSUE(S).`);
    process.exit(1);
  } else {
    console.log(`ALL ${passes} QUALITY CONTROL CHECKS PASSED (0 ERRORS).`);
  }
}

main();
