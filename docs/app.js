const SAVED_KEY = 'blr_rent_radar_saved_v1';
const PAGE_BATCH = 48;

const state = {
  allListings: [],
  filtered: [],
  visibleLimit: PAGE_BATCH,
  status: null,
  savedIds: new Set(JSON.parse(localStorage.getItem(SAVED_KEY) || '[]')),
  selectedId: null,
  activeCat: 'all',
  propertyType: '',
  furnishing: '',
  cardPhotoIdx: new Map(),
  map: null,
  markerLayer: null,
  markersById: new Map(),
  mobileMapOpen: false,
  mapExpanded: false,
};

const els = {
  searchForm: document.getElementById('searchForm'),
  search: document.getElementById('searchInput'),
  quickBudgetBtn: document.getElementById('quickBudgetBtn'),
  searchBudgetSummary: document.getElementById('searchBudgetSummary'),
  categoryScroll: document.getElementById('categoryScroll'),
  catScrollNextBtn: document.getElementById('catScrollNextBtn'),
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
  closeStatusBtn: document.getElementById('closeStatusBtn'),
  statusDialog: document.getElementById('statusDialog'),
  statusBody: document.getElementById('statusBody'),
  dialogUpdatedText: document.getElementById('dialogUpdatedText'),
  detailDialog: document.getElementById('detailDialog'),
  detailDialogContent: document.getElementById('detailDialogContent'),
  splitWorkspace: document.getElementById('splitWorkspace'),
  mapExpandBtn: document.getElementById('mapExpandBtn'),
  searchAsMoveMap: document.getElementById('searchAsMoveMap'),
  zoomInBtn: document.getElementById('zoomInBtn'),
  zoomOutBtn: document.getElementById('zoomOutBtn'),
  mapPreviewCard: document.getElementById('mapPreviewCard'),
  listColumn: document.getElementById('listColumn'),
  mapColumn: document.getElementById('mapColumn'),
  mobileViewFab: document.getElementById('mobileViewFab'),
  mobileViewFabText: document.getElementById('mobileViewFabText'),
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

function applyCategoryPreset(cat) {
  state.activeCat = cat;
  state.propertyType = '';
  state.furnishing = '';
  els.zone.value = '';
  els.maxRent.value = '';
  els.minRent.value = '';

  if (cat === '1bhk') state.propertyType = '1 BHK';
  else if (cat === '2bhk') state.propertyType = '2 BHK';
  else if (cat === '3bhk') state.propertyType = '3 BHK';
  else if (cat === 'studio') state.propertyType = '1 RK / Studio';
  else if (cat === 'flatmate') state.propertyType = 'Flatmate / Shared';
  else if (cat === 'pg') state.propertyType = 'PG / Coliving';
  else if (cat === 'budget25') els.maxRent.value = '25000';
  else if (cat === 'east') els.zone.value = 'East';
  else if (cat === 'southeast') els.zone.value = 'South-East';
  else if (cat === 'furnished') state.furnishing = 'Fully Furnished';

  syncFilterChipsFromState();
  applyFiltersAndRender();
}

function syncFilterChipsFromState() {
  document.querySelectorAll('.cat-tab').forEach((tab) => {
    tab.classList.toggle('active', tab.getAttribute('data-cat') === state.activeCat);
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

  els.resultsCount.textContent = `${state.filtered.length.toLocaleString('en-IN')} Bengaluru home${state.filtered.length === 1 ? '' : 's'}`;
  renderCards();
  renderMapMarkers();

  if (state.selectedId) {
    const stillVisible = state.filtered.find((x) => x.id === state.selectedId);
    if (stillVisible) renderPreviewCard(stillVisible);
    else hidePreviewCard();
  } else if (state.filtered.length > 0) {
    const firstWithCoords = state.filtered.find((x) => x.lat && x.lng);
    if (firstWithCoords) {
      state.selectedId = firstWithCoords.id;
      renderPreviewCard(firstWithCoords);
      highlightMarker(firstWithCoords.id);
    }
  }
}

function syncSummaryIndicators() {
  const minR = els.minRent.value;
  const maxR = els.maxRent.value;
  let budgetText = 'Any budget';
  if (minR && maxR) budgetText = `₹${shortK(minR)}–₹${shortK(maxR)}`;
  else if (maxR) budgetText = `≤ ₹${shortK(maxR)}`;
  else if (minR) budgetText = `≥ ₹${shortK(minR)}`;
  els.searchBudgetSummary.textContent = budgetText;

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
  els.applyFiltersBtn.textContent = `Show ${state.filtered.length.toLocaleString('en-IN')} homes`;
}

function renderCards() {
  if (state.filtered.length === 0) {
    els.grid.innerHTML = `
      <div class="empty-state">
        <h3>No Bengaluru listings match these filters</h3>
        <p>${
          state.allListings.length === 0
            ? 'No listings have been scraped yet. Trigger the GitHub Action or run <code>npm run scrape</code>.'
            : 'Try switching categories, clearing filters, or zooming out on the map.'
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
    ? `<span class="card-price">₹${item.rent.toLocaleString('en-IN')}</span> <span class="card-price-unit">/ month</span>`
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
          <h2 class="card-title">${escapeHtml(item.locality || item.title)}</h2>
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
        <span class="preview-specs">${escapeHtml(item.propertyType || 'Rental')}${item.furnishing && item.furnishing !== 'Unspecified' ? ` · ${escapeHtml(item.furnishing)}` : ''}</span>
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
        <button type="button" class="filters-trigger-btn" id="detailSaveBtn" data-detail-save="${escapeHtml(item.id)}">
          ${heartSvg(isSaved)}
          <span>${isSaved ? 'Saved to Shortlist' : 'Save to Shortlist'}</span>
        </button>
        ${
          item.url
            ? `<a class="rust-primary-btn" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">Open Original Listing ↗</a>`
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
  els.healthDot.style.background = okCount > 0 ? 'var(--success)' : 'var(--warn)';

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
  els.searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    applyFiltersAndRender();
  });
  els.search.addEventListener('input', () => applyFiltersAndRender());

  els.quickBudgetBtn.addEventListener('click', () => els.filtersDialog.showModal());
  els.openFiltersBtn.addEventListener('click', () => els.filtersDialog.showModal());
  els.closeFiltersBtn.addEventListener('click', () => els.filtersDialog.close());
  els.applyFiltersBtn.addEventListener('click', () => {
    els.filtersDialog.close();
    applyFiltersAndRender();
  });

  // Backdrop click close for dialogs
  for (const dlg of [els.filtersDialog, els.detailDialog, els.statusDialog]) {
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) dlg.close();
    });
  }

  // Category tabs
  els.categoryScroll.addEventListener('click', (e) => {
    const tab = e.target.closest('.cat-tab');
    if (!tab) return;
    applyCategoryPreset(tab.getAttribute('data-cat') || 'all');
  });

  els.catScrollNextBtn.addEventListener('click', () => {
    els.categoryScroll.scrollBy({ left: 260, behavior: 'smooth' });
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

  // Card clicks, inline photo carousel, save hearts, load more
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

  els.mapExpandBtn.addEventListener('click', () => {
    state.mapExpanded = !state.mapExpanded;
    els.splitWorkspace.classList.toggle('map-expanded', state.mapExpanded);
    setTimeout(() => state.map?.invalidateSize(), 220);
  });

  els.zoomInBtn.addEventListener('click', () => state.map?.zoomIn());
  els.zoomOutBtn.addEventListener('click', () => state.map?.zoomOut());

  els.openStatusBtn.addEventListener('click', () => els.statusDialog.showModal());
  els.closeStatusBtn.addEventListener('click', () => els.statusDialog.close());

  els.mobileViewFab.addEventListener('click', () => {
    state.mobileMapOpen = !state.mobileMapOpen;
    els.mapColumn.classList.toggle('mobile-active', state.mobileMapOpen);
    els.listColumn.classList.toggle('mobile-hidden', state.mobileMapOpen);
    els.mobileViewFabText.textContent = state.mobileMapOpen ? 'Show list' : 'Show map';
    if (state.mobileMapOpen) {
      setTimeout(() => state.map?.invalidateSize(), 60);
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
  return `<svg width="16" height="16" viewBox="0 0 24 24" fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>`;
}

function fallbackSvg(item) {
  return `
    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#b83b0e" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M9 20v-5h6v5"/>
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
