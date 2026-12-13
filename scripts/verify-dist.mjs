#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const RAW_BASE = process.env.BASE_PATH || '/';
const BASE_PREFIX =
  !RAW_BASE || RAW_BASE === '/' ? '' : `/${RAW_BASE.replace(/^\/+|\/+$/g, '')}`;

const errors = [];

function assert(cond, msg) {
  if (!cond) errors.push(msg);
}

function walkFiles(dir, extFilter = null) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, extFilter));
    } else if (!extFilter || extFilter(full)) {
      results.push(full);
    }
  }
  return results;
}

function resolveDistTarget(urlPath) {
  const decoded = decodeURIComponent(urlPath);
  if (BASE_PREFIX) {
    if (decoded !== BASE_PREFIX && !decoded.startsWith(`${BASE_PREFIX}/`)) {
      return null;
    }
  }
  const stripped = BASE_PREFIX ? decoded.slice(BASE_PREFIX.length) : decoded;
  const rel = stripped.replace(/^\/+/, '');
  if (!rel) {
    return path.join(DIST, 'index.html');
  }
  const candidates = [
    path.join(DIST, rel),
    path.join(DIST, rel, 'index.html'),
    path.join(DIST, `${rel}.html`),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) {
      return c;
    }
  }
  return null;
}

