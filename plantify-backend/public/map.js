// Live map of Plantify branches. Polls /api/branches/map every 30 s, so the open/closed colour stays current.
const API = '/api';
const map = L.map('map', { maxBounds: [[23.0, 60.0], [37.6, 78.5]], minZoom: 5 }).fitBounds([[23.5, 60.8], [37.1, 77.9]]);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; OpenStreetMap contributors' }).addTo(map);

const markers = new Map();
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const color = (open) => (open ? '#16a34a' : '#dc2626');
const popup = (p) =>
  `<b>${esc(p.name)}</b>${p.isMain ? ' (main)' : ''}<br>${esc(p.address)}, ${esc(p.city)}<br>` +
  `${p.phone ? `<a href="tel:${esc(p.phone)}">${esc(p.phone)}</a><br>` : ''}${esc(p.openTime)} - ${esc(p.closeTime)} ` +
  `<b style="color:${color(p.isOpenNow)}">${p.isOpenNow ? 'Open now' : 'Closed now'}</b>`;

async function refresh() {
  try {
    const res = await fetch(`${API}/branches/map`);
    const geo = await res.json();
    const seen = new Set();
    for (const f of geo.features) {
      const p = f.properties;
      const [lng, lat] = f.geometry.coordinates;
      seen.add(p.id);
      let m = markers.get(p.id);
      if (!m) {
        m = L.circleMarker([lat, lng], { radius: 10, weight: 2, fillOpacity: 0.85 }).addTo(map);
        markers.set(p.id, m);
      }
      m.setStyle({ color: color(p.isOpenNow), fillColor: color(p.isOpenNow) }).bindPopup(popup(p));
      m.feature = f;
    }
    for (const [id, m] of markers) if (!seen.has(id)) { map.removeLayer(m); markers.delete(id); }
    document.getElementById('list').innerHTML = geo.features
      .map((f) => `<div class="b" data-id="${esc(f.properties.id)}"><span class="dot" style="background:${color(f.properties.isOpenNow)}"></span><b>${esc(f.properties.name)}</b><br><small>${esc(f.properties.city)} · ${f.properties.isOpenNow ? 'Open' : 'Closed'}</small></div>`)
      .join('');
    document.getElementById('status').textContent = `${geo.features.length} branches · updated ${new Date().toLocaleTimeString()}`;
  } catch {
    document.getElementById('status').textContent = 'offline, retrying...';
  }
}

document.getElementById('list').addEventListener('click', (e) => {
  const row = e.target.closest('.b');
  const m = row && markers.get(row.dataset.id);
  if (m) { map.setView(m.getLatLng(), 11); m.openPopup(); }
});

document.getElementById('near').addEventListener('click', () => {
  navigator.geolocation?.getCurrentPosition(async (pos) => {
    const { latitude, longitude } = pos.coords;
    const res = await fetch(`${API}/branches/nearest?lat=${latitude}&lng=${longitude}&limit=1`);
    const near = (await res.json()).data[0];
    if (near) { map.setView([near.location.lat, near.location.lng], 11); markers.get(near._id)?.openPopup(); }
  });
});

refresh();
setInterval(refresh, 30000);
