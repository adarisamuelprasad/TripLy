import { useEffect } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useIsDark } from "@/hooks/useIsDark";
import { cn } from "@/lib/utils";
import { LiveTrip } from "./adminApi";
import { ago } from "./kit";

const carIcon = (heading: number, stale: boolean) =>
  L.divIcon({
    className: "",
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    html: `<div class="trk-car ${stale ? "is-stale" : ""}"><div class="trk-car-pulse"></div><div class="trk-car-body" style="transform: rotate(${heading}deg)"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 2 L19 20 L12 16 L5 20 Z" fill="white"/></svg></div></div>`,
  });

const STALE_MS = 5 * 60 * 1000;
export const isStale = (t: LiveTrip) => !t.lastLocationAt || Date.now() - new Date(t.lastLocationAt).getTime() > STALE_MS;

const located = (trips: LiveTrip[]) => trips.filter((t) => t.currentLat != null && t.currentLng != null);

const FitCars = ({ trips, focus }: { trips: LiveTrip[]; focus?: number | null }) => {
  const map = useMap();
  const cars = located(trips);
  const key = cars.map((t) => t.rideId).join(",");
  useEffect(() => {
    if (!cars.length) return;
    map.fitBounds(L.latLngBounds(cars.map((t) => [t.currentLat!, t.currentLng!] as [number, number])), { padding: [60, 60], maxZoom: 11 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  useEffect(() => {
    const t = cars.find((x) => x.rideId === focus);
    if (t) map.flyTo([t.currentLat!, t.currentLng!], 12, { duration: 0.8 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, map]);
  return null;
};

/** Every car on the road. `interactive={false}` makes it a still picture for the overview. */
const LiveTripsMap = ({
  trips,
  focus,
  onFocus,
  interactive = true,
  emptyText = "No cars on the road right now",
  className,
}: {
  trips: LiveTrip[];
  focus?: number | null;
  onFocus?: (rideId: number) => void;
  interactive?: boolean;
  emptyText?: string;
  className?: string;
}) => {
  const dark = useIsDark();
  return (
    <div className={cn("relative isolate z-0 overflow-hidden bg-muted", className)}>
      <MapContainer
        center={[20.6, 78.9]}
        zoom={interactive ? 5 : 4}
        className="h-full w-full"
        scrollWheelZoom={interactive}
        dragging={interactive}
        doubleClickZoom={interactive}
        touchZoom={interactive}
        boxZoom={interactive}
        keyboard={interactive}
        zoomControl={interactive}
        attributionControl={interactive}
      >
        <TileLayer
          key={dark ? "dark" : "light"}
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          className={dark ? "map-tiles-dark" : "map-tiles-muted"}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        {located(trips).map((t) => (
          <Marker
            key={t.rideId}
            position={[t.currentLat!, t.currentLng!]}
            icon={carIcon(t.heading ?? 0, isStale(t))}
            interactive={interactive}
            eventHandlers={onFocus ? { click: () => onFocus(t.rideId) } : undefined}
          >
            {interactive && (
              <Popup>
                <strong>
                  {t.source} to {t.destination}
                </strong>
                <br />
                {t.driverName} · {t.passengers} passenger{t.passengers === 1 ? "" : "s"}
                <br />
                Last update {ago(t.lastLocationAt)}
              </Popup>
            )}
          </Marker>
        ))}
        <FitCars trips={trips} focus={focus} />
      </MapContainer>
      {trips.length === 0 && (
        <div className="pointer-events-none absolute inset-0 z-[1000] flex items-center justify-center">
          <p className="rounded-full border bg-card/95 px-4 py-2 text-sm text-muted-foreground shadow-soft">{emptyText}</p>
        </div>
      )}
    </div>
  );
};

export default LiveTripsMap;
