import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { format } from "date-fns";
import {
  ArrowRight,
  Armchair,
  Car,
  CreditCard,
  Loader2,
  LogIn,
  MessageCircle,
  Navigation,
  Route,
  SearchX,
  Ticket,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import HeroRouteMap from "@/components/home/HeroRouteMap";
import DepartureBoard, { DepartureBoardSkeleton } from "@/components/home/DepartureBoard";
import RideSearchForm, { placesOf, popularRoutesOf } from "@/components/home/RideSearchForm";
import PassengerHome from "@/components/home/PassengerHome";
import DriverHome from "@/components/home/DriverHome";
import { rideService, Ride } from "@/services/rideService";
import { authService } from "@/services/authService";
import { bookingService } from "@/services/bookingService";
import { DEMO_PASSWORD, demoAccounts, DemoAccount } from "@/lib/demo";
import { cn } from "@/lib/utils";

const errorMessage = (error: unknown, fallback: string) => {
  const data = (error as { response?: { data?: unknown } })?.response?.data;
  if (typeof data === "string") return data;
  return (data as { message?: string } | undefined)?.message || fallback;
};

// Things the app actually does, phrased for travellers.
const highlights = [
  { icon: Navigation, title: "Live trip tracking", text: "Follow the car on the map, or send a tracking link to family." },
  { icon: Armchair, title: "Your seat is held", text: "Asking for a seat holds it at once, so two people never get the same one." },
  { icon: CreditCard, title: "Card or cash", text: "Fares are per seat and fixed upfront. Pay in the app or at pickup." },
  { icon: MessageCircle, title: "Chat with your driver", text: "Agree on the pickup point before anyone sets off." },
];

const journeys = [
  {
    audience: "For passengers",
    title: "Get a seat on a trip that's already going",
    icon: Ticket,
    tone: "bg-primary/10 text-primary",
    to: "/dashboard",
    cta: "Find a ride",
    steps: [
      { title: "Search a route", text: "Type two cities and a date. Rides starting or ending within 25 km of them show up too." },
      { title: "Request a seat", text: "Your seat is held the moment you ask, while the driver decides." },
      { title: "Pay and ride", text: "Pay by card, or in cash at pickup, then watch the car arrive on the map." },
    ],
  },
  {
    audience: "For drivers",
    title: "Fill the empty seats on your drive",
    icon: Car,
    tone: "bg-secondary/10 text-secondary",
    to: "/post-ride",
    cta: "Offer a ride",
    steps: [
      { title: "Post your trip", text: "Route, time, free seats and your price per seat. The distance is worked out for you." },
      { title: "Choose who rides", text: "Accept or decline each request, and chat with passengers before you leave." },
      { title: "Drive and get paid", text: "Start the trip to share your location. Card fares go straight to your wallet." },
    ],
  },
];

const Home = () => {
  const [user, setUser] = useState(authService.currentUser);
  const [allRides, setAllRides] = useState<Ride[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [slowLoad, setSlowLoad] = useState(false);
  const [pendingRide, setPendingRide] = useState<Ride | null>(null);
  const [booking, setBooking] = useState(false);
  const [demoBusy, setDemoBusy] = useState<string | null>(null);
  const navigate = useNavigate();

  const role = user?.role;
  const isAdmin = role === "ROLE_ADMIN" || role === "ADMIN";
  const isDriver = role === "ROLE_DRIVER" || role === "DRIVER";

  useEffect(() => authService.subscribe(setUser), []);

  useEffect(() => {
    if (isAdmin) navigate("/admin", { replace: true });
  }, [isAdmin, navigate]);

  const loadRides = async () => {
    setLoading(true);
    setLoadError(false);
    // The free host sleeps when idle; say so instead of showing a skeleton for a minute.
    const slow = setTimeout(() => setSlowLoad(true), 4000);
    try {
      const now = Date.now();
      const rides = await rideService.getAllRides();
      setAllRides(
        rides
          .filter((r) => new Date(r.departureTime).getTime() >= now && r.availableSeats > 0)
          .sort((a, b) => new Date(a.departureTime).getTime() - new Date(b.departureTime).getTime()),
      );
    } catch (error) {
      console.error("Failed to fetch rides", error);
      setLoadError(true);
    } finally {
      clearTimeout(slow);
      setSlowLoad(false);
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRides();
  }, []);

  const handleBookRide = (ride: Ride) => {
    if (!authService.isLoggedIn()) {
      navigate(`/login?redirect=/book&rideId=${ride.id}`);
      return;
    }
    if (isDriver) {
      toast.error("Drivers cannot book rides. Please log in as a Passenger to book.");
      return;
    }
    setPendingRide(ride);
  };

  const confirmBooking = async () => {
    if (!pendingRide) return;
    setBooking(true);
    try {
      await bookingService.bookRide(pendingRide.id, 1);
      toast.success("Seat requested. The driver will confirm it.");
      navigate("/my-bookings");
    } catch (error) {
      toast.error(errorMessage(error, "Booking failed"));
    } finally {
      setBooking(false);
      setPendingRide(null);
    }
  };

  const signInDemo = async (account: DemoAccount) => {
    setDemoBusy(account.email);
    const slow = setTimeout(
      () =>
        toast.info("Waking up the server…", {
          description: "The free host sleeps when idle. This can take up to a minute.",
        }),
      4000,
    );
    try {
      await authService.login(account.email, DEMO_PASSWORD);
      toast.success(`Signed in as the demo ${account.label.toLowerCase()}`);
      navigate(account.landing);
    } catch (error) {
      toast.error(errorMessage(error, "Couldn't sign in to the demo right now. Please try again."));
    } finally {
      clearTimeout(slow);
      setDemoBusy(null);
    }
  };

  const confirmDialog = (
    <AlertDialog open={!!pendingRide} onOpenChange={(open) => !open && !booking && setPendingRide(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Request a seat on this ride?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            {pendingRide ? (
              <div className="space-y-3">
                <p>
                  {pendingRide.source} to {pendingRide.destination} ·{" "}
                  {format(new Date(pendingRide.departureTime), "EEE d MMM, h:mm a")}
                </p>
                <div className="flex items-center justify-between rounded-lg bg-muted p-3 text-foreground">
                  <span className="text-sm">1 seat</span>
                  <span className="font-display text-lg font-bold">₹{pendingRide.farePerSeat}</span>
                </div>
                <p className="text-xs">Your seat is held while the driver decides. You pay once they accept.</p>
              </div>
            ) : (
              <span />
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={booking}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={booking}
            onClick={(e) => {
              e.preventDefault();
              confirmBooking();
            }}
          >
            {booking ? "Requesting…" : "Request seat"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  if (isAdmin) return null;

  // --- SIGNED IN: each role gets the screen that answers "what do I need to do next?" ---
  if (user) {
    const hour = new Date().getHours();
    const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
    if (isDriver) return <DriverHome user={user} greeting={greeting} />;
    return (
      <>
        {confirmDialog}
        <PassengerHome user={user} greeting={greeting} rides={allRides} ridesLoading={loading} onBook={handleBookRide} />
      </>
    );
  }

  // --- SIGNED OUT LANDING PAGE ---
  const featured = allRides.find((r) => r.sourceLat != null && r.destLat != null) ?? allRides[0] ?? null;

  return (
    <div>
      {confirmDialog}

      {/* Hero: search on the left, the next real departure on the right */}
      <section className="relative overflow-hidden border-b">
        <div className="page-container relative grid grid-cols-1 items-center gap-10 pb-12 pt-8 sm:pt-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-14 lg:pb-20 lg:pt-16">
          <div className="max-w-xl">
            <p className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-semibold text-muted-foreground shadow-soft">
              <Route className="h-3.5 w-3.5 text-primary" /> Intercity carpooling across India
            </p>
            <h1 className="mt-5 font-display text-[2.75rem] font-extrabold leading-[1.02] tracking-tight sm:text-6xl lg:text-[4.25rem]">
              Share the ride.
              <br />
              <span className="text-primary">Split the cost.</span>
            </h1>
            <p className="mt-5 max-w-md text-base text-muted-foreground sm:text-lg">
              Drivers post the empty seats on trips they are already making. You book one, pay by card or cash, and
              follow the car on the map.
            </p>
            <RideSearchForm className="mt-8" places={placesOf(allRides)} routes={popularRoutesOf(allRides)} />
          </div>

          <HeroRouteMap ride={featured} loading={loading} onBook={handleBookRide} />
        </div>
      </section>

      {/* What the app does */}
      <section className="border-b bg-card/60">
        <div className="page-container grid sm:grid-cols-2 lg:grid-cols-4 lg:divide-x">
          {highlights.map((h) => (
            <div key={h.title} className="flex gap-4 py-6 sm:pr-6 lg:px-6 lg:first:pl-0 lg:last:pr-0">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <h.icon className="h-5 w-5" />
              </span>
              <div>
                <p className="font-semibold">{h.title}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{h.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Departures */}
      <section className="py-16 sm:py-20">
        <div className="page-container">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">Departing soon</p>
              <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">Rides with open seats</h2>
            </div>
            <Button asChild variant="outline">
              <Link to="/dashboard">
                {allRides.length > 6 ? `See all ${allRides.length} rides` : "Search all rides"} <ArrowRight />
              </Link>
            </Button>
          </div>
          {loading ? (
            <>
              <DepartureBoardSkeleton />
              {slowLoad && (
                <p className="mt-4 text-center text-sm text-muted-foreground">
                  Waking up the server. The free host sleeps when idle, so this can take up to a minute.
                </p>
              )}
            </>
          ) : loadError ? (
            <EmptyState
              icon={SearchX}
              title="Couldn't load rides"
              description="The server didn't answer. It may still be waking up."
              action={
                <Button variant="outline" onClick={loadRides}>
                  Try again
                </Button>
              }
            />
          ) : allRides.length === 0 ? (
            <EmptyState
              icon={Car}
              title="No upcoming rides right now"
              description="Driving somewhere soon? Post your empty seats and split the fuel."
              action={
                <Button asChild>
                  <Link to="/post-ride">Offer a ride</Link>
                </Button>
              }
            />
          ) : (
            <DepartureBoard rides={allRides.slice(0, 6)} onBook={handleBookRide} />
          )}
        </div>
      </section>

      {/* How it works, for both sides of the trip */}
      <section className="border-y bg-muted/30 py-16 sm:py-24">
        <div className="page-container">
          <div className="mb-10 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">How it works</p>
            <h2 className="mt-2 font-display text-3xl font-bold sm:text-4xl">One trip, two ways to use it</h2>
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {journeys.map((j) => (
              <div key={j.audience} className="surface flex flex-col p-6 sm:p-8">
                <div className="flex items-center gap-4">
                  <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-xl", j.tone)}>
                    <j.icon className="h-6 w-6" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{j.audience}</p>
                    <h3 className="font-display text-xl font-bold">{j.title}</h3>
                  </div>
                </div>
                <ol className="mt-8 flex-1 space-y-6">
                  {j.steps.map((s, i) => (
                    <li key={s.title} className="relative flex gap-4">
                      {i < j.steps.length - 1 && (
                        <span
                          className="absolute left-[15px] top-9 h-[calc(100%-12px)] border-l-2 border-dotted border-border"
                          aria-hidden
                        />
                      )}
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-primary/30 bg-card font-display text-sm font-bold text-primary">
                        {i + 1}
                      </span>
                      <div className="pt-1">
                        <p className="font-semibold">{s.title}</p>
                        <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                <Button asChild variant="outline" className="mt-8 self-start">
                  <Link to={j.to}>
                    {j.cta} <ArrowRight />
                  </Link>
                </Button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* One-click demo */}
      <section className="py-16 sm:py-24">
        <div className="page-container">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">Live demo</p>
              <h2 className="mt-2 font-display text-3xl font-bold sm:text-4xl">Try it without signing up</h2>
              <p className="mt-3 text-muted-foreground">
                Three sample accounts, each with something waiting to be done. One click signs you in.
              </p>
            </div>
            <p className="text-sm text-muted-foreground">
              Prefer your own?{" "}
              <Link to="/register" className="font-semibold text-primary hover:underline">
                Create a free account
              </Link>
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {demoAccounts.map((account, i) => (
              <div key={account.email} className="surface flex flex-col p-6">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <account.icon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="font-display text-lg font-bold">{account.label}</p>
                    <p className="text-xs text-muted-foreground">{account.name}</p>
                  </div>
                </div>
                <p className="mt-4 flex-1 text-sm text-muted-foreground">{account.tryThis}</p>
                <Button
                  className="mt-6 w-full"
                  variant={i === 0 ? "default" : "outline"}
                  disabled={!!demoBusy}
                  onClick={() => signInDemo(account)}
                >
                  {demoBusy === account.email ? <Loader2 className="animate-spin" /> : <LogIn />}
                  Sign in as {account.label.toLowerCase()}
                </Button>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            Visitors share these accounts, so someone may have got there first. Password for all three: {DEMO_PASSWORD}
          </p>
        </div>
      </section>
    </div>
  );
};

export default Home;
