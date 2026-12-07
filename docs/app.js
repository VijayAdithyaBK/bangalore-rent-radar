const SAVED_KEY = 'blr_rent_radar_saved_v1';
const PAGE_BATCH = 48;

const TERRITORY_HUBS = [
  { id: 'Hebbal', label: 'Hebbal', x: 488, y: 125, variant: 0, filterType: 'locality', value: 'Hebbal' },
  { id: 'Yelahanka', label: 'Yelahanka', x: 610, y: 92, variant: 1, filterType: 'locality', value: 'Yelahanka' },
  { id: 'Malleswaram', label: 'Malleswaram', x: 325, y: 195, variant: 2, filterType: 'locality', value: 'Malleswaram' },
  { id: 'Rajajinagar', label: 'Rajajinagar', x: 255, y: 278, variant: 0, filterType: 'locality', value: 'Rajajinagar' },
  { id: 'Central', label: 'MG Rd / Central', x: 472, y: 245, variant: 1, filterType: 'zone', value: 'Central' },
  { id: 'Indiranagar', label: 'Indiranagar', x: 642, y: 228, variant: 2, filterType: 'locality', value: 'Indiranagar' },
  { id: 'Whitefield', label: 'Whitefield', x: 855, y: 215, variant: 0, filterType: 'locality', value: 'Whitefield' },
  { id: 'Marathahalli', label: 'Marathahalli', x: 785, y: 310, variant: 1, filterType: 'locality', value: 'Marathahalli' },
  { id: 'Jayanagar', label: 'Jayanagar', x: 365, y: 382, variant: 2, filterType: 'locality', value: 'Jayanagar' },
  { id: 'JPNagar', label: 'JP Nagar', x: 350, y: 472, variant: 0, filterType: 'locality', value: 'JP Nagar' },
  { id: 'Koramangala', label: 'Koramangala', x: 545, y: 342, variant: 1, filterType: 'locality', value: 'Koramangala' },
  { id: 'HSRLayout', label: 'HSR Layout', x: 562, y: 432, variant: 2, filterType: 'locality', value: 'HSR Layout' },
  { id: 'Bellandur', label: 'Bellandur', x: 718, y: 392, variant: 0, filterType: 'locality', value: 'Bellandur' },
  { id: 'ElectronicCity', label: 'Electronic City', x: 642, y: 508, variant: 1, filterType: 'locality', value: 'Electronic City' },
];

const state = {
  allListings: [],
  filtered: [],
  visibleLimit: PAGE_BATCH,
  status: null,
  savedIds: new Set(JSON.parse(localStorage.getItem(SAVED_KEY) || '[]')),
  selectedId: null,
  activeCat: 'all',
  activeHubId: null,
  mapMode: 'illustrated',
  propertyType: '',
  furnishing: '',
  cardPhotoIdx: new Map(),
  map: null,
  markerLayer: null,
  markersById: new Map(),
};

const els = {
  searchForm: document.getElementById('searchForm'),
  search: document.getElementById('searchInput'),
  categoryScroll: document.getElementById('categoryScroll'),
  openFiltersBtn: document.getElementById('openFiltersBtn'),
  closeFiltersBtn: document.getElementById('closeFiltersBtn'),
  applyFiltersBtn: document.getElementById('applyFiltersBtn'),
  filtersDialog: document.getElementById('filtersDialog'),
  activeFiltersBadge: document.getElementById('activeFiltersBadge'),
  quickResetBtn: document.getElementById('quickResetBtn'),
  zone: document.getElementById('zoneSelect'),
  locality: document.getElementById('localitySelect'),
  minRent: document.getElementById('minRentInput'),
  maxRent: document.getElementById('maxRentInput'),
  source: document.getElementById('sourceSelect'),
  sort: document.getElementById('sortSelect'),
  noBrokerOnly: document.getElementById('noBrokerOnly'),
  hideSeeking: document.getElementById('hideSeeking'),
  hideScams: document.getElementById('hideScams'),
  savedOnly: document.getElementById('savedOnly'),
  savedQuickBtn: document.getElementById('savedQuickBtn'),
  savedCount: document.getElementById('savedCount'),
  resultsCount: document.getElementById('resultsCount'),
  grid: document.getElementById('listingsGrid'),
  lastUpdatedLabel: document.getElementById('lastUpdatedLabel'),
  healthDot: document.getElementById('healthDot'),
  resetBtn: document.getElementById('resetFiltersBtn'),
  openStatusBtn: document.getElementById('openStatusBtn'),
  navSourcesBtn: document.getElementById('navSourcesBtn'),
  footerSourcesBtn: document.getElementById('footerSourcesBtn'),
  footerFiltersBtn: document.getElementById('footerFiltersBtn'),
  footerResetBtn: document.getElementById('footerResetBtn'),
  footerListingStat: document.getElementById('footerListingStat'),
  closeStatusBtn: document.getElementById('closeStatusBtn'),
  statusDialog: document.getElementById('statusDialog'),
  statusBody: document.getElementById('statusBody'),
  dialogUpdatedText: document.getElementById('dialogUpdatedText'),
  detailDialog: document.getElementById('detailDialog'),
  detailDialogContent: document.getElementById('detailDialogContent'),
  modeIllustratedBtn: document.getElementById('modeIllustratedBtn'),
  modeStreetBtn: document.getElementById('modeStreetBtn'),
  clearMapLocBtn: document.getElementById('clearMapLocBtn'),
  mapHoverSummary: document.getElementById('mapHoverSummary'),
  illustratedMapWrap: document.getElementById('illustratedMapWrap'),
  streetMapWrap: document.getElementById('streetMapWrap'),
  territoryNodesLayer: document.getElementById('territoryNodesLayer'),
  territoryTooltip: document.getElementById('territoryTooltip'),
  searchAsMoveMap: document.getElementById('searchAsMoveMap'),
  zoomInBtn: document.getElementById('zoomInBtn'),
  zoomOutBtn: document.getElementById('zoomOutBtn'),
  mapPreviewCard: document.getElementById('mapPreviewCard'),
  installAppBtn: document.getElementById('installAppBtn'),
};

