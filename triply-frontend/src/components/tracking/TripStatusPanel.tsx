import { Car, Clock, Gauge, Phone, Route, WifiOff } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { TrackingSnapshot } from "@/services/trackingService";
import { SocketState } from "@/hooks/useTrackingSocket";
import { formatAgo, formatDistance, formatDuration } from "@/lib/geo";
import { cn } from "@/lib/utils";

interface TripStatusPanelProps {
  trip: TrackingSnapshot;
  remaining: number;
  total: number;
  progress: number;
  etaSeconds: number;
  arrival: Date;
  lastSeen: Date | null;
  stale: boolean;
  speedKmh: number | null;
  socketState: SocketState;
  now: number;
  /** Show the call button (hidden for the driver themselves and for public viewers) */
  showCall?: boolean;
}

const headline = (trip: TrackingSnapshot, etaSeconds: number) => {
  switch (trip.status) {
    case "IN_PROGRESS":
      return { title: `Arriving in ${formatDuration(etaSeconds)}`, tone: "text-primary" };
    case "COMPLETED":
      return { title: "Trip completed", tone: "text-success" };
    case "CANCELLED":
      return { title: "Trip cancelled", tone: "text-destructive" };
    default:
      return { title: "Waiting to start", tone: "text-warning" };
  }
};

/** The headline card: live status, ETA, progress, then driver & vehicle. */
const TripStatusPanel = ({
  trip,
  remaining,
  total,
  progress,
  etaSeconds,
  arrival,
  lastSeen,
  stale,
  speedKmh,
  socketState,
  now,
  showCall,
}: TripStatusPanelProps) => {
  const h = headline(trip, etaSeconds);
  const live = trip.status === "IN_PROGRESS";

  return (
    <div className="space-y-4">
      <div className="surface overflow-hidden">
        <div className="p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            {live ? (
              stale ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-warning/10 px-2.5 py-1 text-xs font-semibold text-warning">
                  <WifiOff className="h-3.5 w-3.5" /> Signal lost
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2.5 py-1 text-xs font-semibold text-success">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
                  </span>
                  Live
                </span>
              )
            ) : (
              <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                {trip.status === "COMPLETED" ? "Ended" : "Not started"}
              </span>
            )}
            <span className="text-xs text-muted-foreground">
              {live ? `Updated ${formatAgo(lastSeen, now)}` : socketState === "live" ? "Connected" : "Connecting…"}
            </span>
          </div>

          <h2 className={cn("font-display text-2xl font-bold", h.tone)}>{h.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {trip.source} → {trip.destination}
          </p>

          <div className="mt-4 space-y-2">
            <Progress value={progress * 100} className="h-2" />
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>{Math.round(progress * 100)}% complete</span>
              {live && <span>ETA {arrival.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 divide-x divide-border border-t border-border bg-muted/30">
          {[
            { icon: Route, label: "Remaining", value: formatDistance(remaining) },
            { icon: Clock, label: "Total", value: total ? formatDistance(total) : "—" },
            { icon: Gauge, label: "Speed", value: live && speedKmh != null ? `${Math.round(speedKmh)} km/h` : "—" },
          ].map((m) => (
            <div key={m.label} className="px-3 py-3 text-center">
              <m.icon className="mx-auto mb-1 h-4 w-4 text-muted-foreground" />
              <p className="text-sm font-semibold text-foreground">{m.value}</p>
              <p className="text-[11px] text-muted-foreground">{m.label}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="surface flex items-center gap-4 p-4">
        <Avatar className="h-12 w-12 border-2 border-background shadow-soft">
          <AvatarImage src={`https://api.dicebear.com/9.x/initials/svg?seed=${trip.driver?.name || "Driver"}`} />
          <AvatarFallback>{(trip.driver?.name || "D").charAt(0)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-foreground">{trip.driver?.name || "Your driver"}</p>
          <p className="flex items-center gap-1.5 truncate text-sm text-muted-foreground">
            <Car className="h-3.5 w-3.5 shrink-0" />
            {trip.vehicle?.model || "Vehicle"}
          </p>
          {trip.vehicle?.plate && (
            <span className="mt-1.5 inline-block rounded-md border-2 border-foreground/80 bg-warning/15 px-2 py-0.5 font-mono text-xs font-bold tracking-wider text-foreground">
              {trip.vehicle.plate}
            </span>
          )}
        </div>
        {showCall && trip.driver?.phone && (
          <Button asChild variant="outline" size="icon" className="shrink-0 rounded-full" aria-label="Call driver">
            <a href={`tel:${trip.driver.phone}`}>
              <Phone />
            </a>
          </Button>
        )}
      </div>
    </div>
  );
};

export default TripStatusPanel;
