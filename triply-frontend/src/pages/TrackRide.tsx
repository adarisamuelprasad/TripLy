import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Flag,
  Loader2,
  LocateFixed,
  MapPinOff,
  Phone,
  Play,
  Radio,
  Share2,
  Siren,
  Users,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import EmptyState from "@/components/common/EmptyState";
import TrackingMap from "@/components/tracking/TrackingMap";
import TripStatusPanel from "@/components/tracking/TripStatusPanel";
import TripTimeline from "@/components/tracking/TripTimeline";
import ShareTripDialog from "@/components/tracking/ShareTripDialog";
import { useLiveTrip } from "@/hooks/useLiveTrip";
import { useAuth } from "@/hooks/useAuth";
import { parseApiDate, trackingService } from "@/services/trackingService";
import { LatLng, formatAgo, haversine, nearestIndex, pathLength, pointAlong } from "@/lib/geo";
import { cn } from "@/lib/utils";

type BroadcastMode = "off" | "gps" | "simulate";

/** How often the driver's position is sent while broadcasting. */
const SEND_EVERY_MS = 2500;
/** Simulated cruising speed reported to viewers (m/s ≈ 60 km/h). */
const SIM_SPEED = 16.7;

const apiError = (e: any, fallback: string) => {
  const data = e?.response?.data;
  return (typeof data === "string" && data) || data?.message || fallback;
};

/**
 * Sends the driver's position to the backend, either from the device GPS or,
 * for demos, by driving a virtual car along the planned route.
 */
const useDriverBroadcast = (rideId: number, mode: BroadcastMode, route: LatLng[], start: LatLng | null, simSpeedup: number) => {
  const [lastSent, setLastSent] = useState<Date | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const lastSentAt = useRef(0);
  const simDistance = useRef<number | null>(null);

  useEffect(() => {
    if (mode !== "gps") return;
    if (!("geolocation" in navigator)) {
      setGpsError("This device doesn't support location services.");
      return;
    }
    setGpsError(null);
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        if (Date.now() - lastSentAt.current < SEND_EVERY_MS) return;
        lastSentAt.current = Date.now();
        const { latitude, longitude, heading, speed } = pos.coords;
        trackingService
          .sendLocation(rideId, { lat: latitude, lng: longitude, heading, speed })
          .then(() => setLastSent(new Date()))
          .catch((e) => toast.error(apiError(e, "Couldn't send your location")));
      },
      (err) =>
        setGpsError(
          err.code === err.PERMISSION_DENIED
            ? "Location permission was denied. Allow location access in your browser settings."
            : "Couldn't get a GPS fix. Move to an open area and try again.",
        ),
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [mode, rideId]);

  useEffect(() => {
    if (mode !== "simulate" || route.length < 2) return;
    // Resume from wherever the car currently is on the route
    if (simDistance.current === null) {
      simDistance.current = start ? pathLength(route.slice(0, nearestIndex(route, start) + 1)) : 0;
    }
    const total = pathLength(route);
    const tick = () => {
      simDistance.current = Math.min(total, (simDistance.current ?? 0) + SIM_SPEED * (SEND_EVERY_MS / 1000) * simSpeedup);
      const { point, heading } = pointAlong(route, simDistance.current);
      trackingService
        .sendLocation(rideId, { lat: point[0], lng: point[1], heading, speed: SIM_SPEED })
        .then(() => setLastSent(new Date()))
        .catch(() => {});
    };
    tick();
    const id = setInterval(tick, SEND_EVERY_MS);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, route, rideId, simSpeedup]);

  return { lastSent, gpsError };
};

