#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CACHE_DIR = path.join(ROOT, '.cache', 'stf');
const OUT_DOCS_DIR = path.join(ROOT, 'src', 'content', 'docs', 'docs');
const OUT_PUBLIC_DOCS_DIR = path.join(ROOT, 'public', 'docs');
const OUT_PUBLIC_SPONSORS_DIR = path.join(ROOT, 'public', 'sponsors');
const OUT_DATA_DIR = path.join(ROOT, 'src', 'data');

const STF_REPO_URL = process.env.STF_REPO_URL || 'https://github.com/DeviceFarmer/stf.git';
const STF_DOCS_REF = process.env.STF_DOCS_REF || 'master';

/**
 * Explicit allowlist of upstream DeviceFarmer/stf markdown documents
 * mapped to site slugs under /docs/<slug>/.
 * Benchmark docs (android-screen-benchmark.md, ios-screen-benchmark.md) are intentionally excluded.
 */
export const DOC_ENTRIES = [
  // Get started
  { sourcePath: 'doc/WHY.md', slug: 'why', group: 'Get started' },
  { sourcePath: 'docker/compose/README.md', slug: 'docker-compose', group: 'Get started', titleOverride: 'Docker Compose deployment' },
  { sourcePath: 'doc/DEPLOYMENT.md', slug: 'deployment', group: 'Get started', titleOverride: 'Systemd deployment' },
  // Use
  { sourcePath: 'doc/device-states.md', slug: 'device-states', group: 'Use' },
  { sourcePath: 'doc/adb-gateway.md', slug: 'adb-gateway', group: 'Use' },
  { sourcePath: 'doc/VNC.md', slug: 'vnc', group: 'Use' },
  // Automate
  { sourcePath: 'doc/API.md', slug: 'api', group: 'Automate' },
  { sourcePath: 'doc/coordinator.md', slug: 'coordinator', group: 'Automate' },
  { sourcePath: 'doc/automation-viewer.md', slug: 'automation-viewer', group: 'Automate' },
  { sourcePath: 'doc/ai-agents.md', slug: 'ai-agents', group: 'Automate', optional: true },
  // Platforms
  { sourcePath: 'doc/android-h264-screen.md', slug: 'android-h264-screen', group: 'Platforms' },
  { sourcePath: 'doc/ios-provider.md', slug: 'ios-provider', group: 'Platforms' },
  // Operate
  { sourcePath: 'doc/METRICS.md', slug: 'metrics', group: 'Operate' },
  { sourcePath: 'doc/ci.md', slug: 'ci', group: 'Operate' },
  // Contribute
  { sourcePath: 'doc/TRANSLATING.md', slug: 'translating', group: 'Contribute' },
  { sourcePath: 'doc/CREDITS.md', slug: 'credits', group: 'Contribute' },
  // Linked media subpages (reachable from automation-viewer.md and ios-provider.md)
  { sourcePath: 'doc/automation-media/README.md', slug: 'automation-media', group: null, optional: true },
  { sourcePath: 'doc/ios-media/README.md', slug: 'ios-media', group: null, optional: true },
];

const ALWAYS_COPY_DOC_ASSETS = [
  'GroupFeature.pdf',
  'topo-v1.png',
];

const ASSET_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.mp4', '.webm', '.pdf',
]);

function runGit(args, cwd = ROOT) {
  return execFileSync('git', args, {
    cwd,
    stdio: ['ignore', 'pipe', 'pipe'],
    encoding: 'utf8',
  }).trim();
}

function ensureSparseCheckout() {
  fs.mkdirSync(path.dirname(CACHE_DIR), { recursive: true });

  if (!fs.existsSync(path.join(CACHE_DIR, '.git'))) {
    console.log(`[sync:docs] Cloning ${STF_REPO_URL} (${STF_DOCS_REF}) with sparse-checkout...`);
    runGit([
      'clone',
      '--depth', '1',
      '--filter=blob:none',
      '--no-checkout',
      '--branch', STF_DOCS_REF,
      STF_REPO_URL,
      CACHE_DIR,
    ]);
    runGit(['sparse-checkout', 'init', '--cone'], CACHE_DIR);
    runGit(['sparse-checkout', 'set', 'doc', 'docker/compose'], CACHE_DIR);
    runGit(['checkout'], CACHE_DIR);
  } else {
    console.log(`[sync:docs] Updating cached sparse checkout for ref ${STF_DOCS_REF}...`);
    runGit(['sparse-checkout', 'set', 'doc', 'docker/compose'], CACHE_DIR);
    runGit(['fetch', '--depth', '1', 'origin', STF_DOCS_REF], CACHE_DIR);
    runGit(['checkout', '--force', 'FETCH_HEAD'], CACHE_DIR);
  }

  const commitSha = runGit(['rev-parse', '--short', 'HEAD'], CACHE_DIR);
  console.log(`[sync:docs] Checked out DeviceFarmer/stf @ ${STF_DOCS_REF} (${commitSha})`);
  return commitSha;
}

