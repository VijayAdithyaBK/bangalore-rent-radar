import { runPortalCollector } from './portal-common.js';

const HOUSING_URLS = [
  'https://housing.com/rent/flats-for-rent-in-bengaluru-karnataka-P38f9y948',
  'https://housing.com/rent/flats-for-rent-in-bengaluru-karnataka-P38f9y948?page=2',
];

export async function collectHousing(config = {}, deps = {}) {
  return runPortalCollector({
    source: 'housing',
    label: 'Housing.com',
    urls: HOUSING_URLS,
    config,
    deps,
  });
}
