import { runPortalCollector } from './portal-common.js';

const NINETYNINE_URLS = [
  'https://www.99acres.com/property-for-rent-in-bangalore-ffid',
  'https://www.99acres.com/property-for-rent-in-bangalore-ffid-page-2',
];

export async function collectNinetyNineAcres(config = {}, deps = {}) {
  return runPortalCollector({
    source: 'ninetynineacres',
    label: '99acres',
    urls: NINETYNINE_URLS,
    config,
    deps,
  });
}
