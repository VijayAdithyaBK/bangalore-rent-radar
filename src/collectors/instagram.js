import { normalizeListing } from '../core/schema.js';
import { fetchApifyActorItems } from './apify-helper.js';
import { createCollectorResult } from './base.js';

/**
 * Collects Bengaluru rental posts from Instagram hashtags / housing accounts.
 * Requires `APIFY_TOKEN` in cloud runs or local extraction/imports due to Meta login walls.
 */
export async function collectInstagram(config = {}, deps = {}) {
  const fetchImpl = deps.fetchImpl || globalThis.fetch;
  const env = deps.env || process.env;
  const result = createCollectorResult('instagram', 'Instagram Groups & Pages');

  if (config.enabled === false) {
    result.status = 'skipped';
    result.message = 'Disabled in config/sources.json';
    return result;
  }

  const token = env.APIFY_TOKEN;
  if (!token) {
    result.status = 'skipped';
    result.message =
      'Requires APIFY_TOKEN secret for cloud runs, or import posts via data/imports/ / tools/browser-extract.mjs.';
    return result;
  }

  const hashtags = config.hashtags || ['bangalorerentals', 'flatsinbangalore', 'flatmatesbangalore'];
  const accounts = config.accounts || [];
  const urls = [
    ...hashtags.map((h) => `https://www.instagram.com/explore/tags/${encodeURIComponent(h)}/`),
    ...accounts.map((a) => `https://www.instagram.com/${encodeURIComponent(a)}/`),
  ];

  try {
    const items = await fetchApifyActorItems({
      actorId: config.apifyActor || 'apify/instagram-scraper',
      token,
      runSync: env.APIFY_RUN_SYNC === 'true',
      fetchImpl,
      input: {
        directUrls: urls,
        resultsType: 'posts',
        resultsLimit: config.maxItems || 40,
      },
    });

    for (const post of items) {
      result.fetchedRaw += 1;
      const caption = post.caption || '';
      const firstLine = caption.split('\n')[0].trim();
      const normalized = normalizeListing({
        source: 'instagram',
        sourceLabel: 'Instagram',
        externalId: post.id || post.shortCode || post.url,
        title: firstLine.slice(0, 120) || `Instagram post by @${post.ownerUsername || 'user'}`,
        description: caption,
        url: post.url || (post.shortCode ? `https://www.instagram.com/p/${post.shortCode}/` : ''),
        locality: post.locationName || '',
        address: post.locationName || '',
        images: post.displayUrl ? [post.displayUrl] : Array.isArray(post.images) ? post.images : [],
        author: post.ownerUsername ? `@${post.ownerUsername}` : '',
        postedAt: post.timestamp,
      });

      if (normalized.accepted) {
        result.accepted += 1;
        result.items.push(normalized.listing);
      } else {
        result.rejectedNonBangalore += 1;
      }
    }

    result.message = `Extracted ${result.accepted} Bengaluru listings from Instagram`;
  } catch (err) {
    result.status = 'error';
    result.message = err.message;
  }

  return result;
}
