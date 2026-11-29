import { fetchWithRetry, sleep } from '../core/http.js';
import { normalizeListing } from '../core/schema.js';
import {
  createCollectorResult,
  extractJsonLdBlocks,
  extractNextData,
  findObjectsDeep,
  isWafChallengePage,
} from './base.js';

/**
 * Shared parameterized collector for SSR / JSON-LD / Next.js real estate portals
 * (MagicBricks, 99acres, Housing.com, OLX) targeting Bengaluru rental pages.
 */
export async function runPortalCollector({
  source,
  label,
  urls,
  config = {},
  deps = {},
  customExtractor = null,
}) {
  const fetchImpl = deps.fetchImpl || globalThis.fetch;
  const result = createCollectorResult(source, label);

  if (config.enabled === false) {
    result.status = 'skipped';
    result.message = 'Disabled in config/sources.json';
    return result;
  }

  const maxPages = Math.min(Number(config.maxPages) || 2, urls.length);
  const targetUrls = urls.slice(0, maxPages);
  const errors = [];

  for (const url of targetUrls) {
    try {
      const { status, data: html } = await fetchWithRetry(url, {
        expectJson: false,
        fetchImpl,
        headers: {
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          Referer: new URL(url).origin + '/',
        },
      });

      if (isWafChallengePage(html, status)) {
        errors.push(`WAF/anti-bot challenge encountered at ${url}`);
        continue;
      }

      const candidates = customExtractor ? [...customExtractor(html, url)] : [];
      if (candidates.length === 0) {
        candidates.push(...extractStandardPortalCandidates(html, url));
      }

      for (const raw of candidates) {
        result.fetchedRaw += 1;
        const normalized = normalizeListing({
          source,
          sourceLabel: label,
          assumedBangaloreSource: true,
          ...raw,
        });
        if (normalized.accepted) {
          result.accepted += 1;
          result.items.push(normalized.listing);
        } else {
          result.rejectedNonBangalore += 1;
        }
      }

      if (!deps.skipDelay) await sleep(1000);
    } catch (err) {
      errors.push(`${url}: ${err.message}`);
    }
  }

  if (result.fetchedRaw === 0 && errors.length > 0) {
    result.status = 'blocked';
    result.message = `${errors.join('; ')} (Tip: run local browser collector tools/browser-extract.mjs if blocked on datacenter IP)`;
  } else if (errors.length > 0) {
    result.status = 'partial';
    result.message = errors.join('; ');
  } else {
    result.message = `Extracted ${result.accepted} Bengaluru listings from ${label}`;
  }

  return result;
}

export function extractStandardPortalCandidates(html, pageUrl) {
  const origin = new URL(pageUrl).origin;
  const candidates = [];

  // 1. JSON-LD blocks (Apartment / Residence / SingleFamilyResidence / Product / ItemList)
  const blocks = extractJsonLdBlocks(html);
  for (const block of blocks) {
    if (Array.isArray(block.itemListElement)) {
      for (const el of block.itemListElement) {
        const item = el.item || el;
        const parsed = jsonLdToCandidate(item, origin);
        if (parsed) candidates.push(parsed);
      }
    } else {
      const parsed = jsonLdToCandidate(block, origin);
      if (parsed) candidates.push(parsed);
    }
  }

  // 2. Next.js __NEXT_DATA__ embedded property objects
  const nextData = extractNextData(html);
  if (nextData) {
    const props = findObjectsDeep(
      nextData,
      (obj) =>
        (typeof obj.title === 'string' || typeof obj.propertyTitle === 'string' || typeof obj.name === 'string') &&
        (obj.rent != null || obj.price != null || obj.formattedPrice != null || obj.displayPrice != null) &&
        (obj.url || obj.detailUrl || obj.seoUrl || obj.id)
    );
    for (const p of props) {
      const urlRaw = p.url || p.detailUrl || p.seoUrl || '';
      const fullUrl = urlRaw.startsWith('http') ? urlRaw : urlRaw ? `${origin}${urlRaw.startsWith('/') ? '' : '/'}${urlRaw}` : pageUrl;
      candidates.push({
        externalId: p.id || p.propertyId || fullUrl,
        title: p.title || p.propertyTitle || p.name,
        description: p.description || p.subtitle || p.address || '',
        url: fullUrl,
        rent: p.rent ?? p.price ?? p.formattedPrice ?? p.displayPrice,
        deposit: p.deposit ?? p.securityDeposit,
        locality: p.locality || p.localityName || p.microMarket || '',
        address: p.address || p.fullAddress || p.locality || '',
        city: p.city || p.cityName || 'Bengaluru',
        lat: Number(p.lat ?? p.latitude ?? p.coords?.[0]),
        lng: Number(p.lng ?? p.longitude ?? p.coords?.[1]),
        images: Array.isArray(p.images) ? p.images : p.coverImage ? [p.coverImage] : [],
        postedAt: p.postedAt || p.updatedAt || p.createdAt,
      });
    }
  }

  return candidates;
}

function jsonLdToCandidate(node, origin) {
  if (!node || typeof node !== 'object') return null;
  const type = String(node['@type'] || '');
  if (!/Apartment|Residence|House|Product|Offer|Accommodation|RealEstateListing/i.test(type)) {
    return null;
  }
  const title = node.name || node.headline;
  if (!title) return null;

  const urlRaw = node.url || '';
  const url = urlRaw.startsWith('http') ? urlRaw : urlRaw ? `${origin}${urlRaw}` : '';
  const offer = Array.isArray(node.offers) ? node.offers[0] : node.offers;
  const addressObj = typeof node.address === 'object' ? node.address : null;

  return {
    externalId: node['@id'] || url || title,
    title,
    description: node.description || '',
    url,
    rent: offer?.price ?? node.price,
    locality: addressObj?.addressLocality || '',
    address: addressObj
      ? [addressObj.streetAddress, addressObj.addressLocality, addressObj.addressRegion].filter(Boolean).join(', ')
      : String(node.address || ''),
    city: addressObj?.addressRegion || 'Bengaluru',
    lat: Number(node.geo?.latitude),
    lng: Number(node.geo?.longitude),
    images: node.image ? (Array.isArray(node.image) ? node.image : [node.image]) : [],
  };
}
