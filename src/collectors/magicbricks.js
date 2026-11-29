import { runPortalCollector } from './portal-common.js';

const MAGICBRICKS_URLS = [
  'https://www.magicbricks.com/property-for-rent/residential-real-estate?bedroom=1,2,3,4&proptype=Multistorey-Apartment,Builder-Floor-Apartment,Penthouse,Studio-Apartment,Residential-House,Villa&cityName=Bangalore',
  'https://www.magicbricks.com/flats-for-rent-in-bangalore-pppfr/page-2',
];

export async function collectMagicBricks(config = {}, deps = {}) {
  return runPortalCollector({
    source: 'magicbricks',
    label: 'MagicBricks',
    urls: MAGICBRICKS_URLS,
    config,
    deps,
    customExtractor: extractMagicBricksCards,
  });
}

export function extractMagicBricksCards(html) {
  const items = [];
  const chunks = String(html || '').split(/<div[^>]*class=["'][^"']*mb-srp__card\b[^"']*["'][^>]*>/i).slice(1);

  for (const chunk of chunks) {
    const titleMatch = chunk.match(/class=["'][^"']*mb-srp__card--title[^"']*["'][^>]*>([\s\S]*?)<\/h2>/i);
    if (!titleMatch) continue;
    const title = stripTags(titleMatch[1]);

    const priceMatch = chunk.match(/class=["'][^"']*mb-srp__card__price--amount[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    const rent = priceMatch ? stripTags(priceMatch[1]) : null;

    const urlMatch = chunk.match(/href=["']([^"']*propertyDetails[^"']+)["']/i);
    const rawUrl = urlMatch ? urlMatch[1].replace(/&amp;/g, '&') : '';
    const url = rawUrl
      ? rawUrl.startsWith('http')
        ? rawUrl
        : `https://www.magicbricks.com${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`
      : '';

    const idMatch = chunk.match(/id=["']propertiesAction([^"']+)["']/i) || rawUrl.match(/id=([^&]+)/i);
    const externalId = idMatch ? idMatch[1] : url || title;

    const imgMatch = chunk.match(/<img[^>]*src=["']([^"']+)["'][^>]*class=["'][^"']*mb-srp__card__photo__fig--graphic/i);
    const societyMatch = chunk.match(/class=["'][^"']*mb-srp__card__society--name[^"']*["'][^>]*>([\s\S]*?)<\/a>/i);
    const descMatch = chunk.match(/class=["'][^"']*mb-srp__card--desc--text[^"']*["'][^>]*>([\s\S]*?)<\/p>/i);

    items.push({
      externalId,
      title,
      description: [societyMatch ? `Society: ${stripTags(societyMatch[1])}` : '', descMatch ? stripTags(descMatch[1]) : '']
        .filter(Boolean)
        .join(' | '),
      rent,
      url,
      images: imgMatch ? [imgMatch[1]] : [],
      city: 'Bangalore',
    });
  }

  return items;
}

function stripTags(s) {
  return String(s || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
