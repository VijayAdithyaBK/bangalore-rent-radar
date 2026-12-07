import { createCollectorResult } from './base.js';
import { collectFeedList } from './generic-rss.js';

/**
 * Collects Facebook Marketplace & Facebook Groups Bengaluru rental listings
 * using only free methods: optional self-hosted RSS/JSON bridge feeds in
 * `config/sources.json`, or local Playwright extraction (`tools/browser-extract.mjs`)
 * saved to `data/imports/`. Zero paid or freemium APIs required.
 */
export async function collectFacebook(config = {}, deps = {}) {
  const fetchImpl = deps.fetchImpl || globalThis.fetch;
  const result = createCollectorResult('facebook', 'Facebook Marketplace & Groups');

  if (config.enabled === false) {
    result.status = 'skipped';
    result.message = 'Disabled in config/sources.json';
    return result;
  }

  const feeds = Array.isArray(config.feeds) ? config.feeds : [];
  if (feeds.length === 0) {
    result.status = 'skipped';
    result.message =
      'Meta requires login; add free self-hosted RSS/JSON feeds in config/sources.json or run `node tools/browser-extract.mjs --source facebook_groups` into data/imports/.';
    return result;
  }

  return collectFeedList(feeds, {
    source: 'facebook_groups',
    defaultLabel: 'Facebook Groups',
    fetchImpl,
    result,
  });
}
