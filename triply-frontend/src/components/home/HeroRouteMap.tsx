import { useEffect, useRef, useState } from "react";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Ride } from "@/services/rideService";
import { cn } from "@/lib/utils";
import RouteMap, { rideEnds } from "./RouteMap";
import LiveCountdown from "./LiveCountdown";
import { departureClock, departureDay, initials, km, seatsLeft } from "./rideFormat";

interface HeroRouteMapProps {
  ride: Ride | null;
  loading: boolean;
  onBook: (ride: Ride) => void;
  className?: string;
}

/** The landing page's hero visual: the next real departure, drawn on an OpenStreetMap. */
const HeroRouteMap = ({ ride, loading, onBook, className }: HeroRouteMapProps) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [cardHeight, setCardHeight] = useState(170);
  const { from, to } = rideEnds(ride);

  useEffect(() => {
    if (!cardRef.current) return;
    const ro = new ResizeObserver(([e]) => setCardHeight(Math.round(e.contentRect.height)));
    ro.observe(cardRef.current);
    return () => ro.disconnect();
  }, []);

  const rating = ride?.driver?.reviewCount ? ride.driver.averageRating : null;
  const vehicle = ride?.vehicleModel || ride?.driver?.vehicleModel;
  const distance = km(ride?.distanceKm);

  return (
    <RouteMap
      from={from}
      to={to}
      padTop={64}
      padBottom={cardHeight + 24}
      className={cn("rounded-2xl border shadow-elevated h-[400px] sm:h-[460px] lg:h-[540px]", className)}
    >
      {ride && <LiveCountdown iso={ride.departureTime} className="absolute left-3 top-3 z-[1000] sm:left-4 sm:top-4" />}

      <div ref={cardRef} className="absolute inset-x-3 bottom-3 z-[1000] sm:inset-x-4 sm:bottom-4">
        <div className="rounded-xl border bg-card/95 p-4 shadow-elevated backdrop-blur sm:p-5">
          {ride ? (
            <>
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-primary">Next departure</p>
                  <p className="mt-1 truncate font-display text-lg font-bold sm:text-xl">
                    {ride.source} <span className="text-muted-foreground">to</span> {ride.destination}
                  </p>
                  <p className="mt-0.5 truncate text-sm text-muted-foreground">
                    {departureDay(ride.departureTime)}, {departureClock(ride.departureTime)}
                    {distance && ` · ${distance}`}
                    {vehicle && ` · ${vehicle}`}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-display text-2xl font-bold tabular-nums">₹{ride.farePerSeat}</p>
                  <p className="text-xs text-muted-foreground">per seat</p>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between gap-3 border-t pt-4">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                    {initials(ride.driver?.name)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{ride.driver?.name}</p>
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                      {rating ? (
                        <>
                          <Star className="h-3 w-3 fill-warning text-warning" /> {rating.toFixed(1)} · {seatsLeft(ride.availableSeats)}
                        </>
                      ) : (
                        <>New driver · {seatsLeft(ride.availableSeats)}</>
                      )}
                    </p>
                  </div>
                </div>
                <Button size="sm" onClick={() => onBook(ride)} className="shrink-0">
                  Request seat
                </Button>
              </div>
            </>
          ) : loading ? (
            <div className="animate-pulse space-y-3" aria-label="Loading the next departure">
              <div className="h-3 w-28 rounded bg-muted" />
              <div className="h-5 w-56 rounded bg-muted" />
              <div className="h-3 w-40 rounded bg-muted" />
              <div className="h-9 w-full rounded bg-muted" />
            </div>
          ) : (
            <div>
              <p className="font-display text-lg font-bold">No rides posted right now</p>
              <p className="mt-1 text-sm text-muted-foreground">Driving somewhere soon? Post your empty seats and split the fuel.</p>
            </div>
          )}
        </div>
      </div>
    </RouteMap>
  );
};

export default HeroRouteMap;
