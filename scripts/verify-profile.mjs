#!/usr/bin/env node
/**
 * bhai ye script poore readme aur svgs ka final checking karta hai
 * kya kya check hota hai yaha:
 *   1. readme me koi html tag khula to nahi chhoot gaya aur har img me alt text hai ya nahi
 *   2. ./assets/ wale saare files asliyat me folder me pade hai ya nahi
 *   3. kisi svg me galti se <script>, bahar ka http image link ya html entity (&nbsp; type) to nahi ghus gaya
 *   4. saare live github stats aur portfolio links 200 OK de rahe hai ya nahi
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const README_PATH = path.join(ROOT, 'README.md');
const ASSETS_DIR = path.join(ROOT, 'assets');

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
  // pehle html comments hata dete hai taaki commented code ke tags ginti me panga na kare
  const activeReadme = rawReadme.replace(/<!--[\s\S]*?-->/g, '');

  // github readme me ye tags allowed nahi hote, inko pakad ke check kar lo
  const tagFailuresBefore = failures;
  for (const bad of ['<script', '<style', '<iframe', '<svg']) {
    if (activeReadme.toLowerCase().includes(bad)) {
      fail(`Forbidden inline tag "${bad}" found in README.md`);
    }
  }
  if (failures === tagFailuresBefore) {
    pass('No forbidden inline tags (<script>, <style>, <iframe>, inline <svg>) in README.md');
  }

  // jitne tags khule hai utne band bhi hone chahiye
  for (const tag of ['div', 'details', 'summary', 'p', 'a', 'sub']) {
    const opens = (activeReadme.match(new RegExp(`<${tag}(\\s|>)`, 'gi')) || []).length;
    const closes = (activeReadme.match(new RegExp(`</${tag}>`, 'gi')) || []).length;
    if (opens !== closes) {
      fail(`Unbalanced <${tag}> tags: ${opens} open vs ${closes} close`);
    } else {
      pass(`Balanced <${tag}> tags (${opens}/${closes})`);
    }
  }

  // har active img tag ke paas proper src aur dhang ka alt hona zaruri hai
  const imgTags = [...activeReadme.matchAll(/<img\s+[^>]*>/gi)].map((m) => m[0]);
  const localSrcs = [];
  const remoteSrcs = [];

  const imgFailuresBefore = failures;
  for (const tag of imgTags) {
    const srcMatch = tag.match(/src="([^"]+)"/i);
    const altMatch = tag.match(/alt="([^"]+)"/i);
    if (!srcMatch) fail(`<img> missing src: ${tag}`);
    if (!altMatch || altMatch[1].trim().length < 5) fail(`<img> missing descriptive alt attribute: ${tag}`);
    const src = srcMatch ? srcMatch[1] : '';
    if (src.startsWith('./')) localSrcs.push(src);
    else if (src.startsWith('http')) remoteSrcs.push(src);
  }
  if (failures === imgFailuresBefore) {
    pass(`All ${imgTags.length} active <img> elements contain valid src and descriptive alt text`);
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
      if (/<script/i.test(content)) {
        fail(`${file}: contains forbidden <script>`);
      }
      if (/<image[^>]+href="https?:/i.test(content)) {
        fail(`${file}: contains external HTTP <image> blocked by GitHub SVG CSP`);
      }
      const entMatch = content.match(htmlOnlyEntities);
      if (entMatch) {
        fail(`${file}: contains HTML-only entity ${entMatch[0]} (invalid in strict XML 1.0)`);
      }
      // xml comments hata ke check karo ki kahi khula '&' to nahi bach gaya warna browser xml error fek dega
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
  for (const url of remoteSrcs) {
    const testUrl = url.replace(/YOUR_GITHUB_USERNAME/g, 'octocat');
    try {
      const res = await fetch(testUrl, { signal: AbortSignal.timeout(15000) });
      const ct = res.headers.get('content-type') || '';
      if (!res.ok) {
        fail(`HTTP ${res.status} on ${testUrl}`);
      } else if (!ct.includes('image/svg+xml') && !ct.includes('image/')) {
        fail(`Unexpected Content-Type "${ct}" on ${testUrl}`);
      } else {
        pass(`HTTP ${res.status} [${ct}] -> ${url.split('?')[0]}`);
      }
    } catch (err) {
      fail(`Network error on ${testUrl}: ${err.message}`);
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
