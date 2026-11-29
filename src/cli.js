import fs from 'node:fs/promises';
import path from 'node:path';
import { runPipeline, loadConfig } from './core/pipeline.js';

function parseArgs(argv) {
  const args = { command: argv[2] || 'run', dryRun: false, sources: null, includeSamples: false };
  for (const token of argv.slice(3)) {
    if (token === '--dry-run') args.dryRun = true;
    else if (token === '--include-samples') args.includeSamples = true;
    else if (token.startsWith('--sources=')) {
      args.sources = token.slice('--sources='.length).split(',').map((s) => s.trim()).filter(Boolean);
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv);
  const rootDir = process.cwd();

  if (args.command === 'validate') {
    await loadConfig(rootDir);
    const listingsRaw = await fs.readFile(path.resolve(rootDir, 'docs/data/listings.json'), 'utf8');
    const parsed = JSON.parse(listingsRaw);
    if (!Array.isArray(parsed.listings)) {
      throw new Error('docs/data/listings.json must contain a listings array');
    }
    console.log(`Validated config and ${parsed.listings.length} Bengaluru listings.`);
    return;
  }

  if (args.command === 'run') {
    const { status } = await runPipeline({
      rootDir,
      dryRun: args.dryRun,
      sources: args.sources,
      includeSamples: args.includeSamples,
    });

    console.log(`\nBangalore Rent Radar — Pipeline Complete (${args.dryRun ? 'DRY RUN' : 'SAVED'})`);
    console.log(`Updated: ${status.updatedAt}`);
    console.log(`New Bengaluru listings accepted: ${status.incomingAccepted}`);
    console.log(`Total active listings: ${status.totalActiveListings}\n`);
    for (const c of status.collectors) {
      console.log(`  [${c.status.toUpperCase()}] ${c.label}: ${c.accepted}/${c.fetchedRaw} accepted (${c.message})`);
    }
    return;
  }

  console.error(`Unknown command: ${args.command}. Use 'run' or 'validate'.`);
  process.exitCode = 1;
}

main().catch((err) => {
  console.error('Pipeline error:', err);
  process.exitCode = 1;
});
