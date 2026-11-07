import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, Inbox, Loader2, Navigation, PlusCircle, Repeat, Wallet, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Booking, bookingService } from "@/services/bookingService";
import { Ride, rideService } from "@/services/rideService";
import { paymentService, PaymentReport } from "@/services/paymentService";
import { trackingService, TripStatus } from "@/services/trackingService";
import RouteMap, { rideEnds } from "./RouteMap";
import LiveCountdown from "./LiveCountdown";
import SeatMap, { HELD, seatsFor } from "./SeatMap";
import { departureClock, departureDay, initials, km } from "./rideFormat";

const HOUR = 3600_000;
const at = (iso: string) => new Date(iso).getTime();

interface DriverHomeProps {
  user: { name?: string };
  greeting: string;
}

/** A driver's first screen: the next drive and who is in it, requests to answer, and earnings. */
const DriverHome = ({ user, greeting }: DriverHomeProps) => {
  const [rides, setRides] = useState<Ride[]>([]);
  const [requests, setRequests] = useState<Booking[]>([]);
  const [report, setReport] = useState<PaymentReport>({});
  const [statuses, setStatuses] = useState<Record<number, TripStatus>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const [myRides, myRequests, myReport] = await Promise.all([
        rideService.getMyRides(),
        bookingService.getDriverRequests(),
        paymentService.getReport(),
      ]);
      setRides(myRides);
      setRequests(myRequests);
      setReport(myReport);
      const soon = myRides.filter((r) => at(r.departureTime) > Date.now() - 12 * HOUR).map((r) => r.id);
      trackingService.getStatuses(soon).then(setStatuses).catch(() => {});
    } catch (e) {
      console.error("Failed to load driver home", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const respond = async (b: Booking, status: "APPROVED" | "REJECTED") => {
    setBusy(b.id);
    try {
      await bookingService.respondToBooking(b.id, status);
      toast.success(status === "APPROVED" ? `Accepted ${b.passenger?.name?.split(" ")[0]}` : "Request declined");
      await load();
    } catch (error) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(message || "Couldn't update the request. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  const now = Date.now();
  // A ride stays "upcoming" until it has been driven, or for a few hours after departure if it never was.
  const upcoming = rides
    .filter((r) => statuses[r.id] !== "COMPLETED" && statuses[r.id] !== "CANCELLED")
    .filter((r) => at(r.departureTime) > now - (statuses[r.id] === "IN_PROGRESS" ? 12 * HOUR : 2 * HOUR))
    .sort((a, b) => at(a.departureTime) - at(b.departureTime));
  const next = upcoming[0] ?? null;
  const later = upcoming.slice(1, 5);
  const bookingsOf = (rideId: number) => requests.filter((b) => b.ride?.id === rideId && HELD.includes(b.status));
  const pending = requests
    .filter((b) => b.status === "PENDING" && at(b.ride.departureTime) > now)
    .sort((a, b) => at(a.ride.departureTime) - at(b.ride.departureTime));

  // Routes this driver posts most, for one-tap reposting.
  const routeCounts = new Map<string, { from: string; to: string; n: number }>();
  rides.forEach((r) => {
    const key = `${r.source}|${r.destination}`;
    const entry = routeCounts.get(key) ?? { from: r.source, to: r.destination, n: 0 };
    entry.n += 1;
    routeCounts.set(key, entry);
  });
  const frequent = [...routeCounts.values()].sort((a, b) => b.n - a.n).slice(0, 3);

  const firstName = user.name?.split(" ")[0] || "there";
  let subline = "No trips coming up. Post one and split the fuel.";
  if (next) {
    const day = departureDay(next.departureTime);
    const when = day === "Today" || day === "Tomorrow" ? day.toLowerCase() : `on ${day}`;
    subline = `You drive to ${next.destination} ${when} at ${departureClock(next.departureTime)}.`;
  }

  return (
    <div className="page-container py-8 sm:py-10">
      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{greeting},</p>
          <h1 className="mt-1 font-display text-3xl font-bold sm:text-4xl">{firstName}</h1>
          <p className="mt-2 text-muted-foreground">{loading ? "Loading your trips…" : subline}</p>
        </div>
        <Button asChild size="lg">
          <Link to="/post-ride">
            <PlusCircle /> Offer a ride
          </Link>
        </Button>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        {loading ? (
          <div className="surface h-[360px] animate-pulse" aria-label="Loading your next drive" />
        ) : next ? (
          <NextDriveCard ride={next} bookings={bookingsOf(next.id)} status={statuses[next.id]} />
        ) : (
          <section className="surface flex flex-col items-start justify-center p-6 sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">Nothing scheduled</p>
            <h2 className="mt-1 font-display text-2xl font-bold">Driving somewhere soon?</h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              Post the route, the time and your free seats. Passengers going the same way can then request one.
            </p>
            <Button asChild className="mt-6">
              <Link to="/post-ride">
                <PlusCircle /> Post a ride
              </Link>
            </Button>
          </section>
        )}

        <aside className="space-y-6">
          <section className="surface p-5" aria-labelledby="seat-requests">
            <div className="flex items-center justify-between">
              <h2 id="seat-requests" className="font-display text-base font-bold">
                Seat requests {pending.length > 0 && <span className="ml-1 text-primary">{pending.length}</span>}
              </h2>
              <Link to="/requests" className="text-xs font-semibold text-primary hover:underline">
                All requests
              </Link>
            </div>
            {loading ? (
              <div className="mt-4 h-20 animate-pulse rounded-lg bg-muted" />
            ) : pending.length === 0 ? (
              <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
                <Inbox className="h-4 w-4" /> No requests waiting.
              </p>
            ) : (
              <ul className="mt-3 divide-y">
                {pending.slice(0, 4).map((b) => (
                  <li key={b.id} className="py-3 first:pt-1 last:pb-0">
                    <div className="flex items-start gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                        {initials(b.passenger?.name)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-sm font-semibold">{b.passenger?.name}</span>
                          <span className="shrink-0 text-sm font-bold tabular-nums">₹{b.fareAmount}</span>
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {b.seatsBooked} seat{b.seatsBooked === 1 ? "" : "s"} · {b.ride.source} to {b.ride.destination},{" "}
                          {departureDay(b.ride.departureTime)} {departureClock(b.ride.departureTime)}
                        </p>
                        <div className="mt-2.5 flex gap-2">
                          <Button size="sm" className="h-8 flex-1" disabled={busy != null} onClick={() => respond(b, "APPROVED")}>
                            {busy === b.id ? <Loader2 className="animate-spin" /> : <Check />} Accept
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 flex-1"
                            disabled={busy != null}
                            onClick={() => respond(b, "REJECTED")}
                          >
                            <X /> Decline
                          </Button>
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <Link to="/payment-reports" className="surface group block p-5 transition-colors hover:border-primary/30">
            <p className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Wallet balance <Wallet className="h-4 w-4 transition-colors group-hover:text-primary" />
            </p>
            <p className="mt-1 font-display text-3xl font-bold tabular-nums">₹{Math.round(report.walletBalance ?? 0)}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              ₹{Math.round(report.totalEarnings ?? 0)} collected from passengers so far
            </p>
          </Link>
        </aside>
      </div>

      {(later.length > 0 || frequent.length > 0) && (
        <div className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,8fr)_minmax(0,4fr)]">
          <section aria-labelledby="later-rides">
            <div className="mb-4 flex items-end justify-between gap-3">
              <h2 id="later-rides" className="font-display text-xl font-bold">
                Coming up after that
              </h2>
              <Link to="/ride-history" className="text-sm font-semibold text-primary hover:underline">
                All my rides
              </Link>
            </div>
            {later.length === 0 ? (
              <p className="surface p-6 text-sm text-muted-foreground">Nothing else scheduled yet.</p>
            ) : (
              <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-soft">
                {later.map((r) => {
                  const seats = seatsFor(r.availableSeats, bookingsOf(r.id));
                  const taken = seats.filter((s) => s.state !== "FREE").length;
                  return (
                    <li key={r.id} className="grid grid-cols-[84px_minmax(0,1fr)_auto] items-center gap-4 px-4 py-4 sm:px-6">
                      <div>
                        <p className="font-display font-bold tabular-nums">{departureClock(r.departureTime)}</p>
                        <p className="text-xs text-muted-foreground">{departureDay(r.departureTime)}</p>
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold leading-snug">
                          {r.source} <span className="text-muted-foreground">to</span> {r.destination}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="flex shrink-0 gap-1" aria-hidden>
                            {seats.map((s, i) => (
                              <span
                                key={i}
                                className={`h-1.5 w-4 rounded-full ${
                                  s.state === "FREE" ? "bg-muted" : s.state === "PENDING" ? "bg-warning" : "bg-primary"
                                }`}
                              />
                            ))}
                          </span>
                          <span className="whitespace-nowrap text-xs text-muted-foreground">
                            {taken} of {seats.length} seats taken
                          </span>
                        </div>
                      </div>
                      <Button asChild size="sm" variant="ghost">
                        <Link to={`/track/${r.id}`} aria-label={`Open trip to ${r.destination}`}>
                          Open <ArrowRight />
                        </Link>
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {frequent.length > 0 && (
            <section aria-labelledby="post-again">
              <h2 id="post-again" className="mb-4 font-display text-xl font-bold">
                Post a route again
              </h2>
              <ul className="space-y-2">
                {frequent.map((f) => (
                  <li key={`${f.from}|${f.to}`}>
                    <Link
                      to={`/post-ride?from=${encodeURIComponent(f.from)}&to=${encodeURIComponent(f.to)}`}
                      className="surface group flex items-center gap-3 p-4 transition-colors hover:border-primary/30"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Repeat className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">
                          {f.from} to {f.to}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {f.n > 1 ? `Posted ${f.n} times · ` : ""}Pick a new date and go
                        </span>
                      </span>
                      <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
};

const NextDriveCard = ({ ride, bookings, status }: { ride: Ride; bookings: Booking[]; status?: TripStatus }) => {
  const { from, to } = rideEnds(ride);
  const live = status === "IN_PROGRESS";
  const distance = km(ride.distanceKm);
  const vehicle = [ride.vehicleModel, ride.vehiclePlate].filter(Boolean).join(" · ");
  const waiting = bookings.filter((b) => b.status === "PENDING").length;
  return (
    <section className="surface overflow-hidden">
      <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <RouteMap from={from} to={to} padTop={56} padBottom={32} className="h-56 border-b md:h-full md:min-h-[360px] md:border-b-0 md:border-r">
          <LiveCountdown
            iso={ride.departureTime}
            label={live ? "Trip in progress" : undefined}
            className="absolute left-3 top-3 z-[1000]"
          />
        </RouteMap>
        <div className="flex flex-col p-5 sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">Your next drive</p>
          <h2 className="mt-2 font-display text-2xl font-bold leading-tight">
            {ride.source} <span className="text-muted-foreground">to</span> {ride.destination}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {departureDay(ride.departureTime)}, {departureClock(ride.departureTime)}
            {distance && ` · ${distance}`} · ₹{ride.farePerSeat} a seat
          </p>
          {vehicle && <p className="text-sm text-muted-foreground">{vehicle}</p>}

          <h3 className="mt-6 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Who's riding</h3>
          <SeatMap className="mt-3" availableSeats={ride.availableSeats} bookings={bookings} />
          {bookings.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2">
              {bookings.map((b) => (
                <li key={b.id} className="inline-flex items-center gap-2 rounded-full border bg-card py-1 pl-1 pr-3 text-xs">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-[10px] font-bold text-primary">
                    {initials(b.passenger?.name)}
                  </span>
                  {b.passenger?.name?.split(" ")[0]}
                  <span className="text-muted-foreground">
                    {b.status === "CONFIRMED" ? (b.paymentMethod === "CASH" ? "cash" : "paid") : b.status === "APPROVED" ? "to pay" : "requested"}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-auto flex flex-wrap gap-2 pt-6">
            <Button asChild>
              <Link to={`/track/${ride.id}`}>
                <Navigation /> {live ? "Open live trip" : "Open trip"}
              </Link>
            </Button>
            {waiting > 0 && (
              <Button asChild variant="outline">
                <Link to="/requests">
                  {waiting} request{waiting === 1 ? "" : "s"} waiting
                </Link>
              </Button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

export default DriverHome;
