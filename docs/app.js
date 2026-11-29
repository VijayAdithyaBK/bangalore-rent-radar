const SAVED_KEY = 'blr_rent_radar_saved_v1';

const state = {
  allListings: [],
  status: null,
  savedIds: new Set(JSON.parse(localStorage.getItem(SAVED_KEY) || '[]')),
  showMap: false,
  map: null,
  markerLayer: null,
};

const els = {
  search: document.getElementById('searchInput'),
  zone: document.getElementById('zoneSelect'),
  locality: document.getElementById('localitySelect'),
  type: document.getElementById('typeSelect'),
  minRent: document.getElementById('minRentInput'),
  maxRent: document.getElementById('maxRentInput'),
  furnishing: document.getElementById('furnishingSelect'),
  source: document.getElementById('sourceSelect'),
  sort: document.getElementById('sortSelect'),
  noBrokerOnly: document.getElementById('noBrokerOnly'),
  hideSeeking: document.getElementById('hideSeeking'),
  hideScams: document.getElementById('hideScams'),
  savedOnly: document.getElementById('savedOnly'),
  savedCount: document.getElementById('savedCount'),
  resultsCount: document.getElementById('resultsCount'),
  sourcePills: document.getElementById('sourcePills'),
  grid: document.getElementById('listingsGrid'),
  lastUpdatedPill: document.getElementById('lastUpdatedPill'),
  viewToggleBtn: document.getElementById('viewToggleBtn'),
  mapContainer: document.getElementById('mapContainer'),
  resetBtn: document.getElementById('resetFiltersBtn'),
  openStatusBtn: document.getElementById('openStatusBtn'),
  closeStatusBtn: document.getElementById('closeStatusBtn'),
  statusDialog: document.getElementById('statusDialog'),
  statusBody: document.getElementById('statusBody'),
};

