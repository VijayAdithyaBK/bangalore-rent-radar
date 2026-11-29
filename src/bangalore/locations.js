/**
 * Bengaluru (Bangalore) strict geographic filter & locality taxonomy.
 * Every listing entering the pipeline must pass `verifyBangaloreLocation`.
 */

export const BENGALURU_BOUNDS = Object.freeze({
  minLat: 12.73,
  maxLat: 13.22,
  minLng: 77.35,
  maxLng: 77.88,
});

export const BENGALURU_CENTER = Object.freeze({
  lat: 12.9716,
  lng: 77.5946,
});

export const OTHER_CITIES = [
  'mumbai',
  'navi mumbai',
  'thane',
  'pune',
  'hyderabad',
  'secunderabad',
  'chennai',
  'delhi',
  'new delhi',
  'noida',
  'greater noida',
  'gurgaon',
  'gurugram',
  'faridabad',
  'ghaziabad',
  'kolkata',
  'ahmedabad',
  'gandhinagar',
  'kochi',
  'ernakulam',
  'trivandrum',
  'jaipur',
  'chandigarh',
  'indore',
  'bhopal',
  'lucknow',
  'surat',
  'vadodara',
  'nagpur',
  'coimbatore',
  'mysore',
  'mysuru',
  'mangalore',
  'mangaluru',
  'hubli',
  'belgaum',
  'goa',
];

/**
 * Canonical Bengaluru localities with zone, approximate centroid, and aliases.
 */