/**
 * Convert GitHub-flavored alert blockquotes (> [!NOTE], > [!WARNING], etc.)
 * into Starlight aside blocks (:::note, :::caution, etc.), skipping fenced code blocks.
 */
function convertGithubAlerts(markdown) {
  const lines = markdown.split(/\r?\n/);
  const out = [];
  let inFence = false;
  let fenceMarker = '';

  const alertTypeMap = {
    NOTE: { type: 'note', title: '' },
    TIP: { type: 'tip', title: '' },
    IMPORTANT: { type: 'note', title: 'Important' },
    WARNING: { type: 'caution', title: '' },
    CAUTION: { type: 'danger', title: '' },
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = line.match(/^(\s*)(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[2][0];
      if (!inFence) {
        inFence = true;
        fenceMarker = marker;
      } else if (marker === fenceMarker) {
        inFence = false;
        fenceMarker = '';
      }
      out.push(line);
      continue;
    }

    if (!inFence) {
      const alertMatch = line.match(/^>\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/i);
      if (alertMatch) {
        const key = alertMatch[1].toUpperCase();
        const mapped = alertTypeMap[key] || { type: 'note', title: '' };
        const body = [];
        i++;
        while (i < lines.length && /^>\s?/.test(lines[i])) {
          body.push(lines[i].replace(/^>\s?/, ''));
          i++;
        }
        i--; // step back so outer loop increments cleanly
        const header = mapped.title ? `:::${mapped.type}[${mapped.title}]` : `:::${mapped.type}`;
        out.push(header, ...body, ':::');
        continue;
      }
    }

    out.push(line);
  }

  return out.join('\n');
}

/**
 * Extract the first top-level H1 (`# ...`) and strip it from the body so Starlight
 * doesn't render duplicate H1 headings.
 */
function extractTitleAndBody(rawMarkdown, fallbackTitle) {
  const lines = rawMarkdown.split(/\r?\n/);
  let title = fallbackTitle;
  const bodyLines = [];
  let strippedFirstH1 = false;
  let inFence = false;

  for (const line of lines) {
    if (/^(`{3,}|~{3,})/.test(line.trim())) {
      inFence = !inFence;
    }
    if (!inFence && !strippedFirstH1) {
      const h1Match = line.match(/^#\s+(.+?)\s*$/);
      if (h1Match) {
        title = h1Match[1].replace(/`/g, '').trim();
        strippedFirstH1 = true;
        continue;
      }
    }
    bodyLines.push(line);
  }

  const body = convertGithubAlerts(bodyLines.join('\n')).replace(/^\s+/, '');
  return { title, body };
}

/**
 * Collect relative asset paths referenced by a synced markdown file under doc/
 * so we copy only actually-used static assets (avoiding unused legacy files).
 */
