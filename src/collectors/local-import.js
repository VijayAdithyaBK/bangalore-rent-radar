import fs from 'node:fs/promises';
import path from 'node:path';
import { normalizeListing } from '../core/schema.js';
import { createCollectorResult } from './base.js';

/**
 * Imports user-exported JSON or CSV listings placed in `data/imports/`.
 * Ideal for Facebook Marketplace, Facebook Groups, Instagram Groups, WhatsApp,
 * or local Playwright browser extractions.
 */
export async function collectLocalImports(config = {}, deps = {}) {
  const rootDir = deps.rootDir || process.cwd();
  const includeSamples = Boolean(deps.includeSamples);
  const result = createCollectorResult('local_import', 'Social & Local Imports');

  if (config.enabled === false) {
    result.status = 'skipped';
    result.message = 'Disabled in config/sources.json';
    return result;
  }

  const importDir = path.resolve(rootDir, config.directory || 'data/imports');
  let files = [];
  try {
    files = await fs.readdir(importDir);
  } catch {
    result.status = 'skipped';
    result.message = `No import directory found at ${importDir}`;
    return result;
  }

  const dataFiles = files.filter((f) => {
    if (!/\.(json|csv)$/i.test(f)) return false;
    if (!includeSamples && f.includes('.example.')) return false;
    return true;
  });

  if (dataFiles.length === 0) {
    result.status = 'skipped';
    result.message = 'No import files in data/imports/ (place exported FB/IG JSON or CSV here)';
    return result;
  }

  for (const file of dataFiles) {
    const fullPath = path.join(importDir, file);
    try {
      const content = await fs.readFile(fullPath, 'utf8');
      const rows = file.toLowerCase().endsWith('.csv') ? parseCsv(content) : parseJsonArray(content);
      for (const row of rows) {
        result.fetchedRaw += 1;
        const normalized = normalizeListing({
          source: row.source || inferSourceFromFilename(file),
          sourceLabel: row.sourceLabel || formatSourceLabel(row.source || inferSourceFromFilename(file)),
          ...row,
        });
        if (normalized.accepted) {
          result.accepted += 1;
          result.items.push(normalized.listing);
        } else {
          result.rejectedNonBangalore += 1;
        }
      }
    } catch (err) {
      result.status = 'partial';
      result.message = `Failed reading ${file}: ${err.message}`;
    }
  }

  if (!result.message) {
    result.message = `Imported ${result.accepted} Bengaluru listings from ${dataFiles.length} file(s)`;
  }

  return result;
}

function parseJsonArray(raw) {
  const parsed = JSON.parse(raw);
  if (Array.isArray(parsed)) return parsed;
  if (Array.isArray(parsed.listings)) return parsed.listings;
  if (Array.isArray(parsed.items)) return parsed.items;
  return [];
}

function parseCsv(raw) {
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = splitCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const cols = splitCsvLine(line);
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h.trim()] = cols[idx] ?? '';
    });
    return obj;
  });
}

function splitCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && line[i + 1] === '"') {
      cur += '"';
      i++;
    } else if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function inferSourceFromFilename(filename) {
  const lower = filename.toLowerCase();
  if (lower.includes('marketplace')) return 'facebook_marketplace';
  if (lower.includes('facebook') || lower.includes('fb')) return 'facebook_groups';
  if (lower.includes('insta') || lower.includes('ig')) return 'instagram';
  if (lower.includes('olx')) return 'olx';
  return 'local_import';
}

function formatSourceLabel(src) {
  const map = {
    facebook_marketplace: 'Facebook Marketplace',
    facebook_groups: 'Facebook Groups',
    instagram: 'Instagram',
    olx: 'OLX',
    local_import: 'Imported Listing',
  };
  return map[src] || src;
}
