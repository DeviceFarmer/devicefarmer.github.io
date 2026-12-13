import type { APIRoute } from 'astro';
import { getAllFeedEntries } from '../lib/news';

export const GET: APIRoute = () => {
  const entries = getAllFeedEntries();

  const feed = {
    version: 'https://jsonfeed.org/version/1.1',
    title: 'DeviceFarmer STF',
    home_page_url: 'https://devicefarmer.github.io/',
    feed_url: 'https://devicefarmer.github.io/feed.json',
    description:
      'Self-hosted, open-source device farm: control real Android and iOS devices from a browser.',
    icon: 'https://devicefarmer.github.io/favicon.png',
    favicon: 'https://devicefarmer.github.io/favicon.svg',
    authors: [
      {
        name: 'DeviceFarmer Maintainers',
        url: 'https://github.com/DeviceFarmer',
      },
    ],
    items: entries.slice(0, 36).map((entry) => ({
      id: entry.id,
      url: entry.url,
      ...(entry.externalUrl ? { external_url: entry.externalUrl } : {}),
      title: entry.title,
      content_html: entry.contentHtml,
      content_text: entry.contentText,
      date_published: new Date(entry.publishedAt).toISOString(),
      date_modified: new Date(entry.publishedAt).toISOString(),
    })),
  };

  return new Response(JSON.stringify(feed, null, 2) + '\n', {
    headers: {
      'Content-Type': 'application/feed+json; charset=utf-8',
    },
  });
};
