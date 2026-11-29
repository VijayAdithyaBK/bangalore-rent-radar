import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { collectReddit } from '../src/collectors/reddit.js';
import { collectNoBroker } from '../src/collectors/nobroker.js';
import { collectOlx } from '../src/collectors/olx.js';
import { collectMagicBricks } from '../src/collectors/magicbricks.js';
import { collectFacebook } from '../src/collectors/facebook.js';
import { collectInstagram } from '../src/collectors/instagram.js';
import { collectRssFeeds } from '../src/collectors/generic-rss.js';
import { collectLocalImports } from '../src/collectors/local-import.js';

function mockJsonResponse(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: 'OK',
    headers: new Map(),
    json: async () => payload,
    text: async () => JSON.stringify(payload),
  };
}

function mockHtmlResponse(html, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: 'OK',
    headers: new Map(),
    text: async () => html,
    json: async () => ({}),
  };
}

describe('Multi-source collectors', () => {
  it('collects and filters Reddit posts strictly to Bengaluru', async () => {
    const fetchImpl = async () =>
      mockJsonResponse({
        data: {
          children: [
            {
              data: {
                id: 'r1',
                title: '2BHK available in Whitefield near ITPL, rent 32k',
                selftext: 'Deposit 1L, semi-furnished, direct owner.',
                permalink: '/r/bangalorerentals/comments/r1/test/',
                author: 'blr_owner',
                created_utc: 1795800000,
              },
            },
            {
              data: {
                id: 'r2',
                title: '1BHK in Powai Mumbai for rent',
                selftext: 'Rent 40k in Mumbai',
                permalink: '/r/bangalorerentals/comments/r2/mumbai/',
                author: 'other',
                created_utc: 1795800000,
              },
            },
          ],
        },
      });

    const res = await collectReddit(
      { subreddits: ['bangalorerentals'] },
      { fetchImpl, skipDelay: true }
    );
    assert.equal(res.status, 'ok');
    assert.equal(res.accepted, 1);
    assert.equal(res.rejectedNonBangalore, 1);
    assert.equal(res.items[0].locality, 'Whitefield');
    assert.equal(res.items[0].rent, 32000);
  });

  it('collects NoBroker listings from API payload', async () => {
    let calls = 0;
    const fetchImpl = async () => {
      calls++;
      if (calls > 1) return mockJsonResponse({ data: [] });
      return mockJsonResponse({
        data: [
          {
            id: 'nb123',
            city: 'bangalore',
            propertyTitle: '2 BHK Flat in HSR Layout',
            typeDesc: '2 BHK',
            rent: 34000,
            deposit: 120000,
            locality: 'HSR Layout',
            furnishingDesc: 'Semi-Furnished',
            latitude: 12.9121,
            longitude: 77.6446,
            detailUrl: '/property/nb123',
            activationDate: 1795800000000,
          },
        ],
      });
    };

    const res = await collectNoBroker({ maxPages: 2 }, { fetchImpl, skipDelay: true });
    assert.equal(res.status, 'ok');
    assert.equal(res.accepted, 1);
    assert.equal(res.items[0].brokerage, 'No Brokerage / Owner');
    assert.equal(res.items[0].locality, 'HSR Layout');
  });

  it('extracts JSON-LD listings from SSR portals like MagicBricks', async () => {
    const html = `
      <html><head>
      <script type="application/ld+json">
        {
          "@type": "Apartment",
          "name": "3BHK Flat for Rent in Jayanagar 4th Block",
          "description": "Rent 55000, semi-furnished",
          "url": "/propertyDetails/mb-99",
          "offers": { "price": 55000 },
          "address": { "addressLocality": "Jayanagar", "addressRegion": "Bangalore" }
        }
      </script>
      </head><body>${'x'.repeat(250)}</body></html>
    `;
    const res = await collectMagicBricks(
      { maxPages: 1 },
      { fetchImpl: async () => mockHtmlResponse(html), skipDelay: true }
    );
    assert.equal(res.status, 'ok');
    assert.equal(res.accepted, 1);
    assert.equal(res.items[0].locality, 'Jayanagar');
    assert.equal(res.items[0].rent, 55000);
  });

  it('reports WAF block gracefully for OLX 403', async () => {
    const res = await collectOlx(
      { maxPages: 1 },
      {
        fetchImpl: async () => ({ ok: false, status: 403, statusText: 'Forbidden', headers: new Map() }),
        skipDelay: true,
      }
    );
    assert.equal(res.status, 'blocked');
    assert.equal(res.accepted, 0);
  });

  it('skips Facebook and Instagram cleanly when APIFY_TOKEN is absent, and parses when provided', async () => {
    const skippedFb = await collectFacebook({}, { env: {} });
    const skippedIg = await collectInstagram({}, { env: {} });
    assert.equal(skippedFb.status, 'skipped');
    assert.equal(skippedIg.status, 'skipped');

    const fbWithToken = await collectFacebook(
      {
        marketplaceSearchUrls: ['https://facebook.com/marketplace/bangalore/propertyrentals'],
        groupUrls: [],
      },
      {
        env: { APIFY_TOKEN: 'test-token' },
        fetchImpl: async () =>
          mockJsonResponse([
            {
              id: 'fb1',
              marketplace_listing_title: '1BHK in Indiranagar 100ft road',
              listing_price: { amount: 26000 },
              url: 'https://facebook.com/marketplace/item/1',
            },
          ]),
      }
    );
    assert.equal(fbWithToken.status, 'ok');
    assert.equal(fbWithToken.accepted, 1);
    assert.equal(fbWithToken.items[0].locality, 'Indiranagar');
  });

  it('collects custom RSS feeds and local sample social imports', async () => {
    const rssXml = `
      <rss><channel>
        <item>
          <title>2BHK in Bellandur near Ecospace - Rent 36k</title>
          <description>No brokerage, immediate move in</description>
          <link>https://t.me/blr_flats/101</link>
          <pubDate>Sat, 28 Nov 2026 10:00:00 GMT</pubDate>
        </item>
      </channel></rss>
    `;
    const rssRes = await collectRssFeeds(
      { feeds: [{ label: 'Telegram Bridge', url: 'https://rss.example/blr' }] },
      { fetchImpl: async () => mockHtmlResponse(rssXml) }
    );
    assert.equal(rssRes.accepted, 1);
    assert.equal(rssRes.items[0].locality, 'Bellandur');

    const importRes = await collectLocalImports(
      { directory: 'data/imports' },
      { rootDir: path.resolve(process.cwd()), includeSamples: true }
    );
    assert.equal(importRes.status, 'ok');
    assert.equal(importRes.accepted, 3);
  });
});
