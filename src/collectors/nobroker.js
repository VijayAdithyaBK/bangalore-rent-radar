import { fetchWithRetry, sleep } from '../core/http.js';
import { normalizeListing } from '../core/schema.js';
import { createCollectorResult } from './base.js';

const NOBROKER_API_BASE = 'https://www.nobroker.in/api/v3/multi/property/RENT/filter';
const BANGALORE_SEARCH_PARAM = Buffer.from(
  JSON.stringify([
    {
      type: 'city',
      placeId: 'ChIJbU60yXAWrjsR4E9-UejD3_g',
      lat: 12.9715987,
      lon: 77.5945627,
      name: 'Bangalore',
      showMap: false,
    },
  ])
).toString('base64');

/**
 * Collects Bengaluru rental listings from NoBroker's public search API.
 */
export async function collectNoBroker(config = {}, deps = {}) {
  const fetchImpl = deps.fetchImpl || globalThis.fetch;
  const result = createCollectorResult('nobroker', 'NoBroker');

  if (config.enabled === false) {
    result.status = 'skipped';
    result.message = 'Disabled in config/sources.json';
    return result;
  }

  const maxPages = Math.min(Number(config.maxPages) || 3, 10);
  const perPage = Math.min(Number(config.perPage) || 20, 40);
  const errors = [];

  for (let pageNo = 1; pageNo <= maxPages; pageNo++) {
    const params = new URLSearchParams({
      city: 'bangalore',
      isMetro: 'false',
      orderBy: 'lastActivationDate,desc',
      pageNo: String(pageNo),
      pageSize: String(perPage),
      radius: '25.0',
      searchParam: BANGALORE_SEARCH_PARAM,
      sharedAccomodation: '0',
    });

    const url = `${NOBROKER_API_BASE}?${params.toString()}`;
    try {
      const { data } = await fetchWithRetry(url, {
        expectJson: true,
        fetchImpl,
        headers: {
          Accept: 'application/json, text/plain, */*',
          Referer: 'https://www.nobroker.in/flats-for-rent-in-bangalore_bangalore',
        },
      });

      const items = data?.data || [];
      if (!Array.isArray(items) || items.length === 0) break;

      for (const prop of items) {
        result.fetchedRaw += 1;
        const photoUrls = Array.isArray(prop.photos)
          ? prop.photos
              .map((p) => p?.imagesMap?.medium || p?.imagesMap?.original || p?.url)
              .filter(Boolean)
              .map((u) => (u.startsWith('http') ? u : `https://images.nobroker.in/images/${prop.id}/${u}`))
          : [];

        const detailUrl = prop.detailUrl
          ? (prop.detailUrl.startsWith('http') ? prop.detailUrl : `https://www.nobroker.in${prop.detailUrl}`)
          : `https://www.nobroker.in/property/${prop.id}`;

        const normalized = normalizeListing({
          source: 'nobroker',
          sourceLabel: 'NoBroker',
          externalId: prop.id,
          city: prop.city || 'bangalore',
          title: prop.propertyTitle || `${prop.typeDesc || prop.type || ''} in ${prop.locality || 'Bangalore'}`.trim(),
          description: [
            prop.society ? `Society: ${prop.society}` : '',
            prop.street ? `Street: ${prop.street}` : '',
            prop.furnishingDesc ? `Furnishing: ${prop.furnishingDesc}` : '',
            prop.leaseType ? `Preferred: ${prop.leaseType}` : '',
            prop.propertySize ? `Area: ${prop.propertySize} sqft` : '',
          ]
            .filter(Boolean)
            .join(' | '),
          url: detailUrl,
          rent: prop.rent,
          deposit: prop.deposit,
          propertyType: mapNoBrokerType(prop.typeDesc || prop.type),
          furnishing: mapNoBrokerFurnishing(prop.furnishingDesc || prop.furnishing),
          tenantPreference: prop.leaseType || 'Any',
          brokerage: 'No Brokerage / Owner',
          areaSqft: prop.propertySize,
          locality: prop.locality,
          address: [prop.street, prop.society, prop.locality, 'Bengaluru'].filter(Boolean).join(', '),
          lat: Number(prop.latitude),
          lng: Number(prop.longitude),
          images: photoUrls,
          author: prop.ownerName || 'Owner',
          postedAt: prop.activationDate || prop.lastUpdateDate,
          assumedBangaloreSource: true,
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
      errors.push(`page ${pageNo}: ${err.message}`);
      if (err.status === 403 || err.status === 429) break;
    }
  }

  if (result.fetchedRaw === 0 && errors.length > 0) {
    result.status = 'blocked';
    result.message = errors.join('; ');
  } else if (errors.length > 0) {
    result.status = 'partial';
    result.message = errors.join('; ');
  } else {
    result.message = `Fetched ${result.accepted} Bengaluru listings from NoBroker`;
  }

  return result;
}

function mapNoBrokerType(type) {
  const t = String(type || '').toUpperCase();
  if (t.includes('RK')) return '1 RK / Studio';
  if (t.includes('BHK1') || t.includes('1 BHK')) return '1 BHK';
  if (t.includes('BHK2') || t.includes('2 BHK')) return '2 BHK';
  if (t.includes('BHK3') || t.includes('3 BHK')) return '3 BHK';
  if (t.includes('BHK4') || t.includes('4 BHK')) return '4+ BHK';
  return 'Other';
}

function mapNoBrokerFurnishing(f) {
  const s = String(f || '').toUpperCase();
  if (s.includes('SEMI')) return 'Semi-Furnished';
  if (s.includes('FULL')) return 'Fully Furnished';
  if (s.includes('NONE') || s.includes('UNFURNISHED')) return 'Unfurnished';
  return 'Unspecified';
}
