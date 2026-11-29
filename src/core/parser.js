/**
 * Structured parser for Indian / Bengaluru rental listing text.
 * Extracts rent, deposit, BHK/property type, furnishing, tenant preference,
 * broker/owner hints, listing intent, and scam red flags.
 */

export function parseMoneyINR(rawValue, unitHint = '') {
  if (rawValue == null) return null;
  if (typeof rawValue === 'number' && Number.isFinite(rawValue)) {
    return Math.round(rawValue);
  }
  const str = String(rawValue).toLowerCase().replace(/,/g, '').trim();
  const numMatch = str.match(/(\d+(?:\.\d+)?)/);
  if (!numMatch) return null;
  let num = parseFloat(numMatch[1]);
  const combined = `${str} ${unitHint}`.toLowerCase();
  if (/\b(l|lac|lakh|lakhs)\b/.test(combined) || /\d\s*l\b/.test(str)) {
    num *= 100000;
  } else if (/\bk\b/.test(combined) || /\d\s*k\b/.test(str)) {
    num *= 1000;
  }
  return Math.round(num);
}

export function extractRent(text) {
  if (!text) return null;
  const s = String(text);

  // Explicit rent phrases first
  const patterns = [
    /(?:rent|monthly\s*rent|per\s*month|pm|p\.m\.?)\s*[:\-–~@]?\s*(?:rs\.?|inr|₹)?\s*(\d[\d,.]*\s*(?:k|l|lac|lakh|lakhs)?)/i,
    /(?:rs\.?|inr|₹)\s*(\d[\d,.]*\s*(?:k|l|lac|lakh|lakhs)?)\s*(?:\/?\s*(?:pm|p\.m|month|mo|per\s*month))?/i,
    /\b(\d{2,3}(?:\.\d+)?\s*k)\b/i,
  ];

  for (const re of patterns) {
    const m = s.match(re);
    if (m && m[1]) {
      const val = parseMoneyINR(m[1]);
      // Sanity check for Bengaluru monthly rent (₹2,500 to ₹5,00,000)
      if (val && val >= 2500 && val <= 500000) {
        return val;
      }
    }
  }
  return null;
}

export function extractDeposit(text) {
  if (!text) return null;
  const s = String(text);
  const depMatch = s.match(
    /(?:deposit|security\s*deposit|advance)\s*[:\-–~@]?\s*(?:rs\.?|inr|₹)?\s*(\d[\d,.]*\s*(?:k|l|lac|lakh|lakhs)?)/i
  );
  if (depMatch && depMatch[1]) {
    const val = parseMoneyINR(depMatch[1]);
    if (val && val >= 2000 && val <= 2500000) {
      return val;
    }
  }
  return null;
}

export function extractPropertyType(text) {
  if (!text) return 'Other';
  const s = String(text).toLowerCase();

  if (/\b(pg|paying\s*guest|coliving|co-living|hostel)\b/.test(s)) return 'PG / Coliving';
  if (/\b(flatmate|flat\s*mate|roommate|room\s*mate|shared\s*room|single\s*room\s*in\s*a?\s*\d\s*bhk|replacement\s*(?:needed|required)|1\s*room\s*available)\b/.test(s)) {
    return 'Flatmate / Shared';
  }
  if (/\b1\s*rk\b|studio\b/.test(s)) return '1 RK / Studio';
  if (/\b4\s*\+?\s*bhk\b|\b[5-9]\s*bhk\b/.test(s)) return '4+ BHK';
  if (/\b3\s*bhk\b|\b3\s*bed\b/.test(s)) return '3 BHK';
  if (/\b2\s*bhk\b|\b2\s*bed\b/.test(s)) return '2 BHK';
  if (/\b1\s*bhk\b|\b1\s*bed\b/.test(s)) return '1 BHK';
  if (/\b(villa|independent\s*house|duplex)\b/.test(s)) return 'House / Villa';

  return 'Other';
}

export function extractFurnishing(text) {
  if (!text) return 'Unspecified';
  const s = String(text).toLowerCase();
  if (/\b(semi[\s-]*furnished|semifurnished)\b/.test(s)) return 'Semi-Furnished';
  if (/\b(fully[\s-]*furnished|furnished)\b/.test(s)) return 'Fully Furnished';
  if (/\b(un[\s-]*furnished|unfurnished)\b/.test(s)) return 'Unfurnished';
  return 'Unspecified';
}

