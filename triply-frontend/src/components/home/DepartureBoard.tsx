import { ArrowRight, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Ride } from "@/services/rideService";
import { cn } from "@/lib/utils";
import { departureClock, departureDay, initials, km, seatsLeft } from "./rideFormat";

interface DepartureBoardProps {
  rides: Ride[];
  onBook: (ride: Ride) => void;
  /** For narrower columns: the driver moves under the route instead of getting a column of their own. */
  compact?: boolean;
}

const Route = ({ ride, oneLineFrom }: { ride: Ride; oneLineFrom: "lg" | "never" }) => (
  // Wraps on narrow screens instead of cutting "Visakhapatnam" down to "Visa…".
  <p
    className={cn(
      "flex min-w-0 flex-wrap items-center gap-x-1.5 font-semibold leading-snug",
      oneLineFrom === "lg" && "lg:flex-nowrap",
    )}
  >
    <span className={oneLineFrom === "lg" ? "lg:truncate" : undefined}>{ride.source}</span>
    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label="to" />
    <span className={oneLineFrom === "lg" ? "lg:truncate" : undefined}>{ride.destination}</span>
  </p>
);

/** Upcoming rides as a departures list: when, where, who, what it costs. */
const DepartureBoard = ({ rides, onBook, compact = false }: DepartureBoardProps) => (
  <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-soft">
    {rides.map((ride) => {
      const distance = km(ride.distanceKm);
      const vehicle = ride.vehicleModel || ride.driver?.vehicleModel;
      const rating = ride.driver?.reviewCount ? ride.driver.averageRating : null;
      const last = ride.availableSeats === 1;

      const when = (
        <div>
          <p className="font-display text-base font-bold tabular-nums sm:text-lg">{departureClock(ride.departureTime)}</p>
          <p className="text-xs text-muted-foreground">{departureDay(ride.departureTime)}</p>
        </div>
      );
      const fare = (
        <div className={compact ? "text-right" : "text-right lg:text-left"}>
          <p className="font-display text-base font-bold tabular-nums sm:text-lg">₹{ride.farePerSeat}</p>
          <p className={cn("text-xs", last ? "font-medium text-warning" : "text-muted-foreground")}>
            {seatsLeft(ride.availableSeats)}
          </p>
        </div>
      );

      if (compact) {
        return (
          <li
            key={ride.id}
            className="grid grid-cols-[80px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 px-4 py-4 transition-colors hover:bg-muted/40 sm:grid-cols-[88px_minmax(0,1fr)_auto_auto] sm:px-5"
          >
            {when}
            <div className="min-w-0">
              <Route ride={ride} oneLineFrom="never" />
              <p className="mt-0.5 flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
                <span className="truncate">with {ride.driver?.name}</span>
                {rating ? (
                  <span className="inline-flex shrink-0 items-center gap-0.5">
                    · <Star className="h-3 w-3 fill-warning text-warning" /> {rating.toFixed(1)}
                  </span>
                ) : null}
              </p>
            </div>
            {fare}
            <Button size="sm" variant="outline" onClick={() => onBook(ride)} className="col-span-3 sm:col-span-1">
              Request seat
            </Button>
          </li>
        );
      }

      return (
        <li
          key={ride.id}
          className="grid grid-cols-[84px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 px-4 py-4 transition-colors hover:bg-muted/40 sm:px-6 lg:grid-cols-[104px_minmax(0,1.4fr)_minmax(0,1fr)_120px_auto] lg:gap-x-6"
        >
          {when}

          <div className="min-w-0">
            <Route ride={ride} oneLineFrom="lg" />
            <p className="truncate text-xs text-muted-foreground">{[distance, vehicle].filter(Boolean).join(" · ")}</p>
          </div>

          <div className="hidden min-w-0 items-center gap-2.5 lg:flex">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
              {initials(ride.driver?.name)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{ride.driver?.name}</p>
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                {rating ? (
                  <>
                    <Star className="h-3 w-3 fill-warning text-warning" /> {rating.toFixed(1)}
                  </>
                ) : (
                  "New driver"
                )}
              </p>
            </div>
          </div>

          {fare}

          <div className="col-span-3 flex items-center justify-between gap-3 lg:col-span-1 lg:justify-end">
            <span className="truncate text-xs text-muted-foreground lg:hidden">
              with {ride.driver?.name}
              {rating ? ` · ${rating.toFixed(1)} rating` : ""}
            </span>
            <Button size="sm" variant="outline" onClick={() => onBook(ride)} className="shrink-0">
              Request seat
            </Button>
          </div>
        </li>
      );
    })}
  </ul>
);

export const DepartureBoardSkeleton = ({ rows = 4 }: { rows?: number }) => (
  <ul className="divide-y overflow-hidden rounded-2xl border bg-card" aria-label="Loading rides">
    {Array.from({ length: rows }, (_, i) => (
      <li key={i} className="flex animate-pulse items-center gap-6 px-6 py-5">
        <div className="h-8 w-20 rounded bg-muted" />
        <div className="h-4 flex-1 rounded bg-muted" />
        <div className="hidden h-4 w-32 rounded bg-muted lg:block" />
        <div className="h-8 w-24 rounded bg-muted" />
      </li>
    ))}
  </ul>
);

export default DepartureBoard;
