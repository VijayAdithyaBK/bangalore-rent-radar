import { normalizeListing } from '../core/schema.js';
import { fetchApifyActorItems } from './apify-helper.js';
import { createCollectorResult } from './base.js';

/**
 * Collects Facebook Marketplace & Facebook Groups Bangalore rental listings.
 * Because Facebook requires authenticated access, automated cloud runs use
 * `APIFY_TOKEN` (optional GitHub Secret), while local runs can also use
 * `tools/browser-extract.mjs` or `data/imports/` exports.
 */
export async function collectFacebook(config = {}, deps = {}) {
  const fetchImpl = deps.fetchImpl || globalThis.fetch;
  const env = deps.env || process.env;
  const result = createCollectorResult('facebook', 'Facebook Marketplace & Groups');

  if (config.enabled === false) {
    result.status = 'skipped';
    result.message = 'Disabled in config/sources.json';
    return result;
  }

  const token = env.APIFY_TOKEN;
  if (!token) {
    result.status = 'skipped';
    result.message =
      'Requires APIFY_TOKEN secret for cloud runs, or run `node tools/browser-extract.mjs --source facebook` locally and commit data/imports/.';
    return result;
  }

  const runSync = env.APIFY_RUN_SYNC === 'true';
  const errors = [];

  const targets = [
    {
      label: 'Facebook Marketplace',
      source: 'facebook_marketplace',
      actorId: config.apifyActorMarketplace || 'apify/facebook-marketplace-scraper',
      input: {
        startUrls: (config.marketplaceSearchUrls || []).map((url) => ({ url })),
        resultsLimit: config.maxItemsPerTarget || 40,
      },
      enabled: (config.marketplaceSearchUrls || []).length > 0,
    },
    {
      label: 'Facebook Groups',
      source: 'facebook_groups',
      actorId: config.apifyActorGroups || 'apify/facebook-groups-scraper',
      input: {
        startUrls: (config.groupUrls || []).map((url) => ({ url })),
        resultsLimit: config.maxItemsPerTarget || 40,
      },
      enabled: (config.groupUrls || []).length > 0,
    },
  ];

  for (const target of targets) {
    if (!target.enabled) continue;
    try {
      const items = await fetchApifyActorItems({
        actorId: target.actorId,
        token,
        input: target.input,
        runSync,
        fetchImpl,
      });

      for (const item of items) {
        result.fetchedRaw += 1;
        const text = item.text || item.description || item.marketplace_listing_title || '';
        const title =
          item.marketplace_listing_title ||
          item.title ||
          String(text).split('\n')[0].slice(0, 120) ||
          'Facebook Housing Post';

        const normalized = normalizeListing({
          source: target.source,
          sourceLabel: target.label,
          externalId: item.id || item.postId || item.url,
          title,
          description: text,
          url: item.url || item.postUrl || '',
          rent: item.listing_price?.amount || item.price,
          locality: item.location?.reverse_geocode?.city_page?.display_name || item.locationText || '',
          address: item.location?.reverse_geocode?.city_page?.display_name || '',
          images: extractFbImages(item),
          author: item.user?.name || item.marketplace_listing_seller?.name || '',
          postedAt: item.time || item.creation_time || item.timestamp,
        });

        if (normalized.accepted) {
          result.accepted += 1;
          result.items.push(normalized.listing);
        } else {
          result.rejectedNonBangalore += 1;
        }
      }
    } catch (err) {
      errors.push(`${target.label}: ${err.message}`);
    }
  }

  if (result.fetchedRaw === 0 && errors.length > 0) {
    result.status = 'error';
    result.message = errors.join('; ');
  } else if (errors.length > 0) {
    result.status = 'partial';
    result.message = errors.join('; ');
  } else {
    result.message = `Extracted ${result.accepted} Bengaluru listings from Facebook`;
  }

  return result;
}

function extractFbImages(item) {
  if (Array.isArray(item.attachments)) {
    return item.attachments.map((a) => a.thumbnail || a.image?.uri).filter(Boolean);
  }
  if (item.primary_listing_photo?.image?.uri) {
    return [item.primary_listing_photo.image.uri];
  }
  if (Array.isArray(item.images)) {
    return item.images;
  }
  return [];
}
