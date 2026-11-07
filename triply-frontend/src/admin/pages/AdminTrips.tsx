import { useEffect, useMemo, useState } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { ExternalLink, Radio, Square } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useIsDark } from "@/hooks/useIsDark";
import { adminApi, apiError, LiveTrip } from "../adminApi";
import { AdminPage, ago, ConfirmAction, EmptyRows, ErrorRows, LoadingRows, Panel, useLoad, when } from "../kit";
import { cn } from "@/lib/utils";

const carIcon = (heading: number, stale: boolean) =>
  L.divIcon({
    className: "",
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    html: `<div class="trk-car ${stale ? "is-stale" : ""}"><div class="trk-car-pulse"></div><div class="trk-car-body" style="transform: rotate(${heading}deg)"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 2 L19 20 L12 16 L5 20 Z" fill="white"/></svg></div></div>`,
  });

const STALE_MS = 5 * 60 * 1000;
const isStale = (t: LiveTrip) => !t.lastLocationAt || Date.now() - new Date(t.lastLocationAt).getTime() > STALE_MS;

const FitCars = ({ trips, focus }: { trips: LiveTrip[]; focus: number | null }) => {
  const map = useMap();
  const located = trips.filter((t) => t.currentLat != null && t.currentLng != null);
  const key = located.map((t) => t.rideId).join(",");
  useEffect(() => {
    if (!located.length) return;
    map.fitBounds(L.latLngBounds(located.map((t) => [t.currentLat!, t.currentLng!] as [number, number])), { padding: [60, 60], maxZoom: 11 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  useEffect(() => {
    const t = located.find((x) => x.rideId === focus);
    if (t) map.flyTo([t.currentLat!, t.currentLng!], 12, { duration: 0.8 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, map]);
  return null;
};

/** Every car on the road right now, refreshed every 10 seconds. */
const AdminTrips = () => {
  const dark = useIsDark();
  const { data, loading, error, reload } = useLoad(() => adminApi.liveTrips());
  const trips = useMemo(() => data ?? [], [data]);
  const [focus, setFocus] = useState<number | null>(null);
  const [ending, setEnding] = useState<LiveTrip | null>(null);

  useEffect(() => {
    const id = setInterval(() => reload(true), 10000);
    return () => clearInterval(id);
  }, [reload]);

  return (
    <AdminPage
      title="Live trips"
      description="Trips in progress, with each driver's last shared position. Updates every 10 seconds."
      onRefresh={() => reload(true)}
      refreshing={loading}
    >
      {error ? (
        <Panel>
          <ErrorRows message={error} onRetry={() => reload()} />
        </Panel>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="relative isolate z-0 h-[420px] overflow-hidden rounded-xl border bg-muted shadow-soft sm:h-[560px]">
            <MapContainer center={[20.6, 78.9]} zoom={5} className="h-full w-full" scrollWheelZoom>
              <TileLayer
                key={dark ? "dark" : "light"}
                url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                className={dark ? "map-tiles-dark" : undefined}
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              />
              {trips
                .filter((t) => t.currentLat != null && t.currentLng != null)
                .map((t) => (
                  <Marker
                    key={t.rideId}
                    position={[t.currentLat!, t.currentLng!]}
                    icon={carIcon(t.heading ?? 0, isStale(t))}
                    eventHandlers={{ click: () => setFocus(t.rideId) }}
                  >
                    <Popup>
                      <strong>
                        {t.source} to {t.destination}
                      </strong>
                      <br />
                      {t.driverName} · {t.passengers} passenger{t.passengers === 1 ? "" : "s"}
                      <br />
                      Last update {ago(t.lastLocationAt)}
                    </Popup>
                  </Marker>
                ))}
              <FitCars trips={trips} focus={focus} />
            </MapContainer>
            {!loading && trips.length === 0 && (
              <div className="pointer-events-none absolute inset-0 z-[1000] flex items-center justify-center">
                <p className="rounded-full border bg-card/95 px-4 py-2 text-sm text-muted-foreground shadow-soft">No cars on the road right now</p>
              </div>
            )}
          </div>

          <Panel
            title={
              <h2 className="flex items-center gap-2 font-display text-base font-bold">
                <Radio className="h-4 w-4 text-success" /> On the road
                <span className="rounded-full bg-muted px-2 text-xs font-semibold">{trips.length}</span>
              </h2>
            }
            bodyClassName="max-h-[520px] divide-y overflow-y-auto"
          >
            {loading ? (
              <LoadingRows rows={3} />
            ) : trips.length === 0 ? (
              <EmptyRows title="No trips in progress" hint="A trip shows up here when its driver presses Start trip." />
            ) : (
              trips.map((t) => (
                <div
                  key={t.rideId}
                  className={cn("cursor-pointer px-4 py-4 transition-colors hover:bg-muted/50", focus === t.rideId && "bg-primary/5")}
                  onClick={() => setFocus(t.rideId)}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">
                        {t.source} <span className="text-muted-foreground">to</span> {t.destination}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {t.driverName}
                        {t.vehicle ? ` · ${t.vehicle}` : ""} · {t.passengers} passenger{t.passengers === 1 ? "" : "s"}
                      </p>
                    </div>
                    {isStale(t) ? <Badge variant="warning">No signal</Badge> : <Badge variant="success">Live</Badge>}
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Started {when(t.startedAt)} · last position {ago(t.lastLocationAt)}
                  </p>
                  <div className="mt-3 flex gap-2" onClick={(e) => e.stopPropagation()}>
                    {t.shareToken && (
                      <Button size="sm" variant="outline" asChild>
                        <a href={`/share/${t.shareToken}`} target="_blank" rel="noreferrer">
                          <ExternalLink /> Open live view
                        </a>
                      </Button>
                    )}
                    <Button size="sm" variant="outline" className="text-destructive hover:text-destructive" onClick={() => setEnding(t)}>
                      <Square /> End trip
                    </Button>
                  </div>
                </div>
              ))
            )}
          </Panel>
        </div>
      )}

      <ConfirmAction
        open={!!ending}
        onOpenChange={(o) => !o && setEnding(null)}
        title="End this trip?"
        description={
          <p>
            {ending?.source} to {ending?.destination} with {ending?.driverName}. Use this when a driver forgot to finish the trip: bookings are
            marked completed, cash is recorded as collected and passengers can leave reviews.
          </p>
        }
        confirmLabel="End trip"
        destructive
        onConfirm={async () => {
          if (!ending) return;
          try {
            await adminApi.endTrip(ending.rideId);
            toast.success("Trip ended");
            reload(true);
          } catch (e) {
            toast.error(apiError(e, "Couldn't end the trip"));
          }
        }}
      />
    </AdminPage>
  );
};

export default AdminTrips;
