import { extractJsonLdBlocks } from './base.js';
import { runPortalCollector } from './portal-common.js';

const SQUAREYARDS_URLS = [
  'https://www.squareyards.com/rent/property-for-rent-in-bangalore',
  'https://www.squareyards.com/rent/property-for-rent-in-bangalore?page=2',
];

export async function collectSquareYards(config = {}, deps = {}) {
  return runPortalCollector({
    source: 'squareyards',
    label: 'SquareYards',
    urls: SQUAREYARDS_URLS,
    config,
    deps,
    customExtractor: extractSquareYardsJsonLd,
  });
}

export function extractSquareYardsJsonLd(html) {
  const blocks = extractJsonLdBlocks(html);
  const byUrl = new Map();

  for (const b of blocks) {
    const type = String(b?.['@type'] || '');
    const url = b?.url || '';
    if (!url || !/Apartment|Residence|House|RentAction/i.test(type)) continue;

    const existing = byUrl.get(url) || {
      externalId: url,
      url,
      city: 'Bangalore',
    };

    if (/RentAction/i.test(type)) {
      const addr = b.location?.address || {};
      existing.title = existing.title || b.object?.name || '';
      existing.description = existing.description || b.description || '';
      existing.rent = b.price ?? existing.rent;
      existing.locality = existing.locality || addr.streetAddress || '';
      existing.address = existing.address || [addr.name, addr.streetAddress, addr.addressLocality].filter(Boolean).join(', ');
      existing.postedAt = b.startTime || existing.postedAt;
      existing.author = b.agent?.name || existing.author;
      if (b.image && (!existing.images || existing.images.length === 0)) {
        existing.images = Array.isArray(b.image) ? b.image : [b.image];
      }
    } else {
      const addr = b.address || {};
      existing.title = b.name || existing.title || '';
      existing.description = b.description || existing.description || '';
      existing.areaSqft = b.floorSize || existing.areaSqft;
      existing.locality = addr.streetAddress || existing.locality || '';
      existing.address = [addr.name, addr.streetAddress, addr.addressLocality].filter(Boolean).join(', ') || existing.address;
      existing.lat = b.geo?.latitude ?? existing.lat;
      existing.lng = b.geo?.longitude ?? existing.lng;
      if (b.image) {
        existing.images = Array.isArray(b.image) ? b.image : [b.image];
      }
    }

    byUrl.set(url, existing);
  }

  return [...byUrl.values()].filter((x) => x.title);
}
