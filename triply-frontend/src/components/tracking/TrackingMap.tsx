import { useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, Marker, Polyline, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Crosshair, Maximize2, Navigation } from "lucide-react";
import { LatLng, lerp, nearestIndex } from "@/lib/geo";
import { cn } from "@/lib/utils";

interface TrackingMapProps {
  pickup?: LatLng | null;
  drop?: LatLng | null;
  route: LatLng[];
  car?: { position: LatLng; heading?: number | null } | null;
  /** Dim the car when its signal is stale */
  stale?: boolean;
  className?: string;
}

const pinIcon = (kind: "pickup" | "drop") =>
  L.divIcon({
    className: "",
    iconSize: [28, 28],
    iconAnchor: kind === "pickup" ? [14, 14] : [14, 28],
    html:
      kind === "pickup"
        ? `<div class="trk-pickup"><span></span></div>`
        : `<div class="trk-drop"><svg viewBox="0 0 24 24" width="28" height="28"><path d="M12 2C8.1 2 5 5.1 5 9c0 5.2 7 13 7 13s7-7.8 7-13c0-3.9-3.1-7-7-7z" /><circle cx="12" cy="9" r="2.6" fill="white"/></svg></div>`,
  });

const carIcon = (heading: number, stale: boolean) =>
  L.divIcon({
    className: "",
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    html: `<div class="trk-car ${stale ? "is-stale" : ""}">
      <div class="trk-car-pulse"></div>
      <div class="trk-car-body" style="transform: rotate(${heading}deg)">
        <svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 2 L19 20 L12 16 L5 20 Z" fill="white"/></svg>
      </div>
    </div>`,
  });

/** Tweens the car between updates so it glides instead of jumping. */
const useAnimatedPosition = (target: LatLng | undefined, duration = 1200) => {
  const [pos, setPos] = useState<LatLng | undefined>(target);
  const from = useRef<LatLng | undefined>(target);
  const frame = useRef<number>();

  useEffect(() => {
    if (!target) return;
    const start = from.current ?? target;
    const t0 = performance.now();
    cancelAnimationFrame(frame.current!);
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const p = lerp(start, target, eased);
      from.current = p;
      setPos(p);
      if (t < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame.current!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.[0], target?.[1]]);

  return pos;
};

const useIsDark = () => {
  const [dark, setDark] = useState(document.documentElement.classList.contains("dark"));
  useEffect(() => {
    const obs = new MutationObserver(() => setDark(document.documentElement.classList.contains("dark")));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);
  return dark;
};

/** Keeps the camera on the car (follow mode) or fits the whole route. */
const CameraController = ({
  follow,
  car,
  bounds,
  fitSignal,
}: {
  follow: boolean;
  car?: LatLng;
  bounds: L.LatLngBounds | null;
  fitSignal: number;
}) => {
  const map = useMap();
  const fitted = useRef(false);

  useEffect(() => {
    if (bounds && (!fitted.current || fitSignal)) {
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 15 });
      fitted.current = true;
    }
  }, [bounds, fitSignal, map]);

  useEffect(() => {
    if (follow && car) map.panTo(car, { animate: true, duration: 0.8 });
  }, [follow, car, map]);

  return null;
};

const TrackingMap = ({ pickup, drop, route, car, stale = false, className }: TrackingMapProps) => {
  const dark = useIsDark();
  const [follow, setFollow] = useState(false);
  const [fitSignal, setFitSignal] = useState(0);
  const carPos = useAnimatedPosition(car?.position);

  const bounds = useMemo(() => {
    const pts = [...route, ...(pickup ? [pickup] : []), ...(drop ? [drop] : [])];
    return pts.length ? L.latLngBounds(pts) : null;
  }, [route, pickup, drop]);

  // Split the route into driven / remaining at the car's nearest vertex
  const split = useMemo(() => {
    if (!car || route.length < 2) return { done: [] as LatLng[], todo: route };
    const i = nearestIndex(route, car.position);
    return { done: [...route.slice(0, i + 1), car.position], todo: [car.position, ...route.slice(i + 1)] };
  }, [route, car]);

  const center: LatLng = car?.position ?? pickup ?? drop ?? [20.5937, 78.9629];
  // OpenStreetMap's standard tiles (no API key). Dark mode darkens them with a CSS filter.
  const tiles = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

  return (
    <div className={cn("relative isolate z-0 overflow-hidden", className)}>
      <MapContainer center={center} zoom={12} zoomControl={false} className="h-full w-full" attributionControl>
        <TileLayer
          key={dark ? "dark" : "light"}
          url={tiles}
          maxZoom={19}
          className={dark ? "map-tiles-dark" : undefined}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        {split.todo.length > 1 && (
          <>
            <Polyline positions={split.todo} pathOptions={{ color: "hsl(243 75% 59%)", weight: 9, opacity: 0.18 }} />
            <Polyline positions={split.todo} pathOptions={{ color: "hsl(243 75% 59%)", weight: 5, opacity: 0.95 }} />
          </>
        )}
        {split.done.length > 1 && (
          <Polyline
            positions={split.done}
            pathOptions={{ color: dark ? "#64748b" : "#94a3b8", weight: 5, opacity: 0.8, dashArray: "1 10", lineCap: "round" }}
          />
        )}
        {pickup && <Marker position={pickup} icon={pinIcon("pickup")} />}
        {drop && <Marker position={drop} icon={pinIcon("drop")} />}
        {carPos && <Marker position={carPos} icon={carIcon(car?.heading ?? 0, stale)} zIndexOffset={1000} />}
        <CameraController follow={follow} car={carPos} bounds={bounds} fitSignal={fitSignal} />
      </MapContainer>

      <div className="absolute right-3 top-3 z-[500] flex flex-col gap-2">
        <button
          type="button"
          onClick={() => {
            setFollow(false);
            setFitSignal((n) => n + 1);
          }}
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-card text-foreground shadow-elevated transition hover:bg-muted"
          aria-label="Show whole route"
          title="Show whole route"
        >
          <Maximize2 className="h-4 w-4" />
        </button>
        {car && (
          <button
            type="button"
            onClick={() => setFollow((f) => !f)}
            className={cn(
              "flex h-10 w-10 items-center justify-center rounded-xl border shadow-elevated transition",
              follow
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-foreground hover:bg-muted",
            )}
            aria-label={follow ? "Stop following vehicle" : "Follow vehicle"}
            aria-pressed={follow}
            title={follow ? "Following vehicle" : "Follow vehicle"}
          >
            {follow ? <Navigation className="h-4 w-4" /> : <Crosshair className="h-4 w-4" />}
          </button>
        )}
      </div>
    </div>
  );
};

export default TrackingMap;