let deferredInstallPrompt = null;

async function init() {
  els.savedCount.textContent = String(state.savedIds.size);
  registerServiceWorker();
  initMap();
  bindEvents();
  await loadData();
  populateLocalityDropdown();
  renderTerritoryNodes();
  applyFiltersAndRender();
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

async function loadData() {
  try {
    const [listingsRes, statusRes] = await Promise.all([
      fetch('./data/listings.json', { cache: 'no-store' }),
      fetch('./data/status.json', { cache: 'no-store' }),
    ]);
    if (listingsRes.ok) {
      const payload = await listingsRes.json();
      state.allListings = Array.isArray(payload.listings) ? payload.listings : [];
      if (els.footerListingStat) {
        els.footerListingStat.textContent = `${state.allListings.length.toLocaleString('en-IN')} Bengaluru homes`;
      }
      if (payload.updatedAt) {
        const rel = formatRelativeTime(payload.updatedAt);
        els.lastUpdatedLabel.textContent = `Updated ${rel}`;
        els.dialogUpdatedText.textContent = `Last synced ${new Date(payload.updatedAt).toLocaleString()} (auto-updates every 4h)`;
      }
    }
    if (statusRes.ok) {
      state.status = await statusRes.json();
      renderStatusDialog();
    }
  } catch (err) {
    els.resultsCount.textContent = `Failed to load listings: ${err.message}`;
  }
}

function initMap() {
  if (typeof window.L === 'undefined') return;
  state.map = window.L.map('map', {
    zoomControl: false,
    attributionControl: true,
  }).setView([12.9716, 77.61], 12);

  window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors',
  }).addTo(state.map);

  state.markerLayer = window.L.layerGroup().addTo(state.map);

  state.map.on('moveend', () => {
    if (state.mapMode === 'street' && els.searchAsMoveMap.checked) {
      applyFiltersAndRender(false);
    }
  });
}

function populateLocalityDropdown() {
  const counts = new Map();
  for (const item of state.allListings) {
    if (!item.locality) continue;
    counts.set(item.locality, (counts.get(item.locality) || 0) + 1);
  }
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  for (const [loc, cnt] of sorted) {
    const opt = document.createElement('option');
    opt.value = loc;
    opt.textContent = `${loc} (${cnt})`;
    els.locality.appendChild(opt);
  }
}

function getHubStats(hub) {
  const matching = state.allListings.filter((item) =>
    hub.filterType === 'zone' ? item.zone === hub.value : item.locality === hub.value
  );
  const rents = matching.map((x) => x.rent).filter((r) => typeof r === 'number' && r > 0).sort((a, b) => a - b);
  const medianRent = rents.length > 0 ? rents[Math.floor(rents.length / 2)] : null;
  return { count: matching.length, medianRent };
}

function renderTerritoryNodes() {
  if (!els.territoryNodesLayer) return;
  const svgNS = 'http://www.w3.org/2000/svg';
  els.territoryNodesLayer.innerHTML = '';

  for (const hub of TERRITORY_HUBS) {
    const stats = getHubStats(hub);
    const isActive = state.activeHubId === hub.id;
    const g = document.createElementNS(svgNS, 'g');
    g.setAttribute('class', `territory-node ${isActive ? 'active' : ''}`);
    g.setAttribute('transform', `translate(${hub.x}, ${hub.y})`);
    g.setAttribute('data-hub-id', hub.id);

    const pillText = stats.count > 0 ? `${hub.label} · ${stats.count}` : hub.label;
    const pillWidth = Math.max(76, pillText.length * 6.9 + 18);

    g.innerHTML = `
      <circle class="node-ring" cx="0" cy="-4" r="30" fill="rgba(184, 74, 28, 0.16)" stroke="#b84a1c" stroke-width="1.8" stroke-dasharray="4 3"/>
      ${renderHandDrawnHouseSvg(hub.variant)}
      <rect class="node-pill" x="${-pillWidth / 2}" y="14" width="${pillWidth}" height="21" rx="10.5"/>
      <text x="0" y="28" text-anchor="middle" fill="#fcfaf4" font-family="Plus Jakarta Sans, sans-serif" font-size="10.5" font-weight="700">${escapeHtml(pillText)}</text>
    `;

    g.addEventListener('mouseenter', () => showTerritoryTooltip(hub, stats));
    g.addEventListener('click', () => selectTerritoryHub(hub, stats));
    els.territoryNodesLayer.appendChild(g);
  }
}

