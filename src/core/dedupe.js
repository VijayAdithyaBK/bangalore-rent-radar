/**
 * Multi-signal deduplication and retention pruning for Bengaluru rental listings.
 */

function normalizeTitleTokens(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 8)
    .sort()
    .join('|');
}

function buildContentFingerprint(item) {
  const loc = String(item.locality || '').toLowerCase();
  const rentBucket = item.rent ? Math.round(item.rent / 500) * 500 : 'na';
  const type = String(item.propertyType || '').toLowerCase();
  const tokens = normalizeTitleTokens(item.title);
  return `${loc}::${type}::${rentBucket}::${tokens}`;
}

function scoreCompleteness(item) {
  let score = 0;
  if (item.rent) score += 3;
  if (item.deposit) score += 1;
  if (item.description && item.description.length > 40) score += 2;
  if (item.images && item.images.length > 0) score += 2;
  if (item.url) score += 2;
  if (item.locality && item.locality !== 'Bengaluru (General)') score += 2;
  if (item.brokerage === 'No Brokerage / Owner') score += 1;
  return score;
}

/**
 * Merges incoming listings with existing retained listings, removes expired items,
 * and deduplicates by URL, ID, and content fingerprint.
 */
export function mergeAndDeduplicate(incomingListings, existingListings = [], options = {}) {
  const { retentionDays = 21, maxListings = 1500, now = new Date() } = options;
  const cutoffMs = now.getTime() - retentionDays * 24 * 60 * 60 * 1000;

  const combined = [...incomingListings, ...existingListings].filter((item) => {
    if (!item || !item.id) return false;
    const ts = Date.parse(item.postedAt || item.scrapedAt || '');
    return Number.isNaN(ts) || ts >= cutoffMs;
  });

  const byUrl = new Map();
  const byFingerprint = new Map();
  const result = [];

  for (const item of combined) {
    const cleanUrl = (item.url || '').split('?')[0].trim().toLowerCase();
    if (cleanUrl && byUrl.has(cleanUrl)) {
      const existing = byUrl.get(cleanUrl);
      if (scoreCompleteness(item) > scoreCompleteness(existing)) {
        replaceInArray(result, existing, item);
        byUrl.set(cleanUrl, item);
      }
      continue;
    }

    const fp = buildContentFingerprint(item);
    if (byFingerprint.has(fp)) {
      const existing = byFingerprint.get(fp);
      // Merge source mention if found across multiple platforms
      if (existing.source !== item.source) {
        const also = new Set(existing.alsoSeenOn || []);
        also.add(item.sourceLabel || item.source);
        existing.alsoSeenOn = [...also];
      }
      if (scoreCompleteness(item) > scoreCompleteness(existing)) {
        item.alsoSeenOn = existing.alsoSeenOn;
        replaceInArray(result, existing, item);
        byFingerprint.set(fp, item);
        if (cleanUrl) byUrl.set(cleanUrl, item);
      }
      continue;
    }

    if (cleanUrl) byUrl.set(cleanUrl, item);
    byFingerprint.set(fp, item);
    result.push(item);
  }

  result.sort((a, b) => Date.parse(b.postedAt || b.scrapedAt) - Date.parse(a.postedAt || a.scrapedAt));
  return result.slice(0, maxListings);
}

function replaceInArray(arr, oldItem, newItem) {
  const idx = arr.indexOf(oldItem);
  if (idx !== -1) arr[idx] = newItem;
}
