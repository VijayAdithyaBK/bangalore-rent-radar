import { fetchWithRetry } from '../core/http.js';
import { normalizeListing } from '../core/schema.js';
import { createCollectorResult, extractNextData } from './base.js';

const FLATMATE_URL = 'https://www.flatmate.in/flats-for-rent-in-bangalore';

export async function collectFlatMate(config = {}, deps = {}) {
  const fetchImpl = deps.fetchImpl || globalThis.fetch;
  const result = createCollectorResult('flatmate', 'FlatMate.in');

  if (config.enabled === false) {
    result.status = 'skipped';
    result.message = 'Disabled in config/sources.json';
    return result;
  }

  try {
    const { data: html } = await fetchWithRetry(FLATMATE_URL, {
      expectJson: false,
      fetchImpl,
      headers: { Accept: 'text/html,application/xhtml+xml' },
    });

    const nextData = extractNextData(html);
    const items = nextData?.props?.pageProps?.serverData || [];
    const maxItems = Math.min(Number(config.maxItems) || 50, 100);

    for (const item of items.slice(0, maxItems)) {
      const rent = Number(item.rent);
      // Skip incomplete/placeholder entries with unrealistic rent
      if (!rent || rent < 3500) continue;

      result.fetchedRaw += 1;
      const address = item.address || 'Bengaluru, Karnataka';
      const pref = item.partnerGender && item.partnerGender !== 'Any' ? `${item.partnerGender} preferred` : 'Any gender';
      const title = `${item.partnerGender && item.partnerGender !== 'Any' ? `${item.partnerGender} ` : ''}Flatmate / Room in ${address.split(',')[0]}`.trim();

      const normalized = normalizeListing({
        source: 'flatmate',
        sourceLabel: 'FlatMate.in',
        externalId: item.id,
        title,
        description: `Flatmate listing by ${item.name || 'Member'} (${pref}). Location: ${address}. Monthly rent ₹${rent.toLocaleString('en-IN')}.`,
        url: `https://www.flatmate.in/flats-for-rent-in-bangalore#id-${item.id}`,
        rent,
        propertyType: 'Flatmate / Shared',
        tenantPreference: item.partnerGender || 'Any',
        brokerage: 'No Brokerage / Owner',
        locality: address.split(',')[0],
        address,
        city: 'Bengaluru',
        images: Array.isArray(item.images) && item.images.length > 0 ? item.images : item.userImage ? [item.userImage] : [],
        author: item.name || '',
      });

      if (normalized.accepted) {
        result.accepted += 1;
        result.items.push(normalized.listing);
      } else {
        result.rejectedNonBangalore += 1;
      }
    }

    result.message = `Extracted ${result.accepted} Bengaluru flatmate listings from FlatMate.in`;
  } catch (err) {
    result.status = 'blocked';
    result.message = err.message;
  }

  return result;
}
