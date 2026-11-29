const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
];

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function pickUserAgent(seed = 0) {
  return USER_AGENTS[Math.abs(seed) % USER_AGENTS.length];
}

/**
 * Polite HTTP fetch with timeout, retry on transient 5xx/429, and clear error reporting.
 */
export async function fetchWithRetry(url, options = {}) {
  const {
    method = 'GET',
    headers = {},
    body = undefined,
    timeoutMs = 15000,
    retries = 2,
    retryDelayMs = 1200,
    expectJson = false,
    fetchImpl = globalThis.fetch,
  } = options;

  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetchImpl(url, {
        method,
        headers: {
          'User-Agent': pickUserAgent(attempt),
          'Accept-Language': 'en-IN,en;q=0.9',
          ...headers,
        },
        body,
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (res.status === 429 || (res.status >= 500 && res.status <= 599)) {
        lastError = new Error(`HTTP ${res.status} ${res.statusText} for ${url}`);
        if (attempt < retries) {
          await sleep(retryDelayMs * (attempt + 1));
          continue;
        }
        throw lastError;
      }

      if (!res.ok) {
        const err = new Error(`HTTP ${res.status} ${res.statusText} for ${url}`);
        err.status = res.status;
        throw err;
      }

      const data = expectJson ? await res.json() : await res.text();
      return { status: res.status, data, headers: res.headers };
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (err.status && err.status >= 400 && err.status < 500 && err.status !== 429) {
        throw err;
      }
      if (attempt < retries) {
        await sleep(retryDelayMs * (attempt + 1));
      }
    }
  }
  throw lastError;
}
