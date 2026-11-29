import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mergeAndDeduplicate } from '../src/core/dedupe.js';

describe('Listing deduplication and retention', () => {
  const now = new Date('2026-11-29T00:00:00Z');

  it('deduplicates identical URLs and prefers richer listing', () => {
    const sparse = {
      id: '1',
      source: 'reddit',
      sourceLabel: 'Reddit',
      title: '2BHK in HSR',
      url: 'https://example.com/listing/1?utm_source=test',
      locality: 'HSR Layout',
      rent: null,
      postedAt: '2026-11-28T10:00:00Z',
    };
    const rich = {
      id: '2',
      source: 'reddit',
      sourceLabel: 'Reddit',
      title: '2BHK in HSR Layout Sector 2',
      description: 'Spacious 2BHK semi-furnished flat near Agara lake with covered parking.',
      url: 'https://example.com/listing/1',
      locality: 'HSR Layout',
      rent: 32000,
      deposit: 100000,
      images: ['https://example.com/a.jpg'],
      postedAt: '2026-11-28T10:00:00Z',
    };

    const merged = mergeAndDeduplicate([sparse], [rich], { now });
    assert.equal(merged.length, 1);
    assert.equal(merged[0].id, '2');
  });

  it('deduplicates cross-posted listings by content fingerprint and records alsoSeenOn', () => {
    const a = {
      id: 'a',
      source: 'nobroker',
      sourceLabel: 'NoBroker',
      title: '2BHK Semi Furnished Flat in Bellandur',
      locality: 'Bellandur',
      propertyType: '2 BHK',
      rent: 35000,
      url: 'https://nobroker.in/a',
      postedAt: '2026-11-28T12:00:00Z',
    };
    const b = {
      id: 'b',
      source: 'olx',
      sourceLabel: 'OLX',
      title: '2BHK Semi Furnished Flat in Bellandur',
      locality: 'Bellandur',
      propertyType: '2 BHK',
      rent: 35200,
      url: 'https://olx.in/b',
      postedAt: '2026-11-28T11:00:00Z',
    };

    const merged = mergeAndDeduplicate([a, b], [], { now });
    assert.equal(merged.length, 1);
    assert.ok(merged[0].alsoSeenOn?.includes('OLX'));
  });

  it('prunes listings older than retentionDays', () => {
    const oldItem = {
      id: 'old',
      source: 'reddit',
      title: 'Old flat in Whitefield',
      locality: 'Whitefield',
      url: 'https://reddit.com/old',
      postedAt: '2026-10-01T00:00:00Z',
    };
    const freshItem = {
      id: 'fresh',
      source: 'reddit',
      title: 'Fresh flat in Whitefield',
      locality: 'Whitefield',
      url: 'https://reddit.com/fresh',
      postedAt: '2026-11-27T00:00:00Z',
    };

    const merged = mergeAndDeduplicate([freshItem], [oldItem], { retentionDays: 21, now });
    assert.equal(merged.length, 1);
    assert.equal(merged[0].id, 'fresh');
  });
});
