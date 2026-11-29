/**
 * Shared collector contract and HTML embedded-data extraction helpers.
 */

export function createCollectorResult(source, label) {
  return {
    source,
    label,
    status: 'ok', // 'ok' | 'partial' | 'skipped' | 'blocked' | 'error'
    fetchedRaw: 0,
    accepted: 0,
    rejectedNonBangalore: 0,
    message: '',
    ranAt: new Date().toISOString(),
    items: [],
  };
}

/**
 * Extracts all <script type="application/ld+json"> JSON blocks from an HTML page.
 */
export function extractJsonLdBlocks(html) {
  const blocks = [];
  if (!html) return blocks;
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = re.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim());
      if (Array.isArray(parsed)) {
        blocks.push(...parsed);
      } else if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed['@graph'])) {
          blocks.push(...parsed['@graph']);
        } else {
          blocks.push(parsed);
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return blocks;
}

/**
 * Extracts Next.js `__NEXT_DATA__` JSON payload if present.
 */
export function extractNextData(html) {
  if (!html) return null;
  const match = html.match(/<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!match) return null;
  try {
    return JSON.parse(match[1].trim());
  } catch {
    return null;
  }
}

/**
 * Recursively collects objects matching a predicate inside nested JSON payloads.
 */
export function findObjectsDeep(root, predicate, maxResults = 200) {
  const hits = [];
  const stack = [root];
  const seen = new Set();

  while (stack.length > 0 && hits.length < maxResults) {
    const node = stack.pop();
    if (!node || typeof node !== 'object' || seen.has(node)) continue;
    seen.add(node);

    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i--) {
        stack.push(node[i]);
      }
      continue;
    }

    if (predicate(node)) {
      hits.push(node);
    }

    for (const value of Object.values(node)) {
      if (value && typeof value === 'object') {
        stack.push(value);
      }
    }
  }
  return hits;
}

/**
 * Detects common anti-bot / WAF challenge HTML pages so collectors report 'blocked' cleanly.
 */
export function isWafChallengePage(html, status = 200) {
  if (status === 403 || status === 429) return true;
  if (!html || html.length < 200) return true;
  // Full rendered pages (>60KB) often mention "captcha" in contact/enquiry scripts; not a WAF block
  if (status === 200 && html.length > 60000) return false;
  const lower = html.toLowerCase();
  return (
    lower.includes('captcha') ||
    lower.includes('cf-browser-verification') ||
    lower.includes('datadome') ||
    (lower.includes('access denied') && lower.includes('akamai')) ||
    lower.includes('verify you are human')
  );
}
