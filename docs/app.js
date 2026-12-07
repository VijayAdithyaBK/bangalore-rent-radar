const SAVED_KEY = 'blr_rent_radar_saved_v1';
const FAV_DB_NAME = 'gudu_favorites_db';
const FAV_STORE_NAME = 'kv';
const PAGE_BATCH = 60;

const state = {
  allListings: [],
  filtered: [],
  visibleLimit: PAGE_BATCH,
  status: null,
  savedIds: new Set(JSON.parse(localStorage.getItem(SAVED_KEY) || '[]')),
  selectedId: null,
  activeLegend: '',
  propertyType: '',
  furnishing: '',
  listOpen: false,
  searchOpen: false,
  map: null,
  markerLayer: null,
  markersById: new Map(),
};

const els = {
  searchToggleBtn: document.getElementById('searchToggleBtn'),
  searchForm: document.getElementById('searchForm'),
  search: document.getElementById('searchInput'),
  searchClearBtn: document.getElementById('searchClearBtn'),
  modeMapBtn: document.getElementById('modeMapBtn'),
  modeListBtn: document.getElementById('modeListBtn'),
  listDrawer: document.getElementById('listDrawer'),
  drawerHeading: document.getElementById('drawerHeading'),
  closeListDrawerBtn: document.getElementById('closeListDrawerBtn'),
  openSyncBtn: document.getElementById('openSyncBtn'),
  drawerCountLabel: document.getElementById('drawerCountLabel'),
  openFiltersBtn: document.getElementById('openFiltersBtn'),
  closeFiltersBtn: document.getElementById('closeFiltersBtn'),
  applyFiltersBtn: document.getElementById('applyFiltersBtn'),
  filtersDialog: document.getElementById('filtersDialog'),
  activeFiltersBadge: document.getElementById('activeFiltersBadge'),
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
  lastUpdatedBadge: document.getElementById('lastUpdatedBadge'),
  lastUpdatedLabel: document.getElementById('lastUpdatedLabel'),
  healthDot: document.getElementById('healthDot'),
  resetBtn: document.getElementById('resetFiltersBtn'),
  openStatusBtn: document.getElementById('openStatusBtn'),
  closeStatusBtn: document.getElementById('closeStatusBtn'),
  statusDialog: document.getElementById('statusDialog'),
  statusBody: document.getElementById('statusBody'),
  dialogUpdatedText: document.getElementById('dialogUpdatedText'),
  detailDialog: document.getElementById('detailDialog'),
  detailDialogContent: document.getElementById('detailDialogContent'),
  syncDialog: document.getElementById('syncDialog'),
  closeSyncBtn: document.getElementById('closeSyncBtn'),
  syncFeedback: document.getElementById('syncFeedback'),
  syncLinkInput: document.getElementById('syncLinkInput'),
  copySyncLinkBtn: document.getElementById('copySyncLinkBtn'),
  syncCodeInput: document.getElementById('syncCodeInput'),
  importSyncCodeBtn: document.getElementById('importSyncCodeBtn'),
  exportFavJsonBtn: document.getElementById('exportFavJsonBtn'),
  importFavJsonInput: document.getElementById('importFavJsonInput'),
  openSyncFromStatusBtn: document.getElementById('openSyncFromStatusBtn'),
  specimenCard: document.getElementById('specimenCard'),
  readMoreBtn: document.getElementById('readMoreBtn'),
  searchAsMoveMap: document.getElementById('searchAsMoveMap'),
  zoomInBtn: document.getElementById('zoomInBtn'),
  zoomOutBtn: document.getElementById('zoomOutBtn'),
  installAppBtn: document.getElementById('installAppBtn'),
};

let deferredInstallPrompt = null;

