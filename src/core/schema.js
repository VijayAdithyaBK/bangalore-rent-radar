import crypto from 'node:crypto';
import { verifyBangaloreLocation } from '../bangalore/locations.js';
import { detectScamSignals, parseListingText, parseMoneyINR } from './parser.js';

/**
 * Builds a deterministic short ID from source + externalId or URL.
 */
export function makeListingId(source, externalId, url) {
  const seed = `${source}:${externalId || url || Math.random()}`;
  return crypto.createHash('sha1').update(seed).digest('hex').slice(0, 14);
}

/**
 * Normalizes a raw collector item into the canonical Bangalore listing schema.
 * Returns { accepted: true, listing } or { accepted: false, reason }.
 */
export function normalizeListing(raw) {
  if (!raw || !raw.title) {
    return { accepted: false, reason: 'Missing title' };
  }

  const title = cleanText(raw.title, 180);
  const description = cleanText(raw.description || '', 1200);
  const combinedText = `${title}\n${description}\n${raw.locality || ''}\n${raw.address || ''}`;

  const geo = verifyBangaloreLocation({
    city: raw.city,
    locality: raw.locality,
    address: raw.address,
    title,
    description,
    url: raw.url,
    lat: typeof raw.lat === 'number' ? raw.lat : parseFloat(raw.lat),
    lng: typeof raw.lng === 'number' ? raw.lng : parseFloat(raw.lng),
    assumedBangaloreSource: Boolean(raw.assumedBangaloreSource),
  });

  if (!geo.isBangalore) {
    return { accepted: false, reason: geo.reason };
  }

  const parsed = parseListingText(combinedText, raw.source);
  const rent = raw.rent != null ? parseMoneyINR(raw.rent) : parsed.rent;
  const deposit = raw.deposit != null ? parseMoneyINR(raw.deposit) : parsed.deposit;
  const propertyType = raw.propertyType && raw.propertyType !== 'Other' ? raw.propertyType : parsed.propertyType;
  const furnishing = raw.furnishing && raw.furnishing !== 'Unspecified' ? raw.furnishing : parsed.furnishing;
  const tenantPreference = raw.tenantPreference && raw.tenantPreference !== 'Any' ? raw.tenantPreference : parsed.tenantPreference;
  const brokerage = raw.brokerage && raw.brokerage !== 'Unknown' ? raw.brokerage : parsed.brokerage;
  const intent = raw.intent || parsed.intent;

  const postedAt = toIsoDate(raw.postedAt) || new Date().toISOString();
  const scrapedAt = toIsoDate(raw.scrapedAt) || new Date().toISOString();

  const listing = {
    id: raw.id || makeListingId(raw.source || 'unknown', raw.externalId, raw.url),
    source: String(raw.source || 'other').toLowerCase(),
    sourceLabel: raw.sourceLabel || raw.source || 'Other',
    title,
    description,
    url: raw.url || '',
    rent: rent && rent > 0 ? rent : null,
    deposit: deposit && deposit > 0 ? deposit : null,
    propertyType,
    furnishing,
    tenantPreference,
    brokerage,
    intent,
    areaSqft: raw.areaSqft ? Number(raw.areaSqft) || null : parsed.areaSqft,
    locality: geo.locality,
    zone: geo.zone,
    address: cleanText(raw.address || geo.locality, 200),
    pincode: geo.pincode,
    lat: geo.lat,
    lng: geo.lng,
    images: Array.isArray(raw.images) ? raw.images.filter(Boolean).slice(0, 5) : [],
    author: cleanText(raw.author || '', 80),
    contactHint: cleanText(raw.contactHint || '', 60),
    postedAt,
    scrapedAt,
    scamFlags: [],
  };

  listing.scamFlags = detectScamSignals(listing);

  return { accepted: true, listing };
}

function cleanText(value, maxLen) {
  return String(value || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function toIsoDate(val) {
  if (!val) return null;
  if (typeof val === 'number') {
    const ms = val < 1e12 ? val * 1000 : val;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
