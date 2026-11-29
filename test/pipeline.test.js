import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { runPipeline } from '../src/core/pipeline.js';
import { createCollectorResult } from '../src/collectors/base.js';
import { normalizeListing } from '../src/core/schema.js';

describe('End-to-end Bengaluru pipeline', () => {
  it('merges collector outputs, filters non-Bangalore items, and writes docs/data files', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'blr-radar-'));

    try {
      const fakeCollectors = {
        reddit: async () => {
          const res = createCollectorResult('reddit', 'Reddit');
          const ok = normalizeListing({
            source: 'reddit',
            sourceLabel: 'Reddit r/bangalorerentals',
            externalId: 'p1',
            title: '2BHK in Koramangala 6th Block, Rent 40k',
            url: 'https://reddit.com/p1',
            postedAt: '2026-11-28T10:00:00Z',
          });
          const rejected = normalizeListing({
            source: 'reddit',
            sourceLabel: 'Reddit',
            externalId: 'p2',
            title: '2BHK in Madhapur Hyderabad, Rent 30k',
            url: 'https://reddit.com/p2',
          });
          res.fetchedRaw = 2;
          if (ok.accepted) {
            res.accepted = 1;
            res.items.push(ok.listing);
          }
          if (!rejected.accepted) res.rejectedNonBangalore = 1;
          return res;
        },
        nobroker: async () => {
          const res = createCollectorResult('nobroker', 'NoBroker');
          const ok = normalizeListing({
            source: 'nobroker',
            sourceLabel: 'NoBroker',
            externalId: 'nb1',
            title: '1BHK in Indiranagar',
            rent: 24000,
            url: 'https://nobroker.in/nb1',
            city: 'Bangalore',
            postedAt: '2026-11-28T12:00:00Z',
          });
          res.fetchedRaw = 1;
          res.accepted = 1;
          res.items.push(ok.listing);
          return res;
        },
      };

      const { listings, status } = await runPipeline({
        rootDir: tmpDir,
        collectors: fakeCollectors,
        config: { retentionDays: 21, maxListings: 100, sources: {} },
        now: new Date('2026-11-29T00:00:00Z'),
      });

      assert.equal(listings.length, 2);
      assert.equal(status.city, 'Bengaluru');
      assert.equal(status.totalActiveListings, 2);

      const savedListings = JSON.parse(
        await fs.readFile(path.join(tmpDir, 'docs/data/listings.json'), 'utf8')
      );
      const savedStatus = JSON.parse(
        await fs.readFile(path.join(tmpDir, 'docs/data/status.json'), 'utf8')
      );

      assert.equal(savedListings.listings.length, 2);
      assert.equal(savedStatus.collectors.length, 2);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});
