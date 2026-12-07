const SAVED_KEY = 'blr_rent_radar_saved_v1';
const PAGE_BATCH = 60;

const state = {
  allListings: [],
  filtered: [],
  visibleLimit: PAGE_BATCH,
  status: null,
  savedIds: new Set(JSON.parse(localStorage.getItem(SAVED_KEY) || '[]')),
  selectedId: null,
  propertyType: '',
  furnishing: '',
  map: null,
  markerLayer: null,
  markersById: new Map(),
  mobileMapOpen: false,
};

const els = {
  searchForm: document.getElementById('searchForm'),
  search: document.getElementById('searchInput'),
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
  searchAsMoveMap: document.getElementById('searchAsMoveMap'),
  zoomInBtn: document.getElementById('zoomInBtn'),
  zoomOutBtn: document.getElementById('zoomOutBtn'),
  mapPreviewCard: document.getElementById('mapPreviewCard'),
  listColumn: document.getElementById('listColumn'),
  mapColumn: document.getElementById('mapColumn'),
  mobileViewFab: document.getElementById('mobileViewFab'),
  mobileViewFabText: document.getElementById('mobileViewFabText'),
  typePillBtn: document.getElementById('typePillBtn'),
  typePillLabel: document.getElementById('typePillLabel'),
  localityPillBtn: document.getElementById('localityPillBtn'),
  localityPillLabel: document.getElementById('localityPillLabel'),
  pricePillBtn: document.getElementById('pricePillBtn'),
  pricePillLabel: document.getElementById('pricePillLabel'),
  furnishingPillBtn: document.getElementById('furnishingPillBtn'),
  furnishingPillLabel: document.getElementById('furnishingPillLabel'),
  morePillBtn: document.getElementById('morePillBtn'),
  installAppBtn: document.getElementById('installAppBtn'),
  sheetBackdrop: document.getElementById('sheetBackdrop'),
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

  window.L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
    subdomains: 'abcd',
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap &copy; CARTO',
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
    if (state.propertyType && item.propertyType !== state.propertyType) return false;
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
  syncFilterPillStates();

  els.resultsCount.textContent = `${state.filtered.length} listing${state.filtered.length === 1 ? '' : 's'}`;
  renderCards();
  renderMapMarkers();

  // Keep preview card open only if selected item is still in filtered list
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

function syncFilterPillStates() {
  els.typePillLabel.textContent = state.propertyType || 'Property Type';
  els.typePillBtn.classList.toggle('active', Boolean(state.propertyType));

  const locVal = els.locality.value || els.zone.value;
  els.localityPillLabel.textContent = locVal || 'Locality';
  els.localityPillBtn.classList.toggle('active', Boolean(locVal));

  const minR = els.minRent.value;
  const maxR = els.maxRent.value;
  let priceLabel = 'Price';
  if (minR && maxR) priceLabel = `₹${shortK(minR)}–₹${shortK(maxR)}`;
  else if (maxR) priceLabel = `≤ ₹${shortK(maxR)}`;
  else if (minR) priceLabel = `≥ ₹${shortK(minR)}`;
  els.pricePillLabel.textContent = priceLabel;
  els.pricePillBtn.classList.toggle('active', Boolean(minR || maxR));

  els.furnishingPillLabel.textContent = state.furnishing || 'Furnishing';
  els.furnishingPillBtn.classList.toggle('active', Boolean(state.furnishing));

  const moreActive =
    Boolean(els.source.value) ||
    els.noBrokerOnly.checked ||
    !els.hideSeeking.checked ||
    !els.hideScams.checked ||
    els.savedOnly.checked;
  els.morePillBtn.classList.toggle('active', moreActive);
  els.savedQuickBtn.classList.toggle('active', els.savedOnly.checked);
}

function renderCards() {
  if (state.filtered.length === 0) {
    els.grid.innerHTML = `
      <div class="empty-state">
        <h3>No Bengaluru listings match these filters</h3>
        <p>${
          state.allListings.length === 0
            ? 'No listings have been scraped yet. Trigger the GitHub Action or run <code>npm run scrape</code>.'
            : 'Try clearing a filter pill, widening your rent range, or zooming out on the map.'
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
  const rentText = item.rent ? `₹${item.rent.toLocaleString('en-IN')} / mo` : 'Rent on request';
  const hasScam = Array.isArray(item.scamFlags) && item.scamFlags.length > 0;
  const imgUrl = item.images && item.images[0] ? item.images[0] : '';
  const areaText = item.areaSqft
    ? `${item.areaSqft.toLocaleString('en-IN')} sqft`
    : item.furnishing && item.furnishing !== 'Unspecified'
      ? item.furnishing
      : item.zone;

  const offerLabel =
    item.brokerage === 'No Brokerage / Owner'
      ? 'Direct owner'
      : item.brokerage === 'Broker'
        ? 'Real estate agent'
        : `${item.sourceLabel || item.source}`;

  return `
    <article class="listing-card ${isSelected ? 'selected' : ''}" data-card-id="${escapeHtml(item.id)}">
      <div class="thumb-wrap">
        ${
          imgUrl
            ? `<img class="thumb-img" src="${escapeHtml(imgUrl)}" alt="${escapeHtml(item.title)}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.classList.remove('hidden');" />
               <div class="thumb-fallback hidden">${fallbackSvg(item)}</div>`
            : `<div class="thumb-fallback">${fallbackSvg(item)}</div>`
        }
        <span class="thumb-source-tag">${escapeHtml(item.sourceLabel || item.source)}</span>
      </div>

      <div class="card-main">
        <div class="card-title-row">
          <h2 class="card-title">${escapeHtml(item.title)}</h2>
          <button type="button" class="heart-btn ${isSaved ? 'saved' : ''}" data-save-id="${escapeHtml(item.id)}" aria-label="Save listing">
            ${heartSvg(isSaved)}
          </button>
        </div>

        <p class="card-subloc">Bengaluru, ${escapeHtml(item.locality)}</p>

        <div class="card-specs">
          ${
            item.propertyType && item.propertyType !== 'Other'
              ? `<span class="spec-item">${bedSvg()}${escapeHtml(item.propertyType)}</span>`
              : ''
          }
          ${areaText ? `<span class="spec-item">${areaSvg()}${escapeHtml(areaText)}</span>` : ''}
          ${item.brokerage === 'No Brokerage / Owner' ? '<span class="badge-inline">No Brokerage</span>' : ''}
          ${hasScam ? `<span class="badge-inline badge-scam" title="${escapeHtml(item.scamFlags.join('; '))}">Flagged</span>` : ''}
        </div>

        <div class="card-bottom">
          <div class="card-offer-meta">
            <span>${escapeHtml(offerLabel)} · ${formatRelativeTime(item.postedAt || item.scrapedAt)}</span>
            ${
              item.url
                ? `<a class="card-open-link" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">Open ↗</a>`
                : ''
            }
          </div>
          <span class="${item.rent ? 'card-price' : 'card-price-muted'}">${escapeHtml(rentText)}</span>
        </div>
      </div>
    </article>
  `;
}

function renderMapMarkers() {
  if (!state.map || !state.markerLayer) return;
  state.markerLayer.clearLayers();
  state.markersById.clear();

  for (const item of state.filtered.slice(0, 250)) {
    if (!item.lat || !item.lng) continue;
    const jitterLat = item.lat + seededOffset(item.id, 1);
    const jitterLng = item.lng + seededOffset(item.id, 2);
    const isActive = state.selectedId === item.id;

    const icon = window.L.divIcon({
      className: 'blr-pin-wrapper',
      html: `<div class="blr-pin-dot ${isActive ? 'active' : ''}"></div>`,
      iconSize: [16, 16],
      iconAnchor: [8, 8],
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
    const el = marker.getElement()?.querySelector('.blr-pin-dot');
    if (el) el.classList.toggle('active', mId === id);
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
      ${
        item.url
          ? `<a class="preview-link" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">View Original Listing ↗</a>`
          : ''
      }
    </div>
  `;
  els.mapPreviewCard.classList.remove('hidden');
}

function hidePreviewCard() {
  state.selectedId = null;
  els.mapPreviewCard.classList.add('hidden');
  highlightMarker(null);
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

function bindEvents() {
  els.searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    applyFiltersAndRender();
  });
  els.search.addEventListener('input', () => applyFiltersAndRender());

  for (const el of [els.zone, els.locality, els.minRent, els.maxRent, els.source, els.sort, els.noBrokerOnly, els.hideSeeking, els.hideScams, els.savedOnly]) {
    el.addEventListener('input', () => applyFiltersAndRender());
    el.addEventListener('change', () => applyFiltersAndRender());
  }

  els.searchAsMoveMap.addEventListener('change', () => applyFiltersAndRender());

  // Filter pill popovers
  document.querySelectorAll('.filter-pill[data-popover]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const targetId = btn.getAttribute('data-popover');
      const pop = document.getElementById(targetId);
      const wasHidden = pop.classList.contains('hidden');
      closeAllPopovers();
      if (wasHidden) {
        pop.classList.remove('hidden');
        els.sheetBackdrop?.classList.remove('hidden');
      }
    });
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.pill-wrap')) closeAllPopovers();
  });
  els.sheetBackdrop?.addEventListener('click', closeAllPopovers);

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

  document.querySelectorAll('#typeOptions .pop-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('#typeOptions .pop-chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      state.propertyType = chip.getAttribute('data-value') || '';
      closeAllPopovers();
      applyFiltersAndRender();
    });
  });

  document.querySelectorAll('#furnishingOptions .pop-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('#furnishingOptions .pop-chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      state.furnishing = chip.getAttribute('data-value') || '';
      closeAllPopovers();
      applyFiltersAndRender();
    });
  });

  document.querySelectorAll('#pricePopover .pop-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      els.minRent.value = '';
      els.maxRent.value = chip.getAttribute('data-max-rent') || '';
      closeAllPopovers();
      applyFiltersAndRender();
    });
  });

  els.savedQuickBtn.addEventListener('click', () => {
    els.savedOnly.checked = !els.savedOnly.checked;
    applyFiltersAndRender();
  });

  els.resetBtn.addEventListener('click', () => {
    els.search.value = '';
    els.zone.value = '';
    els.locality.value = '';
    els.minRent.value = '';
    els.maxRent.value = '';
    els.source.value = '';
    els.sort.value = 'newest';
    state.propertyType = '';
    state.furnishing = '';
    els.noBrokerOnly.checked = false;
    els.hideSeeking.checked = true;
    els.hideScams.checked = true;
    els.savedOnly.checked = false;
    els.searchAsMoveMap.checked = false;
    document.querySelectorAll('#typeOptions .pop-chip, #furnishingOptions .pop-chip').forEach((c) => {
      c.classList.toggle('active', c.getAttribute('data-value') === '');
    });
    closeAllPopovers();
    applyFiltersAndRender();
  });

  // Card clicks, save hearts, load more
  els.grid.addEventListener('click', (e) => {
    const loadMore = e.target.closest('#loadMoreBtn');
    if (loadMore) {
      state.visibleLimit += PAGE_BATCH;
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
      selectListing(card.getAttribute('data-card-id'), true);
    }
  });

  els.mapPreviewCard.addEventListener('click', (e) => {
    if (e.target.closest('#closePreviewBtn')) {
      hidePreviewCard();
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
  els.closeStatusBtn.addEventListener('click', () => els.statusDialog.close());

  els.mobileViewFab.addEventListener('click', () => {
    state.mobileMapOpen = !state.mobileMapOpen;
    els.mapColumn.classList.toggle('mobile-active', state.mobileMapOpen);
    els.listColumn.classList.toggle('mobile-hidden', state.mobileMapOpen);
    els.mobileViewFabText.textContent = state.mobileMapOpen ? 'List View' : 'Map View';
    if (state.mobileMapOpen) {
      setTimeout(() => state.map?.invalidateSize(), 60);
    }
  });
}

function toggleSave(id) {
  if (state.savedIds.has(id)) state.savedIds.delete(id);
  else state.savedIds.add(id);
  localStorage.setItem(SAVED_KEY, JSON.stringify([...state.savedIds]));
  els.savedCount.textContent = String(state.savedIds.size);
  applyFiltersAndRender(false);
}

function closeAllPopovers() {
  document.querySelectorAll('.popover').forEach((p) => p.classList.add('hidden'));
  els.sheetBackdrop?.classList.add('hidden');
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
  return `<svg width="17" height="17" viewBox="0 0 24 24" fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>`;
}

function bedSvg() {
  return `<svg class="spec-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/></svg>`;
}

function areaSvg() {
  return `<svg class="spec-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/><path d="M3 9h18"/></svg>`;
}

function fallbackSvg(item) {
  return `
    <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#F26322" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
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
