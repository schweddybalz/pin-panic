// Shared helpers for the TV and phone pages.
window.PP = (() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function fmtDist(km, units) {
    if (km == null) return '—';
    const v = units === 'km' ? km : km * 0.621371;
    const u = units === 'km' ? 'km' : 'mi';
    if (v < 10) return `${v.toFixed(1)} ${u}`;
    return `${Math.round(v).toLocaleString()} ${u}`;
  }

  // Esri tiles: free and keyless (CARTO started requiring an API key).
  const TILE_ATTR = 'Tiles &copy; Esri, Maxar, Earthstar Geographics, HERE, Garmin, &copy; OpenStreetMap contributors';
  const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
  // Phones: satellite imagery, no labels or borders.
  const TILES_NOLABELS = ESRI + 'World_Imagery/MapServer/tile/{z}/{y}/{x}';
  // TV reveal: street map with labels.
  const TILES_LABELS = ESRI + 'World_Street_Map/MapServer/tile/{z}/{y}/{x}';

  function pinIcon(color, emoji, tag, drop) {
    return L.divIcon({
      className: '',
      iconSize: [0, 0],
      html: `<div class="pp-pin ${drop ? 'drop' : ''}" style="--c:${esc(color)}"><div class="head"><span>${esc(emoji)}</span></div>${tag ? `<div class="tag">${tag}</div>` : ''}</div>`,
    });
  }
  function starIcon() {
    return L.divIcon({ className: '', iconSize: [0, 0], html: '<div class="pp-star pulse">⭐</div>' });
  }

  // Shift a longitude by ±360 so a line to `ref` takes the short way around.
  function unwrap(lng, ref) {
    while (lng - ref > 180) lng -= 360;
    while (lng - ref < -180) lng += 360;
    return lng;
  }

  const WORLD = [[-58, -170], [75, 190]];
  const USA = [[24, -125], [50, -66]];

  function ordinal(n) {
    const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }

  return { esc, fmtDist, TILE_ATTR, TILES_NOLABELS, TILES_LABELS, pinIcon, starIcon, unwrap, WORLD, USA, ordinal };
})();