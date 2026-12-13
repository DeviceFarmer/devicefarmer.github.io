#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'src', 'data');

const RELEASES_OUT = path.join(DATA_DIR, 'releases.generated.json');
const RELEASES_FALLBACK = path.join(DATA_DIR, 'releases.fallback.json');
const ECOSYSTEM_OUT = path.join(DATA_DIR, 'ecosystem.generated.json');
const ECOSYSTEM_FALLBACK = path.join(DATA_DIR, 'ecosystem.fallback.json');

/**
 * Curated category ordering and crisp one-line summaries for known DeviceFarmer repos.
 * Any newly created non-archived repo in the DeviceFarmer org is automatically included
 * using its GitHub description.
 */
const REPO_CURATION = {
  stf: {
    category: 'Core platform & CLI',
    order: 1,
    summary: 'Self-hosted web platform for controlling, debugging, and automating real Android and iOS devices.',
  },
  stc: {
    category: 'Core platform & CLI',
    order: 2,
    summary: 'Command-line client for STF: token sign-in and remote ADB sessions through the STF ADB gateway.',
  },
  'homebrew-tap': {
    category: 'Core platform & CLI',
    order: 3,
    summary: 'Official Homebrew tap (brew install devicefarmer/tap/stc) for DeviceFarmer command-line tools.',
  },
  'STFService.apk': {
    category: 'Device agents & native bridges',
    order: 10,
    summary: 'Companion Android agent APK that reports telemetry and executes device management actions for STF.',
  },
  minicap: {
    category: 'Device agents & native bridges',
    order: 11,
    summary: 'Real-time native Android screen capture service over a local socket (JPEG stream fallback).',
  },
  minitouch: {
    category: 'Device agents & native bridges',
    order: 12,
    summary: 'Minimal native multitouch input producer for Android devices.',
  },
  minirev: {
    category: 'Device agents & native bridges',
    order: 13,
    summary: 'Minimal reverse port-forwarding daemon for Android versions and devices where adb reverse fails.',
  },
  'stf-device-db': {
    category: 'Device agents & native bridges',
    order: 14,
    summary: 'JSON database of smartphone, tablet, and wearable hardware metadata.',
  },
  adbkit: {
    category: 'Node.js ADB & container tooling',
    order: 20,
    summary: 'Pure Node.js client implementation of the Android Debug Bridge (ADB) protocol.',
  },
  'adbkit-apkreader': {
    category: 'Node.js ADB & container tooling',
    order: 21,
    summary: 'Node.js library for extracting manifest metadata, permissions, and resources from APK files.',
  },
  'adbkit-logcat': {
    category: 'Node.js ADB & container tooling',
    order: 22,
    summary: 'Streaming Node.js parser for Android binary and text logcat output.',
  },
  'adbkit-monkey': {
    category: 'Node.js ADB & container tooling',
    order: 23,
    summary: 'Node.js interface to the Android monkey input event tool.',
  },
  'docker-adb': {
    category: 'Node.js ADB & container tooling',
    order: 24,
    summary: 'Containerized ADB server image (`devicefarmer/adb`) for Linux USB host providers.',
  },
  'docker-ambassador': {
    category: 'Node.js ADB & container tooling',
    order: 25,
    summary: 'TCP proxy container (`devicefarmer/ambassador`) retained for legacy systemd STF deployments.',
  },
  'stf-syrup': {
    category: 'Node.js ADB & container tooling',
    order: 26,
    summary: 'Minimal Promise-based dependency injection micro-framework used across STF units.',
  },
};

async function fetchGithubJson(endpoint) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'devicefarmer-site-builder',
  };
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const res = await fetch(`https://api.github.com/${endpoint}`, { headers });
    if (res.ok) {
      return await res.json();
    }
    console.warn(`[sync:meta] GitHub HTTP ${res.status} for ${endpoint}; trying gh CLI fallback...`);
  } catch (err) {
    console.warn(`[sync:meta] Network error fetching ${endpoint}: ${err.message}; trying gh CLI fallback...`);
  }

  try {
    const out = execFileSync('gh', ['api', endpoint], {
      stdio: ['ignore', 'pipe', 'pipe'],
      encoding: 'utf8',
    });
    return JSON.parse(out);
  } catch {
    return null;
  }
}

async function syncReleases() {
  const raw = await fetchGithubJson('repos/DeviceFarmer/stf/releases?per_page=25');
  if (!Array.isArray(raw)) {
    if (fs.existsSync(RELEASES_FALLBACK)) {
      console.warn('[sync:meta] Using committed releases.fallback.json');
      fs.copyFileSync(RELEASES_FALLBACK, RELEASES_OUT);
      return;
    }
    throw new Error('[sync:meta] Unable to fetch STF releases and no fallback file present.');
  }

  const releases = raw
    .filter((r) => !r.draft)
    .map((r) => ({
      tag: r.tag_name,
      name: r.name || r.tag_name,
      url: r.html_url,
      publishedAt: r.published_at,
      prerelease: Boolean(r.prerelease),
      body: (r.body || '').trim(),
    }));

  fs.writeFileSync(RELEASES_OUT, JSON.stringify(releases, null, 2) + '\n');
  if (!fs.existsSync(RELEASES_FALLBACK) || process.env.UPDATE_FALLBACK === '1') {
    fs.writeFileSync(RELEASES_FALLBACK, JSON.stringify(releases, null, 2) + '\n');
  }
  console.log(`[sync:meta] Synced ${releases.length} STF releases.`);
}

async function syncEcosystem() {
  const raw = await fetchGithubJson('orgs/DeviceFarmer/repos?per_page=100&type=public');
  if (!Array.isArray(raw)) {
    if (fs.existsSync(ECOSYSTEM_FALLBACK)) {
      console.warn('[sync:meta] Using committed ecosystem.fallback.json');
      fs.copyFileSync(ECOSYSTEM_FALLBACK, ECOSYSTEM_OUT);
      return;
    }
    throw new Error('[sync:meta] Unable to fetch DeviceFarmer repos and no fallback file present.');
  }

  const repos = raw
    .filter((r) => !r.archived && !r.disabled && r.name !== 'devicefarmer.github.io')
    .map((r) => {
      const curated = REPO_CURATION[r.name];
      return {
        name: r.name,
        url: r.html_url,
        category: curated?.category || 'Ecosystem tools',
        order: curated?.order ?? 50,
        summary: curated?.summary || r.description || 'DeviceFarmer open-source component.',
        stars: r.stargazers_count || 0,
        pushedAt: r.pushed_at,
        language: r.language || null,
      };
    })
    .sort((a, b) => a.order - b.order || b.stars - a.stars || a.name.localeCompare(b.name));

  fs.writeFileSync(ECOSYSTEM_OUT, JSON.stringify(repos, null, 2) + '\n');
  if (!fs.existsSync(ECOSYSTEM_FALLBACK) || process.env.UPDATE_FALLBACK === '1') {
    fs.writeFileSync(ECOSYSTEM_FALLBACK, JSON.stringify(repos, null, 2) + '\n');
  }
  console.log(`[sync:meta] Synced ${repos.length} active DeviceFarmer repositories.`);
}

async function main() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  await syncReleases();
  await syncEcosystem();
}

main();
