import { Link, useParams } from "react-router-dom";
import { Clock, Eye, LinkIcon, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import EmptyState from "@/components/common/EmptyState";
import TrackingMap from "@/components/tracking/TrackingMap";
import TripStatusPanel from "@/components/tracking/TripStatusPanel";
import TripTimeline from "@/components/tracking/TripTimeline";
import { useLiveTrip } from "@/hooks/useLiveTrip";
import { parseApiDate, trackingService } from "@/services/trackingService";

/** Public, read-only live view for anyone holding a share link. */
const SharedTrip = () => {
  const { token = "" } = useParams();
  const live = useLiveTrip(() => trackingService.getSharedTrip(token), [token]);
  const { trip, error, loading } = live;

  if (loading) {
    return (
      <div className="grid h-[calc(100dvh-4rem)] lg:grid-cols-[1fr_420px]">
        <Skeleton className="h-full min-h-[45vh] rounded-none" />
        <div className="space-y-4 p-5">
          <Skeleton className="h-48 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  if (error || !trip) {
    const expired = error?.status === 410;
    return (
      <div className="page-container py-16">
        <EmptyState
          icon={expired ? Clock : LinkIcon}
          title={expired ? "This trip has ended" : "Tracking link not valid"}
          description={
            expired
              ? "Live tracking stops shortly after the trip is completed."
              : "The link may have been mistyped, or the traveller stopped sharing it."
          }
          action={
            <Button asChild>
              <Link to="/">Go to TripLy</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] flex-col lg:grid lg:h-[calc(100dvh-4rem)] lg:grid-cols-[1fr_420px]">
      <div className="relative h-[52vh] shrink-0 lg:h-full">
        <TrackingMap
          className="h-full w-full"
          pickup={live.pickup}
          drop={live.drop}
          route={live.route}
          car={live.car && trip.status !== "SCHEDULED" ? { position: live.car, heading: trip.heading } : null}
          stale={live.stale}
        />
        <div className="absolute left-3 top-3 z-[500] inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-foreground shadow-elevated">
          <Eye className="h-3.5 w-3.5 text-primary" /> Shared live trip
        </div>
      </div>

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
          />

          <div className="surface p-5">
            <h3 className="mb-4 font-display text-base font-semibold">Trip progress</h3>
            <TripTimeline
              status={trip.status}
              source={trip.source}
              destination={trip.destination}
              scheduledAt={parseApiDate(trip.departureTime)}
              startedAt={parseApiDate(trip.startedAt)}
              completedAt={parseApiDate(trip.completedAt)}
              arrival={trip.status === "IN_PROGRESS" ? live.arrival : null}
            />
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-border bg-card/60 p-4 text-sm text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-success" />
            <p>
              Someone shared this TripLy ride with you so you can see where they are. The map updates automatically. No
              need to refresh.
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
};

export default SharedTrip;
