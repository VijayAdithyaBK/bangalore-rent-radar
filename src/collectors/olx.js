import { fetchWithRetry, sleep } from '../core/http.js';
import { normalizeListing } from '../core/schema.js';
import { createCollectorResult } from './base.js';

// OLX India Bengaluru city ID (4058803) & Houses/Apartments Rent category (1723)
const OLX_SEARCH_APIS = [
  'https://www.olx.in/api/relevance/v4/search?category=1723&facet_limit=100&location=4058803&location_facet_limit=20&platform=web-desktop&size=40&page=0',
  'https://www.olx.in/api/relevance/v4/search?category=1723&facet_limit=100&location=4058803&location_facet_limit=20&platform=web-desktop&size=40&page=1',
];

export async function collectOlx(config = {}, deps = {}) {
  const fetchImpl = deps.fetchImpl || globalThis.fetch;
  const result = createCollectorResult('olx', 'OLX');

  if (config.enabled === false) {
    result.status = 'skipped';
    result.message = 'Disabled in config/sources.json';
    return result;
  }

  const maxPages = Math.min(Number(config.maxPages) || 2, OLX_SEARCH_APIS.length);
  const errors = [];

  for (let i = 0; i < maxPages; i++) {
    const url = OLX_SEARCH_APIS[i];
    try {
      const { data } = await fetchWithRetry(url, {
        expectJson: true,
        fetchImpl,
        headers: {
          Accept: 'application/json, text/plain, */*',
          Referer: 'https://www.olx.in/bengaluru_g4058803/for-rent-houses-apartments_c1723',
        },
      });

      const listings = data?.data || [];
      if (!Array.isArray(listings) || listings.length === 0) break;

      for (const ad of listings) {
        result.fetchedRaw += 1;
        const locResolved = ad.locations_resolved || {};
        const city = locResolved.ADMIN_LEVEL_3_name || locResolved.CITY_name || '';
        const locality = locResolved.SUBLOCALITY_LEVEL_1_name || locResolved.ADMIN_LEVEL_4_name || '';

        const paramsText = Array.isArray(ad.parameters)
          ? ad.parameters.map((p) => `${p.key_name || p.key}: ${p.formatted_value || p.value_name || p.value}`).join(' | ')
          : '';

        const images = Array.isArray(ad.images)
          ? ad.images.map((img) => img?.url || img?.big?.url || img?.medium?.url).filter(Boolean)
          : [];

        const normalized = normalizeListing({
          source: 'olx',
          sourceLabel: 'OLX',
          externalId: ad.id,
          title: ad.title,
          description: [ad.description, paramsText].filter(Boolean).join('\n'),
          url: ad.url ? (ad.url.startsWith('http') ? ad.url : `https://www.olx.in${ad.url}`) : `https://www.olx.in/item/${ad.id}`,
          rent: ad.price?.value?.raw ?? ad.price?.value?.display,
          city: city || 'Bengaluru',
          locality,
          address: [locality, city].filter(Boolean).join(', '),
          lat: Number(ad.locations?.[0]?.lat),
          lng: Number(ad.locations?.[0]?.lon),
          images,
          author: ad.user_id ? `OLX User ${ad.user_id}` : '',
          postedAt: ad.created_at_first || ad.created_at || ad.display_date,
        });

        if (normalized.accepted) {
          result.accepted += 1;
          result.items.push(normalized.listing);
        } else {
          result.rejectedNonBangalore += 1;
        }
      }

      if (!deps.skipDelay) await sleep(900);
    } catch (err) {
      errors.push(`page ${i + 1}: ${err.message}`);
      if (err.status === 403 || err.status === 429) break;
    }
  }

  if (result.fetchedRaw === 0 && errors.length > 0) {
    result.status = 'blocked';
    result.message = `${errors.join('; ')} (OLX WAF often blocks datacenter IPs; use tools/browser-extract.mjs locally if needed)`;
  } else if (errors.length > 0) {
    result.status = 'partial';
    result.message = errors.join('; ');
  } else {
    result.message = `Extracted ${result.accepted} Bengaluru listings from OLX`;
  }

  return result;
}
