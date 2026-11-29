/**
 * Optional local Playwright extractor for authenticated or JS-gated sources
 * (Facebook Marketplace, Facebook Groups, Instagram, or WAF-protected portals).
 *
 * Usage (after `npm install playwright` locally):
 *   node tools/browser-extract.mjs --source facebook_groups --url "https://www.facebook.com/groups/flatsandflatmatesbangalore/"
 *   node tools/browser-extract.mjs --source facebook_marketplace --url "https://www.facebook.com/marketplace/bangalore/propertyrentals"
 *   node tools/browser-extract.mjs --source instagram --url "https://www.instagram.com/explore/tags/bangalorerentals/"
 *
 * Uses a persistent local Chrome profile (`./playwright-state`) so you only sign in once,
 * extracts visible Bengaluru rental posts into `data/imports/`, and then `npm run scrape`
 * ingests, geo-filters, deduplicates, and updates `docs/data/listings.json`.
 */

import fs from 'node:fs/promises';
import path from 'node:path';

function parseCliArgs(argv) {
  const args = { source: 'facebook_groups', url: '', scrollCount: 5 };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--source') args.source = argv[++i];
    else if (argv[i] === '--url') args.url = argv[++i];
    else if (argv[i] === '--scrolls') args.scrollCount = Number(argv[++i]) || 5;
  }
  return args;
}

async function main() {
  const { source, url, scrollCount } = parseCliArgs(process.argv);
  if (!url) {
    console.error('Please pass --url "<target_url>"');
    process.exit(1);
  }

  let playwright;
  try {
    playwright = await import('playwright');
  } catch {
    console.error('Playwright is not installed. Run `npm install --no-save playwright` locally first.');
    process.exit(1);
  }

  const stateDir = path.resolve(process.cwd(), 'playwright-state');
  const context = await playwright.chromium.launchPersistentContext(stateDir, {
    headless: false,
    viewport: { width: 1280, height: 900 },
  });

  const page = context.pages()[0] || (await context.newPage());
  console.log(`Opening ${url}... Sign in manually if prompted, then wait.`);
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(5000);

  for (let s = 0; s < scrollCount; s++) {
    await page.evaluate(() => window.scrollBy(0, window.innerHeight * 1.5));
    await page.waitForTimeout(2000);
  }

  const extracted = await page.evaluate((src) => {
    const cards = Array.from(document.querySelectorAll('article, [role="article"], a[href*="/marketplace/item/"]'));
    const seen = new Set();
    const out = [];

    for (const el of cards) {
      const text = (el.innerText || '').trim();
      if (text.length < 25) continue;
      const anchor = el.tagName === 'A' ? el : el.querySelector('a[href]');
      const href = anchor ? anchor.href : window.location.href;
      if (seen.has(text.slice(0, 80))) continue;
      seen.add(text.slice(0, 80));

      const imgEl = el.querySelector('img[src]');
      out.push({
        source: src,
        title: text.split('\n')[0].slice(0, 140),
        description: text.slice(0, 1000),
        url: href,
        images: imgEl ? [imgEl.src] : [],
        postedAt: new Date().toISOString(),
      });
    }
    return out;
  }, source);

  const outFile = path.resolve(process.cwd(), 'data/imports', `${source}-${Date.now()}.json`);
  await fs.mkdir(path.dirname(outFile), { recursive: true });
  await fs.writeFile(outFile, JSON.stringify({ listings: extracted }, null, 2));
  console.log(`Saved ${extracted.length} raw posts to ${outFile}`);
  console.log('Run `npm run scrape` next to filter to Bengaluru, deduplicate, and update the website.');

  await context.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
