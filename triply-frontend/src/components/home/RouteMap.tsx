import { ReactNode, useEffect, useRef, useState } from "react";
import { AttributionControl, MapContainer, Marker, Polyline, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Ride } from "@/services/rideService";
import { fetchRoute, LatLng, lerp } from "@/lib/geo";
import { useIsDark } from "@/hooks/useIsDark";
import { cn } from "@/lib/utils";

const pin = (kind: "pickup" | "drop") =>
  L.divIcon({
    className: "",
    iconSize: [28, 28],
    iconAnchor: kind === "pickup" ? [14, 14] : [14, 28],
    html:
      kind === "pickup"
        ? `<div class="trk-pickup"><span></span></div>`
        : `<div class="trk-drop"><svg viewBox="0 0 24 24" width="28" height="28"><path d="M12 2C8.1 2 5 5.1 5 9c0 5.2 7 13 7 13s7-7.8 7-13c0-3.9-3.1-7-7-7z" /><circle cx="12" cy="9" r="2.6" fill="white"/></svg></div>`,
  });

/** A gentle arc between two points, used when road routing is unavailable. */
const arc = (a: LatLng, b: LatLng): LatLng[] => {
  const mid = lerp(a, b, 0.5);
  const ctrl: LatLng = [mid[0] - (b[1] - a[1]) * 0.15, mid[1] + (b[0] - a[0]) * 0.15];
  return Array.from({ length: 41 }, (_, i) => {
    const t = i / 40;
    const u = 1 - t;
    return [u * u * a[0] + 2 * u * t * ctrl[0] + t * t * b[0], u * u * a[1] + 2 * u * t * ctrl[1] + t * t * b[1]];
  });
};

export const rideEnds = (ride?: Ride | null): { from: LatLng | null; to: LatLng | null } => ({
  from: ride?.sourceLat != null && ride?.sourceLng != null ? [ride.sourceLat, ride.sourceLng] : null,
  to: ride?.destLat != null && ride?.destLng != null ? [ride.destLat, ride.destLng] : null,
});

/** Fits the route into the space left between overlays, and again whenever the box resizes. */
const FitRoute = ({ points, top, bottom }: { points: LatLng[]; top: number; bottom: number }) => {
  const map = useMap();
  const key = points.map((p) => p.join(",")).join(";");
  useEffect(() => {
    if (!points.length) return;
    const fit = () => {
      map.invalidateSize();
      map.fitBounds(L.latLngBounds(points), {
        paddingTopLeft: [40, top],
        paddingBottomRight: [40, bottom],
        maxZoom: 11,
        animate: false,
      });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(map.getContainer());
    return () => ro.disconnect();
    // `points` is captured through `key` so a new array with the same coordinates doesn't refit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, top, bottom, map]);
  return null;
};

/** Draws the route line on, once, unless the visitor prefers reduced motion. */
const useDrawOn = (ref: React.RefObject<L.Polyline>, path: LatLng[]) => {
  useEffect(() => {
    const el = ref.current?.getElement() as SVGPathElement | undefined;
    if (!el || path.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const len = el.getTotalLength();
    el.style.transition = "none";
    el.style.strokeDasharray = `${len}`;
    el.style.strokeDashoffset = `${len}`;
    el.getBoundingClientRect();
    el.style.transition = "stroke-dashoffset 1.4s cubic-bezier(0.65, 0, 0.35, 1)";
    el.style.strokeDashoffset = "0";
    const done = () => {
      el.style.transition = "";
      el.style.strokeDasharray = "";
      el.style.strokeDashoffset = "";
    };
    el.addEventListener("transitionend", done, { once: true });
    return () => el.removeEventListener("transitionend", done);
  }, [ref, path]);
};

interface RouteMapProps {
  from: LatLng | null;
  to: LatLng | null;
  /** Space kept clear of the route at the top and bottom, for overlays. */
  padTop?: number;
  padBottom?: number;
  className?: string;
  /** Overlays drawn above the map. */
  children?: ReactNode;
}

/**
 * A still (non-interactive) OpenStreetMap with a ride's road route drawn on.
 * Used as a picture, so it never captures scrolling or dragging.
 */
const RouteMap = ({ from, to, padTop = 40, padBottom = 40, className, children }: RouteMapProps) => {
  const dark = useIsDark();
  const routeRef = useRef<L.Polyline>(null);
  const haloRef = useRef<L.Polyline>(null);
  const [path, setPath] = useState<LatLng[]>([]);
  const fromKey = from?.join(",");
  const toKey = to?.join(",");

  useEffect(() => {
    setPath([]);
    if (!from || !to) return;
    let live = true;
    fetchRoute(from, to).then(({ path: p, road }) => live && setPath(road ? p : arc(from, to)));
    return () => {
      live = false;
    };
    // Keyed on the coordinates, not the array identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromKey, toKey]);

  useDrawOn(routeRef, path);
  useDrawOn(haloRef, path);

  const fitPoints = path.length ? path : from && to ? [from, to] : [];

  return (
    <div className={cn("relative isolate z-0 overflow-hidden bg-muted", className)}>
      <MapContainer
        center={[17.6, 79.2]}
        zoom={7}
        className="hero-map h-full w-full"
        zoomControl={false}
        attributionControl={false}
        dragging={false}
        scrollWheelZoom={false}
        doubleClickZoom={false}
        touchZoom={false}
        boxZoom={false}
        keyboard={false}
      >
        <TileLayer
          key={dark ? "dark" : "light"}
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
          className={dark ? "map-tiles-dark" : "map-tiles-muted"}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        />
        <AttributionControl position="topright" prefix={false} />
        {path.length > 1 && (
          <>
            {/* className must be a prop: react-leaflet applies pathOptions through setStyle, which ignores it. */}
            <Polyline ref={haloRef} positions={path} className="hero-route-halo" weight={12} interactive={false} />
            <Polyline ref={routeRef} positions={path} className="hero-route" weight={4} interactive={false} />
          </>
        )}
        {from && <Marker position={from} icon={pin("pickup")} interactive={false} keyboard={false} />}
        {to && <Marker position={to} icon={pin("drop")} interactive={false} keyboard={false} />}
        <FitRoute points={fitPoints} top={padTop} bottom={padBottom} />
      </MapContainer>
      {children}
    </div>
  );
};

export default RouteMap;
