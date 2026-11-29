import { fetchWithRetry } from '../core/http.js';

/**
 * Fetches items from an Apify actor's last succeeded dataset or runs it synchronously
 * when `APIFY_TOKEN` is configured via environment / GitHub Secrets.
 */
export async function fetchApifyActorItems({
  actorId,
  token,
  input = {},
  runSync = false,
  fetchImpl = globalThis.fetch,
}) {
  if (!token) {
    throw new Error('APIFY_TOKEN is not set');
  }
  const normalizedActor = actorId.replace('/', '~');

  if (runSync) {
    const runUrl = `https://api.apify.com/v2/acts/${encodeURIComponent(normalizedActor)}/run-sync-get-dataset-items?token=${encodeURIComponent(token)}&format=json`;
    const { data } = await fetchWithRetry(runUrl, {
      method: 'POST',
      expectJson: true,
      timeoutMs: 120000,
      retries: 1,
      fetchImpl,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    return Array.isArray(data) ? data : [];
  }

  const lastRunUrl = `https://api.apify.com/v2/acts/${encodeURIComponent(normalizedActor)}/runs/last/dataset/items?token=${encodeURIComponent(token)}&status=SUCCEEDED&format=json`;
  const { data } = await fetchWithRetry(lastRunUrl, {
    expectJson: true,
    timeoutMs: 30000,
    retries: 1,
    fetchImpl,
  });
  return Array.isArray(data) ? data : [];
}
