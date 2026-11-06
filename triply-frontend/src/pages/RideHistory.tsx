import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { rideService, Ride } from "@/services/rideService";
import { trackingService, TripStatus } from "@/services/trackingService";
import RideCard from "@/components/RideCard";
import { Button } from "@/components/ui/button";
import { Calendar, CalendarCheck, CalendarClock, History, IndianRupee, MapPinned, Play, Plus } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import StatCard from "@/components/common/StatCard";
import EmptyState from "@/components/common/EmptyState";
import { CardGridSkeleton } from "@/components/common/LoadingState";
import { cn } from "@/lib/utils";

type Filter = "all" | "upcoming" | "past";

/** Strip under each ride card linking to the live trip screen. */
const TripBar = ({ rideId, status = "SCHEDULED" }: { rideId: number; status?: TripStatus }) => {
    const live = status === "IN_PROGRESS";
    const done = status === "COMPLETED";
    return (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2">
            <span className={cn("flex items-center gap-1.5 text-xs font-medium", live ? "text-success" : "text-muted-foreground")}>
                <span className={cn("h-1.5 w-1.5 rounded-full", live ? "animate-pulse bg-success" : done ? "bg-muted-foreground" : "bg-warning")} />
                {live ? "Trip in progress" : done ? "Trip completed" : "Not started"}
            </span>
            <Button asChild size="sm" variant={live ? "default" : done ? "ghost" : "outline"} className="h-8">
                <Link to={`/track/${rideId}`}>
                    {live ? <><MapPinned /> Open live trip</> : done ? "View trip" : <><Play /> Start trip</>}
                </Link>
            </Button>
        </div>
    );
};

const RideHistory = () => {
    const [rides, setRides] = useState<Ride[]>([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState<Filter>("all");
    const [tripStatuses, setTripStatuses] = useState<Record<number, TripStatus>>({});

    useEffect(() => {
        const fetchRides = async () => {
            try {
                const data = await rideService.getMyRides();
                setRides(data);
                trackingService.getStatuses(data.map(r => r.id)).then(setTripStatuses).catch(() => {});
            } catch (err) {
                console.error("Failed to fetch ride history", err);
            } finally {
                setLoading(false);
            }
        };

        fetchRides();
    }, []);

    const now = Date.now();
    const isUpcoming = (r: Ride) => new Date(r.departureTime).getTime() >= now;

    const upcoming = rides.filter(isUpcoming);
    const past = rides.filter(r => !isUpcoming(r));
    const listedValue = rides.reduce((sum, r) => sum + (r.farePerSeat || 0), 0);
    const avgFare = rides.length ? Math.round(listedValue / rides.length) : 0;

    const visible = useMemo(() => {
        const list = filter === "upcoming" ? upcoming : filter === "past" ? past : rides;
        // Newest departures first
        return [...list].sort((a, b) => new Date(b.departureTime).getTime() - new Date(a.departureTime).getTime());
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rides, filter]);

    const tabs: { key: Filter; label: string; count: number }[] = [
        { key: "all", label: "All rides", count: rides.length },
        { key: "upcoming", label: "Upcoming", count: upcoming.length },
        { key: "past", label: "Past", count: past.length },
    ];

    return (
        <div className="page-container py-8 sm:py-10">
            <PageHeader
                eyebrow="Driver"
                icon={History}
                title="My rides"
                description="Every ride you've offered, upcoming and completed."
                actions={
                    <Button asChild>
                        <Link to="/post-ride"><Plus /> Offer a ride</Link>
                    </Button>
                }
            />

            <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
                <StatCard label="Total rides" value={loading ? "—" : rides.length} icon={Calendar} />
                <StatCard label="Upcoming" value={loading ? "—" : upcoming.length} icon={CalendarClock} tone="info" />
                <StatCard label="Completed" value={loading ? "—" : past.length} icon={CalendarCheck} tone="success" />
                <StatCard label="Avg. fare / seat" value={loading ? "—" : `₹${avgFare}`} icon={IndianRupee} tone="warning" />
            </div>

            <div className="mb-6 inline-flex max-w-full overflow-x-auto rounded-lg border border-border bg-muted/50 p-1">
                {tabs.map(t => (
                    <button
                        key={t.key}
                        onClick={() => setFilter(t.key)}
                        className={cn(
                            "flex items-center gap-2 whitespace-nowrap rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors",
                            filter === t.key ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                        )}
                    >
                        {t.label}
                        <span className={cn(
                            "rounded-full px-1.5 text-xs",
                            filter === t.key ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
                        )}>
                            {t.count}
                        </span>
                    </button>
                ))}
            </div>

            {loading ? (
                <CardGridSkeleton />
            ) : visible.length === 0 ? (
                <EmptyState
                    icon={Calendar}
                    title={rides.length === 0 ? "No rides offered yet" : `No ${filter} rides`}
                    description={rides.length === 0
                        ? "When you post a ride, it will appear here so you can track it."
                        : "Try a different filter to see your other rides."}
                    action={rides.length === 0 && (
                        <Button asChild>
                            <Link to="/post-ride"><Plus /> Offer your first ride</Link>
                        </Button>
                    )}
                />
            ) : (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {visible.map((ride, index) => (
                        <div key={ride.id} className="animate-fade-in" style={{ animationDelay: `${Math.min(index, 8) * 0.05}s` }}>
                            {/* History view: no booking action */}
                            <RideCard ride={ride} />
                            <TripBar rideId={ride.id} status={tripStatuses[ride.id]} />
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default RideHistory;
