/** Small geo helpers for live tracking. Coordinates are [lat, lng]. */

export type LatLng = [number, number];

const R = 6371000; // Earth radius in metres
const toRad = (d: number) => (d * Math.PI) / 180;
const toDeg = (r: number) => (r * 180) / Math.PI;

/** Great-circle distance in metres. */
export const haversine = (a: LatLng, b: LatLng) => {
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

/** Initial bearing from a to b in degrees (0 = north, clockwise). */
export const bearing = (a: LatLng, b: LatLng) => {
  const y = Math.sin(toRad(b[1] - a[1])) * Math.cos(toRad(b[0]));
  const x =
    Math.cos(toRad(a[0])) * Math.sin(toRad(b[0])) -
    Math.sin(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.cos(toRad(b[1] - a[1]));
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
};

export const lerp = (a: LatLng, b: LatLng, t: number): LatLng => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

export const pathLength = (path: LatLng[]) => {
  let total = 0;
  for (let i = 1; i < path.length; i++) total += haversine(path[i - 1], path[i]);
  return total;
};

/** Index of the path vertex nearest to a point. */
export const nearestIndex = (path: LatLng[], p: LatLng) => {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < path.length; i++) {
    const d = haversine(path[i], p);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
};

/** Distance left along the route from the vehicle's position to the end, in metres. */
export const remainingAlong = (path: LatLng[], p: LatLng) => {
  if (path.length < 2) return 0;
  const i = nearestIndex(path, p);
  return haversine(p, path[i]) + pathLength(path.slice(i));
};

/** Point at a given distance (metres) along a path, plus the travel bearing there. */
export const pointAlong = (path: LatLng[], distance: number): { point: LatLng; heading: number; done: boolean } => {
  let walked = 0;
  for (let i = 1; i < path.length; i++) {
    const seg = haversine(path[i - 1], path[i]);
    if (walked + seg >= distance) {
      const t = seg === 0 ? 0 : (distance - walked) / seg;
      return { point: lerp(path[i - 1], path[i], t), heading: bearing(path[i - 1], path[i]), done: false };
    }
    walked += seg;
  }
  const last = path[path.length - 1];
  const prev = path[Math.max(0, path.length - 2)];
  return { point: last, heading: bearing(prev, last), done: true };
};

export const formatDistance = (metres: number) =>
  metres < 1000 ? `${Math.round(metres)} m` : `${(metres / 1000).toFixed(metres < 10000 ? 1 : 0)} km`;

export const formatDuration = (seconds: number) => {
  if (!isFinite(seconds) || seconds < 0) return "—";
  const mins = Math.round(seconds / 60);
  if (mins < 1) return "< 1 min";
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
};

export const formatAgo = (date: Date | null, now = Date.now()) => {
  if (!date) return "never";
  const s = Math.max(0, Math.round((now - date.getTime()) / 1000));
  if (s < 10) return "just now";
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  return `${Math.floor(s / 3600)} h ago`;
};

const routeCache = new Map<string, LatLng[]>();

/**
 * Road geometry between two points from the public OSRM router.
 * Falls back to a straight line if routing is unavailable.
 */
export const fetchRoute = async (from: LatLng, to: LatLng): Promise<{ path: LatLng[]; road: boolean }> => {
  const key = `${from.join(",")};${to.join(",")}`;
  const cached = routeCache.get(key);
  if (cached) return { path: cached, road: true };

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`OSRM ${res.status}`);
    const json = await res.json();
    const coords: [number, number][] | undefined = json.routes?.[0]?.geometry?.coordinates;
    if (!coords?.length) throw new Error("No route");
    const path = coords.map(([lng, lat]) => [lat, lng] as LatLng);
    routeCache.set(key, path);
    return { path, road: true };
  } catch {
    return { path: [from, to], road: false };
  }
};

const geocodeCache = new Map<string, LatLng | null>();

/**
 * Looks up a place name on OpenStreetMap (Nominatim). Used when a ride was
 * created without coordinates. Returns null when the place can't be found.
 */
export const geocode = async (place: string): Promise<LatLng | null> => {
  const key = place.trim().toLowerCase();
  if (!key) return null;
  if (geocodeCache.has(key)) return geocodeCache.get(key)!;
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(place)}`,
      { headers: { Accept: "application/json" } },
    );
    const [hit] = await res.json();
    const result: LatLng | null = hit ? [Number(hit.lat), Number(hit.lon)] : null;
    geocodeCache.set(key, result);
    return result;
  } catch {
    return null;
  }
};
