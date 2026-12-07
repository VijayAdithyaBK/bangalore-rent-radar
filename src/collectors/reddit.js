import { fetchWithRetry, sleep } from '../core/http.js';
import { normalizeListing } from '../core/schema.js';
import { createCollectorResult } from './base.js';
import { parseFeedEntries } from './generic-rss.js';

const RENTAL_POST_HINT = /\b(bhk|rk|rent|flatmate|roommate|flat\s*mate|to-let|to\s*let|pg|coliving|sublet|deposit|occupancy|room\s*available|bedroom)\b/i;
const BANGALORE_SUBS = new Set(['bangalorerentals', 'bangalorenobroker', 'flatmatesbangalore']);

/**
 * Collects Bengaluru rental posts from Reddit using 100% free, keyless public endpoints:
 * 1. old.reddit.com public JSON
 * 2. www.reddit.com public Atom/RSS feed
 * 3. Arctic Shift open-source Reddit archive API
 */
export async function collectReddit(config = {}, deps = {}) {
  const fetchImpl = deps.fetchImpl || globalThis.fetch;
  const result = createCollectorResult('reddit', 'Reddit');

  if (config.enabled === false) {
    result.status = 'skipped';
    result.message = 'Disabled in config/sources.json';
    return result;
  }

  const subreddits = config.subreddits || ['bangalorerentals', 'BangaloreNoBroker', 'FlatmatesBangalore', 'bangalore'];
  const limit = Math.min(Number(config.postsPerSubreddit) || 50, 100);
  const errors = [];
  const viaSources = new Set();

  for (const sub of subreddits) {
    const isDedicatedRentalSub = BANGALORE_SUBS.has(sub.toLowerCase());
    let posts = null;

    // 1. Try public old.reddit.com JSON (free, no API key)
    try {
      const jsonUrl = isDedicatedRentalSub
        ? `https://old.reddit.com/r/${encodeURIComponent(sub)}/new.json?limit=${limit}`
        : `https://old.reddit.com/r/${encodeURIComponent(sub)}/search.json?q=rent+OR+flatmate+OR+1bhk+OR+2bhk&restrict_sr=1&sort=new&limit=${limit}`;
      const { data } = await fetchWithRetry(jsonUrl, {
        expectJson: true,
        fetchImpl,
        retries: 1,
        headers: {
          Accept: '*/*',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        },
      });
      const children = data?.data?.children || [];
      posts = children.map((c) => c?.data).filter(Boolean);
      viaSources.add('old.reddit.com');
    } catch {
      // 2. Try Reddit's free public Atom/RSS feed
      try {
        const rssUrl = isDedicatedRentalSub
          ? `https://www.reddit.com/r/${encodeURIComponent(sub)}/new/.rss?limit=${limit}`
          : `https://www.reddit.com/r/${encodeURIComponent(sub)}/search/.rss?q=rent+OR+flatmate+OR+1bhk+OR+2bhk&restrict_sr=1&sort=new&limit=${limit}`;
        const { data: xml } = await fetchWithRetry(rssUrl, {
          expectJson: false,
          fetchImpl,
          retries: 1,
          headers: { Accept: 'application/atom+xml, application/xml, text/xml' },
        });
        const entries = parseFeedEntries(xml);
        if (entries.length > 0) {
          posts = entries.map((e) => ({
            id: e.guid || e.link,
            title: e.title,
            selftext: e.description,
            permalink: e.link,
            created_utc: e.pubDate,
          }));
          viaSources.add('Reddit RSS');
        }
      } catch {
        // Ignore and try Arctic Shift archive next
      }

      // 3. Fallback to Arctic Shift free open-source Reddit archive mirror
      if (!posts) {
        try {
          const asUrl = `https://arctic-shift.photon-reddit.com/api/posts/search?subreddit=${encodeURIComponent(sub)}&limit=${limit}&sort=desc`;
          const { data } = await fetchWithRetry(asUrl, {
            expectJson: true,
            fetchImpl,
            retries: 1,
            headers: { Accept: 'application/json' },
          });
          if (Array.isArray(data?.data)) {
            posts = data.data;
            viaSources.add('ArcticShift mirror');
          }
        } catch (fallbackErr) {
          errors.push(`r/${sub}: ${fallbackErr.message}`);
        }
      }
    }

    if (Array.isArray(posts)) {
      for (const post of posts) {
        if (!post || post.stickied) continue;
        const fullText = `${post.title || ''} ${post.selftext || ''}`;
        if (!isDedicatedRentalSub && !RENTAL_POST_HINT.test(fullText)) {
          continue;
        }

        result.fetchedRaw += 1;
        const permalink = post.permalink
          ? post.permalink.startsWith('http')
            ? post.permalink
            : `https://www.reddit.com${post.permalink}`
          : `https://www.reddit.com/r/${encodeURIComponent(sub)}/comments/${post.id}/`;

        const normalized = normalizeListing({
          source: 'reddit',
          sourceLabel: `Reddit r/${sub}`,
          externalId: post.id,
          title: post.title,
          description: post.selftext || post.title,
          url: permalink,
          author: post.author ? `u/${post.author}` : '',
          postedAt: post.created_utc,
          images: extractRedditImages(post),
          assumedBangaloreSource: true,
        });

        if (normalized.accepted) {
          result.accepted += 1;
          result.items.push(normalized.listing);
        } else {
          result.rejectedNonBangalore += 1;
        }
      }
    }

    if (!deps.skipDelay) await sleep(600);
  }

  if (result.fetchedRaw === 0 && errors.length === subreddits.length) {
    result.status = 'blocked';
    result.message = errors.join('; ');
  } else if (errors.length > 0) {
    result.status = 'partial';
    result.message = `Scanned via ${[...viaSources].join(', ')} with errors: ${errors.join('; ')}`;
  } else {
    result.message = `Extracted ${result.accepted} Bengaluru posts across ${subreddits.length} subreddits (${[...viaSources].join(', ')})`;
  }

  return result;
}

function extractRedditImages(post) {
  const urls = [];
  if (post.preview?.images?.[0]?.source?.url) {
    urls.push(post.preview.images[0].source.url.replace(/&amp;/g, '&'));
  }
  if (post.url && /\.(jpg|jpeg|png|webp)(\?|$)/i.test(post.url)) {
    urls.push(post.url);
  }
  return urls;
}
