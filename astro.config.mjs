import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { unified } from '@astrojs/markdown-remark';
import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';
import { remarkRewriteStfLinks } from './src/plugins/remark-rewrite-stf-links.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const manifestPath = path.join(__dirname, 'src', 'data', 'stf-docs-manifest.generated.json');
const hasAiAgentsDoc = fs.existsSync(manifestPath)
  ? Boolean(JSON.parse(fs.readFileSync(manifestPath, 'utf8')).hasAiAgentsDoc)
  : false;

function normalizeBase(raw) {
  if (!raw || raw === '/') return '/';
  const trimmed = raw.replace(/^\/+|\/+$/g, '');
  return trimmed ? `/${trimmed}/` : '/';
}

const base = normalizeBase(process.env.BASE_PATH);
const baseNoTrailing = base === '/' ? '' : base.slice(0, -1);
const isPreview = base !== '/';

const automateItems = [
  { label: 'REST API & Swagger', slug: 'docs/api' },
  { label: 'Coordinator (Appium / Grid)', slug: 'docs/coordinator' },
  { label: 'Automation viewer', slug: 'docs/automation-viewer' },
  ...(hasAiAgentsDoc ? [{ label: 'AI agents (MCP)', slug: 'docs/ai-agents' }] : []),
];

const headTags = [
  {
    tag: 'link',
    attrs: {
      rel: 'alternate',
      type: 'application/atom+xml',
      title: 'DeviceFarmer STF News & Releases (Atom)',
      href: `https://devicefarmer.github.io${base}atom.xml`,
    },
  },
  {
    tag: 'link',
    attrs: {
      rel: 'alternate',
      type: 'application/feed+json',
      title: 'DeviceFarmer STF News & Releases (JSON Feed)',
      href: `https://devicefarmer.github.io${base}feed.json`,
    },
  },
  ...(isPreview
    ? [
        {
          tag: 'meta',
          attrs: {
            name: 'robots',
            content: 'noindex, nofollow',
          },
        },
      ]
    : []),
];

export default defineConfig({
  site: 'https://devicefarmer.github.io',
  base,
  markdown: {
    processor: unified({
      remarkPlugins: [remarkRewriteStfLinks],
    }),
  },
  redirects: {
    '/2020/07/11/rebranding': `${baseNoTrailing}/2020/07/10/rebranding/`,
    '/2020/07/12/rebranding': `${baseNoTrailing}/2020/07/10/rebranding/`,
  },
  integrations: [
    starlight({
      title: 'DeviceFarmer STF',
      description:
        'Self-hosted, open-source device farm: control real Android and iOS devices from a browser.',
      favicon: '/favicon.svg',
      logo: {
        src: './src/assets/logo-devicefarmer.svg',
        alt: 'DeviceFarmer logo',
      },
      defaultLocale: 'root',
      locales: {
        root: {
          label: 'English',
          lang: 'en',
        },
      },
      social: [
        {
          icon: 'github',
          label: 'GitHub',
          href: 'https://github.com/DeviceFarmer/stf',
        },
      ],
      head: headTags,
      customCss: ['./src/styles/custom.css'],
      components: {
        Hero: './src/components/Hero.astro',
        Footer: './src/components/Footer.astro',
      },
      sidebar: [
        { label: 'Quick start', slug: 'quick-start' },
        {
          label: 'Get started',
          items: [
            { label: 'Why STF?', slug: 'docs/why' },
            { label: 'Docker Compose', slug: 'docs/docker-compose' },
            { label: 'Systemd deployment', slug: 'docs/deployment' },
          ],
        },
        {
          label: 'Use',
          items: [
            { label: 'Device states', slug: 'docs/device-states' },
            { label: 'VNC', slug: 'docs/vnc' },
            { label: 'ADB gateway & stc', slug: 'docs/adb-gateway' },
          ],
        },
        {
          label: 'Automate',
          items: automateItems,
        },
        {
          label: 'Platforms',
          items: [
            { label: 'iOS provider (beta)', slug: 'docs/ios-provider' },
            { label: 'Android H.264 screen', slug: 'docs/android-h264-screen' },
          ],
        },
        {
          label: 'Operate',
          items: [
            { label: 'Prometheus metrics', slug: 'docs/metrics' },
            { label: 'CI', slug: 'docs/ci' },
          ],
        },
        {
          label: 'Contribute',
          items: [
            { label: 'Translating', slug: 'docs/translating' },
            { label: 'Credits', slug: 'docs/credits' },
          ],
        },
        { label: 'Ecosystem', slug: 'ecosystem' },
        { label: 'News', link: '/news/' },
        { label: 'Community & support', slug: 'community' },
      ],
    }),
  ],
});