export function extractTenantPreference(text) {
  if (!text) return 'Any';
  const s = String(text).toLowerCase();
  if (/\b(female\s*only|girls\s*only|only\s*females|female\s*flatmate|girl\s*flatmate)\b/.test(s)) {
    return 'Female';
  }
  if (/\b(male\s*only|boys\s*only|only\s*males|male\s*flatmate|boy\s*flatmate)\b/.test(s)) {
    return 'Male';
  }
  if (/\b(family\s*only|families\s*only|only\s*family)\b/.test(s)) {
    return 'Family';
  }
  if (/\b(bachelors?\s*(?:allowed|welcome|preferred)|all\s*allowed)\b/.test(s)) {
    return 'Bachelors / Any';
  }
  return 'Any';
}

export function extractBrokerageType(text, source = '') {
  const s = String(text || '').toLowerCase();
  if (source === 'nobroker') return 'No Brokerage / Owner';
  if (/\b(no\s*brokerage|zero\s*brokerage|no\s*broker|direct\s*owner|owner\s*posting|without\s*broker)\b/.test(s)) {
    return 'No Brokerage / Owner';
  }
  if (/\b(brokerage\s*applicable|1\s*month\s*brokerage|broker|agent|realtor|consultancy)\b/.test(s)) {
    return 'Broker';
  }
  return 'Unknown';
}

/**
 * Distinguishes actual property availability vs people looking for a house ("WTB / Looking for 2BHK").
 */
export function extractIntent(text) {
  if (!text) return 'available';
  const s = String(text).toLowerCase();

  const seekingPatterns = [
    /\b(looking\s*for|need\s*a?\s*(?:1|2|3|4)?\s*bhk|searching\s*for|wanted|iso\b|require\s*a?\s*flat|anyone\s*has\s*leads|help\s*me\s*find|moving\s*to\s*bangalore)\b/i,
    /^\s*\[?(?:lf|looking|need|iso)\]?\b/i,
  ];

  const availablePatterns = [
    /\b(available\s*(?:for\s*rent|from|immediately)|for\s*rent|to\s*let|to-let|flatmate\s*(?:needed|required)|room\s*available|replacement\s*(?:needed|required)|vacant|ready\s*to\s*move|rent\s*[:\-]?\s*(?:rs|₹|\d))\b/i,
  ];

  const isSeeking = seekingPatterns.some((re) => re.test(s));
  const isAvailable = availablePatterns.some((re) => re.test(s));

  if (isSeeking && !isAvailable) return 'seeking';
  if (isAvailable) return 'available';
  return 'unknown';
}

export function detectScamSignals(listing) {
  const text = `${listing.title || ''} ${listing.description || ''}`.toLowerCase();
  const flags = [];

  if (/\b(visiting\s*fee|visit\s*charge|gate\s*pass\s*fee|registration\s*fee|id\s*card\s*charge|booking\s*amount\s*before)\b/.test(text)) {
    flags.push('Mentions upfront visiting/registration/gate-pass fee');
  }
  if (/\b(army\s*officer|crpf|cisf|bsf|air\s*force\s*officer|transferred\s*to)\b/.test(text) && /\b(token|advance|qr\s*code|gpay|phonepe)\b/.test(text)) {
    flags.push('Matches common military-impersonation advance scam keywords');
  }
  if (listing.rent && listing.rent < 6500 && /\b(2\s*bhk|3\s*bhk|4\s*bhk|villa)\b/i.test(text)) {
    flags.push(`Unusually low rent (₹${listing.rent}) for multi-BHK unit`);
  }

  return flags;
}

export function extractAreaSqft(text) {
  if (!text) return null;
  const m = String(text).match(/\b(\d{1,2},\d{3}|\d{3,5})\s*(?:sq\.?\s*ft|sqft|sft)\b/i);
  if (!m) return null;
  const val = Number(m[1].replace(/,/g, ''));
  return val >= 150 && val <= 15000 ? val : null;
}

export function parseListingText(text, source = '') {
  return {
    rent: extractRent(text),
    deposit: extractDeposit(text),
    propertyType: extractPropertyType(text),
    furnishing: extractFurnishing(text),
    tenantPreference: extractTenantPreference(text),
    brokerage: extractBrokerageType(text, source),
    intent: extractIntent(text),
    areaSqft: extractAreaSqft(text),
  };
}