export const LOCALITIES = [
  // East / IT Corridor
  { name: 'Indiranagar', zone: 'East', lat: 12.9784, lng: 77.6408, aliases: ['indira nagar', '100 ft road', '100ft road', 'cmh road', 'doopanahalli', 'hal 2nd stage', 'defence colony indiranagar'] },
  { name: 'Domlur', zone: 'East', lat: 12.9609, lng: 77.6387, aliases: ['domlur layout', 'egl', 'embassy golf links'] },
  { name: 'Ulsoor', zone: 'East', lat: 12.9817, lng: 77.6286, aliases: ['halasuru', 'ulsoor lake'] },
  { name: 'Jeevanbheemanagar', zone: 'East', lat: 12.9647, lng: 77.6536, aliases: ['jb nagar', 'jeevan bheema nagar'] },
  { name: 'Thippasandra', zone: 'East', lat: 12.9716, lng: 77.6538, aliases: ['new thippasandra', 'gm palya'] },
  { name: 'CV Raman Nagar', zone: 'East', lat: 12.9855, lng: 77.6639, aliases: ['c v raman nagar', 'bagmane', 'drdo township'] },
  { name: 'Kaggadasapura', zone: 'East', lat: 12.9838, lng: 77.6763, aliases: ['kaggadaspura'] },
  { name: 'Murugeshpalya', zone: 'East', lat: 12.9592, lng: 77.6548, aliases: ['wind tunnel road', 'nal wind tunnel'] },
  { name: 'HAL', zone: 'East', lat: 12.9598, lng: 77.6661, aliases: ['hal 3rd stage', 'konena agrahara', 'vignana nagar', 'vignan nagar'] },
  { name: 'Marathahalli', zone: 'East', lat: 12.9591, lng: 77.6974, aliases: ['marathalli', 'munnekolala', 'spice garden', 'karthik nagar', 'aswath nagar'] },
  { name: 'Brookefield', zone: 'East', lat: 12.9655, lng: 77.7175, aliases: ['aecs layout', 'aces layout', 'itpl main road'] },
  { name: 'Kundalahalli', zone: 'East', lat: 12.9675, lng: 77.7155, aliases: ['kundanhalli', 'kundalahalli gate'] },
  { name: 'Whitefield', zone: 'East', lat: 12.9698, lng: 77.7500, aliases: ['itpl', 'itpb', 'hope farm', 'hopefarm', 'kadugodi', 'nallurhalli', 'borewell road', 'immadihalli', 'channasandra whitefield', 'pattandur agrahara', 'vydehi', 'shantiniketan', 'dodsworth layout'] },
  { name: 'Hoodi', zone: 'East', lat: 12.9918, lng: 77.7161, aliases: ['hoodi circle', 'graphite india', 'seetharampalya', 'garudacharpalya'] },
  { name: 'Mahadevapura', zone: 'East', lat: 12.9912, lng: 77.6921, aliases: ['mahadevpura', 'doddanekundi', 'doddanekkundi', 'bagmane constellation'] },
  { name: 'KR Puram', zone: 'East', lat: 13.0085, lng: 77.6955, aliases: ['krishnarajapuram', 'k r puram', 'tc palya', 'ramamurthy nagar', 'tin factory', 'bhattarahalli', 'medahalli'] },
  { name: 'Varthur', zone: 'East', lat: 12.9406, lng: 77.7469, aliases: ['varthur road', 'gunjur', 'balagere'] },
  { name: 'Panathur', zone: 'East', lat: 12.9367, lng: 77.7056, aliases: ['panathur road', 'balagere road'] },
  { name: 'Kadubeesanahalli', zone: 'East', lat: 12.9410, lng: 77.6968, aliases: ['kadubisanahalli', 'prestige tech park', 'cessna business park'] },

  // South-East / ORR
  { name: 'Koramangala', zone: 'South-East', lat: 12.9352, lng: 77.6245, aliases: ['kormangala', 'sony world', 'forum mall', 'st bed', 's t bed', 'ejipura', 'koramangala 1st block', 'koramangala 4th block', 'koramangala 5th block', 'koramangala 6th block', 'koramangala 7th block', 'koramangala 8th block'] },
  { name: 'HSR Layout', zone: 'South-East', lat: 12.9121, lng: 77.6446, aliases: ['hsr', 'agara', '27th main hsr', 'sector 1 hsr', 'sector 2 hsr', 'sector 3 hsr', 'sector 6 hsr', 'sector 7 hsr', 'parangi palya', 'somasundarapalya'] },
  { name: 'Bellandur', zone: 'South-East', lat: 12.9260, lng: 77.6762, aliases: ['ecospace', 'embassy tech village', 'etv', 'ibblur', 'green glen layout', 'devarabisanahalli', 'devarabeesanahalli'] },
  { name: 'Sarjapur Road', zone: 'South-East', lat: 12.9102, lng: 77.6845, aliases: ['sarjapur', 'sarjapura', 'kaikondrahalli', 'kasavanahalli', 'kasavanhalli', 'carmelaram', 'doddakannelli', 'ambalipura', 'junnasandra', 'hosa road', 'kodathi'] },
  { name: 'Haralur', zone: 'South-East', lat: 12.9056, lng: 77.6611, aliases: ['haralur road', 'kudlu', 'kudlu gate'] },
  { name: 'BTM Layout', zone: 'South-East', lat: 12.9166, lng: 77.6101, aliases: ['btm', 'btm 1st stage', 'btm 2nd stage', 'madiwala', 'tavarekere', 'silk board', 'roopena agrahara'] },
  { name: 'Bommanahalli', zone: 'South-East', lat: 12.9030, lng: 77.6241, aliases: ['hongasandra', 'garvebhavipalya', 'begur', 'begur road', 'singasandra'] },
  { name: 'Electronic City', zone: 'South-East', lat: 12.8452, lng: 77.6602, aliases: ['ecity', 'e-city', 'electronic city phase 1', 'electronic city phase 2', 'neeladri', 'neeladri nagar', 'konappana agrahara', 'hebbagodi', 'chandapura', 'attibele'] },

  // South
  { name: 'Jayanagar', zone: 'South', lat: 12.9299, lng: 77.5838, aliases: ['jaya nagar', 'lalbagh', 'south end circle', 'madhavan park'] },
  { name: 'JP Nagar', zone: 'South', lat: 12.9063, lng: 77.5857, aliases: ['j p nagar', 'puttenahalli', 'sarakki', 'kothnur', 'arekere', 'hulimavu', 'bilekahalli'] },
  { name: 'Bannerghatta Road', zone: 'South', lat: 12.8895, lng: 77.5968, aliases: ['bg road', 'bannerghatta', 'iimb', 'meenkashi mall', 'gottigere', 'kalena agrahara'] },
  { name: 'Basavanagudi', zone: 'South', lat: 12.9406, lng: 77.5738, aliases: ['gandhi bazaar', 'nr colony', 'hanumanthnagar', 'bull temple road'] },
  { name: 'Banashankari', zone: 'South', lat: 12.9255, lng: 77.5468, aliases: ['bsk', 'kathriguppe', 'padmanabhanagar', 'uttarahalli', 'chikkalasandra', 'hosakerehalli'] },
  { name: 'Kanakapura Road', zone: 'South', lat: 12.8780, lng: 77.5495, aliases: ['konanakunte', 'thalaghattapura', 'yelachenahalli', 'doddakallasandra', 'vasanthapura'] },
  { name: 'Wilson Garden', zone: 'South', lat: 12.9482, lng: 77.5967, aliases: ['adugodi', 'lakkasandra', 'shanthinagar', 'shanti nagar'] },

  // Central
  { name: 'MG Road', zone: 'Central', lat: 12.9756, lng: 77.6066, aliases: ['mahatma gandhi road', 'brigade road', 'church street', 'cubbon park', 'ashok nagar'] },
  { name: 'Richmond Town', zone: 'Central', lat: 12.9660, lng: 77.6012, aliases: ['langford town', 'langford road', 'richmond circle', 'victoria layout', 'austin town', 'neelasandra'] },
  { name: 'Lavelle Road', zone: 'Central', lat: 12.9711, lng: 77.5973, aliases: ['vittal mallya road', 'ub city', 'kasturba road', 'residency road', 'st marks road'] },
  { name: 'Cunningham Road', zone: 'Central', lat: 12.9866, lng: 77.5949, aliases: ['vasanth nagar', 'vasanthnagar', 'palace road', 'high grounds', 'shivajinagar', 'shivaji nagar', 'infantry road', 'commercial street'] },
  { name: 'Frazer Town', zone: 'Central', lat: 12.9977, lng: 77.6135, aliases: ['pulakeshinagar', 'cox town', 'cooke town', 'benson town', 'richards town', 'cleveland town'] },

  // North
  { name: 'Hebbal', zone: 'North', lat: 13.0358, lng: 77.5970, aliases: ['hebbal flyover', 'bhuvaneshwari nagar', 'sanjay nagar', 'sanjaynagar', 'dollars colony'] },
  { name: 'RT Nagar', zone: 'North', lat: 13.0212, lng: 77.5966, aliases: ['r t nagar', 'ganganagar', 'sultanpalya', 'kaval byrasandra'] },
  { name: 'Nagavara', zone: 'North', lat: 13.0442, lng: 77.6215, aliases: ['manyata', 'manyata tech park', 'hbr layout', 'veerannapalya'] },
  { name: 'Thanisandra', zone: 'North', lat: 13.0593, lng: 77.6331, aliases: ['thanisandra main road', 'bhartiya city', 'jakkur', 'rachenahalli', 'arkavathy layout'] },
  { name: 'Hennur', zone: 'North', lat: 13.0444, lng: 77.6487, aliases: ['hennur road', 'hennur gardens', 'kothanur', 'horamavu', 'kalkere'] },
  { name: 'Kalyan Nagar', zone: 'North', lat: 13.0221, lng: 77.6410, aliases: ['kammanahalli', 'hrbr layout', 'banaswadi', 'omBR layout', 'ombr layout', 'lingarajapuram'] },
  { name: 'Yelahanka', zone: 'North', lat: 13.1007, lng: 77.5963, aliases: ['yelahanka new town', 'sahakar nagar', 'sahakarnagar', 'kodigehalli', 'vidyaranyapura', 'attur layout', 'kogilu'] },
  { name: 'Devanahalli', zone: 'North', lat: 13.2473, lng: 77.7139, aliases: ['kempegowda international airport', 'bagalur', 'yelahanka air force'] },

  // West & North-West
  { name: 'Malleswaram', zone: 'West', lat: 13.0055, lng: 77.5692, aliases: ['malleshwaram', 'sankey tank', 'seshadripuram', 'kumara park', 'sadashivanagar', 'sadashiva nagar', 'iisc'] },
  { name: 'Yeshwanthpur', zone: 'West', lat: 13.0250, lng: 77.5494, aliases: ['yeshwantpur', 'mathikere', 'peenya', 'jalahalli', 'goraguntepalya'] },
  { name: 'Rajajinagar', zone: 'West', lat: 12.9982, lng: 77.5530, aliases: ['rajaji nagar', 'mahalakshmi layout', 'basaveshwaranagar', 'basaveshwar nagar', 'nandini layout', 'orion mall'] },
  { name: 'Vijayanagar', zone: 'West', lat: 12.9707, lng: 77.5364, aliases: ['vijaya nagar', 'chandra layout', 'attiguppe', 'nagarbhavi', 'rajajinagar industrial', 'chord road'] },
  { name: 'Majestic', zone: 'West', lat: 12.9767, lng: 77.5713, aliases: ['gandhinagar bangalore', 'chickpet', 'chamrajpet', 'chamarajpet', 'ksr bengaluru', 'kempegowda'] },
  { name: 'RR Nagar', zone: 'West', lat: 12.9279, lng: 77.5150, aliases: ['rajarajeshwari nagar', 'kengeri', 'nayandahalli', 'mysore road'] },
];

