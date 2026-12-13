import type { APIRoute } from 'astro';
import { getAllFeedEntries } from '../lib/news';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export const GET: APIRoute = () => {
  const entries = getAllFeedEntries();
  const updated = entries[0]?.publishedAt || new Date().toISOString();

  const entriesXml = entries
    .map(
      (entry) => `  <entry>
    <title>${escapeXml(entry.title)}</title>
    <link href="${escapeXml(entry.url)}"/>${
      entry.externalUrl
        ? `\n    <link rel="related" href="${escapeXml(entry.externalUrl)}"/>`
        : ''
    }
    <updated>${escapeXml(new Date(entry.publishedAt).toISOString())}</updated>
    <id>${escapeXml(entry.id)}</id>
    <content type="html">${escapeXml(entry.contentHtml)}</content>
  </entry>`,
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>DeviceFarmer STF</title>
  <subtitle>Self-hosted, open-source Android and iOS device farm releases and announcements.</subtitle>
  <link href="https://devicefarmer.github.io/atom.xml" rel="self" type="application/atom+xml"/>
  <link href="https://devicefarmer.github.io/"/>
  <updated>${escapeXml(new Date(updated).toISOString())}</updated>
  <id>https://devicefarmer.github.io</id>
  <author>
    <name>DeviceFarmer Maintainers</name>
    <uri>https://github.com/DeviceFarmer</uri>
  </author>
${entriesXml}
</feed>
`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/atom+xml; charset=utf-8',
    },
  });
};
