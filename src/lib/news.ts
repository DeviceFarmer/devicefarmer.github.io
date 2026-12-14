import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';

export interface FeedEntry {
  id: string;
  title: string;
  url: string;
  externalUrl?: string;
  publishedAt: string;
  kind: 'release' | 'post';
  contentHtml: string;
  contentText: string;
}

interface RawRelease {
  tag: string;
  name: string;
  url: string;
  publishedAt: string;
  prerelease: boolean;
  body: string;
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function linkifyStfRefs(markdown: string): string {
  // Shorten standalone GitHub PR/compare URLs (not inside existing [text](url) links) and linkify #1234
  return markdown
    .replace(
      /(^|\s)https:\/\/github\.com\/DeviceFarmer\/stf\/pull\/(\d+)\b/g,
      '$1[#$2](https://github.com/DeviceFarmer/stf/pull/$2)',
    )
    .replace(
      /(^|\s)https:\/\/github\.com\/DeviceFarmer\/stf\/compare\/([^\s)]+)/g,
      '$1[`$2`](https://github.com/DeviceFarmer/stf/compare/$2)',
    )
    .replace(
      /(^|[\s(])#(\d+)\b/g,
      '$1[#$2](https://github.com/DeviceFarmer/stf/pull/$2)',
    );
}

export const LEGACY_POSTS: FeedEntry[] = [
  {
    id: 'https://devicefarmer.github.io/2020/07/10/rebranding',
    title: 'Open STF superseded by Device Farmer',
    url: 'https://devicefarmer.github.io/2020/07/10/rebranding/',
    publishedAt: '2020-07-10T23:36:24Z',
    kind: 'post',
    contentHtml:
      '<p>Active development of Open STF project has been moved to Device Farmer.</p>' +
      '<p>Check out the <a href="https://github.com/DeviceFarmer/stf#devicefarmer-vs-openstf-faq">readme</a> for more info.</p>',
    contentText:
      'Active development of Open STF project has been moved to Device Farmer. Check out the readme for more info.',
  },
];

export function getReleases(): (RawRelease & { html: string })[] {
  const genPath = path.join(process.cwd(), 'src', 'data', 'releases.generated.json');
  const fallbackPath = path.join(process.cwd(), 'src', 'data', 'releases.fallback.json');
  const raw: RawRelease[] = JSON.parse(
    fs.readFileSync(fs.existsSync(genPath) ? genPath : fallbackPath, 'utf8'),
  );

  return raw.map((rel) => {
    const md = rel.body
      ? linkifyStfRefs(rel.body)
      : `See release [${rel.tag}](${rel.url}) on GitHub.`;
    const html = marked.parse(md, { async: false }) as string;
    return { ...rel, html };
  });
}

export function getAllFeedEntries(): FeedEntry[] {
  const releaseEntries: FeedEntry[] = getReleases().map((rel) => ({
    id: `https://github.com/DeviceFarmer/stf/releases/tag/${rel.tag}`,
    title: `STF ${rel.name}`,
    url: `https://devicefarmer.github.io/news/#${rel.tag.replace(/[^a-zA-Z0-9._-]/g, '-')}`,
    externalUrl: rel.url,
    publishedAt: rel.publishedAt,
    kind: 'release',
    contentHtml: rel.html,
    contentText: stripHtml(rel.html),
  }));

  return [...releaseEntries, ...LEGACY_POSTS].sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
  );
}

export interface Unreleased {
  branch: string;
  releaseTag: string | null;
  releaseUrl: string | null;
  compareUrl: string | null;
  pulls: { number: number; title: string; url: string; author: string | null; mergedAt: string }[] | null;
  docs: { title: string; route: string }[];
}

/** What is on stf master but not released yet, written by scripts/sync-metadata.mjs. */
export function getUnreleased(): Unreleased | null {
  const genPath = path.join(process.cwd(), 'src', 'data', 'unreleased.generated.json');
  return fs.existsSync(genPath) ? (JSON.parse(fs.readFileSync(genPath, 'utf8')) as Unreleased) : null;
}