function main() {
  assert(fs.existsSync(DIST), 'dist/ directory does not exist. Run npm run build first.');
  if (!fs.existsSync(DIST)) {
    console.error(errors.join('\n'));
    process.exit(1);
  }

  // 1. Required routes & artifacts
  const requiredFiles = [
    'index.html',
    '404.html',
    'atom.xml',
    'feed.json',
    'robots.txt',
    'quick-start/index.html',
    'ecosystem/index.html',
    'news/index.html',
    'community/index.html',
    '2020/07/10/rebranding/index.html',
    '2020/07/11/rebranding/index.html',
    '2020/07/12/rebranding/index.html',
    'docs/why/index.html',
    'docs/docker-compose/index.html',
    'docs/deployment/index.html',
    'docs/device-states/index.html',
    'docs/adb-gateway/index.html',
    'docs/vnc/index.html',
    'docs/api/index.html',
    'docs/coordinator/index.html',
    'docs/automation-viewer/index.html',
    'docs/android-h264-screen/index.html',
    'docs/ios-provider/index.html',
    'docs/metrics/index.html',
    'docs/ci/index.html',
    'docs/translating/index.html',
    'docs/credits/index.html',
    'docs/GroupFeature.pdf',
    'pagefind/pagefind.js',
  ];

  for (const rel of requiredFiles) {
    assert(fs.existsSync(path.join(DIST, rel)), `Missing required output file: dist/${rel}`);
  }

  // Excluded benchmark docs must not be built
  const forbiddenFiles = [
    'docs/android-screen-benchmark/index.html',
    'docs/ios-screen-benchmark/index.html',
  ];
  for (const rel of forbiddenFiles) {
    assert(!fs.existsSync(path.join(DIST, rel)), `Benchmark doc should not be published: dist/${rel}`);
  }

  // 2. Validate Atom & JSON feeds
  const atomXml = fs.readFileSync(path.join(DIST, 'atom.xml'), 'utf8');
  assert(atomXml.includes('<feed xmlns="http://www.w3.org/2005/Atom">'), 'atom.xml is missing Atom root element');
  assert(
    atomXml.includes('<id>https://devicefarmer.github.io/2020/07/10/rebranding</id>'),
    'atom.xml is missing legacy rebranding post ID',
  );
  assert(atomXml.includes('STF v'), 'atom.xml is missing STF release entries');

  const feedJson = JSON.parse(fs.readFileSync(path.join(DIST, 'feed.json'), 'utf8'));
  assert(Array.isArray(feedJson.items) && feedJson.items.length >= 2, 'feed.json has fewer than 2 items');
  assert(
    feedJson.items.some((i) => i.id === 'https://devicefarmer.github.io/2020/07/10/rebranding'),
    'feed.json is missing legacy rebranding post item',
  );

  // 3. Validate all internal links, images, videos, posters across all HTML files
  const htmlFiles = walkFiles(DIST, (f) => f.endsWith('.html'));
  const attrRe = /\b(?:href|src|poster)=["']([^"']+)["']/g;

  for (const htmlFile of htmlFiles) {
    const relHtml = path.relative(DIST, htmlFile);
    const html = fs.readFileSync(htmlFile, 'utf8');
    const pageDirUrl =
      `${BASE_PREFIX}/` + path.posix.dirname(relHtml.split(path.sep).join('/')) + '/';

    for (const m of html.matchAll(attrRe)) {
      const raw = m[1].trim();
      if (
        !raw ||
        raw.startsWith('#') ||
        raw.startsWith('http://') ||
        raw.startsWith('https://') ||
        raw.startsWith('mailto:') ||
        raw.startsWith('tel:') ||
        raw.startsWith('data:') ||
        raw.startsWith('javascript:')
      ) {
        continue;
      }

      const withoutHash = raw.split('#')[0].split('?')[0];
      if (!withoutHash) continue;

      const normalizedUrl = withoutHash.startsWith('/')
        ? withoutHash
        : path.posix.normalize(path.posix.join(pageDirUrl, withoutHash));

      const target = resolveDistTarget(normalizedUrl);
      assert(Boolean(target), `Broken internal reference "${raw}" in dist/${relHtml}`);
    }

    // Ensure footer links stf repo and Apache-2.0 license on main pages
    if (relHtml === 'index.html' || relHtml === 'docs/why/index.html') {
      assert(
        html.includes('https://github.com/DeviceFarmer/stf'),
        `dist/${relHtml} missing link to DeviceFarmer/stf repo`,
      );
      assert(
        html.includes('https://github.com/DeviceFarmer/stf/blob/master/LICENSE'),
        `dist/${relHtml} missing link to STF license`,
      );
    }
  }

  // 4. Secret & privacy hygiene scan
  const textFiles = walkFiles(DIST, (f) => /\.(html|xml|json|svg|txt|css|js)$/.test(f));
  const tokenPatterns = [
    /\bghp_[A-Za-z0-9]{30,}\b/,
    /\bgithub_pat_[A-Za-z0-9_]{30,}\b/,
    /\bglpat-[A-Za-z0-9_-]{20,}\b/,
    /\bAKIA[0-9A-Z]{16}\b/,
    /\bxox[baprs]-[A-Za-z0-9-]{15,}\b/,
  ];

  for (const tf of textFiles) {
    const content = fs.readFileSync(tf, 'utf8');
    const rel = path.relative(DIST, tf);
    for (const re of tokenPatterns) {
      assert(!re.test(content), `Potential credential token matched ${re} in dist/${rel}`);
    }
  }

  // Check authored pages + demo poster for zero retail device models & zero private LAN IPs/hostnames
  const authoredCheckFiles = [
    'index.html',
    'quick-start/index.html',
    'ecosystem/index.html',
    'demo/stf-browser-control-poster.svg',
  ];
  const disallowedOnAuthored = [
    /\bNexus\s+\d/i,
    /\bPixel\s+\d/i,
    /\bGalaxy\s+[A-Z0-9]/i,
    /\biPhone\s+1[0-9]/i,
    /\bSM-[A-Z0-9]{4,}\b/,
    /\b192\.168\.\d+\.\d+\b/,
    /\b10\.\d+\.\d+\.\d+\b/,
    /\.[a-z0-9-]+\.(internal|corp|lan)\b/i,
  ];

  for (const rel of authoredCheckFiles) {
    const rawContent = fs.readFileSync(path.join(DIST, rel), 'utf8');
    // Allow Docker Desktop's standard magic DNS name `host.docker.internal`
    const content = rawContent.replace(/host\.docker\.internal/g, 'localhost');
    for (const re of disallowedOnAuthored) {
      assert(!re.test(content), `Disallowed device model or private hostname (${re}) in dist/${rel}`);
    }
  }

  if (errors.length > 0) {
    console.error(`\n[verify] FAILED with ${errors.length} error(s):`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }

  console.log(
    `[verify] OK — Verified ${htmlFiles.length} HTML pages, internal links/assets, Atom & JSON feeds, legacy permalinks, and privacy hygiene.`,
  );
}

main();
