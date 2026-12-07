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
import { collectSquareYards } from '../src/collectors/squareyards.js';
import { collectFlatMate } from '../src/collectors/flatmate.js';
import { collectTelegram } from '../src/collectors/telegram.js';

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

  it('skips Facebook and Instagram cleanly without paid APIs, and parses free bridge feeds when configured', async () => {
    const skippedFb = await collectFacebook({}, {});
    const skippedIg = await collectInstagram({}, {});
    assert.equal(skippedFb.status, 'skipped');
    assert.equal(skippedIg.status, 'skipped');

    const jsonFeed = JSON.stringify({
      items: [
        {
          id: 'fb1',
          title: '1BHK in Indiranagar 100ft road - Rent 26k',
          content_text: 'Semi-furnished, no brokerage',
          url: 'https://facebook.com/marketplace/item/1',
        },
      ],
    });

    const fbWithBridge = await collectFacebook(
      {
        feeds: [{ label: 'FB Bridge', url: 'https://rss.local/fb', source: 'facebook_marketplace' }],
      },
      { fetchImpl: async () => mockHtmlResponse(jsonFeed) }
    );
    assert.equal(fbWithBridge.status, 'ok');
    assert.equal(fbWithBridge.accepted, 1);
    assert.equal(fbWithBridge.items[0].source, 'facebook_marketplace');
    assert.equal(fbWithBridge.items[0].locality, 'Indiranagar');
  });

  it('collects public Telegram channel previews without bot tokens', async () => {
    const tgHtml = `
      <div class="tgme_widget_message_wrap" data-post="blrflats/101">
        <div class="tgme_widget_message_photo_wrap" style="background-image:url('https://cdn.example/flat.jpg')"></div>
        <div class="tgme_widget_message_text">2BHK available in Koramangala 4th Block<br/>Rent 38k, zero brokerage</div>
        <a class="tgme_widget_message_date" href="https://t.me/blrflats/101"><time datetime="2026-11-29T08:00:00+00:00">08:00</time></a>
      </div>
      <div class="tgme_widget_message_wrap" data-post="blrflats/102">
        <div class="tgme_widget_message_text">1BHK in Bandra Mumbai for rent 50k</div>
      </div>
    `;
    const tgRes = await collectTelegram(
      { channels: ['blrflats'] },
      { fetchImpl: async () => mockHtmlResponse(tgHtml), skipDelay: true }
    );
    assert.equal(tgRes.status, 'ok');
    assert.equal(tgRes.accepted, 1);
    assert.equal(tgRes.rejectedNonBangalore, 1);
    assert.equal(tgRes.items[0].locality, 'Koramangala');
    assert.equal(tgRes.items[0].rent, 38000);
    assert.deepEqual(tgRes.items[0].images, ['https://cdn.example/flat.jpg']);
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

  it('falls back to Reddit RSS and Arctic Shift when old.reddit.com returns 403', async () => {
    const rssXml = `
      <feed>
        <entry>
          <id>rss1</id>
          <title>1BHK in Bellandur near Ecospace, Rent 25k</title>
          <content>Semi-furnished 700 sqft flat</content>
          <link href="https://www.reddit.com/r/bangalorerentals/comments/rss1/" />
          <updated>2026-11-29T05:00:00Z</updated>
        </entry>
      </feed>
    `;
    const rssRes = await collectReddit(
      { subreddits: ['bangalorerentals'] },
      {
        fetchImpl: async (url) => {
          if (url.includes('old.reddit.com')) {
            return { ok: false, status: 403, statusText: 'Forbidden', headers: new Map() };
          }
          if (url.includes('.rss')) {
            return mockHtmlResponse(rssXml);
          }
          return mockJsonResponse({ data: [] });
        },
        skipDelay: true,
      }
    );
    assert.equal(rssRes.status, 'ok');
    assert.equal(rssRes.accepted, 1);
    assert.equal(rssRes.items[0].locality, 'Bellandur');

    const fetchImpl = async (url) => {
      if (url.includes('old.reddit.com') || url.includes('.rss')) {
        return { ok: false, status: 403, statusText: 'Forbidden', headers: new Map() };
      }
      return mockJsonResponse({
        data: [
          {
            id: 'as1',
            title: 'Master bedroom in 2BHK Kasavanhalli, Rent 21k',
            selftext: '1400 sqft apartment near Sarjapur Road',
            author: 'blr_user',
            created_utc: 1795920000,
          },
        ],
      });
    };

    const res = await collectReddit(
      { subreddits: ['bangalorerentals'] },
      { fetchImpl, skipDelay: true }
    );
    assert.equal(res.status, 'ok');
    assert.equal(res.accepted, 1);
    assert.equal(res.items[0].locality, 'Sarjapur Road');
    assert.equal(res.items[0].areaSqft, 1400);
  });

  it('collects SquareYards Apartment + RentAction pairs and FlatMate.in Next.js data', async () => {
    const syHtml = `
      <html><head>
      <script type="application/ld+json">{"@type":"Apartment","name":"2 BHK Flat for Rent in Thanisandra Main Road, Bangalore","description":"Semi-furnished","floorSize":"1100","geo":{"latitude":13.08,"longitude":77.64},"address":{"streetAddress":"Thanisandra Main Road","addressLocality":"Bangalore"},"url":"https://www.squareyards.com/rental-2-bhk/1","image":"https://img.squareyards.com/1.jpg"}</script>
      <script type="application/ld+json">{"@type":"RentAction","price":"32000","url":"https://www.squareyards.com/rental-2-bhk/1","location":{"address":{"streetAddress":"Thanisandra Main Road","addressLocality":"Bangalore"}}}</script>
      </head><body>${'x'.repeat(250)}</body></html>
    `;
    const syRes = await collectSquareYards(
      { maxPages: 1 },
      { fetchImpl: async () => mockHtmlResponse(syHtml), skipDelay: true }
    );
    assert.equal(syRes.status, 'ok');
    assert.equal(syRes.accepted, 1);
    assert.equal(syRes.items[0].rent, 32000);
    assert.equal(syRes.items[0].areaSqft, 1100);
    assert.equal(syRes.items[0].locality, 'Thanisandra');

    const fmHtml = `<html><head><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
      props: {
        pageProps: {
          serverData: [
            { id: 'fm1', name: 'Ananya', address: 'Richmond Town, Bengaluru, Karnataka', partnerGender: 'Female', rent: '23000', images: [] },
            { id: 'fm2', name: 'Low', address: 'Bengaluru', partnerGender: 'Any', rent: '100', images: [] },
          ],
        },
      },
    })}</script></head><body></body></html>`;
    const fmRes = await collectFlatMate(
      { maxItems: 10 },
      { fetchImpl: async () => mockHtmlResponse(fmHtml) }
    );
    assert.equal(fmRes.status, 'ok');
    assert.equal(fmRes.accepted, 1);
    assert.equal(fmRes.items[0].locality, 'Richmond Town');
    assert.equal(fmRes.items[0].rent, 23000);
  });
});