// Build fast lookup patterns sorted longest-first to avoid partial alias shadowing
const ALIAS_INDEX = [];
for (const loc of LOCALITIES) {
  ALIAS_INDEX.push({ key: loc.name.toLowerCase(), loc });
  for (const alias of loc.aliases) {
    ALIAS_INDEX.push({ key: alias.toLowerCase(), loc });
  }
}
ALIAS_INDEX.sort((a, b) => b.key.length - a.key.length);

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const COMPILED_ALIASES = ALIAS_INDEX.map((entry) => ({
  ...entry,
  regex: new RegExp(`\\b${escapeRegex(entry.key)}\\b`, 'i'),
}));

const BANGALORE_PIN_REGEX = /\b(560\d{3}|5621\d{2})\b/;
const BANGALORE_WORD_REGEX = /\b(bangalore|bengaluru|blr|namma bengaluru|bangalorerentals)\b/i;

export function isWithinBengaluruBounds(lat, lng) {
  if (typeof lat !== 'number' || typeof lng !== 'number') return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  return (
    lat >= BENGALURU_BOUNDS.minLat &&
    lat <= BENGALURU_BOUNDS.maxLat &&
    lng >= BENGALURU_BOUNDS.minLng &&
    lng <= BENGALURU_BOUNDS.maxLng
  );
}

