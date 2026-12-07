import fs from 'node:fs/promises';
import path from 'node:path';
import { mergeAndDeduplicate } from './dedupe.js';
import { collectReddit } from '../collectors/reddit.js';
import { collectNoBroker } from '../collectors/nobroker.js';
import { collectMagicBricks } from '../collectors/magicbricks.js';
import { collectNinetyNineAcres } from '../collectors/ninetynineacres.js';
import { collectHousing } from '../collectors/housing.js';
import { collectOlx } from '../collectors/olx.js';
import { collectSquareYards } from '../collectors/squareyards.js';
import { collectFlatMate } from '../collectors/flatmate.js';
import { collectFacebook } from '../collectors/facebook.js';
import { collectInstagram } from '../collectors/instagram.js';
import { collectRssFeeds } from '../collectors/generic-rss.js';
import { collectTelegram } from '../collectors/telegram.js';
import { collectLocalImports } from '../collectors/local-import.js';

export const COLLECTOR_REGISTRY = {
  reddit: collectReddit,
  nobroker: collectNoBroker,
  magicbricks: collectMagicBricks,
  ninetynineacres: collectNinetyNineAcres,
  housing: collectHousing,
  olx: collectOlx,
  squareyards: collectSquareYards,
  flatmate: collectFlatMate,
  facebook: collectFacebook,
  instagram: collectInstagram,
  telegram: collectTelegram,
  rss: collectRssFeeds,
  localImport: collectLocalImports,
};

export async function loadConfig(rootDir) {
  const configPath = path.resolve(rootDir, 'config/sources.json');
  const raw = await fs.readFile(configPath, 'utf8');
  return JSON.parse(raw);
}

export async function readExistingListings(listingsPath) {
  try {
    const raw = await fs.readFile(listingsPath, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed.listings) ? parsed.listings : [];
  } catch {
    return [];
  }
}

/**
 * Runs configured collectors, filters strictly to Bengaluru, deduplicates with
 * retained history, and writes `docs/data/listings.json` + `docs/data/status.json`.
 */
export async function runPipeline(options = {}) {
  const rootDir = options.rootDir || process.cwd();
  const dryRun = Boolean(options.dryRun);
  const onlySources = options.sources ? new Set(options.sources) : null;
  const collectors = options.collectors || COLLECTOR_REGISTRY;
  const config = options.config || (await loadConfig(rootDir));

  const listingsPath = path.resolve(rootDir, 'docs/data/listings.json');
  const statusPath = path.resolve(rootDir, 'docs/data/status.json');

  const sourceConfigs = config.sources || {};
  const entries = Object.entries(collectors).filter(([name]) => !onlySources || onlySources.has(name));

  const collectorResults = await Promise.all(
    entries.map(async ([name, fn]) => {
      try {
        return await fn(sourceConfigs[name] || {}, {
          rootDir,
          fetchImpl: options.fetchImpl,
          env: options.env,
          skipDelay: options.skipDelay,
          includeSamples: options.includeSamples,
        });
      } catch (err) {
        return {
          source: name,
          label: name,
          status: 'error',
          fetchedRaw: 0,
          accepted: 0,
          rejectedNonBangalore: 0,
          message: err.message,
          ranAt: new Date().toISOString(),
          items: [],
        };
      }
    })
  );

  const incoming = collectorResults.flatMap((r) => r.items || []);
  const existing = await readExistingListings(listingsPath);

  const mergedListings = mergeAndDeduplicate(incoming, existing, {
    retentionDays: config.retentionDays || 21,
    maxListings: config.maxListings || 1500,
    now: options.now,
  });

  const summary = buildStatusSummary(collectorResults, mergedListings, incoming.length);

  if (!dryRun) {
    await fs.mkdir(path.dirname(listingsPath), { recursive: true });
    await fs.writeFile(
      listingsPath,
      JSON.stringify(
        {
          city: 'Bengaluru',
          updatedAt: summary.updatedAt,
          totalListings: mergedListings.length,
          listings: mergedListings,
        },
        null,
        2
      )
    );
    await fs.writeFile(statusPath, JSON.stringify(summary, null, 2));
  }

  return {
    listings: mergedListings,
    status: summary,
  };
}

function buildStatusSummary(collectorResults, mergedListings, incomingCount) {
  const bySourceCounts = {};
  const byZoneCounts = {};
  for (const item of mergedListings) {
    bySourceCounts[item.sourceLabel || item.source] = (bySourceCounts[item.sourceLabel || item.source] || 0) + 1;
    byZoneCounts[item.zone || 'Bengaluru'] = (byZoneCounts[item.zone || 'Bengaluru'] || 0) + 1;
  }

  return {
    city: 'Bengaluru',
    updatedAt: new Date().toISOString(),
    incomingAccepted: incomingCount,
    totalActiveListings: mergedListings.length,
    bySourceCounts,
    byZoneCounts,
    collectors: collectorResults.map(({ items, ...meta }) => meta),
  };
}