function renderHandDrawnHouseSvg(variant) {
  if (variant === 1) {
    // Tall illustrated apartment / cottage
    return `
      <g transform="translate(-17,-26)">
        <path d="M5,34 V13 L17,4 L29,13 V34 Z" fill="#fcfaf4" stroke="#2c2823" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M2,14 L17,2 L32,14" fill="none" stroke="url(#terracottaRoof)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
        <rect x="13" y="22" width="8" height="12" rx="1.5" fill="#cf622b" stroke="#2c2823" stroke-width="1.3"/>
        <rect x="9" y="13" width="5" height="5" fill="#d8ecf2" stroke="#2c2823" stroke-width="1.1"/>
        <rect x="20" y="13" width="5" height="5" fill="#d8ecf2" stroke="#2c2823" stroke-width="1.1"/>
      </g>
    `;
  }
  if (variant === 2) {
    // Wide cabin with chimney
    return `
      <g transform="translate(-19,-24)">
        <rect x="26" y="4" width="5" height="8" fill="#d8cbb8" stroke="#2c2823" stroke-width="1.2"/>
        <path d="M4,32 V14 L19,5 L34,14 V32 Z" fill="#f9f3e6" stroke="#2c2823" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M1,15 L19,3 L37,15" fill="none" stroke="url(#terracottaRoof)" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
        <rect x="15" y="21" width="8" height="11" rx="1.5" fill="#6b8164" stroke="#2c2823" stroke-width="1.3"/>
        <circle cx="10" cy="18" r="2.4" fill="#d8ecf2" stroke="#2c2823" stroke-width="1.1"/>
        <circle cx="28" cy="18" r="2.4" fill="#d8ecf2" stroke="#2c2823" stroke-width="1.1"/>
      </g>
    `;
  }
  // Classic pitched-roof storybook house
  return `
    <g transform="translate(-16,-24)">
      <path d="M4,32 V15 L16,5 L28,15 V32 Z" fill="#fcfaf4" stroke="#2c2823" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M1,16 L16,3 L31,16" fill="none" stroke="url(#terracottaRoof)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="12" y="21" width="8" height="11" rx="1.5" fill="#b84a1c" stroke="#2c2823" stroke-width="1.3"/>
      <rect x="8" y="13" width="4.5" height="4.5" fill="#d8ecf2" stroke="#2c2823" stroke-width="1.1"/>
      <rect x="19.5" y="13" width="4.5" height="4.5" fill="#d8ecf2" stroke="#2c2823" stroke-width="1.1"/>
    </g>
  `;
}

function showTerritoryTooltip(hub, stats) {
  const medianText = stats.medianRent ? `Median ₹${shortK(stats.medianRent)}/mo` : 'Rent varies';
  els.mapHoverSummary.textContent = `${hub.label}: ${stats.count} homes · ${medianText}`;
  els.territoryTooltip.innerHTML = `
    <h4 class="tooltip-title">${escapeHtml(hub.label)}</h4>
    <p class="tooltip-meta">${stats.count} active listing${stats.count === 1 ? '' : 's'} · ${escapeHtml(medianText)}</p>
    <button type="button" class="tooltip-btn" id="tooltipJumpBtn">Filter &amp; view homes ↓</button>
  `;
  els.territoryTooltip.classList.remove('hidden');
  document.getElementById('tooltipJumpBtn')?.addEventListener('click', () => {
    selectTerritoryHub(hub, stats, true);
  });
}

function selectTerritoryHub(hub, stats, scrollToHomes = false) {
  if (state.activeHubId === hub.id && !scrollToHomes) {
    clearTerritoryHub();
    return;
  }
  state.activeHubId = hub.id;
  els.zone.value = hub.filterType === 'zone' ? hub.value : '';
  els.locality.value = hub.filterType === 'locality' ? hub.value : '';
  els.clearMapLocBtn.classList.remove('hidden');
  showTerritoryTooltip(hub, stats);
  renderTerritoryNodes();
  applyFiltersAndRender();
  if (scrollToHomes) {
    document.getElementById('homesSection')?.scrollIntoView({ behavior: 'smooth' });
  }
}

function clearTerritoryHub() {
  state.activeHubId = null;
  els.zone.value = '';
  els.locality.value = '';
  els.clearMapLocBtn.classList.add('hidden');
  els.territoryTooltip.classList.add('hidden');
  els.mapHoverSummary.textContent = 'Hover or tap a cottage to inspect locality rent & listings';
  renderTerritoryNodes();
  applyFiltersAndRender();
}

function setMapMode(mode) {
  state.mapMode = mode;
  const isStreet = mode === 'street';
  els.modeIllustratedBtn.classList.toggle('active', !isStreet);
  els.modeStreetBtn.classList.toggle('active', isStreet);
  els.illustratedMapWrap.classList.toggle('hidden', isStreet);
  els.streetMapWrap.classList.toggle('hidden', !isStreet);
  if (isStreet) {
    setTimeout(() => {
      state.map?.invalidateSize();
      renderMapMarkers();
    }, 60);
  }
}

function applyCategoryPreset(cat) {
  state.activeCat = cat;
  state.propertyType = '';
  state.furnishing = '';
  els.maxRent.value = '';
  els.minRent.value = '';

  if (cat === '1bhk') state.propertyType = '1 BHK';
  else if (cat === '2bhk') state.propertyType = '2 BHK';
  else if (cat === '3bhk') state.propertyType = '3 BHK';
  else if (cat === 'studio') state.propertyType = '1 RK / Studio';
  else if (cat === 'flatmate') state.propertyType = 'Flatmate / Shared';
  else if (cat === 'pg') state.propertyType = 'PG / Coliving';
  else if (cat === 'budget25') els.maxRent.value = '25000';
  else if (cat === 'furnished') state.furnishing = 'Fully Furnished';

  syncFilterChipsFromState();
  applyFiltersAndRender();
}

