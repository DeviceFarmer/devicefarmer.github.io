import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { visit } from 'unist-util-visit';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const MANIFEST_PATH = path.join(ROOT, 'src', 'data', 'stf-docs-manifest.generated.json');
const CACHE_DIR = path.join(ROOT, '.cache', 'stf');

const ASSET_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.mp4', '.webm', '.pdf',
]);

function getBasePrefix() {
  const raw = process.env.BASE_PATH;
  if (!raw || raw === '/') return '';
  const trimmed = raw.replace(/^\/+|\/+$/g, '');
  return trimmed ? `/${trimmed}` : '';
}

function applyBase(urlPath, basePrefix) {
  if (!basePrefix || !urlPath.startsWith('/') || urlPath.startsWith('//')) {
    return urlPath;
  }
  if (urlPath === `${basePrefix}/` || urlPath.startsWith(`${basePrefix}/`)) {
    return urlPath;
  }
  return `${basePrefix}${urlPath}`;
}

function loadManifest() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    return { ref: 'master', docs: [] };
  }
  return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
}

function rewriteSyncedDocUrl(rawUrl, sourcePath, manifest, docsByRepoPath, basePrefix) {
  if (!rawUrl || /^(https?:|mailto:|tel:|#)/.test(rawUrl)) {
    return rawUrl;
  }
  if (rawUrl.startsWith('/')) {
    return applyBase(rawUrl, basePrefix);
  }

  const hashIdx = rawUrl.indexOf('#');
  const hash = hashIdx >= 0 ? rawUrl.slice(hashIdx) : '';
  const withoutHash = hashIdx >= 0 ? rawUrl.slice(0, hashIdx) : rawUrl;

  const queryIdx = withoutHash.indexOf('?');
  const cleanRel = queryIdx >= 0 ? withoutHash.slice(0, queryIdx) : withoutHash;
  if (!cleanRel) return rawUrl;

  const sourceDir = path.posix.dirname(sourcePath);
  const resolvedRepoPath = path.posix.normalize(path.posix.join(sourceDir, cleanRel));

  if (resolvedRepoPath.startsWith('..')) {
    return rawUrl;
  }

  // 1. Cross-link to another synced STF doc page
  if (docsByRepoPath.has(resolvedRepoPath)) {
    return applyBase(`${docsByRepoPath.get(resolvedRepoPath)}${hash}`, basePrefix);
  }

  // 2. Static asset under doc/ copied to public/docs/
  if (resolvedRepoPath.startsWith('doc/')) {
    const ext = path.posix.extname(resolvedRepoPath).toLowerCase();
    if (ASSET_EXTENSIONS.has(ext)) {
      const relAsset = resolvedRepoPath.slice('doc/'.length);
      return applyBase(`/docs/${relAsset}${hash}`, basePrefix);
    }
  }

  // 3. Directory vs file inside DeviceFarmer/stf repository
  const ref = manifest.ref || 'master';
  const cachedTarget = path.join(CACHE_DIR, resolvedRepoPath);
  if (fs.existsSync(cachedTarget) && fs.statSync(cachedTarget).isDirectory()) {
    return `https://github.com/DeviceFarmer/stf/tree/${ref}/${resolvedRepoPath}${hash}`;
  }

  return `https://github.com/DeviceFarmer/stf/blob/${ref}/${resolvedRepoPath}${hash}`;
}

export function remarkRewriteStfLinks() {
  return (tree, file) => {
    const basePrefix = getBasePrefix();
    const filePath = file.path ? path.normalize(file.path) : '';
    const contentDocsRoot = path.join(ROOT, 'src', 'content', 'docs') + path.sep;
    const syncedDocsDir = path.join(ROOT, 'src', 'content', 'docs', 'docs') + path.sep;

    // For authored Markdown/MDX pages under src/content/docs/, apply BASE_PATH to root-relative links
    if (!filePath.startsWith(syncedDocsDir)) {
      if (basePrefix && filePath.startsWith(contentDocsRoot)) {
        visit(tree, ['link', 'image', 'definition'], (node) => {
          if (typeof node.url === 'string' && node.url.startsWith('/')) {
            node.url = applyBase(node.url, basePrefix);
          }
        });
      }
      return;
    }

    const manifest = loadManifest();
    const docsByRepoPath = new Map(manifest.docs.map((d) => [d.sourcePath, d.route]));
    docsByRepoPath.set('doc/DONATION-TRANSPARENCY.md', '/community/#donation-transparency-report');
    const slug = path.basename(filePath, path.extname(filePath));
    const docEntry = manifest.docs.find((d) => d.slug === slug);
    if (!docEntry) return;

    const sourcePath = docEntry.sourcePath;

    visit(tree, ['link', 'image', 'definition'], (node) => {
      if (typeof node.url === 'string') {
        node.url = rewriteSyncedDocUrl(node.url, sourcePath, manifest, docsByRepoPath, basePrefix);
      }
    });

    visit(tree, 'html', (node) => {
      if (typeof node.value === 'string') {
        node.value = node.value.replace(
          /\b(src|href)=(["'])([^"']+)\2/g,
          (_full, attr, quote, url) => {
            const next = rewriteSyncedDocUrl(url, sourcePath, manifest, docsByRepoPath, basePrefix);
            return `${attr}=${quote}${next}${quote}`;
          },
        );
      }
    });
  };
}
