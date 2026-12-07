import { fetchWithRetry, sleep } from '../core/http.js';
import { normalizeListing } from '../core/schema.js';
import { createCollectorResult } from './base.js';

/**
 * Collects Bengaluru rental listings from public Telegram channels via their free,
 * keyless web preview (`https://t.me/s/<channel>`). Zero bot tokens or paid APIs required.
 */
export async function collectTelegram(config = {}, deps = {}) {
  const fetchImpl = deps.fetchImpl || globalThis.fetch;
  const result = createCollectorResult('telegram', 'Telegram Channels');

  if (config.enabled === false) {
    result.status = 'skipped';
    result.message = 'Disabled in config/sources.json';
    return result;
  }

  const channels = Array.isArray(config.channels) ? config.channels.filter(Boolean) : [];
  if (channels.length === 0) {
    result.status = 'skipped';
    result.message = 'No public Telegram channels configured in config/sources.json';
    return result;
  }

  const errors = [];
  for (const entry of channels) {
    const channelName = String(typeof entry === 'string' ? entry : entry.username || '')
      .replace(/^@/, '')
      .replace(/^https?:\/\/t\.me\/(?:s\/)?/i, '')
      .split('/')[0]
      .trim();
    if (!channelName) continue;

    const label = (typeof entry === 'object' && entry.label) || `Telegram @${channelName}`;
    const url = `https://t.me/s/${encodeURIComponent(channelName)}`;

    try {
      const { data: html } = await fetchWithRetry(url, {
        expectJson: false,
        fetchImpl,
        headers: {
          Accept: 'text/html,application/xhtml+xml',
        },
      });

      const posts = parseTelegramWebMessages(html, channelName);
      for (const post of posts) {
        result.fetchedRaw += 1;
        const normalized = normalizeListing({
          source: 'telegram',
          sourceLabel: label,
          externalId: post.id,
          title: post.title,
          description: post.description,
          url: post.url,
          images: post.images,
          postedAt: post.postedAt,
        });

        if (normalized.accepted) {
          result.accepted += 1;
          result.items.push(normalized.listing);
        } else {
          result.rejectedNonBangalore += 1;
        }
      }

      if (!deps.skipDelay) await sleep(600);
    } catch (err) {
      errors.push(`${label}: ${err.message}`);
    }
  }

  if (result.fetchedRaw === 0 && errors.length > 0) {
    result.status = 'error';
    result.message = errors.join('; ');
  } else if (errors.length > 0) {
    result.status = 'partial';
    result.message = errors.join('; ');
  } else {
    result.message = `Processed ${channels.length} Telegram channel(s) (${result.accepted} Bengaluru listings)`;
  }

  return result;
}

export function parseTelegramWebMessages(html, channelName) {
  const posts = [];
  const sourceHtml = String(html || '');
  const parts = sourceHtml.split(/<div class="tgme_widget_message_wrap\b/i).slice(1);

  for (const block of parts) {
    const postMatch = block.match(/data-post=["']([^"']+)["']/i);
    const textMatch = block.match(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
    if (!textMatch) continue;

    const cleanBody = decodeHtmlEntities(
      textMatch[1]
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, ' ')
    )
      .replace(/[ \t]+/g, ' ')
      .replace(/\n\s+/g, '\n')
      .trim();

    if (cleanBody.length < 15) continue;

    const timeMatch = block.match(/<time[^>]*datetime=["']([^"']+)["']/i);
    const linkMatch = block.match(/class="tgme_widget_message_date"[^>]*href=["']([^"']+)["']/i)
      || block.match(/href=["'](https:\/\/t\.me\/[^"']+)["'][^>]*class="tgme_widget_message_date"/i);

    const images = [];
    const photoRe = /tgme_widget_message_photo_wrap[^>]*style="[^"]*background-image:url\(['"]?([^'")]+)['"]?\)/gi;
    let pm;
    while ((pm = photoRe.exec(block)) !== null) {
      images.push(pm[1]);
    }

    const postId = postMatch ? postMatch[1] : `${channelName}/${posts.length + 1}`;
    const postUrl = linkMatch ? linkMatch[1] : `https://t.me/${postId}`;
    const firstLine = cleanBody.split('\n')[0].trim();

    posts.push({
      id: postId,
      title: firstLine.slice(0, 140),
      description: cleanBody,
      url: postUrl,
      images,
      postedAt: timeMatch ? timeMatch[1] : null,
    });
  }

  return posts;
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}