/**
 * Matches the best Bengaluru locality from arbitrary text.
 */
export function matchLocality(text) {
  if (!text) return null;
  const normalized = String(text).toLowerCase();
  for (const entry of COMPILED_ALIASES) {
    if (entry.regex.test(normalized)) {
      return entry.loc;
    }
  }
  return null;
}

/**
 * Strictly verifies whether a listing belongs to Bengaluru (Bangalore).
 * Returns { isBangalore, locality, zone, lat, lng, pincode, reason }.
 */
export function verifyBangaloreLocation(input = {}) {
  const cityField = String(input.city || '').trim().toLowerCase();
  const textParts = [
    input.locality,
    input.address,
    input.title,
    input.description,
    input.city,
    input.url,
  ]
    .filter(Boolean)
    .join(' ');
  const lowerText = textParts.toLowerCase();

  // 1. Explicit non-Bangalore city field rejects immediately (unless it's a Bengaluru locality/word)
  if (cityField) {
    const isExplicitBangaloreCity =
      /\b(bangalore|bengaluru|blr)\b/i.test(cityField) || Boolean(matchLocality(cityField));
    if (!isExplicitBangaloreCity) {
      return {
        isBangalore: false,
        locality: null,
        zone: null,
        lat: null,
        lng: null,
        pincode: null,
        reason: `Explicit non-Bangalore city field: "${input.city}"`,
      };
    }
  }

  // 2. If coordinates exist, validate bounding box (allow Devanahalli airport corridor slightly north up to 13.28)
  const hasCoords =
    typeof input.lat === 'number' &&
    typeof input.lng === 'number' &&
    Number.isFinite(input.lat) &&
    Number.isFinite(input.lng);

  if (hasCoords) {
    const inExtendedNorth =
      input.lat >= BENGALURU_BOUNDS.minLat &&
      input.lat <= 13.28 &&
      input.lng >= BENGALURU_BOUNDS.minLng &&
      input.lng <= BENGALORE_EXTENDED_MAX_LNG();
    if (!inExtendedNorth) {
      return {
        isBangalore: false,
        locality: null,
        zone: null,
        lat: input.lat,
        lng: input.lng,
        pincode: null,
        reason: `Coordinates (${input.lat}, ${input.lng}) outside Bengaluru bounds`,
      };
    }
  }

  // 3. Match locality, Bangalore pincode, and Bangalore keyword
  const matchedLoc = matchLocality(
    [input.locality, input.address, input.title, input.description].filter(Boolean).join(' ')
  );
  const pinMatch = textParts.match(BANGALORE_PIN_REGEX);
  const hasBangaloreWord = BANGALORE_WORD_REGEX.test(lowerText) || Boolean(input.assumedBangaloreSource);

  // 4. Reject if title/address explicitly mentions another Indian city without a Bangalore locality/word
  const mentionsOtherCity = OTHER_CITIES.some((c) => new RegExp(`\\b${escapeRegex(c)}\\b`, 'i').test(lowerText));
  if (mentionsOtherCity && !matchedLoc && !BANGALORE_WORD_REGEX.test(lowerText) && !pinMatch) {
    return {
      isBangalore: false,
      locality: null,
      zone: null,
      lat: null,
      lng: null,
      pincode: null,
      reason: 'Mentions another city without Bangalore locality or keyword',
    };
  }

  // Even if `assumedBangaloreSource` (like r/bangalorerentals), reject if title/city clearly advertises another city & no Bangalore locality
  if (mentionsOtherCity && !matchedLoc && !pinMatch && !BANGALORE_WORD_REGEX.test([input.title, input.address, input.locality].join(' '))) {
    return {
      isBangalore: false,
      locality: null,
      zone: null,
      lat: null,
      lng: null,
      pincode: null,
      reason: 'Other city referenced in listing without matching Bangalore locality',
    };
  }

  if (matchedLoc || pinMatch || hasBangaloreWord || hasCoords) {
    return {
      isBangalore: true,
      locality: matchedLoc ? matchedLoc.name : cleanFallbackLocality(input.locality) || 'Bengaluru (General)',
      zone: matchedLoc ? matchedLoc.zone : 'Bengaluru',
      lat: hasCoords ? input.lat : matchedLoc ? matchedLoc.lat : BENGALURU_CENTER.lat,
      lng: hasCoords ? input.lng : matchedLoc ? matchedLoc.lng : BENGALURU_CENTER.lng,
      pincode: pinMatch ? pinMatch[1] : null,
      reason: matchedLoc
        ? `Matched locality: ${matchedLoc.name}`
        : pinMatch
          ? `Matched Bengaluru pincode: ${pinMatch[1]}`
          : hasCoords
            ? 'Within Bengaluru geo bounds'
            : 'Matched Bengaluru keyword/source',
    };
  }

  return {
    isBangalore: false,
    locality: null,
    zone: null,
    lat: null,
    lng: null,
    pincode: null,
    reason: 'No Bengaluru locality, pincode, coordinate, or keyword matched',
  };
}

function BENGALORE_EXTENDED_MAX_LNG() {
  return BENGALURU_BOUNDS.maxLng;
}

function cleanFallbackLocality(val) {
  if (!val) return null;
  const cleaned = String(val).replace(/\s+/g, ' ').trim();
  if (!cleaned || cleaned.length > 50) return null;
  return cleaned;
}