async function init() {
  els.savedCount.textContent = String(state.savedIds.size);
  bindEvents();
  await loadData();
  populateLocalityDropdown();
  render();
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
        els.lastUpdatedPill.textContent = `Updated ${formatRelativeTime(payload.updatedAt)}`;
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
  const type = els.type.value;
  const minRent = els.minRent.value ? Number(els.minRent.value) : null;
  const maxRent = els.maxRent.value ? Number(els.maxRent.value) : null;
  const furnishing = els.furnishing.value;
  const source = els.source.value;

  let items = state.allListings.filter((item) => {
    if (zone && item.zone !== zone) return false;
    if (locality && item.locality !== locality) return false;
    if (type && item.propertyType !== type) return false;
    if (furnishing && item.furnishing !== furnishing) return false;
    if (source && item.source !== source) return false;
    if (minRent != null && (item.rent == null || item.rent < minRent)) return false;
    if (maxRent != null && (item.rent == null || item.rent > maxRent)) return false;
    if (els.noBrokerOnly.checked && item.brokerage !== 'No Brokerage / Owner') return false;
    if (els.hideSeeking.checked && item.intent === 'seeking') return false;
    if (els.hideScams.checked && Array.isArray(item.scamFlags) && item.scamFlags.length > 0) return false;
    if (els.savedOnly.checked && !state.savedIds.has(item.id)) return false;

    if (q) {
      const hay = `${item.title} ${item.description} ${item.locality} ${item.address} ${item.sourceLabel}`.toLowerCase();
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

function render() {
  const items = getFilteredListings();
  els.resultsCount.textContent = `${items.length} Bengaluru listing${items.length === 1 ? '' : 's'} shown (${state.allListings.length} total)`;

  renderSourcePills(items);
  renderGrid(items);
  if (state.showMap) {
    renderMap(items);
  }
}

function renderSourcePills(items) {
  const counts = {};
  for (const item of items) {
    const label = item.sourceLabel || item.source;
    counts[label] = (counts[label] || 0) + 1;
  }
  els.sourcePills.innerHTML = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([label, cnt]) => `<span class="source-pill">${escapeHtml(label)}: ${cnt}</span>`)
    .join('');
}

function renderGrid(items) {
  if (items.length === 0) {
    els.grid.innerHTML = `
      <div class="empty-state">
        <h3>No Bengaluru listings match these filters</h3>
        <p>${
          state.allListings.length === 0
            ? 'No listings have been scraped yet. Trigger the <strong>Scrape &amp; Deploy</strong> GitHub Action or run <code>npm run scrape</code> locally.'
            : 'Try widening your rent range, clearing a locality filter, or unchecking "No Brokerage only".'
        }</p>
      </div>
    `;
    return;
  }

  els.grid.innerHTML = items.slice(0, 120).map(renderCard).join('');
}

function renderCard(item) {
  const isSaved = state.savedIds.has(item.id);
  const rentText = item.rent ? `₹${item.rent.toLocaleString('en-IN')}/mo` : 'Rent on request';
  const depositText = item.deposit ? `Deposit ₹${item.deposit.toLocaleString('en-IN')}` : '';
  const hasScam = Array.isArray(item.scamFlags) && item.scamFlags.length > 0;

  return `
    <article class="card">
      ${item.images && item.images[0] ? `<img class="card-img" src="${escapeHtml(item.images[0])}" alt="${escapeHtml(item.title)}" loading="lazy" />` : ''}
      <div class="card-body">
        <div class="card-top">
          <div>
            <span class="badge">${escapeHtml(item.sourceLabel || item.source)}</span>
            ${item.brokerage === 'No Brokerage / Owner' ? '<span class="badge badge-green">No Brokerage</span>' : ''}
            ${item.intent === 'seeking' ? '<span class="badge badge-warn">Seeking</span>' : ''}
            ${hasScam ? `<span class="badge badge-danger" title="${escapeHtml(item.scamFlags.join('; '))}">Flagged</span>` : ''}
          </div>
          <button type="button" class="save-btn ${isSaved ? 'saved' : ''}" data-save-id="${escapeHtml(item.id)}">
            ${isSaved ? '♥ Saved' : '♡ Save'}
          </button>
        </div>

        <h3 class="card-title">${escapeHtml(item.title)}</h3>

        <div class="price-row">
          <span class="rent-price">${escapeHtml(rentText)}</span>
          ${depositText ? `<span class="deposit-text">${escapeHtml(depositText)}</span>` : ''}
        </div>

        <div class="meta-tags">
          <span class="meta-tag">📍 ${escapeHtml(item.locality)} (${escapeHtml(item.zone)})</span>
          ${item.propertyType && item.propertyType !== 'Other' ? `<span class="meta-tag">${escapeHtml(item.propertyType)}</span>` : ''}
          ${item.furnishing && item.furnishing !== 'Unspecified' ? `<span class="meta-tag">${escapeHtml(item.furnishing)}</span>` : ''}
          ${item.tenantPreference && item.tenantPreference !== 'Any' ? `<span class="meta-tag">${escapeHtml(item.tenantPreference)}</span>` : ''}
        </div>

        ${item.description ? `<p class="card-desc">${escapeHtml(item.description)}</p>` : ''}

        <div class="card-footer">
          <span>${formatRelativeTime(item.postedAt || item.scrapedAt)}</span>
          ${item.url ? `<a class="card-link" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">Open Listing ↗</a>` : ''}
        </div>
      </div>
    </article>
  `;
}

function renderMap(items) {
  if (typeof window.L === 'undefined') return;
  if (!state.map) {
    state.map = window.L.map('map').setView([12.9716, 77.5946], 11);
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(state.map);
    state.markerLayer = window.L.layerGroup().addTo(state.map);
  }
  state.markerLayer.clearLayers();
  for (const item of items.slice(0, 250)) {
    if (!item.lat || !item.lng) continue;
    const jitterLat = item.lat + (Math.random() - 0.5) * 0.004;
    const jitterLng = item.lng + (Math.random() - 0.5) * 0.004;
    const rent = item.rent ? `₹${item.rent.toLocaleString('en-IN')}` : 'Rent N/A';
    window.L.circleMarker([jitterLat, jitterLng], {
      radius: 7,
      fillColor: '#38bdf8',
      color: '#0b1020',
      weight: 1.5,
      fillOpacity: 0.85,
    })
      .bindPopup(
        `<strong>${escapeHtml(item.title)}</strong><br/>${escapeHtml(item.locality)} · ${escapeHtml(rent)}<br/>` +
          (item.url ? `<a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">Open Listing</a>` : '')
      )
      .addTo(state.markerLayer);
  }
  setTimeout(() => state.map.invalidateSize(), 60);
}

function renderStatusDialog() {
  if (!state.status || !Array.isArray(state.status.collectors)) {
    els.statusBody.innerHTML = '<p>No status report available yet.</p>';
    return;
  }
  els.statusBody.innerHTML = state.status.collectors
    .map(
      (c) => `
      <div class="status-row">
        <strong>${escapeHtml(c.label)}</strong>
        <span class="badge ${c.status === 'ok' ? 'badge-green' : c.status === 'blocked' || c.status === 'error' ? 'badge-danger' : 'badge-warn'}">${escapeHtml(c.status.toUpperCase())}</span>
        <span>${c.accepted} / ${c.fetchedRaw}</span>
        <span>${escapeHtml(c.message || '')}</span>
      </div>
    `
    )
    .join('');
}

function bindEvents() {
  const inputs = [
    els.search,
    els.zone,
    els.locality,
    els.type,
    els.minRent,
    els.maxRent,
    els.furnishing,
    els.source,
    els.sort,
    els.noBrokerOnly,
    els.hideSeeking,
    els.hideScams,
    els.savedOnly,
  ];
  for (const el of inputs) {
    el.addEventListener('input', render);
    el.addEventListener('change', render);
  }

  document.querySelectorAll('.chip[data-max-rent]').forEach((btn) => {
    btn.addEventListener('click', () => {
      els.maxRent.value = btn.getAttribute('data-max-rent');
      render();
    });
  });

  els.resetBtn.addEventListener('click', () => {
    els.search.value = '';
    els.zone.value = '';
    els.locality.value = '';
    els.type.value = '';
    els.minRent.value = '';
    els.maxRent.value = '';
    els.furnishing.value = '';
    els.source.value = '';
    els.sort.value = 'newest';
    els.noBrokerOnly.checked = false;
    els.hideSeeking.checked = true;
    els.hideScams.checked = true;
    els.savedOnly.checked = false;
    render();
  });

  els.viewToggleBtn.addEventListener('click', () => {
    state.showMap = !state.showMap;
    els.mapContainer.classList.toggle('hidden', !state.showMap);
    els.viewToggleBtn.textContent = state.showMap ? 'Hide Map' : 'Map View';
    if (state.showMap) renderMap(getFilteredListings());
  });

  els.grid.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-save-id]');
    if (!btn) return;
    const id = btn.getAttribute('data-save-id');
    if (state.savedIds.has(id)) state.savedIds.delete(id);
    else state.savedIds.add(id);
    localStorage.setItem(SAVED_KEY, JSON.stringify([...state.savedIds]));
    els.savedCount.textContent = String(state.savedIds.size);
    render();
  });

  els.openStatusBtn.addEventListener('click', () => els.statusDialog.showModal());
  els.closeStatusBtn.addEventListener('click', () => els.statusDialog.close());
}

function formatRelativeTime(iso) {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return 'Recently';
  const diffHrs = Math.round((Date.now() - ms) / 3600000);
  if (diffHrs < 1) return 'Just now';
  if (diffHrs < 24) return `${diffHrs}h ago`;
  const days = Math.round(diffHrs / 24);
  return `${days}d ago`;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

init();
