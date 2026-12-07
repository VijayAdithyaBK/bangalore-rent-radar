import { createCollectorResult } from './base.js';
import { collectFeedList } from './generic-rss.js';

/**
 * Collects Bengaluru rental posts from Instagram using only free methods:
 * optional self-hosted RSS/JSON bridge feeds in `config/sources.json`, or local
 * Playwright extraction (`tools/browser-extract.mjs`) saved to `data/imports/`.
 * Zero paid or freemium APIs required.
 */
export async function collectInstagram(config = {}, deps = {}) {
  const fetchImpl = deps.fetchImpl || globalThis.fetch;
  const result = createCollectorResult('instagram', 'Instagram Groups & Pages');

  if (config.enabled === false) {
    result.status = 'skipped';
    result.message = 'Disabled in config/sources.json';
    return result;
  }

  const feeds = Array.isArray(config.feeds) ? config.feeds : [];
  if (feeds.length === 0) {
    result.status = 'skipped';
    result.message =
      'Instagram requires login; add free self-hosted RSS/JSON feeds in config/sources.json or run `node tools/browser-extract.mjs --source instagram` into data/imports/.';
    return result;
  }

  return collectFeedList(feeds, {
    source: 'instagram',
    defaultLabel: 'Instagram',
    fetchImpl,
    result,
  });
}