const TrackRide = () => {
  const { rideId: rideIdParam } = useParams();
  const rideId = Number(rideIdParam);
  const navigate = useNavigate();
  const { isLoggedIn } = useAuth();

  const live = useLiveTrip(() => trackingService.getTracking(rideId), [rideId]);
  const { trip, setTrip, error, loading } = live;

  const [mode, setMode] = useState<BroadcastMode>("off");
  const [simSpeedup, setSimSpeedup] = useState(20);
  const [busy, setBusy] = useState<"start" | "complete" | null>(null);
  const [confirm, setConfirm] = useState<"start" | "complete" | "sos" | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  const isDriver = trip?.viewer === "DRIVER";
  const { lastSent, gpsError } = useDriverBroadcast(rideId, isDriver && trip?.status === "IN_PROGRESS" ? mode : "off", live.route, live.car, simSpeedup);

  useEffect(() => {
    if (!isLoggedIn) navigate(`/login?redirect=/track/${rideId}`, { replace: true });
  }, [isLoggedIn, navigate, rideId]);

  // Stop broadcasting automatically once the trip ends
  useEffect(() => {
    if (trip?.status !== "IN_PROGRESS") setMode("off");
  }, [trip?.status]);

  // Suggest completing the trip when the car reaches the drop point
  const nearDrop = isDriver && trip?.status === "IN_PROGRESS" && live.car && live.drop && haversine(live.car, live.drop) < 300;

  const startTrip = async () => {
    setBusy("start");
    try {
      setTrip(await trackingService.startTrip(rideId));
      toast.success("Trip started. Passengers have been notified.");
      setMode("gps");
    } catch (e) {
      toast.error(apiError(e, "Couldn't start the trip"));
    } finally {
      setBusy(null);
      setConfirm(null);
    }
  };

  const completeTrip = async () => {
    setBusy("complete");
    try {
      setMode("off");
      setTrip(await trackingService.completeTrip(rideId));
      toast.success("Trip completed. Great driving!");
    } catch (e) {
      toast.error(apiError(e, "Couldn't complete the trip"));
    } finally {
      setBusy(null);
      setConfirm(null);
    }
  };

  const resetLink = async () => {
    setTrip(await trackingService.resetShareLink(rideId));
  };

  if (loading) {
    return (
      <div className="grid h-[calc(100dvh-4rem)] lg:grid-cols-[1fr_420px]">
        <Skeleton className="h-full min-h-[45vh] rounded-none" />
        <div className="space-y-4 p-5">
          <Skeleton className="h-48 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  if (error || !trip) {
    return (
      <div className="page-container py-16">
        <EmptyState
          icon={MapPinOff}
          title={error?.status === 403 ? "You can't track this ride" : "Trip not found"}
          description={error?.message}
          action={
            <Button asChild variant="outline">
              <Link to="/">
                <ArrowLeft /> Back to home
              </Link>
            </Button>
          }
        />
      </div>
    );
  }

  const scheduledAt = parseApiDate(trip.departureTime);

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] flex-col lg:grid lg:h-[calc(100dvh-4rem)] lg:grid-cols-[1fr_420px]">
      {/* Map */}
      <div className="relative h-[48vh] shrink-0 lg:h-full">
        <TrackingMap
          className="h-full w-full"
          pickup={live.pickup}
          drop={live.drop}
          route={live.route}
          car={live.car && trip.status !== "SCHEDULED" ? { position: live.car, heading: trip.heading } : null}
          stale={live.stale}
        />
        <div className="absolute left-3 top-3 z-[500] flex gap-2">
          <Button
            variant="outline"
            size="sm"
            className="bg-card shadow-elevated"
            onClick={() => navigate(-1)}
          >
            <ArrowLeft /> Back
          </Button>
          {!live.roadRoute && live.route.length > 0 && (
            <span className="hidden items-center rounded-lg border border-border bg-card px-2.5 text-xs text-muted-foreground shadow-elevated sm:inline-flex">
              Approximate route
            </span>
          )}
        </div>
        {!live.pickup && (
          <div className="absolute inset-x-3 bottom-3 z-[500] rounded-lg border border-border bg-card p-3 text-xs text-muted-foreground shadow-elevated">
            This ride has no map coordinates, so only status updates are available.
          </div>
        )}
      </div>

      {/* Side panel */}
      <aside className="relative -mt-4 flex-1 rounded-t-2xl border-t border-border bg-background lg:mt-0 lg:overflow-y-auto lg:rounded-none lg:border-l lg:border-t-0">
        <div className="mx-auto max-w-xl space-y-4 p-4 sm:p-5">
          <div className="mx-auto h-1.5 w-10 rounded-full bg-border lg:hidden" aria-hidden />

          <TripStatusPanel
            trip={trip}
            remaining={live.remaining}
            total={live.total}
            progress={live.progress}
            etaSeconds={live.etaSeconds}
            arrival={live.arrival}
            lastSeen={live.lastSeen}
            stale={live.stale}
            speedKmh={live.speedKmh}
            socketState={live.socketState}
            now={live.now}
            showCall={!isDriver}
          />

          {/* Driver controls */}
          {isDriver && (
            <div className="surface space-y-4 p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold">Trip controls</h3>
                {trip.status === "IN_PROGRESS" && mode !== "off" && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
                    <Radio className="h-3.5 w-3.5 animate-pulse" /> Broadcasting
                  </span>
                )}
              </div>

              {trip.status === "SCHEDULED" && (
                <>
                  <p className="text-sm text-muted-foreground">
                    Start the trip when passengers are on board. They'll be notified and can follow you live.
                  </p>
                  <Button className="w-full" size="lg" onClick={() => setConfirm("start")} disabled={busy !== null}>
                    {busy === "start" ? <Loader2 className="animate-spin" /> : <Play />} Start trip
                  </Button>
                </>
              )}

              {trip.status === "IN_PROGRESS" && (
                <>
                  <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Location source">
                    {[
                      { key: "gps" as const, icon: LocateFixed, title: "Device GPS", hint: "Real location" },
                      { key: "simulate" as const, icon: Wand2, title: "Simulate", hint: "Demo drive" },
                    ].map((o) => (
                      <button
                        key={o.key}
                        role="radio"
                        aria-checked={mode === o.key}
                        onClick={() => setMode(mode === o.key ? "off" : o.key)}
                        className={cn(
                          "rounded-xl border p-3 text-left transition-colors",
                          mode === o.key ? "border-primary bg-primary/5 ring-2 ring-primary/20" : "border-border hover:bg-muted",
                        )}
                      >
                        <o.icon className={cn("mb-1.5 h-4 w-4", mode === o.key ? "text-primary" : "text-muted-foreground")} />
                        <p className="text-sm font-semibold">{o.title}</p>
                        <p className="text-xs text-muted-foreground">{o.hint}</p>
                      </button>
                    ))}
                  </div>

                  {mode === "simulate" && (
                    <div className="flex items-center justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2 text-xs">
                      <span className="text-muted-foreground">Demo speed</span>
                      <div className="flex gap-1">
                        {[5, 20, 60].map((s) => (
                          <button
                            key={s}
                            onClick={() => setSimSpeedup(s)}
                            className={cn(
                              "rounded-md px-2 py-1 font-semibold",
                              simSpeedup === s ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted",
                            )}
                          >
                            {s}×
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {gpsError && mode === "gps" && (
                    <p className="rounded-lg bg-destructive/10 p-3 text-xs text-destructive">{gpsError}</p>
                  )}

                  <p className="text-xs text-muted-foreground">
                    {mode === "off"
                      ? "Location sharing is paused. Pick a source above so passengers can see you."
                      : `Last position sent ${formatAgo(lastSent, live.now)}. Keep this screen open while driving.`}
                  </p>

                  {nearDrop && (
                    <p className="rounded-lg bg-success/10 p-3 text-xs font-medium text-success">
                      You've reached {trip.destination}. Complete the trip to notify passengers.
                    </p>
                  )}

                  <Button
                    variant={nearDrop ? "success" : "outline"}
                    className="w-full"
                    onClick={() => setConfirm("complete")}
                    disabled={busy !== null}
                  >
                    {busy === "complete" ? <Loader2 className="animate-spin" /> : <Flag />} Complete trip
                  </Button>
                </>
              )}

              {trip.status === "COMPLETED" && (
                <div className="flex items-center gap-3 rounded-lg bg-success/10 p-3 text-sm text-success">
                  <CheckCircle2 className="h-5 w-5 shrink-0" /> This trip is complete. Earnings appear in Wallet & reports.
                </div>
              )}
            </div>
          )}

          {/* Share + safety */}
          {trip.status !== "COMPLETED" && (
            <div className={cn("grid gap-2", !isDriver ? "grid-cols-2" : "grid-cols-1")}>
              <Button variant="outline" onClick={() => setShareOpen(true)}>
                <Share2 /> Share trip
              </Button>
              {!isDriver && (
                <Button
                  variant="outline"
                  className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => setConfirm("sos")}
                >
                  <Siren /> SOS
                </Button>
              )}
            </div>
          )}

          {/* Passenger manifest (driver only) */}
          {isDriver && trip.passengers && (
            <div className="surface p-5">
              <h3 className="mb-3 flex items-center gap-2 font-display text-base font-semibold">
                <Users className="h-4 w-4 text-muted-foreground" /> Passengers
                <span className="text-sm font-normal text-muted-foreground">({trip.passengers.reduce((n, p) => n + p.seats, 0)} seats)</span>
              </h3>
              {trip.passengers.length === 0 ? (
                <p className="text-sm text-muted-foreground">No confirmed passengers yet.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {trip.passengers.map((p, i) => (
                    <li key={i} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{p.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {p.seats} seat{p.seats > 1 ? "s" : ""} · {p.status.toLowerCase()}
                        </p>
                      </div>
                      {p.phone && (
                        <Button asChild variant="ghost" size="icon" className="h-8 w-8 rounded-full" aria-label={`Call ${p.name}`}>
                          <a href={`tel:${p.phone}`}>
                            <Phone />
                          </a>
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="surface p-5">
            <h3 className="mb-4 font-display text-base font-semibold">Trip progress</h3>
            <TripTimeline
              status={trip.status}
              source={trip.source}
              destination={trip.destination}
              scheduledAt={scheduledAt}
              startedAt={parseApiDate(trip.startedAt)}
              completedAt={parseApiDate(trip.completedAt)}
              arrival={trip.status === "IN_PROGRESS" ? live.arrival : null}
            />
          </div>
        </div>
      </aside>

      <ShareTripDialog
        open={shareOpen}
        onOpenChange={setShareOpen}
        token={trip.shareToken}
        source={trip.source}
        destination={trip.destination}
        onResetLink={isDriver ? resetLink : undefined}
      />

      <AlertDialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          {confirm === "start" && (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>Start this trip?</AlertDialogTitle>
                <AlertDialogDescription>
                  Passengers will be notified and can follow your live location until you complete the trip.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Not yet</AlertDialogCancel>
                <AlertDialogAction onClick={startTrip}>Start trip</AlertDialogAction>
              </AlertDialogFooter>
            </>
          )}
          {confirm === "complete" && (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>Complete the trip?</AlertDialogTitle>
                <AlertDialogDescription>
                  Live tracking stops and passengers are told they've arrived at {trip.destination}.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep driving</AlertDialogCancel>
                <AlertDialogAction onClick={completeTrip} className="bg-success hover:bg-success/90">
                  Complete trip
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          )}
          {confirm === "sos" && (
            <>
              <AlertDialogHeader>
                <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
                  <Siren className="h-5 w-5" />
                </div>
                <AlertDialogTitle>Emergency help</AlertDialogTitle>
                <AlertDialogDescription>
                  Call the national emergency number (112). You can also share this trip with someone you trust so they can see where you are.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter className="gap-2 sm:gap-0">
                <AlertDialogCancel
                  onClick={() => {
                    setConfirm(null);
                    setShareOpen(true);
                  }}
                >
                  Share trip instead
                </AlertDialogCancel>
                <AlertDialogAction asChild className="bg-destructive hover:bg-destructive/90">
                  <a href="tel:112">
                    <Phone className="h-4 w-4" /> Call 112
                  </a>
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default TrackRide;
