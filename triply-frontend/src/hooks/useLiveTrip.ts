import { useCallback, useEffect, useMemo, useState } from "react";
import { TrackingEvent, TrackingSnapshot, parseApiDate } from "@/services/trackingService";
import { useTrackingSocket } from "@/hooks/useTrackingSocket";
import { LatLng, fetchRoute, geocode, haversine, pathLength, remainingAlong } from "@/lib/geo";

/** Location older than this is shown as "signal lost". */
const STALE_AFTER_MS = 60_000;
/** Fallback cruising speed when the device doesn't report one (m/s ≈ 45 km/h). */
const DEFAULT_SPEED = 12.5;

/**
 * Live trip state shared by the in-app tracking page and the public share page.
 * `load` fetches the snapshot; socket events then keep it current.
 */
export const useLiveTrip = (load: () => Promise<TrackingSnapshot>, deps: unknown[]) => {
  const [trip, setTrip] = useState<TrackingSnapshot | null>(null);
  const [error, setError] = useState<{ status?: number; message: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [route, setRoute] = useState<LatLng[]>([]);
  const [roadRoute, setRoadRoute] = useState(false);
  const [now, setNow] = useState(Date.now());

  const reload = useCallback(async () => {
    try {
      const data = await load();
      setTrip(data);
      setError(null);
    } catch (e: any) {
      const status = e?.response?.status;
      const data = e?.response?.data;
      const message =
        (typeof data === "string" && data) || data?.message || "We couldn't load this trip. Please try again.";
      setError({ status, message });
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    setLoading(true);
    reload();
  }, [reload]);

  // Tick every 5s so "last updated" labels and staleness stay fresh
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(id);
  }, []);

  // Rides created without coordinates fall back to geocoding the place names
  const [geocoded, setGeocoded] = useState<{ pickup: LatLng | null; drop: LatLng | null }>({ pickup: null, drop: null });
  const needsGeocode = !!trip && (trip.sourceLat == null || trip.destLat == null);

  useEffect(() => {
    if (!needsGeocode || !trip) return;
    let cancelled = false;
    (async () => {
      const p = trip.sourceLat == null ? await geocode(trip.source) : null;
      const d = trip.destLat == null ? await geocode(trip.destination) : null;
      if (!cancelled) setGeocoded({ pickup: p, drop: d });
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsGeocode, trip?.source, trip?.destination]);

  const pickup: LatLng | null =
    trip?.sourceLat != null && trip?.sourceLng != null ? [trip.sourceLat, trip.sourceLng] : geocoded.pickup;
  const drop: LatLng | null =
    trip?.destLat != null && trip?.destLng != null ? [trip.destLat, trip.destLng] : geocoded.drop;

  useEffect(() => {
    if (!pickup || !drop) return;
    let cancelled = false;
    fetchRoute(pickup, drop).then(({ path, road }) => {
      if (!cancelled) {
        setRoute(path);
        setRoadRoute(road);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickup?.[0], pickup?.[1], drop?.[0], drop?.[1]]);

  const applyEvent = useCallback((e: TrackingEvent) => {
    setTrip((prev) =>
      prev
        ? {
            ...prev,
            status: e.status ?? prev.status,
            currentLat: e.lat ?? prev.currentLat,
            currentLng: e.lng ?? prev.currentLng,
            heading: e.heading ?? prev.heading,
            speed: e.speed ?? prev.speed,
            lastLocationAt: e.lastLocationAt ?? prev.lastLocationAt,
            startedAt: e.startedAt ?? prev.startedAt,
            completedAt: e.completedAt ?? prev.completedAt,
          }
        : prev,
    );
    setNow(Date.now());
  }, []);

  const socketState = useTrackingSocket(trip?.shareToken, applyEvent);

  const metrics = useMemo(() => {
    const car: LatLng | null =
      trip?.currentLat != null && trip?.currentLng != null ? [trip.currentLat, trip.currentLng] : null;
    const total = route.length > 1 ? pathLength(route) : pickup && drop ? haversine(pickup, drop) : 0;
    const lastSeen = parseApiDate(trip?.lastLocationAt);
    const inProgress = trip?.status === "IN_PROGRESS";

    let remaining = total;
    if (trip?.status === "COMPLETED") remaining = 0;
    else if (car && inProgress) remaining = route.length > 1 ? remainingAlong(route, car) : drop ? haversine(car, drop) : total;

    const speed = trip?.speed && trip.speed > 2 ? trip.speed : DEFAULT_SPEED;
    const etaSeconds = remaining / speed;
    const progress = total > 0 ? Math.min(1, Math.max(0, 1 - remaining / total)) : 0;

    return {
      car,
      total,
      remaining,
      progress,
      etaSeconds,
      arrival: new Date(now + etaSeconds * 1000),
      lastSeen,
      stale: inProgress && (!lastSeen || now - lastSeen.getTime() > STALE_AFTER_MS),
      speedKmh: trip?.speed != null ? trip.speed * 3.6 : null,
    };
  }, [trip, route, pickup, drop, now]);

  return { trip, setTrip, error, loading, reload, route, roadRoute, pickup, drop, socketState, now, ...metrics };
};