async function init() {
  await hydrateSavedFavorites();
  els.savedCount.textContent = String(state.savedIds.size);
  registerServiceWorker();
  initMap();
  bindEvents();
  await loadData();
  populateLocalityDropdown();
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
      if (payload.updatedAt) {
        const rel = formatRelativeTime(payload.updatedAt);
        els.lastUpdatedLabel.textContent = `Updated ${rel}`;
        els.dialogUpdatedText.textContent = `Last synced ${new Date(payload.updatedAt).toLocaleString()}`;
      }
    }
    if (statusRes.ok) {
      state.status = await statusRes.json();
      renderStatusDialog();
    }
  } catch (err) {
    els.resultsCount.textContent = `Load error: ${err.message}`;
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
    attribution: '&copy; OpenStreetMap',
  }).addTo(state.map);

  state.markerLayer = window.L.layerGroup().addTo(state.map);

  state.map.on('zoomend', () => {
    renderMapMarkers();
  });

  state.map.on('moveend', () => {
    if (els.searchAsMoveMap.checked) {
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

function toggleLegendFilter(key) {
  const next = state.activeLegend === key ? '' : key;
  state.activeLegend = next;
  state.propertyType = '';
  els.maxRent.value = '';
  els.noBrokerOnly.checked = false;

  if (next === '1bhk') state.propertyType = '1 BHK';
  else if (next === '2bhk') state.propertyType = '2 BHK';
  else if (next === '3bhk') state.propertyType = '3 BHK';
  else if (next === 'flatmate') state.propertyType = 'Flatmate / Shared';
  else if (next === 'nobroker') els.noBrokerOnly.checked = true;
  else if (next === 'budget25') els.maxRent.value = '25000';

  syncFilterChipsFromState();
  applyFiltersAndRender();
}

function syncFilterChipsFromState() {
  document.querySelectorAll('.legend-item').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-legend') === state.activeLegend);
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
    els.searchAsMoveMap.checked && state.map ? state.map.getBounds() : null;

  let items = state.allListings.filter((item) => {
    if (zone && item.zone !== zone) return false;
    if (locality && item.locality !== locality) return false;
    if (state.activeLegend === '3bhk') {
      if (item.propertyType !== '3 BHK' && item.propertyType !== '4+ BHK') return false;
    } else if (state.activeLegend === 'flatmate') {
      if (item.propertyType !== 'Flatmate / Shared' && item.propertyType !== 'PG / Coliving') return false;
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
  syncHudBadges();

  const countText = `${state.filtered.length.toLocaleString('en-IN')} homes`;
  els.resultsCount.textContent = countText;
  els.drawerCountLabel.textContent = countText;
  if (els.drawerHeading) {
    els.drawerHeading.textContent = els.savedOnly.checked ? 'Saved Homes' : 'Homes';
  }

  const stillVisible = state.selectedId ? state.filtered.find((x) => x.id === state.selectedId) : null;
  if (stillVisible) {
    renderSpecimenCard(stillVisible);
  } else if (state.filtered.length > 0) {
    const first = state.filtered.find((x) => x.lat && x.lng) || state.filtered[0];
    state.selectedId = first.id;
    renderSpecimenCard(first);
  } else {
    state.selectedId = null;
    els.specimenCard.classList.add('hidden');
  }

  renderDrawerCards();
  renderMapMarkers();
}

function syncHudBadges() {
  let activeCount = 0;
  if (state.propertyType || state.activeLegend) activeCount++;
  if (state.furnishing) activeCount++;
  if (els.zone.value) activeCount++;
  if (els.locality.value) activeCount++;
  if (els.minRent.value || els.maxRent.value) activeCount++;
  if (els.source.value) activeCount++;
  if (els.noBrokerOnly.checked) activeCount++;
  if (!els.hideSeeking.checked) activeCount++;
  if (!els.hideScams.checked) activeCount++;
  if (els.savedOnly.checked) activeCount++;

  els.activeFiltersBadge.textContent = String(activeCount);
  els.activeFiltersBadge.classList.toggle('hidden', activeCount === 0);
  els.savedQuickBtn.classList.toggle('active', els.savedOnly.checked);
  els.searchClearBtn.classList.toggle('hidden', !els.search.value.trim());
  els.applyFiltersBtn.textContent = `Show ${state.filtered.length.toLocaleString('en-IN')} homes`;
}

function renderMapMarkers() {
  if (!state.map || !state.markerLayer) return;
  state.markerLayer.clearLayers();
  state.markersById.clear();

  const zoom = state.map.getZoom();
  const selectedItem = state.filtered.find((x) => x.id === state.selectedId && x.lat && x.lng);

  if (zoom <= 12) {
    const buckets = new Map();
    for (const item of state.filtered) {
      if (!item.lat || !item.lng) continue;
      const key = item.locality || item.zone || 'Bengaluru';
      if (!buckets.has(key)) {
        buckets.set(key, { key, items: [], sumLat: 0, sumLng: 0 });
      }
      const b = buckets.get(key);
      b.items.push(item);
      b.sumLat += item.lat;
      b.sumLng += item.lng;
    }

    for (const bucket of buckets.values()) {
      const lat = bucket.sumLat / bucket.items.length;
      const lng = bucket.sumLng / bucket.items.length;

      const icon = window.L.divIcon({
        className: 'atlas-pin-wrap',
        html: `<div class="atlas-cluster-pill" title="${escapeHtml(bucket.key)}"><span class="pin-icon">${homePinSvg()}</span><span>${bucket.items.length}</span></div>`,
        iconSize: null,
        iconAnchor: [24, 14],
      });

      window.L.marker([lat, lng], { icon })
        .on('click', () => {
          const topItem = bucket.items[0];
          if (topItem) selectListing(topItem.id, false);
          state.map.setView([lat, lng], Math.max(14, zoom + 2), { animate: true });
        })
        .addTo(state.markerLayer);
    }
  } else {
    for (const item of state.filtered.slice(0, 220)) {
      if (!item.lat || !item.lng || item.id === state.selectedId) continue;
      const jitterLat = item.lat + seededOffset(item.id, 1);
      const jitterLng = item.lng + seededOffset(item.id, 2);
      const label = item.rent ? `₹${shortK(item.rent)}` : item.locality;

      const icon = window.L.divIcon({
        className: 'atlas-pin-wrap',
        html: `<div class="atlas-cluster-pill"><span class="pin-icon">${homePinSvg()}</span><span>${escapeHtml(label)}</span></div>`,
        iconSize: null,
        iconAnchor: [26, 14],
      });

      const marker = window.L.marker([jitterLat, jitterLng], { icon })
        .on('click', () => selectListing(item.id, false))
        .addTo(state.markerLayer);

      state.markersById.set(item.id, marker);
    }
  }

  if (selectedItem) {
    const sLat = selectedItem.lat + seededOffset(selectedItem.id, 1);
    const sLng = selectedItem.lng + seededOffset(selectedItem.id, 2);
    const activeIcon = window.L.divIcon({
      className: 'atlas-pin-wrap',
      html: `<div class="atlas-active-starburst" aria-label="Selected home">${starburstSvg()}</div>`,
      iconSize: [40, 40],
      iconAnchor: [20, 20],
    });
    const activeMarker = window.L.marker([sLat, sLng], { icon: activeIcon, zIndexOffset: 1000 })
      .on('click', () => openDetailModal(selectedItem.id))
      .addTo(state.markerLayer);
    state.markersById.set(selectedItem.id, activeMarker);
  }
}

function selectListing(id, panMap = true) {
  state.selectedId = id;
  const item = state.filtered.find((x) => x.id === id);
  if (!item) return;

  renderSpecimenCard(item);
  renderDrawerCards();
  renderMapMarkers();

  if (panMap && state.map && item.lat && item.lng) {
    state.map.panTo([item.lat, item.lng], { animate: true });
  }
}

function stepSpecimen(delta) {
  if (state.filtered.length === 0) return;
  const curIdx = state.filtered.findIndex((x) => x.id === state.selectedId);
  const nextIdx = curIdx === -1 ? 0 : (curIdx + delta + state.filtered.length) % state.filtered.length;
  selectListing(state.filtered[nextIdx].id, true);
}

function renderSpecimenCard(item) {
  if (!item) {
    els.specimenCard.classList.add('hidden');
    return;
  }

  const isSaved = state.savedIds.has(item.id);
  const imgUrl = item.images && item.images[0] ? item.images[0] : '';
  const rentText = item.rent ? `₹${item.rent.toLocaleString('en-IN')}/mo` : 'Price on request';

  const summaryBits = [
    item.description && item.description !== item.title ? item.description : '',
    item.deposit ? `Deposit ₹${shortK(item.deposit)}` : '',
    item.areaSqft ? `${item.areaSqft} sqft` : '',
    item.address || `Bengaluru, ${item.locality}`,
  ]
    .filter(Boolean)
    .join(' · ');

  const tags = [
    { text: rentText, accent: true },
    item.propertyType && item.propertyType !== 'Other' ? { text: item.propertyType } : null,
    item.locality ? { text: item.locality } : null,
    item.brokerage === 'No Brokerage / Owner'
      ? { text: 'No brokerage' }
      : { text: item.sourceLabel || item.source },
  ].filter(Boolean);

  els.specimenCard.innerHTML = `
    <div class="specimen-photo-box">
      ${
        imgUrl
          ? `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(item.title)}" onerror="this.style.display='none';this.nextElementSibling.classList.remove('hidden');" />
             <div class="specimen-fallback hidden">${fallbackSvg(item)}</div>`
          : `<div class="specimen-fallback">${fallbackSvg(item)}</div>`
      }
      <button type="button" class="specimen-heart-btn ${isSaved ? 'saved' : ''}" data-save-id="${escapeHtml(item.id)}" aria-label="Save listing">
        ${heartSvg(isSaved)}
      </button>
      <div class="specimen-step-row">
        <button type="button" class="specimen-step-btn" id="prevSpecimenBtn" aria-label="Previous home">${chevronSvg('left')}</button>
        <button type="button" class="specimen-step-btn" id="nextSpecimenBtn" aria-label="Next home">${chevronSvg('right')}</button>
      </div>
    </div>

    <div class="specimen-body">
      <div class="specimen-title-row">
        <h2 class="specimen-title">${escapeHtml(item.title)}</h2>
        <button type="button" class="specimen-close-btn" id="hideSpecimenBtn" aria-label="Hide card">${closeSvg()}</button>
      </div>
      <p class="specimen-mono-notes">${escapeHtml(summaryBits)}</p>
      <div class="specimen-tags">
        ${tags.map((t) => `<span class="mono-tag ${t.accent ? 'mono-tag-accent' : ''}">${escapeHtml(t.text)}</span>`).join('')}
        <span class="specimen-detail-inline">Details →</span>
      </div>
    </div>
  `;
  els.specimenCard.classList.remove('hidden');
}

function renderDrawerCards() {
  if (!els.grid) return;
  if (state.filtered.length === 0) {
    els.grid.innerHTML = `<div class="empty-state">No Bengaluru homes match these filters</div>`;
    return;
  }

  const slice = state.filtered.slice(0, state.visibleLimit);
  const rowsHtml = slice
    .map((item) => {
      const imgUrl = item.images && item.images[0] ? item.images[0] : '';
      const isSelected = state.selectedId === item.id;
      const rentText = item.rent ? `₹${item.rent.toLocaleString('en-IN')}/mo` : 'Price on request';
      return `
        <article class="index-row-card ${isSelected ? 'selected' : ''}" data-card-id="${escapeHtml(item.id)}" tabindex="0">
          <div class="index-thumb">
            ${
              imgUrl
                ? `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(item.title)}" loading="lazy" onerror="this.style.display='none'" />`
                : `<div class="specimen-fallback">${fallbackSvg(item)}</div>`
            }
          </div>
          <div class="index-row-main">
            <h3 class="index-row-title">${escapeHtml(item.title)}</h3>
            <span class="index-row-mono">${escapeHtml(item.locality)} · ${escapeHtml(item.propertyType || 'Rental')}</span>
            <div class="index-row-foot">
              <span>${escapeHtml(rentText)}</span>
              <span>${escapeHtml(item.sourceLabel || item.source)}</span>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  const loadMoreHtml =
    state.filtered.length > state.visibleLimit
      ? `<button type="button" class="load-more-btn" id="loadMoreBtn">Load ${state.filtered.length - state.visibleLimit} more</button>`
      : '';

  els.grid.innerHTML = rowsHtml + loadMoreHtml;
}

function setListDrawerOpen(open) {
  state.listOpen = open;
  els.listDrawer.classList.toggle('hidden', !open);
  els.modeListBtn.classList.toggle('active', open);
  els.modeMapBtn.classList.toggle('active', !open);
}

function openDetailModal(id) {
  const item = state.allListings.find((x) => x.id === id) || state.filtered[0];
  if (!item) return;
  const isSaved = state.savedIds.has(item.id);
  const images = Array.isArray(item.images) ? item.images.filter(Boolean) : [];
  const hasScam = Array.isArray(item.scamFlags) && item.scamFlags.length > 0;
  const rentText = item.rent ? `₹${item.rent.toLocaleString('en-IN')} / month` : 'Price on request';
  const depositText = item.deposit ? `₹${item.deposit.toLocaleString('en-IN')}` : 'Not specified';

  els.detailDialogContent.innerHTML = `
    <div class="detail-body">
      <div class="dialog-head">
        <div>
          <h3>${escapeHtml(item.title)}</h3>
          <p class="dialog-sub">Bengaluru · ${escapeHtml(item.locality)} (${escapeHtml(item.zone || 'Bengaluru')}) · ${escapeHtml(item.sourceLabel || item.source)}</p>
        </div>
        <button type="button" class="dialog-close-btn" id="closeDetailBtn" aria-label="Close">${closeSvg()}</button>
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
          ? `<div class="detail-scam-box">Flagged pattern: ${escapeHtml(item.scamFlags.join(' · '))}</div>`
          : ''
      }

      <div class="detail-specs-grid">
        <div class="detail-spec-box"><span class="detail-spec-k">Monthly rent</span><span class="detail-spec-v">${escapeHtml(rentText)}</span></div>
        <div class="detail-spec-box"><span class="detail-spec-k">Deposit</span><span class="detail-spec-v">${escapeHtml(depositText)}</span></div>
        <div class="detail-spec-box"><span class="detail-spec-k">Type</span><span class="detail-spec-v">${escapeHtml(item.propertyType || 'Rental')}</span></div>
        <div class="detail-spec-box"><span class="detail-spec-k">Furnishing</span><span class="detail-spec-v">${escapeHtml(item.furnishing || 'Unspecified')}</span></div>
        <div class="detail-spec-box"><span class="detail-spec-k">Brokerage</span><span class="detail-spec-v">${escapeHtml(item.brokerage || 'Unknown')}</span></div>
        <div class="detail-spec-box"><span class="detail-spec-k">Area</span><span class="detail-spec-v">${item.areaSqft ? `${item.areaSqft.toLocaleString('en-IN')} sqft` : 'Not specified'}</span></div>
      </div>

      <p class="detail-description">${escapeHtml(item.description || item.address || 'No additional description provided.')}</p>

      <div class="detail-footer">
        <button type="button" class="pop-chip ${isSaved ? 'active' : ''}" id="detailSaveBtn">
          ${heartSvg(isSaved)}
          <span>${isSaved ? 'Saved to shortlist' : 'Save to shortlist'}</span>
        </button>
        ${
          item.url
            ? `<a class="atlas-primary-btn" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">Open original listing</a>`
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
    els.statusBody.innerHTML = '<p>No collector report available yet</p>';
    return;
  }

  const okCount = state.status.collectors.filter((c) => c.status === 'ok').length;
  els.healthDot.style.background = okCount > 0 ? '#16a34a' : '#d97706';

  els.statusBody.innerHTML = state.status.collectors
    .map((c) => {
      const cls = c.status === 'ok' ? 'status-ok' : c.status === 'skipped' ? 'status-warn' : 'status-bad';
      return `
        <div class="status-row">
          <span>${escapeHtml(c.label)}</span>
          <span class="status-pill ${cls}">${escapeHtml(c.status)}</span>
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
  state.activeLegend = '';
  state.propertyType = '';
  state.furnishing = '';
  els.noBrokerOnly.checked = false;
  els.hideSeeking.checked = true;
  els.hideScams.checked = true;
  els.savedOnly.checked = false;
  els.searchAsMoveMap.checked = false;
  syncFilterChipsFromState();
  applyFiltersAndRender();
}

function bindEvents() {
  els.searchToggleBtn.addEventListener('click', () => {
    state.searchOpen = !state.searchOpen;
    els.searchForm.classList.toggle('hidden', !state.searchOpen);
    els.searchToggleBtn.classList.toggle('active', state.searchOpen);
    if (state.searchOpen) els.search.focus();
  });

  els.searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    applyFiltersAndRender();
  });

  els.search.addEventListener('input', () => applyFiltersAndRender());

  els.searchClearBtn.addEventListener('click', () => {
    els.search.value = '';
    applyFiltersAndRender();
  });

  els.modeMapBtn.addEventListener('click', () => setListDrawerOpen(false));
  els.modeListBtn.addEventListener('click', () => setListDrawerOpen(!state.listOpen));
  els.closeListDrawerBtn.addEventListener('click', () => setListDrawerOpen(false));

  els.openFiltersBtn.addEventListener('click', () => els.filtersDialog.showModal());
  els.closeFiltersBtn.addEventListener('click', () => els.filtersDialog.close());
  els.applyFiltersBtn.addEventListener('click', () => {
    els.filtersDialog.close();
    applyFiltersAndRender();
  });

  for (const dlg of [els.filtersDialog, els.detailDialog, els.statusDialog, els.syncDialog]) {
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) dlg.close();
    });
  }

  document.querySelectorAll('.legend-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      toggleLegendFilter(btn.getAttribute('data-legend') || '');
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
      state.activeLegend = '';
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
    if (els.savedOnly.checked) {
      setListDrawerOpen(true);
    }
    applyFiltersAndRender();
  });

  els.openSyncBtn.addEventListener('click', () => openSyncDialog());
  els.closeSyncBtn.addEventListener('click', () => els.syncDialog.close());
  els.openSyncFromStatusBtn.addEventListener('click', () => {
    els.syncDialog.close();
    els.savedOnly.checked = true;
    setListDrawerOpen(true);
    applyFiltersAndRender();
  });

  els.copySyncLinkBtn.addEventListener('click', async () => {
    const link = buildSyncUrl();
    els.syncLinkInput.value = link;
    try {
      await navigator.clipboard.writeText(link);
      els.syncFeedback.textContent = 'Sync link copied — open it on your other device';
    } catch {
      els.syncLinkInput.select();
      document.execCommand('copy');
      els.syncFeedback.textContent = 'Sync link selected — copy and open on your other device';
    }
  });

  els.importSyncCodeBtn.addEventListener('click', () => {
    const raw = els.syncCodeInput.value.trim();
    const added = mergeImportedIds(parseFavIdsFromInput(raw));
    els.syncCodeInput.value = '';
    els.syncFeedback.textContent = added > 0
      ? `Merged ${added} new home${added === 1 ? '' : 's'} into your saved list`
      : 'All homes from that code are already saved';
  });

  els.exportFavJsonBtn.addEventListener('click', () => {
    const payload = JSON.stringify({ app: 'gudu', savedIds: [...state.savedIds], exportedAt: new Date().toISOString() }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gudu-favourites.json';
    a.click();
    URL.revokeObjectURL(url);
    els.syncFeedback.textContent = `Exported ${state.savedIds.size} saved homes`;
  });

  els.importFavJsonInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const ids = Array.isArray(parsed) ? parsed : Array.isArray(parsed.savedIds) ? parsed.savedIds : [];
      const added = mergeImportedIds(ids);
      els.syncFeedback.textContent = `Imported ${added} new home${added === 1 ? '' : 's'} from file`;
    } catch {
      els.syncFeedback.textContent = 'Could not read that JSON file';
    }
    e.target.value = '';
  });

  els.resetBtn.addEventListener('click', resetAllFilters);

  els.specimenCard.addEventListener('click', (e) => {
    if (e.target.closest('#hideSpecimenBtn')) {
      els.specimenCard.classList.add('hidden');
      return;
    }
    if (e.target.closest('#prevSpecimenBtn')) {
      stepSpecimen(-1);
      return;
    }
    if (e.target.closest('#nextSpecimenBtn')) {
      stepSpecimen(1);
      return;
    }
    const saveBtn = e.target.closest('[data-save-id]');
    if (saveBtn) {
      toggleSave(saveBtn.getAttribute('data-save-id'));
      return;
    }
    if (state.selectedId) {
      openDetailModal(state.selectedId);
    }
  });

  els.readMoreBtn.addEventListener('click', () => {
    if (state.selectedId) openDetailModal(state.selectedId);
    else if (state.filtered[0]) openDetailModal(state.filtered[0].id);
  });

  els.grid.addEventListener('click', (e) => {
    const loadMore = e.target.closest('#loadMoreBtn');
    if (loadMore) {
      state.visibleLimit += PAGE_BATCH;
      renderDrawerCards();
      return;
    }
    const card = e.target.closest('[data-card-id]');
    if (card) {
      selectListing(card.getAttribute('data-card-id'), true);
    }
  });

  els.grid.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      const card = e.target.closest('[data-card-id]');
      if (card) {
        e.preventDefault();
        selectListing(card.getAttribute('data-card-id'), true);
      }
    }
  });

  els.zoomInBtn.addEventListener('click', () => state.map?.zoomIn());
  els.zoomOutBtn.addEventListener('click', () => state.map?.zoomOut());

  els.openStatusBtn.addEventListener('click', () => els.statusDialog.showModal());
  els.lastUpdatedBadge.addEventListener('click', () => els.statusDialog.showModal());
  els.closeStatusBtn.addEventListener('click', () => els.statusDialog.close());

  window.addEventListener('hashchange', () => {
    if (location.hash && location.hash.includes('fav=')) {
      mergeImportedIds(parseFavIdsFromInput(location.hash));
    }
  });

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
  persistSavedFavorites();
  els.savedCount.textContent = String(state.savedIds.size);
  applyFiltersAndRender(false);
}

function parseFavIdsFromInput(raw) {
  if (!raw) return [];
  const hashMatch = raw.match(/#fav=([^&\s]+)/i);
  const token = hashMatch ? decodeURIComponent(hashMatch[1]) : raw.replace(/^gudu:/i, '');
  return token
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter((s) => /^[a-z0-9_-]{4,40}$/i.test(s));
}

function buildSyncUrl() {
  const base = `${location.origin}${location.pathname}${location.search}`;
  const ids = [...state.savedIds];
  return ids.length > 0 ? `${base}#fav=${encodeURIComponent(ids.join(','))}` : base;
}

function openSyncDialog() {
  els.syncLinkInput.value = buildSyncUrl();
  els.syncFeedback.textContent = `${state.savedIds.size} saved home${state.savedIds.size === 1 ? '' : 's'} stored locally + encoded in link`;
  els.syncDialog.showModal();
}

function mergeImportedIds(ids) {
  let added = 0;
  for (const id of ids) {
    if (id && !state.savedIds.has(id)) {
      state.savedIds.add(id);
      added++;
    }
  }
  if (added > 0) {
    persistSavedFavorites();
    els.savedCount.textContent = String(state.savedIds.size);
    els.syncLinkInput.value = buildSyncUrl();
    applyFiltersAndRender(false);
  }
  return added;
}

async function hydrateSavedFavorites() {
  const idbIds = await readIdsFromIdb();
  for (const id of idbIds) state.savedIds.add(id);

  if (location.hash && location.hash.includes('fav=')) {
    const hashIds = parseFavIdsFromInput(location.hash);
    for (const id of hashIds) state.savedIds.add(id);
  }
  persistSavedFavorites();
}

function persistSavedFavorites() {
  const arr = [...state.savedIds];
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(arr));
  } catch {
    // Ignore storage quota errors
  }
  writeIdsToIdb(arr).catch(() => {});
  try {
    const nextUrl = buildSyncUrl();
    if (location.href !== nextUrl) {
      history.replaceState(null, '', nextUrl);
    }
  } catch {
    // Ignore history API errors
  }
}

function openFavDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('No IndexedDB'));
    const req = indexedDB.open(FAV_DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(FAV_STORE_NAME)) {
        req.result.createObjectStore(FAV_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readIdsFromIdb() {
  try {
    const db = await openFavDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(FAV_STORE_NAME, 'readonly');
      const getReq = tx.objectStore(FAV_STORE_NAME).get('savedIds');
      getReq.onsuccess = () => resolve(Array.isArray(getReq.result) ? getReq.result : []);
      getReq.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

async function writeIdsToIdb(ids) {
  const db = await openFavDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(FAV_STORE_NAME, 'readwrite');
    tx.objectStore(FAV_STORE_NAME).put(ids, 'savedIds');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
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
  return `<svg width="16" height="16" viewBox="0 0 24 24" fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>`;
}

function homePinSvg() {
  return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/></svg>`;
}

function starburstSvg() {
  return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M9 20v-5h6v5"/></svg>`;
}

function chevronSvg(dir) {
  const d = dir === 'left' ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6';
  return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
}

function closeSvg() {
  return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`;
}

function fallbackSvg(item) {
  return `
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M9 20v-5h6v5"/>
    </svg>
    <span>${escapeHtml(item.propertyType || 'Bengaluru')}</span>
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
