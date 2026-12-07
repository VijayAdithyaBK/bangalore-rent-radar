# Bangalore Rent Radar

**Live Website & Installable PWA:** https://vijayadithyabk.github.io/bangalore-rent-radar/

A GitHub-hosted rental property aggregator **strictly scoped to Bengaluru (Bangalore)**. It collects rental and flatmate listings across multiple sources, filters out non-Bangalore posts and common scam patterns, deduplicates cross-posted listings, and publishes an auto-updating, mobile-optimized Progressive Web App (PWA) on **GitHub Pages**.

- **Installable PWA**: Works offline with cached listings/shell via `sw.js` and can be added to your home screen on Android, iOS, or desktop browsers.
- **Mobile-optimized UI**: Swipeable filter pills, native-style bottom-sheet filter drawers, full-screen map toggle, and responsive listing cards.

## Supported Sources

| Source | Method | Automated in GitHub Actions | Notes |
|---|---|---|---|
| **Reddit** (`r/bangalorerentals`, `r/BangaloreNoBroker`, `r/FlatmatesBangalore`, `r/bangalore`) | OAuth / `old.reddit.com` / Arctic Shift fallback | Yes | Parses rent, deposit, `sqft`, BHK, flatmate & locality from post text |
| **NoBroker** | Public Bengaluru rent API | Yes (rate-limit aware) | Extracts rent, deposit, furnishing, society, lat/lng, photos |
| **MagicBricks, 99acres, SquareYards, Housing.com** | SSR / JSON-LD / HTML cards | Best-effort (WAF dependent) | Gracefully reports `blocked` if datacenter IP hits WAF; local fallback available |
| **FlatMate.in** | Bengaluru `__NEXT_DATA__` SSR | Yes | Extracts flatmate/roommate posts & gender preference |
| **OLX** | Bengaluru rent search API | Best-effort (WAF dependent) | Falls back cleanly if blocked by anti-bot WAF |
| **Facebook Marketplace & Facebook Groups** | Optional `APIFY_TOKEN` secret or local Playwright / JSON import | With `APIFY_TOKEN` | Meta requires login; see **Gated Social Sources** below |
| **Instagram Groups / Pages** | Optional `APIFY_TOKEN` secret or local Playwright / JSON import | With `APIFY_TOKEN` | Uses hashtags like `#bangalorerentals`, `#flatsinbangalore` |
| **Other Sites / Telegram / Feeds** | Configurable RSS / Atom / JSON feeds + `data/imports/` | Yes | Add feed URLs in `config/sources.json` |

## Strict Bengaluru-Only Filtering

Every listing must pass `verifyBangaloreLocation()` in `src/bangalore/locations.js`:
- Rejects listings with explicit non-Bangalore `city` fields (e.g. Mumbai, Hyderabad, Pune, Chennai, Delhi).
- Validates coordinates against the Bengaluru bounding box when lat/lng are present.
- Matches against 50+ Bengaluru localities & neighborhood aliases (Indiranagar, Koramangala, HSR Layout, Whitefield, Bellandur, Jayanagar, Hebbal, Malleswaram, Electronic City, etc.) and Bengaluru pincodes (`560xxx` / `5621xx`).

## Quick Setup for GitHub Hosting

1. **Create a new GitHub repository** and push this project to `main`.
2. **Enable GitHub Pages**:
   - Go to **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
3. **Optional — Enable Facebook & Instagram in Cloud Runs**:
   - Add an `APIFY_TOKEN` secret under **Settings → Secrets and variables → Actions** (optional: set repository variable or workflow `APIFY_RUN_SYNC` if triggering fresh actor runs).
4. **Run the initial scrape**:
   - Go to **Actions → Scrape & Deploy Bengaluru Listings → Run workflow**.
   - GitHub Actions runs every 4 hours (`0 */4 * * *`), updates `docs/data/listings.json` and `docs/data/status.json`, and deploys `docs/` to GitHub Pages.

## Gated Social Sources (Facebook Marketplace, Facebook Groups, Instagram) & WAF-Protected Sites

Facebook and Instagram sit behind login walls and block unauthenticated scrapers. You have two clean ways to include them:

1. **Automated via Apify (`APIFY_TOKEN` secret)**: Configure `APIFY_TOKEN` in GitHub Secrets and customize `groupUrls` / `hashtags` in `config/sources.json`.
2. **Local Authenticated Browser Extraction**:
   ```bash
   npm install --no-save playwright
   node tools/browser-extract.mjs --source facebook_groups --url "https://www.facebook.com/groups/flatsandflatmatesbangalore/"
   node tools/browser-extract.mjs --source facebook_marketplace --url "https://www.facebook.com/marketplace/bangalore/propertyrentals"
   node tools/browser-extract.mjs --source instagram --url "https://www.instagram.com/explore/tags/bangalorerentals/"
   npm run scrape
   ```
   You can also drop any exported `.json` or `.csv` files directly into `data/imports/` (see `data/imports/sample-social-import.example.json`).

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
