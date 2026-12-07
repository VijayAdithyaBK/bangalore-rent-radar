import { fetchWithRetry } from '../core/http.js';
import { normalizeListing } from '../core/schema.js';
import { createCollectorResult } from './base.js';

/**
 * Collects Bengaluru rental listings from any configured RSS 2.0 / Atom / JSON feeds
 * (e.g., Telegram channel RSS bridges, Craigslist Bengaluru, local housing feeds).
 */
export async function collectRssFeeds(config = {}, deps = {}) {
  const fetchImpl = deps.fetchImpl || globalThis.fetch;
  const result = createCollectorResult('rss', 'RSS & Community Feeds');

  if (config.enabled === false) {
    result.status = 'skipped';
    result.message = 'Disabled in config/sources.json';
    return result;
  }

  const feeds = Array.isArray(config.feeds) ? config.feeds : [];
  if (feeds.length === 0) {
    result.status = 'skipped';
    result.message = 'No custom RSS/JSON feeds configured in config/sources.json';
    return result;
  }

  return collectFeedList(feeds, {
    source: 'rss',
    defaultLabel: 'Community Feed',
    fetchImpl,
    result,
  });
}

/**
 * Shared free RSS/Atom/JSON feed fetcher used by RSS and social bridge collectors.
 */
export async function collectFeedList(feeds, { source, defaultLabel, fetchImpl, result }) {
  const errors = [];
  for (const feed of feeds) {
    const feedUrl = typeof feed === 'string' ? feed : feed.url;
    const feedLabel = typeof feed === 'string' ? defaultLabel : feed.label || defaultLabel;
    const feedSource = typeof feed === 'object' && feed.source ? feed.source : source;
    if (!feedUrl) continue;

    try {
      const { data: rawBody } = await fetchWithRetry(feedUrl, {
        expectJson: false,
        fetchImpl,
      });

      const entries = parseFeedEntries(rawBody);
      for (const entry of entries) {
        result.fetchedRaw += 1;
        const normalized = normalizeListing({
          source: feedSource,
          sourceLabel: feedLabel,
          externalId: entry.guid || entry.link || entry.title,
          title: entry.title,
          description: entry.description,
          url: entry.link,
          postedAt: entry.pubDate,
        });

        if (normalized.accepted) {
          result.accepted += 1;
          result.items.push(normalized.listing);
        } else {
          result.rejectedNonBangalore += 1;
        }
      }
    } catch (err) {
      errors.push(`${feedLabel}: ${err.message}`);
    }
  }

  if (result.fetchedRaw === 0 && errors.length > 0) {
    result.status = 'error';
    result.message = errors.join('; ');
  } else if (errors.length > 0) {
    result.status = 'partial';
    result.message = errors.join('; ');
  } else {
    result.message = `Processed ${feeds.length} feed(s) (${result.accepted} Bengaluru listings)`;
  }

  return result;
}

export function parseFeedEntries(xmlOrJson) {
  const trimmed = String(xmlOrJson || '').trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      const items = Array.isArray(parsed) ? parsed : parsed.items || [];
      return items.map((it) => ({
        guid: it.id || it.guid || it.url,
        title: it.title || '',
        description: it.content_text || it.content_html || it.summary || it.description || '',
        link: it.url || it.link || '',
        pubDate: it.date_published || it.pubDate || it.updated,
      }));
    } catch {
      return [];
    }
  }

  const entries = [];
  const itemRe = /<(?:item|entry)\b[^>]*>([\s\S]*?)<\/(?:item|entry)>/gi;
  let m;
  while ((m = itemRe.exec(trimmed)) !== null) {
    const block = m[1];
    const title = extractTag(block, 'title');
    const description = extractTag(block, 'description') || extractTag(block, 'summary') || extractTag(block, 'content');
    const guid = extractTag(block, 'guid') || extractTag(block, 'id');
    const pubDate = extractTag(block, 'pubDate') || extractTag(block, 'published') || extractTag(block, 'updated');
    let link = extractTag(block, 'link');
    if (!link) {
      const linkAttr = block.match(/<link[^>]*href=["']([^"']+)["']/i);
      if (linkAttr) link = linkAttr[1];
    }
    if (title) {
      entries.push({ guid, title, description, link, pubDate });
    }
  }
  return entries;
}

function extractTag(xml, tagName) {
  const re = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = xml.match(re);
  if (!m) return '';
  return m[1]
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .trim();
}
