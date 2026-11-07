import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { format } from "date-fns";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  CreditCard,
  MessageCircle,
  Navigation,
  Search,
  Star,
  Ticket,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import StatusBadge from "@/components/common/StatusBadge";
import { ChatDialog } from "@/components/ChatDialog";
import { ReviewModal } from "@/components/ReviewModal";
import { Booking, bookingService } from "@/services/bookingService";
import { reviewService, Review } from "@/services/reviewService";
import { Ride } from "@/services/rideService";
import RouteMap, { rideEnds } from "./RouteMap";
import LiveCountdown from "./LiveCountdown";
import RideSearchForm, { placesOf, popularRoutesOf, RouteChip } from "./RideSearchForm";
import DepartureBoard, { DepartureBoardSkeleton } from "./DepartureBoard";
import { departureClock, departureDay, initials } from "./rideFormat";

const ACTIVE = ["PENDING", "APPROVED", "CONFIRMED"];
const HOUR = 3600_000;
const time = (b: Booking) => new Date(b.ride.departureTime).getTime();

interface PassengerHomeProps {
  user: { id: number; name?: string };
  greeting: string;
  rides: Ride[];
  ridesLoading: boolean;
  onBook: (ride: Ride) => void;
}

/** A passenger's first screen: the trip that needs them next, then what to book after it. */
const PassengerHome = ({ user, greeting, rides, ridesLoading, onBook }: PassengerHomeProps) => {
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [reviewed, setReviewed] = useState<Set<number>>(new Set());
  const [chat, setChat] = useState<Booking | null>(null);
  const [rating, setRating] = useState<Booking | null>(null);

  const load = useCallback(async () => {
    try {
      setBookings(await bookingService.getMyBookings());
    } catch (e) {
      console.error("Failed to load bookings", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const now = Date.now();

  // Pending and approved bookings lapse at departure; a confirmed one stays relevant while the trip runs.
  const active = bookings
    .filter((b) => ACTIVE.includes(b.status) && time(b) > now - (b.status === "CONFIRMED" ? 12 * HOUR : 0))
    .sort((a, b) => time(a) - time(b));
  const next = active[0] ?? null;
  const awaitingPayment = active.filter((b) => b.status === "APPROVED");
  const completed = useMemo(
    () => bookings.filter((b) => b.status === "COMPLETED").sort((a, b) => time(b) - time(a)),
    [bookings],
  );

  // Only nag about trips the passenger hasn't rated yet: check the drivers' reviews for one by this user.
  const recentCompleted = useMemo(() => completed.slice(0, 3), [completed]);
  useEffect(() => {
    if (!recentCompleted.length) return;
    Promise.all(
      recentCompleted.map(async (b) => {
        const reviews: Review[] = await reviewService.getUserReviews(b.ride.driver.id).catch(() => []);
        return reviews.some((r) => r.reviewer?.id === user.id && r.ride?.id === b.ride.id) ? b.ride.id : null;
      }),
    ).then((ids) => setReviewed(new Set(ids.filter((x): x is number => x != null))));
  }, [recentCompleted, user.id]);
  const toRate = recentCompleted.filter((b) => !reviewed.has(b.ride.id));

  const yourRoutes: RouteChip[] = [];
  bookings.forEach((b) => {
    if (!yourRoutes.some((r) => r.from === b.ride.source && r.to === b.ride.destination)) {
      yourRoutes.push({ from: b.ride.source, to: b.ride.destination });
    }
  });

  const bookedRideIds = new Set(active.map((b) => b.ride.id));
  const openRides = rides.filter((r) => !bookedRideIds.has(r.id));
  const spent = bookings
    .filter((b) => b.status === "CONFIRMED" || b.status === "COMPLETED")
    .reduce((sum, b) => sum + (b.fareAmount || 0), 0);

  const pay = (b: Booking) =>
    navigate("/payments", {
      state: { ride: b.ride, booking: { seats: b.seatsBooked }, bookingId: b.id, amount: b.fareAmount },
    });

  const firstName = user.name?.split(" ")[0] || "there";
  let subline = "Where are you heading next?";
  if (next) {
    const day = departureDay(next.ride.departureTime);
    const when = day === "Today" || day === "Tomorrow" ? day.toLowerCase() : `on ${day}`;
    subline = `Your trip to ${next.ride.destination} leaves ${when} at ${departureClock(next.ride.departureTime)}.`;
  }

  return (
    <div className="page-container py-8 sm:py-10">
      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{greeting},</p>
          <h1 className="mt-1 font-display text-3xl font-bold sm:text-4xl">{firstName}</h1>
          <p className="mt-2 text-muted-foreground">{loading ? "Loading your trips…" : subline}</p>
        </div>
        <Button asChild size="lg" variant="outline">
          <Link to="/my-bookings">
            <Ticket /> My bookings
          </Link>
        </Button>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* The trip that needs them next, or the search when there isn't one */}
        {loading ? (
          <div className="surface h-[340px] animate-pulse" aria-label="Loading your next trip" />
        ) : next ? (
          <NextTripCard booking={next} onPay={pay} onChat={() => setChat(next)} />
        ) : (
          <section className="surface p-6 sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">No trips booked</p>
            <h2 className="mt-1 font-display text-2xl font-bold">Where to next?</h2>
            <p className="mt-1 text-sm text-muted-foreground">Search a route, or pick one you have travelled before.</p>
            <RideSearchForm
              className="mt-6 max-w-xl"
              places={placesOf(rides)}
              routes={yourRoutes.length ? yourRoutes.slice(0, 3) : popularRoutesOf(rides)}
              routesLabel={yourRoutes.length ? "Your routes" : "Popular routes"}
            />
          </section>
        )}

        <aside className="space-y-6">
          <section className="surface p-5" aria-labelledby="needs-you">
            <h2 id="needs-you" className="font-display text-base font-bold">
              Needs you
            </h2>
            {loading ? (
              <div className="mt-4 h-16 animate-pulse rounded-lg bg-muted" />
            ) : awaitingPayment.length + toRate.length === 0 ? (
              <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
                <CheckCircle2 className="h-4 w-4 text-success" /> Nothing waiting on you.
              </p>
            ) : (
              <ul className="mt-3 -mx-2 space-y-1">
                {awaitingPayment.map((b) => (
                  <ActionItem
                    key={`pay-${b.id}`}
                    icon={CreditCard}
                    tone="bg-warning/10 text-warning"
                    title={`Pay ₹${b.fareAmount ?? b.ride.farePerSeat * b.seatsBooked}`}
                    text={`${b.ride.source} to ${b.ride.destination} · ${b.ride.driver?.name?.split(" ")[0]} accepted`}
                    onClick={() => pay(b)}
                  />
                ))}
                {toRate.map((b) => (
                  <ActionItem
                    key={`rate-${b.id}`}
                    icon={Star}
                    tone="bg-primary/10 text-primary"
                    title={`Rate ${b.ride.driver?.name}`}
                    text={`${b.ride.source} to ${b.ride.destination} · ${format(new Date(b.ride.departureTime), "d MMM")}`}
                    onClick={() => setRating(b)}
                  />
                ))}
              </ul>
            )}
          </section>

          <section className="surface grid grid-cols-2 divide-x p-0">
            <div className="p-5">
              <p className="text-xs text-muted-foreground">Trips taken</p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums">{completed.length}</p>
            </div>
            <Link to="/history" className="group p-5 transition-colors hover:bg-muted/40">
              <p className="flex items-center justify-between text-xs text-muted-foreground">
                Spent <Wallet className="h-3.5 w-3.5 transition-colors group-hover:text-primary" />
              </p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums">₹{Math.round(spent)}</p>
            </Link>
          </section>
        </aside>
      </div>

      {/* What to book after that */}
      <section className="mt-12" aria-labelledby="open-rides">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
          {next && (
            <div>
              <h2 className="font-display text-xl font-bold">Find another ride</h2>
              <p className="mt-1 text-sm text-muted-foreground">Search every route with open seats.</p>
              <RideSearchForm
                className="mt-5"
                places={placesOf(rides)}
                routes={yourRoutes.length ? yourRoutes.slice(0, 3) : popularRoutesOf(rides)}
                routesLabel={yourRoutes.length ? "Your routes" : "Popular routes"}
              />
            </div>
          )}
          <div className={next ? "" : "lg:col-span-2"}>
            <div className="mb-4 flex items-end justify-between gap-3">
              <h2 id="open-rides" className="font-display text-xl font-bold">
                Departing soon
              </h2>
              <Link to="/dashboard" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
                <Search className="h-3.5 w-3.5" /> All rides
              </Link>
            </div>
            {ridesLoading ? (
              <DepartureBoardSkeleton rows={3} />
            ) : openRides.length ? (
              <DepartureBoard rides={openRides.slice(0, 5)} onBook={onBook} compact={!!next} />
            ) : (
              <p className="surface p-6 text-sm text-muted-foreground">No other rides with open seats right now.</p>
            )}
          </div>
        </div>
      </section>

      {chat && (
        <ChatDialog
          isOpen
          onClose={() => setChat(null)}
          rideId={chat.ride.id}
          recipientEmail={chat.ride.driver?.email}
          recipientName={chat.ride.driver?.name}
        />
      )}
      <ReviewModal
        isOpen={!!rating}
        onClose={() => setRating(null)}
        rideId={rating?.ride.id || 0}
        revieweeId={rating?.ride.driver?.id || 0}
        onSuccess={() => {
          if (rating) setReviewed((s) => new Set(s).add(rating.ride.id));
          setRating(null);
        }}
      />
    </div>
  );
};

const ActionItem = ({
  icon: Icon,
  tone,
  title,
  text,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
  title: string;
  text: string;
  onClick: () => void;
}) => (
  <li>
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-muted"
    >
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tone}`}>
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{title}</span>
        <span className="block truncate text-xs text-muted-foreground">{text}</span>
      </span>
      <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </button>
  </li>
);

const statusNote = (b: Booking) => {
  const driver = b.ride.driver?.name?.split(" ")[0] || "The driver";
  if (b.status === "PENDING") return { icon: Clock, text: `Waiting for ${driver} to accept. Your seat is held until then.` };
  if (b.status === "APPROVED") return { icon: CreditCard, text: `${driver} accepted your request. Pay to confirm your seat.` };
  if (b.paymentMethod === "CASH")
    return { icon: CheckCircle2, text: `You're confirmed. Pay ₹${b.fareAmount} in cash at pickup.` };
  return { icon: CheckCircle2, text: `You're confirmed and paid. Follow the car once ${driver} starts the trip.` };
};

const NextTripCard = ({ booking: b, onPay, onChat }: { booking: Booking; onPay: (b: Booking) => void; onChat: () => void }) => {
  const { from, to } = rideEnds(b.ride);
  const note = statusNote(b);
  const driver = b.ride.driver;
  const rating = driver?.reviewCount ? driver.averageRating : null;
  const vehicle = [b.ride.vehicleModel, b.ride.vehiclePlate].filter(Boolean).join(" · ");
  return (
    <section className="surface overflow-hidden">
      <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <RouteMap from={from} to={to} padTop={56} padBottom={32} className="h-56 border-b md:h-full md:min-h-[340px] md:border-b-0 md:border-r">
          <LiveCountdown iso={b.ride.departureTime} className="absolute left-3 top-3 z-[1000]" />
        </RouteMap>
        <div className="flex flex-col p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">Your next trip</p>
            <StatusBadge status={b.status} />
          </div>
          <h2 className="mt-2 font-display text-2xl font-bold leading-tight">
            {b.ride.source} <span className="text-muted-foreground">to</span> {b.ride.destination}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {departureDay(b.ride.departureTime)}, {departureClock(b.ride.departureTime)} · {b.seatsBooked} seat
            {b.seatsBooked === 1 ? "" : "s"} · ₹{b.fareAmount}
          </p>

          <div className="mt-5 flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
              {initials(driver?.name)}
            </span>
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 truncate text-sm font-semibold">
                {driver?.name}
                {rating ? (
                  <span className="inline-flex items-center gap-0.5 text-xs font-medium text-muted-foreground">
                    <Star className="h-3 w-3 fill-warning text-warning" /> {rating.toFixed(1)}
                  </span>
                ) : null}
              </p>
              {vehicle && <p className="truncate text-xs text-muted-foreground">{vehicle}</p>}
            </div>
          </div>

          <p className="mt-5 flex gap-2.5 rounded-xl bg-muted/60 p-3 text-sm">
            <note.icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            {note.text}
          </p>

          <div className="mt-auto flex flex-wrap gap-2 pt-6">
            {b.status === "APPROVED" && (
              <Button onClick={() => onPay(b)}>
                <CreditCard /> Pay ₹{b.fareAmount}
              </Button>
            )}
            {b.status === "CONFIRMED" && (
              <Button asChild>
                <Link to={`/track/${b.ride.id}`}>
                  <Navigation /> Track trip
                </Link>
              </Button>
            )}
            {driver?.email && (
              <Button variant="outline" onClick={onChat}>
                <MessageCircle /> Chat with {driver.name?.split(" ")[0]}
              </Button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

export default PassengerHome;