function syncFilterChipsFromState() {
  document.querySelectorAll('.ribbon-chip').forEach((chip) => {
    chip.classList.toggle('active', chip.getAttribute('data-cat') === state.activeCat);
  });
  document.querySelectorAll('.nav-pill-link[data-nav-cat]').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-nav-cat') === state.activeCat);
  });
  document.querySelectorAll('#typeOptions .pop-chip').forEach((c) => {
    c.classList.toggle('active', (c.getAttribute('data-value') || '') === state.propertyType);
  });
  document.querySelectorAll('#furnishingOptions .pop-chip').forEach((c) => {
    c.classList.toggle('active', (c.getAttribute('data-value') || '') === state.furnishing);
  });
  document.querySelectorAll('#budgetPresets .pop-chip').forEach((c) => {
    const targetMax = c.getAttribute('data-max-rent') || '';
    c.classList.toggle('active', !els.minRent.value && (els.maxRent.value || '') === targetMax);
  });
}

function getFilteredListings() {
  const q = els.search.value.trim().toLowerCase();
  const zone = els.zone.value;
  const locality = els.locality.value;
  const minRent = els.minRent.value ? Number(els.minRent.value) : null;
  const maxRent = els.maxRent.value ? Number(els.maxRent.value) : null;
  const source = els.source.value;
  const mapBounds =
    state.mapMode === 'street' && els.searchAsMoveMap.checked && state.map ? state.map.getBounds() : null;

  let items = state.allListings.filter((item) => {
    if (zone && item.zone !== zone) return false;
    if (locality && item.locality !== locality) return false;
    if (state.activeCat === '3bhk') {
      if (item.propertyType !== '3 BHK' && item.propertyType !== '4+ BHK') return false;
    } else if (state.propertyType && item.propertyType !== state.propertyType) {
      return false;
    }
    if (state.furnishing && item.furnishing !== state.furnishing) return false;
    if (source && item.source !== source) return false;
    if (minRent != null && (item.rent == null || item.rent < minRent)) return false;
    if (maxRent != null && (item.rent == null || item.rent > maxRent)) return false;
    if (els.noBrokerOnly.checked && item.brokerage !== 'No Brokerage / Owner') return false;
    if (els.hideSeeking.checked && item.intent === 'seeking') return false;
    if (els.hideScams.checked && Array.isArray(item.scamFlags) && item.scamFlags.length > 0) return false;
    if (els.savedOnly.checked && !state.savedIds.has(item.id)) return false;

    if (mapBounds && item.lat && item.lng) {
      if (!mapBounds.contains([item.lat, item.lng])) return false;
    }

    if (q) {
      const hay = `${item.title} ${item.description} ${item.locality} ${item.address} ${item.sourceLabel} ${item.propertyType}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const sortMode = els.sort.value;
  items = [...items].sort((a, b) => {
    if (sortMode === 'rent-asc') return (a.rent ?? 9e9) - (b.rent ?? 9e9);
    if (sortMode === 'rent-desc') return (b.rent ?? -1) - (a.rent ?? -1);
    return Date.parse(b.postedAt || b.scrapedAt) - Date.parse(a.postedAt || a.scrapedAt);
  });

  return items;
}

function applyFiltersAndRender(resetLimit = true) {
  if (resetLimit) state.visibleLimit = PAGE_BATCH;
  state.filtered = getFilteredListings();
  syncSummaryIndicators();

  const locSuffix = els.locality.value
    ? ` in ${els.locality.value}`
    : els.zone.value
      ? ` in ${els.zone.value} Bengaluru`
      : '';
  els.resultsCount.textContent = `${state.filtered.length.toLocaleString('en-IN')} home${state.filtered.length === 1 ? '' : 's'}${locSuffix}`;

  renderCards();
  if (state.mapMode === 'street') {
    renderMapMarkers();
  }

  if (state.selectedId) {
    const stillVisible = state.filtered.find((x) => x.id === state.selectedId);
    if (stillVisible) renderPreviewCard(stillVisible);
    else hidePreviewCard();
  }
}

function syncSummaryIndicators() {
  const minR = els.minRent.value;
  const maxR = els.maxRent.value;

  let activeCount = 0;
  if (state.propertyType) activeCount++;
  if (state.furnishing) activeCount++;
  if (els.zone.value) activeCount++;
  if (els.locality.value) activeCount++;
  if (minR || maxR) activeCount++;
  if (els.source.value) activeCount++;
  if (els.noBrokerOnly.checked) activeCount++;
  if (!els.hideSeeking.checked) activeCount++;
  if (!els.hideScams.checked) activeCount++;
  if (els.savedOnly.checked) activeCount++;

  els.activeFiltersBadge.textContent = String(activeCount);
  els.activeFiltersBadge.classList.toggle('hidden', activeCount === 0);
  els.openFiltersBtn.classList.toggle('has-active', activeCount > 0);
  els.quickResetBtn.classList.toggle('hidden', activeCount === 0 && !els.search.value.trim() && state.activeCat === 'all');
  els.savedQuickBtn.classList.toggle('active', els.savedOnly.checked);
  els.clearMapLocBtn.classList.toggle('hidden', !els.locality.value && !els.zone.value);
  els.applyFiltersBtn.textContent = `Show ${state.filtered.length.toLocaleString('en-IN')} homes`;
}

function renderCards() {
  if (state.filtered.length === 0) {
    els.grid.innerHTML = `
      <div class="empty-state">
        <h3>No Bengaluru homes match these filters</h3>
        <p>${
          state.allListings.length === 0
            ? 'No listings have been scraped yet. Trigger the GitHub Action or run <code>npm run scrape</code>.'
            : 'Try selecting another cottage on the territory map or clearing your active filters.'
        }</p>
      </div>
    `;
    return;
  }

  const slice = state.filtered.slice(0, state.visibleLimit);
  const cardsHtml = slice.map(renderCardHtml).join('');
  const loadMoreHtml =
    state.filtered.length > state.visibleLimit
      ? `<div class="load-more-wrap"><button type="button" class="load-more-btn" id="loadMoreBtn">Show more (${state.filtered.length - state.visibleLimit} remaining)</button></div>`
      : '';

  els.grid.innerHTML = cardsHtml + loadMoreHtml;
}

function renderCardHtml(item) {
  const isSaved = state.savedIds.has(item.id);
  const isSelected = state.selectedId === item.id;
  const images = Array.isArray(item.images) ? item.images.filter(Boolean) : [];
  const imgIdx = Math.min(state.cardPhotoIdx.get(item.id) || 0, Math.max(0, images.length - 1));
  const imgUrl = images[imgIdx] || '';
  const hasScam = Array.isArray(item.scamFlags) && item.scamFlags.length > 0;

  const specs = [
    item.propertyType && item.propertyType !== 'Other' ? item.propertyType : '',
    item.furnishing && item.furnishing !== 'Unspecified' ? item.furnishing : '',
    item.areaSqft ? `${item.areaSqft.toLocaleString('en-IN')} sqft` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const priceHtml = item.rent
    ? `<span class="card-price">₹${item.rent.toLocaleString('en-IN')}</span> <span class="card-price-unit">/ mo</span>`
    : `<span class="card-price-muted">Rent on request</span>`;

  const dotsHtml =
    images.length > 1
      ? `<div class="thumb-dots">${images
          .slice(0, 5)
          .map((_, idx) => `<span class="thumb-dot ${idx === imgIdx ? 'active' : ''}"></span>`)
          .join('')}</div>
         <button type="button" class="thumb-nav-btn thumb-nav-prev" data-photo-nav="prev" data-photo-id="${escapeHtml(item.id)}" aria-label="Previous photo">‹</button>
         <button type="button" class="thumb-nav-btn thumb-nav-next" data-photo-nav="next" data-photo-id="${escapeHtml(item.id)}" aria-label="Next photo">›</button>`
      : '';

  return `
    <article class="listing-card ${isSelected ? 'selected' : ''}" data-card-id="${escapeHtml(item.id)}">
      <div class="thumb-wrap">
        ${
          imgUrl
            ? `<img class="thumb-img" src="${escapeHtml(imgUrl)}" alt="${escapeHtml(item.title)}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.classList.remove('hidden');" />
               <div class="thumb-fallback hidden">${fallbackSvg(item)}</div>`
            : `<div class="thumb-fallback">${fallbackSvg(item)}</div>`
        }
        <div class="thumb-top-badges">
          <span class="thumb-source-tag">${escapeHtml(item.sourceLabel || item.source)}</span>
          ${item.brokerage === 'No Brokerage / Owner' ? '<span class="thumb-nobroker-tag">No Brokerage</span>' : ''}
        </div>
        <button type="button" class="heart-btn ${isSaved ? 'saved' : ''}" data-save-id="${escapeHtml(item.id)}" aria-label="Save listing">
          ${heartSvg(isSaved)}
        </button>
        ${dotsHtml}
      </div>

      <div class="card-body">
        <div class="card-title-row">
          <h3 class="card-title">${escapeHtml(item.locality || item.title)}</h3>
          <span class="card-zone-badge">${escapeHtml(item.zone || 'Bengaluru')}</span>
        </div>

        <p class="card-desc-line">${escapeHtml(item.title)}</p>
        <div class="card-specs-line">${escapeHtml(specs || item.address || 'Bengaluru rental')}</div>

        <div class="card-bottom">
          <div>${priceHtml}</div>
          <div class="card-actions-inline">
            ${hasScam ? `<span class="badge-scam" title="${escapeHtml(item.scamFlags.join('; '))}">Flagged</span>` : ''}
            <span>${formatRelativeTime(item.postedAt || item.scrapedAt)}</span>
            ${
              item.url
                ? `<a class="card-open-link" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">Open ↗</a>`
                : ''
            }
          </div>
        </div>
      </div>
    </article>
  `;
}

function renderMapMarkers() {
  if (!state.map || !state.markerLayer) return;
  state.markerLayer.clearLayers();
  state.markersById.clear();

  for (const item of state.filtered.slice(0, 220)) {
    if (!item.lat || !item.lng) continue;
    const jitterLat = item.lat + seededOffset(item.id, 1);
    const jitterLng = item.lng + seededOffset(item.id, 2);
    const isActive = state.selectedId === item.id;
    const pillLabel = item.rent ? `₹${shortK(item.rent)}` : 'BLR';

    const icon = window.L.divIcon({
      className: 'blr-price-pin-wrap',
      html: `<div class="blr-price-pin ${isActive ? 'active' : ''}">${escapeHtml(pillLabel)}</div>`,
      iconSize: null,
      iconAnchor: [24, 14],
    });

    const marker = window.L.marker([jitterLat, jitterLng], { icon })
      .on('click', () => {
        selectListing(item.id, false);
      })
      .addTo(state.markerLayer);

    state.markersById.set(item.id, marker);
  }
}

function selectListing(id, panMap = true) {
  state.selectedId = id;
  const item = state.filtered.find((x) => x.id === id);
  if (!item) return;

  document.querySelectorAll('.listing-card.selected').forEach((el) => el.classList.remove('selected'));
  const cardEl = document.querySelector(`.listing-card[data-card-id="${CSS.escape(id)}"]`);
  if (cardEl) cardEl.classList.add('selected');

  highlightMarker(id);
  renderPreviewCard(item);

  if (panMap && state.map && item.lat && item.lng) {
    state.map.panTo([item.lat, item.lng], { animate: true });
  }
}

function highlightMarker(id) {
  for (const [mId, marker] of state.markersById.entries()) {
    const el = marker.getElement()?.querySelector('.blr-price-pin');
    if (el) el.classList.toggle('active', mId === id);
    if (mId === id && marker.setZIndexOffset) {
      marker.setZIndexOffset(1000);
    } else if (marker.setZIndexOffset) {
      marker.setZIndexOffset(0);
    }
  }
}

function renderPreviewCard(item) {
  const isSaved = state.savedIds.has(item.id);
  const imgUrl = item.images && item.images[0] ? item.images[0] : '';
  const rentText = item.rent ? `₹${item.rent.toLocaleString('en-IN')} / mo` : 'Rent on request';

  els.mapPreviewCard.innerHTML = `
    <div class="preview-img-box">
      ${
        imgUrl
          ? `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(item.title)}" onerror="this.style.display='none'" />`
          : `<div class="thumb-fallback">${fallbackSvg(item)}</div>`
      }
      <button type="button" class="preview-close-btn" id="closePreviewBtn" aria-label="Close preview">✕</button>
      <button type="button" class="preview-heart-badge ${isSaved ? 'saved' : ''}" data-save-id="${escapeHtml(item.id)}" aria-label="Save listing">
        ${heartSvg(isSaved)}
      </button>
    </div>
    <div class="preview-body">
      <h3 class="preview-title">${escapeHtml(item.title)}</h3>
      <p class="preview-loc">Bengaluru, ${escapeHtml(item.locality)} · ${escapeHtml(item.sourceLabel || item.source)}</p>
      <div class="preview-footer">
        <span class="preview-specs">${escapeHtml(item.propertyType || 'Rental')}</span>
        <span class="${item.rent ? 'card-price' : 'card-price-muted'}">${escapeHtml(rentText)}</span>
      </div>
      <div class="preview-actions">
        <button type="button" class="preview-detail-btn" data-detail-id="${escapeHtml(item.id)}">Quick View</button>
        ${
          item.url
            ? `<a class="preview-link" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">Open Listing ↗</a>`
            : ''
        }
      </div>
    </div>
  `;
  els.mapPreviewCard.classList.remove('hidden');
}

function hidePreviewCard() {
  state.selectedId = null;
  els.mapPreviewCard.classList.add('hidden');
  highlightMarker(null);
}

function openDetailModal(id) {
  const item = state.allListings.find((x) => x.id === id);
  if (!item) return;
  const isSaved = state.savedIds.has(item.id);
  const images = Array.isArray(item.images) ? item.images.filter(Boolean) : [];
  const hasScam = Array.isArray(item.scamFlags) && item.scamFlags.length > 0;
  const rentText = item.rent ? `₹${item.rent.toLocaleString('en-IN')} / month` : 'Rent on request';
  const depositText = item.deposit ? `₹${item.deposit.toLocaleString('en-IN')}` : 'Not specified';

  els.detailDialogContent.innerHTML = `
    <div class="detail-body">
      <div class="dialog-head">
        <div>
          <h3>${escapeHtml(item.title)}</h3>
          <p class="dialog-sub">Bengaluru · ${escapeHtml(item.locality)} (${escapeHtml(item.zone || 'Bengaluru')}) · ${escapeHtml(item.sourceLabel || item.source)}</p>
        </div>
        <button type="button" class="dialog-close-btn" id="closeDetailBtn" aria-label="Close">✕</button>
      </div>

      ${
        images.length > 0
          ? `<div class="detail-gallery">${images
              .slice(0, 4)
              .map((src) => `<img src="${escapeHtml(src)}" alt="${escapeHtml(item.title)}" onerror="this.style.display='none'" />`)
              .join('')}</div>`
          : ''
      }

      ${
        hasScam
          ? `<div class="detail-scam-box"><strong>Heads up — flagged pattern:</strong> ${escapeHtml(item.scamFlags.join(' · '))}</div>`
          : ''
      }

      <div class="detail-specs-grid">
        <div class="detail-spec-box"><span class="detail-spec-k">Monthly Rent</span><span class="detail-spec-v">${escapeHtml(rentText)}</span></div>
        <div class="detail-spec-box"><span class="detail-spec-k">Deposit</span><span class="detail-spec-v">${escapeHtml(depositText)}</span></div>
        <div class="detail-spec-box"><span class="detail-spec-k">Type</span><span class="detail-spec-v">${escapeHtml(item.propertyType || 'Rental')}</span></div>
        <div class="detail-spec-box"><span class="detail-spec-k">Furnishing</span><span class="detail-spec-v">${escapeHtml(item.furnishing || 'Unspecified')}</span></div>
        <div class="detail-spec-box"><span class="detail-spec-k">Brokerage</span><span class="detail-spec-v">${escapeHtml(item.brokerage || 'Unknown')}</span></div>
        <div class="detail-spec-box"><span class="detail-spec-k">Area</span><span class="detail-spec-v">${item.areaSqft ? `${item.areaSqft.toLocaleString('en-IN')} sqft` : 'Not specified'}</span></div>
      </div>

      <p class="detail-description">${escapeHtml(item.description || item.address || 'No additional description provided.')}</p>

      <div class="detail-footer">
        <button type="button" class="paper-chip-btn" id="detailSaveBtn">
          ${heartSvg(isSaved)}
          <span>${isSaved ? 'Saved to Shortlist' : 'Save to Shortlist'}</span>
        </button>
        ${
          item.url
            ? `<a class="sketch-primary-btn" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">Open Original Listing ↗</a>`
            : ''
        }
      </div>
    </div>
  `;

  els.detailDialog.showModal();
  document.getElementById('closeDetailBtn')?.addEventListener('click', () => els.detailDialog.close());
  document.getElementById('detailSaveBtn')?.addEventListener('click', () => {
    toggleSave(item.id);
    openDetailModal(item.id);
  });
}

function renderStatusDialog() {
  if (!state.status || !Array.isArray(state.status.collectors)) {
    els.statusBody.innerHTML = '<p>No collector report available yet.</p>';
    return;
  }

  const okCount = state.status.collectors.filter((c) => c.status === 'ok').length;
  els.healthDot.style.background = okCount > 0 ? '#ffffff' : '#fde68a';

  els.statusBody.innerHTML = state.status.collectors
    .map((c) => {
      const cls = c.status === 'ok' ? 'status-ok' : c.status === 'skipped' ? 'status-warn' : 'status-bad';
      return `
        <div class="status-row">
          <strong>${escapeHtml(c.label)}</strong>
          <span class="status-pill ${cls}">${escapeHtml(c.status.toUpperCase())}</span>
          <span>${c.accepted} / ${c.fetchedRaw}</span>
          <span>${escapeHtml(c.message || '')}</span>
        </div>
      `;
    })
    .join('');
}

function resetAllFilters() {
  els.search.value = '';
  els.zone.value = '';
  els.locality.value = '';
  els.minRent.value = '';
  els.maxRent.value = '';
  els.source.value = '';
  els.sort.value = 'newest';
  state.activeCat = 'all';
  state.activeHubId = null;
  state.propertyType = '';
  state.furnishing = '';
  els.noBrokerOnly.checked = false;
  els.hideSeeking.checked = true;
  els.hideScams.checked = true;
  els.savedOnly.checked = false;
  els.searchAsMoveMap.checked = false;
  els.territoryTooltip.classList.add('hidden');
  els.mapHoverSummary.textContent = 'Hover or tap a cottage to inspect locality rent & listings';
  renderTerritoryNodes();
  syncFilterChipsFromState();
  applyFiltersAndRender();
}

function bindEvents() {
  els.searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    applyFiltersAndRender();
  });
  els.search.addEventListener('input', () => applyFiltersAndRender());

  els.modeIllustratedBtn.addEventListener('click', () => setMapMode('illustrated'));
  els.modeStreetBtn.addEventListener('click', () => setMapMode('street'));
  els.clearMapLocBtn.addEventListener('click', clearTerritoryHub);

  els.openFiltersBtn.addEventListener('click', () => els.filtersDialog.showModal());
  els.footerFiltersBtn.addEventListener('click', () => els.filtersDialog.showModal());
  els.closeFiltersBtn.addEventListener('click', () => els.filtersDialog.close());
  els.applyFiltersBtn.addEventListener('click', () => {
    els.filtersDialog.close();
    applyFiltersAndRender();
  });

  for (const dlg of [els.filtersDialog, els.detailDialog, els.statusDialog]) {
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) dlg.close();
    });
  }

  // Category ribbon
  els.categoryScroll.addEventListener('click', (e) => {
    const chip = e.target.closest('.ribbon-chip');
    if (!chip) return;
    applyCategoryPreset(chip.getAttribute('data-cat') || 'all');
  });

  // Top nav & footer shortcut links
  document.querySelectorAll('[data-nav-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyCategoryPreset(btn.getAttribute('data-nav-cat') || 'all');
      document.getElementById('homesSection')?.scrollIntoView({ behavior: 'smooth' });
    });
  });

  document.querySelectorAll('[data-nav-action="nobroker"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      els.noBrokerOnly.checked = !els.noBrokerOnly.checked;
      applyFiltersAndRender();
      document.getElementById('homesSection')?.scrollIntoView({ behavior: 'smooth' });
    });
  });

  for (const el of [els.zone, els.locality, els.minRent, els.maxRent, els.source, els.sort, els.noBrokerOnly, els.hideSeeking, els.hideScams, els.savedOnly]) {
    el.addEventListener('input', () => {
      syncFilterChipsFromState();
      applyFiltersAndRender();
    });
    el.addEventListener('change', () => {
      syncFilterChipsFromState();
      applyFiltersAndRender();
    });
  }

  els.searchAsMoveMap.addEventListener('change', () => applyFiltersAndRender());

  document.querySelectorAll('#typeOptions .pop-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      state.activeCat = 'all';
      state.propertyType = chip.getAttribute('data-value') || '';
      syncFilterChipsFromState();
      applyFiltersAndRender();
    });
  });

  document.querySelectorAll('#furnishingOptions .pop-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      state.furnishing = chip.getAttribute('data-value') || '';
      syncFilterChipsFromState();
      applyFiltersAndRender();
    });
  });

  document.querySelectorAll('#budgetPresets .pop-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      els.minRent.value = '';
      els.maxRent.value = chip.getAttribute('data-max-rent') || '';
      syncFilterChipsFromState();
      applyFiltersAndRender();
    });
  });

  els.savedQuickBtn.addEventListener('click', () => {
    els.savedOnly.checked = !els.savedOnly.checked;
    applyFiltersAndRender();
  });

  els.resetBtn.addEventListener('click', resetAllFilters);
  els.quickResetBtn.addEventListener('click', resetAllFilters);
  els.footerResetBtn.addEventListener('click', resetAllFilters);

  els.grid.addEventListener('click', (e) => {
    const loadMore = e.target.closest('#loadMoreBtn');
    if (loadMore) {
      state.visibleLimit += PAGE_BATCH;
      renderCards();
      return;
    }

    const photoNav = e.target.closest('[data-photo-nav]');
    if (photoNav) {
      e.stopPropagation();
      const id = photoNav.getAttribute('data-photo-id');
      const dir = photoNav.getAttribute('data-photo-nav') === 'next' ? 1 : -1;
      const item = state.filtered.find((x) => x.id === id);
      const len = item?.images?.length || 1;
      const cur = state.cardPhotoIdx.get(id) || 0;
      state.cardPhotoIdx.set(id, (cur + dir + len) % len);
      renderCards();
      return;
    }

    const saveBtn = e.target.closest('[data-save-id]');
    if (saveBtn) {
      e.stopPropagation();
      toggleSave(saveBtn.getAttribute('data-save-id'));
      return;
    }

    if (e.target.closest('a')) return;

    const card = e.target.closest('[data-card-id]');
    if (card) {
      const id = card.getAttribute('data-card-id');
      selectListing(id, true);
      openDetailModal(id);
    }
  });

  els.mapPreviewCard.addEventListener('click', (e) => {
    if (e.target.closest('#closePreviewBtn')) {
      hidePreviewCard();
      return;
    }
    const detailBtn = e.target.closest('[data-detail-id]');
    if (detailBtn) {
      openDetailModal(detailBtn.getAttribute('data-detail-id'));
      return;
    }
    const saveBtn = e.target.closest('[data-save-id]');
    if (saveBtn) {
      toggleSave(saveBtn.getAttribute('data-save-id'));
    }
  });

  els.zoomInBtn.addEventListener('click', () => state.map?.zoomIn());
  els.zoomOutBtn.addEventListener('click', () => state.map?.zoomOut());

  els.openStatusBtn.addEventListener('click', () => els.statusDialog.showModal());
  els.navSourcesBtn.addEventListener('click', () => els.statusDialog.showModal());
  els.footerSourcesBtn.addEventListener('click', () => els.statusDialog.showModal());
  els.closeStatusBtn.addEventListener('click', () => els.statusDialog.close());

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    els.installAppBtn?.classList.remove('hidden');
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    els.installAppBtn?.classList.add('hidden');
  });

  els.installAppBtn?.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    els.installAppBtn.classList.add('hidden');
  });
}

function toggleSave(id) {
  if (state.savedIds.has(id)) state.savedIds.delete(id);
  else state.savedIds.add(id);
  localStorage.setItem(SAVED_KEY, JSON.stringify([...state.savedIds]));
  els.savedCount.textContent = String(state.savedIds.size);
  applyFiltersAndRender(false);
}

function seededOffset(id, axis) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i) + axis * 17) % 1000;
  }
  return ((hash / 1000) - 0.5) * 0.006;
}

function shortK(num) {
  const n = Number(num);
  if (n >= 100000) return `${(n / 100000).toFixed(1).replace(/\.0$/, '')}L`;
  if (n >= 1000) return `${Math.round(n / 1000)}k`;
  return String(n);
}

function formatRelativeTime(iso) {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return 'Recently';
  const diffHrs = Math.round((Date.now() - ms) / 3600000);
  if (diffHrs < 1) return 'Just now';
  if (diffHrs < 24) return `${diffHrs}h ago`;
  return `${Math.round(diffHrs / 24)}d ago`;
}

function heartSvg(filled) {
  return `<svg width="15" height="15" viewBox="0 0 24 24" fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>`;
}

function fallbackSvg(item) {
  return `
    <svg width="46" height="40" viewBox="0 0 46 40" fill="none">
      <path d="M8 35 V18 L23 7 L38 18 V35 Z" fill="#fcfaf4" stroke="#2c2823" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M4 19 L23 5 L42 19" stroke="#b84a1c" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="19" y="23" width="8" height="12" rx="1.5" fill="#6b8164" stroke="#2c2823" stroke-width="1.4"/>
    </svg>
    <span class="thumb-fallback-label">${escapeHtml(item.propertyType || 'Bengaluru Home')}</span>
  `;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

init();
