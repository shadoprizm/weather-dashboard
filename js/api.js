/** Thin client for the dashboard's own `/api/*` proxy. */

async function get(path, params = {}) {
  const url = new URL(path, window.location.origin);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) url.searchParams.set(key, value);
  }

  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      if (body && body.error) detail = body.error;
    } catch (error) { /* non-JSON error body */ }
    throw new Error(detail);
  }
  return response.json();
}

export function fetchForecast(lat, lon, preferences = {}) {
  return get('/api/weather', { lat, lon, v: 3, ...preferences });
}

export function fetchPlan(lat, lon, preferences) { return get('/api/plan', { lat, lon, ...preferences }); }

export function searchPlaces(query) {
  // Version the request URL so a newly improved parser is not shadowed by an
  // older empty CDN response for the same text.
  return get('/api/geocode', { q: query, v: 2 });
}

export function reverseGeocode(lat, lon) {
  const url = new URL('https://api.bigdatacloud.net/data/reverse-geocode-client');
  url.searchParams.set('latitude', lat);
  url.searchParams.set('longitude', lon);
  url.searchParams.set('localityLanguage', 'en');
  return fetch(url, { headers: { Accept: 'application/json' } }).then((response) => {
    if (!response.ok) throw new Error(`Reverse geocoding failed (${response.status})`);
    return response.json();
  });
}

export function fetchAlerts(lat, lon) {
  return get('/api/alerts', { lat, lon });
}

export function fetchRadarIndex(region) {
  return get('/api/radar', { v: 2, region });
}

export function fetchAlmanac(lat, lon, date) {
  // Fourteen days of normals: today's almanac card plus the week-ahead summary.
  return get('/api/almanac', { lat, lon, date, days: 14 });
}

export function fetchSpaceWeather() {
  return get('/api/space');
}

/** Resolve to `fallback` instead of rejecting, for optional panels. */
export async function soft(promise, fallback = null) {
  try {
    return await promise;
  } catch (error) {
    return fallback;
  }
}
