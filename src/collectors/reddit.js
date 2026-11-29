import { fetchWithRetry, sleep } from '../core/http.js';
import { normalizeListing } from '../core/schema.js';
import { createCollectorResult } from './base.js';

const RENTAL_POST_HINT = /\b(bhk|rk|rent|flatmate|roommate|flat\s*mate|to-let|to\s*let|pg|coliving|sublet|deposit|occupancy|room\s*available)\b/i;
const BANGALORE_SUBS = new Set(['bangalorerentals', 'bangalorenobroker', 'flatmatesbangalore']);

export async function collectReddit(config = {}, deps = {}) {
  const fetchImpl = deps.fetchImpl || globalThis.fetch;
  const env = deps.env || process.env;
  const result = createCollectorResult('reddit', 'Reddit');

  if (config.enabled === false) {
    result.status = 'skipped';
    result.message = 'Disabled in config/sources.json';
    return result;
  }

  const subreddits = config.subreddits || ['bangalorerentals', 'BangaloreNoBroker', 'FlatmatesBangalore', 'bangalore'];
  const limit = Math.min(Number(config.postsPerSubreddit) || 50, 100);
  const errors = [];

  let oauthToken = null;
  if (env.REDDIT_CLIENT_ID && env.REDDIT_CLIENT_SECRET) {
    try {
      oauthToken = await getRedditOAuthToken(env.REDDIT_CLIENT_ID, env.REDDIT_CLIENT_SECRET, fetchImpl);
    } catch (err) {
      errors.push(`OAuth failed: ${err.message}`);
    }
  }

  const baseHost = oauthToken ? 'https://oauth.reddit.com' : 'https://old.reddit.com';
  const reqHeaders = oauthToken
    ? {
        Authorization: `Bearer ${oauthToken}`,
        'User-Agent': 'node:bangalore-rent-radar:v1.0 (by /u/blr_rent_radar)',
      }
    : {
        Accept: '*/*',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      };

  for (const sub of subreddits) {
    const isDedicatedRentalSub = BANGALORE_SUBS.has(sub.toLowerCase());
    const url = isDedicatedRentalSub
      ? `${baseHost}/r/${encodeURIComponent(sub)}/new.json?limit=${limit}`
      : `${baseHost}/r/${encodeURIComponent(sub)}/search.json?q=rent+OR+flatmate+OR+1bhk+OR+2bhk&restrict_sr=1&sort=new&limit=${limit}`;

    try {
      const { data } = await fetchWithRetry(url, {
        expectJson: true,
        fetchImpl,
        headers: reqHeaders,
      });

      const children = data?.data?.children || [];
      for (const child of children) {
        const post = child?.data;
        if (!post || post.stickied) continue;

        const fullText = `${post.title || ''} ${post.selftext || ''}`;
        if (!isDedicatedRentalSub && !RENTAL_POST_HINT.test(fullText)) {
          continue;
        }

        result.fetchedRaw += 1;
        const images = extractRedditImages(post);
        const normalized = normalizeListing({
          source: 'reddit',
          sourceLabel: `Reddit r/${sub}`,
          externalId: post.id,
          title: post.title,
          description: post.selftext || post.title,
          url: `https://www.reddit.com${post.permalink}`,
          author: post.author ? `u/${post.author}` : '',
          postedAt: post.created_utc,
          images,
          assumedBangaloreSource: true,
        });

        if (normalized.accepted) {
          result.accepted += 1;
          result.items.push(normalized.listing);
        } else {
          result.rejectedNonBangalore += 1;
        }
      }
      if (!deps.skipDelay) await sleep(650);
    } catch (err) {
      errors.push(`r/${sub}: ${err.message}`);
    }
  }

  if (errors.length === subreddits.length) {
    result.status = 'blocked';
    result.message = errors.join('; ');
  } else if (errors.length > 0) {
    result.status = 'partial';
    result.message = `Completed with errors: ${errors.join('; ')}`;
  } else {
    result.message = `Scanned ${subreddits.length} subreddits`;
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

async function getRedditOAuthToken(clientId, clientSecret, fetchImpl) {
  const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const { data } = await fetchWithRetry('https://www.reddit.com/api/v1/access_token', {
    method: 'POST',
    expectJson: true,
    fetchImpl,
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': 'node:bangalore-rent-radar:v1.0 (by /u/blr_rent_radar)',
    },
    body: 'grant_type=client_credentials',
  });
  if (!data?.access_token) throw new Error('No access_token returned');
  return data.access_token;
}
