# Bangalore Rent Radar

**Live Website & Installable PWA:** https://vijayadithyabk.github.io/bangalore-rent-radar/

A GitHub-hosted rental property aggregator **strictly scoped to Bengaluru (Bangalore)** built entirely with **100% free, keyless APIs and open-source tools (no paid or freemium services)**. It collects rental and flatmate listings across multiple sources, filters out non-Bangalore posts and common scam patterns, deduplicates cross-posted listings, and publishes an auto-updating, mobile-optimized Progressive Web App (PWA) on **GitHub Pages**.

- **Zero Paid or Freemium APIs**: No Apify, no commercial map keys, and no API secrets required. Runs completely free on GitHub Actions + GitHub Pages + OpenStreetMap tiles.
- **Installable PWA**: Works offline with cached listings/shell via `sw.js` and can be added to your home screen on Android, iOS, or desktop browsers.
- **Mobile-optimized UI**: Swipeable filter pills, native-style bottom-sheet filter drawers, full-screen map toggle, and responsive listing cards.

## Supported Free Sources

| Source | Free Method | Automated in GitHub Actions | Notes |
|---|---|---|---|
| **Reddit** (`r/bangalorerentals`, `r/BangaloreNoBroker`, `r/FlatmatesBangalore`, `r/bangalore`) | `old.reddit.com` JSON / Reddit `.rss` / Arctic Shift mirror | Yes (zero keys) | Parses rent, deposit, `sqft`, BHK, flatmate & locality from post text |
| **NoBroker** | Public Bengaluru rent API | Yes (rate-limit aware) | Extracts rent, deposit, furnishing, society, lat/lng, photos |
| **MagicBricks, 99acres, SquareYards, Housing.com** | SSR / JSON-LD / HTML cards | Best-effort (WAF dependent) | Gracefully reports `blocked` if datacenter IP hits WAF; local fallback available |
| **FlatMate.in** | Bengaluru `__NEXT_DATA__` SSR | Yes | Extracts flatmate/roommate posts & gender preference |
| **OLX** | Bengaluru rent search API | Best-effort (WAF dependent) | Falls back cleanly if blocked by anti-bot WAF |
| **Telegram Channels** | Public `t.me/s/<channel>` web preview | Yes (add channels in `config/sources.json`) | Keyless public HTML extraction — no bot token required |
| **Facebook Marketplace, Facebook Groups & Instagram** | Free self-hosted RSS/JSON bridge feeds or local Playwright / JSON import | With free bridge feeds or committed `data/imports/` | Meta requires login; see **Gated Social Sources** below |
| **Other Sites / Feeds** | Configurable RSS / Atom / JSON feeds + `data/imports/` | Yes | Add feed URLs in `config/sources.json` |
| **Interactive Map** | Leaflet + OpenStreetMap (`tile.openstreetmap.org`) | Yes | 100% open data, zero commercial tile keys |

## Strict Bengaluru-Only Filtering

Every listing must pass `verifyBangaloreLocation()` in `src/bangalore/locations.js`:
- Rejects listings with explicit non-Bangalore `city` fields (e.g. Mumbai, Hyderabad, Pune, Chennai, Delhi).
- Validates coordinates against the Bengaluru bounding box when lat/lng are present.
- Matches against 50+ Bengaluru localities & neighborhood aliases (Indiranagar, Koramangala, HSR Layout, Whitefield, Bellandur, Jayanagar, Hebbal, Malleswaram, Electronic City, etc.) and Bengaluru pincodes (`560xxx` / `5621xx`).

## Quick Setup for GitHub Hosting

1. **Create a new GitHub repository** and push this project to `main`.
2. **Enable GitHub Pages**:
   - Go to **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
3. **Run the initial scrape** (no API keys or secrets needed):
   - Go to **Actions → Scrape & Deploy Bengaluru Listings → Run workflow**.
   - GitHub Actions runs every 4 hours (`0 */4 * * *`), updates `docs/data/listings.json` and `docs/data/status.json`, and deploys `docs/` to GitHub Pages.

## Gated Social Sources (Facebook Marketplace, Facebook Groups, Instagram) & WAF-Protected Sites

Facebook and Instagram sit behind login walls and block unauthenticated scrapers. To stay 100% free with zero paid/freemium scraping APIs, you have two free options:

1. **Local Authenticated Browser Extraction (Free, Open-Source Playwright)**:
   ```bash
   npm install --no-save playwright
   node tools/browser-extract.mjs --source facebook_groups --url "https://www.facebook.com/groups/flatsandflatmatesbangalore/"
   node tools/browser-extract.mjs --source facebook_marketplace --url "https://www.facebook.com/marketplace/bangalore/propertyrentals"
   node tools/browser-extract.mjs --source instagram --url "https://www.instagram.com/explore/tags/bangalorerentals/"
   npm run scrape
   ```
   You can also drop any exported `.json` or `.csv` files directly into `data/imports/` (see `data/imports/sample-social-import.example.json`).
2. **Free Self-Hosted RSS/JSON Bridges**:
   Add any self-hosted open-source RSS-Bridge / RSSHub feed URLs under `sources.facebook.feeds`, `sources.instagram.feeds`, or `sources.rss.feeds` in `config/sources.json`, or add public Telegram channel usernames under `sources.telegram.channels`.

## Local Development

```bash
# Run unit tests (Node >= 20, zero dependencies required)
npm test

# Run collectors locally and update docs/data/
npm run scrape

# Dry-run specific collectors without writing files
node src/cli.js run --dry-run --sources=reddit,nobroker

# Preview the website locally
npm run serve
```