function collectReferencedDocAssets(markdown, sourcePath, assetSet) {
  const sourceDir = path.posix.dirname(sourcePath);
  const mdLinkRe = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  const htmlAttrRe = /\b(?:src|href)=["']([^"']+)["']/g;

  const inspectUrl = (rawUrl) => {
    if (!rawUrl || /^(https?:|mailto:|tel:|#|\/)/.test(rawUrl)) return;
    const cleanPath = rawUrl.split('#')[0].split('?')[0];
    if (!cleanPath) return;
    const resolved = path.posix.normalize(path.posix.join(sourceDir, cleanPath));
    if (!resolved.startsWith('doc/')) return;
    const ext = path.posix.extname(resolved).toLowerCase();
    if (ASSET_EXTENSIONS.has(ext)) {
      assetSet.add(resolved.slice('doc/'.length));
    }
  };

  for (const match of markdown.matchAll(mdLinkRe)) inspectUrl(match[1]);
  for (const match of markdown.matchAll(htmlAttrRe)) inspectUrl(match[1]);
}

function main() {
  const commitSha = ensureSparseCheckout();

  fs.rmSync(OUT_DOCS_DIR, { recursive: true, force: true });
  fs.rmSync(OUT_PUBLIC_DOCS_DIR, { recursive: true, force: true });
  fs.rmSync(OUT_PUBLIC_SPONSORS_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DOCS_DIR, { recursive: true });
  fs.mkdirSync(OUT_PUBLIC_DOCS_DIR, { recursive: true });
  fs.mkdirSync(OUT_PUBLIC_SPONSORS_DIR, { recursive: true });
  fs.mkdirSync(OUT_DATA_DIR, { recursive: true });

  const referencedAssets = new Set(ALWAYS_COPY_DOC_ASSETS);
  const syncedDocs = [];

  for (const entry of DOC_ENTRIES) {
    const absInPath = path.join(CACHE_DIR, entry.sourcePath);
    if (!fs.existsSync(absInPath)) {
      if (entry.optional) {
        console.log(`[sync:docs] Optional doc ${entry.sourcePath} not present yet; skipping.`);
        continue;
      }
      throw new Error(`[sync:docs] Expected upstream doc missing: ${entry.sourcePath}`);
    }

    const raw = fs.readFileSync(absInPath, 'utf8');
    collectReferencedDocAssets(raw, entry.sourcePath, referencedAssets);

    const { title: extractedTitle, body } = extractTitleAndBody(raw, entry.slug);
    const finalTitle = entry.titleOverride || extractedTitle;
    const editUrl = `https://github.com/DeviceFarmer/stf/edit/${STF_DOCS_REF}/${entry.sourcePath}`;

    const frontmatter = [
      '---',
      `title: ${JSON.stringify(finalTitle)}`,
      `editUrl: ${JSON.stringify(editUrl)}`,
      `stfSourcePath: ${JSON.stringify(entry.sourcePath)}`,
      `stfRef: ${JSON.stringify(STF_DOCS_REF)}`,
      '---',
      '',
    ].join('\n');

    const outPath = path.join(OUT_DOCS_DIR, `${entry.slug}.md`);
    fs.writeFileSync(outPath, frontmatter + body);

    syncedDocs.push({
      slug: entry.slug,
      route: `/docs/${entry.slug}/`,
      sourcePath: entry.sourcePath,
      title: finalTitle,
      group: entry.group,
    });
  }

  // Copy referenced static assets under doc/ -> public/docs/
  for (const relAsset of referencedAssets) {
    const srcAsset = path.join(CACHE_DIR, 'doc', relAsset);
    if (fs.existsSync(srcAsset) && fs.statSync(srcAsset).isFile()) {
      const destAsset = path.join(OUT_PUBLIC_DOCS_DIR, relAsset);
      fs.mkdirSync(path.dirname(destAsset), { recursive: true });
      fs.copyFileSync(srcAsset, destAsset);
    }
  }

  // Copy sponsor logos under doc/sponsors/ -> public/sponsors/
  const sponsorsSrcDir = path.join(CACHE_DIR, 'doc', 'sponsors');
  const sponsors = [];
  if (fs.existsSync(sponsorsSrcDir)) {
    for (const file of fs.readdirSync(sponsorsSrcDir)) {
      const full = path.join(sponsorsSrcDir, file);
      if (fs.statSync(full).isFile() && ASSET_EXTENSIONS.has(path.extname(file).toLowerCase())) {
        fs.copyFileSync(full, path.join(OUT_PUBLIC_SPONSORS_DIR, file));
        sponsors.push(`/sponsors/${file}`);
      }
    }
  }

  // Export DONATION-TRANSPARENCY.md for the Community & Support page
  const donationPath = path.join(CACHE_DIR, 'doc', 'DONATION-TRANSPARENCY.md');
  let donationMarkdown = '';
  if (fs.existsSync(donationPath)) {
    const rawDonation = fs.readFileSync(donationPath, 'utf8');
    donationMarkdown = extractTitleAndBody(rawDonation, 'Donation transparency report').body;
  }

  const manifest = {
    ref: STF_DOCS_REF,
    commitSha,
    syncedAt: new Date().toISOString(),
    hasAiAgentsDoc: syncedDocs.some((d) => d.slug === 'ai-agents'),
    sponsors,
    donationMarkdown,
    docs: syncedDocs,
    copiedAssets: [...referencedAssets].sort(),
  };

  fs.writeFileSync(
    path.join(OUT_DATA_DIR, 'stf-docs-manifest.generated.json'),
    JSON.stringify(manifest, null, 2) + '\n',
  );

  console.log(
    `[sync:docs] Synced ${syncedDocs.length} docs and ${referencedAssets.size} static assets from DeviceFarmer/stf.`,
  );
}

main();
