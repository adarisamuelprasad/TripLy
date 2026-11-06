import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Search,
  Shield,
  Wallet,
  MapPin,
  ArrowRight,
  Calendar,
  Activity,
  PawPrint,
  Cigarette,
  Zap,
  Armchair,
  Users,
  Car,
  Building2,
  PlusCircle,
  Ticket,
  Inbox,
  History,
  Leaf,
  MessageCircle,
  CheckCircle2,
  SearchX,
  X,
} from "lucide-react";

import { useEffect, useState } from "react";
import { format } from "date-fns";
import axios from "@/services/axiosConfig";
import { rideService, Ride } from "@/services/rideService";
import RideCard from "@/components/RideCard";
import EmptyState from "@/components/common/EmptyState";
import StatCard from "@/components/common/StatCard";
import { CardGridSkeleton } from "@/components/common/LoadingState";
import { toast } from "sonner";
import { authService } from "@/services/authService";
import { bookingService } from "@/services/bookingService";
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
import { cn } from "@/lib/utils";
import { API_URL } from '@/config';

const Home = () => {
  const [stats, setStats] = useState({
    activeRiders: "0",
    ridesShared: "0",
    cities: "0",
  });

  const [allRides, setAllRides] = useState<Ride[]>([]);
  const [filteredRides, setFilteredRides] = useState<Ride[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterSource, setFilterSource] = useState("");
  const [filterDest, setFilterDest] = useState("");
  const [filterDate, setFilterDate] = useState("");
  const [filterPets, setFilterPets] = useState(false);
  const [filterSmoking, setFilterSmoking] = useState(false);
  const [filterInstant, setFilterInstant] = useState(false);
  const [filterMax2, setFilterMax2] = useState(false);
  const [sortOption, setSortOption] = useState("earliest");
  const [user, setUser] = useState(authService.currentUser);
  const [pendingRide, setPendingRide] = useState<Ride | null>(null);
  const [booking, setBooking] = useState(false);
  // Guest hero search
  const [heroSearch, setHeroSearch] = useState({ from: "", to: "", date: "" });
  const navigate = useNavigate();

  useEffect(() => {
    // Subscribe to auth changes
    const unsubscribe = authService.subscribe((u) => {
      setUser(u);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const loadData = async () => {
      try {
        // Load stats
        const statsRes = await axios.get(`${API_URL}/public/stats`);
        setStats({
          activeRiders: statsRes.data.activeRiders.toString(),
          ridesShared: statsRes.data.ridesShared.toString(),
          cities: statsRes.data.cities.toString(),
        });

        // Load all rides
        const ridesRes = await rideService.getAllRides();

        // Filter: Future dates only and available seats
        const now = new Date();
        const available = ridesRes.filter((r) => new Date(r.departureTime) >= now && r.availableSeats > 0);

        // Sort by date upcoming
        const sorted = available.sort(
          (a, b) => new Date(a.departureTime).getTime() - new Date(b.departureTime).getTime(),
        );

        setAllRides(sorted);
        setFilteredRides(sorted);
      } catch (error) {
        console.error("Failed to fetch data", error);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, []);

  useEffect(() => {
    const lowerSource = filterSource.toLowerCase();
    const lowerDest = filterDest.toLowerCase();

    let filtered = allRides.filter(
      (ride) =>
        ride.source.toLowerCase().includes(lowerSource) && ride.destination.toLowerCase().includes(lowerDest),
    );

    if (filterDate) {
      filtered = filtered.filter((ride) => ride.departureTime.startsWith(filterDate));
    }

    if (filterPets) filtered = filtered.filter((r) => r.petsAllowed);
    if (filterSmoking) filtered = filtered.filter((r) => r.smokingAllowed);
    if (filterInstant) filtered = filtered.filter((r) => r.instantBooking);
    if (filterMax2) filtered = filtered.filter((r) => r.maxTwoInBack);

    filtered.sort((a, b) => {
      if (sortOption === "earliest") {
        return new Date(a.departureTime).getTime() - new Date(b.departureTime).getTime();
      } else if (sortOption === "price_asc") {
        return a.farePerSeat - b.farePerSeat;
      } else if (sortOption === "price_desc") {
        return b.farePerSeat - a.farePerSeat;
      } else if (sortOption === "seats") {
        return b.availableSeats - a.availableSeats;
      }
      return 0;
    });

    setFilteredRides([...filtered]); // Create new reference
  }, [filterSource, filterDest, filterDate, filterPets, filterSmoking, filterInstant, filterMax2, sortOption, allRides]);

  useEffect(() => {
    if (user?.role === "ROLE_ADMIN" || user?.role === "ADMIN") {
      navigate("/admin", { replace: true });
    }
  }, [user, navigate]);

  const handleBookRide = async (ride: any) => {
    if (!authService.isLoggedIn()) {
      navigate(`/login?redirect=/book&rideId=${ride.id}`);
      return;
    }

    const currentUser = authService.currentUser;
    if (currentUser?.role === "ROLE_DRIVER" || currentUser?.role === "DRIVER") {
      toast.error("Drivers cannot book rides. Please log in as a Passenger to book.");
      return;
    }

    // Ask for confirmation in a dialog (replaces window.confirm)
    setPendingRide(ride);
  };

  const confirmBooking = async () => {
    if (!pendingRide) return;
    setBooking(true);
    try {
      await bookingService.bookRide(pendingRide.id, 1);
      toast.success("Ride booked successfully!");
      // Refresh data
      const ridesRes = await rideService.getAllRides();
      const now = new Date();
      const available = ridesRes.filter((r) => new Date(r.departureTime) >= now && r.availableSeats > 0);
      const sorted = available.sort(
        (a, b) => new Date(a.departureTime).getTime() - new Date(b.departureTime).getTime(),
      );
      setAllRides(sorted);
    } catch (error: any) {
      toast.error(
        typeof error.response?.data === "string"
          ? error.response.data
          : error.response?.data?.message || "Booking failed",
      );
    } finally {
      setBooking(false);
      setPendingRide(null);
    }
  };

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (heroSearch.from) params.set("from", heroSearch.from);
    if (heroSearch.to) params.set("to", heroSearch.to);
    if (heroSearch.date) params.set("date", heroSearch.date);
    const qs = params.toString();
    navigate(qs ? `/dashboard?${qs}` : "/dashboard");
  };

  const clearFilters = () => {
    setFilterSource("");
    setFilterDest("");
    setFilterDate("");
    setFilterPets(false);
    setFilterSmoking(false);
    setFilterInstant(false);
    setFilterMax2(false);
  };

  const features = [
    {
      icon: Search,
      title: "Smart search",
      description: "Find rides instantly by origin, destination and date with filters that matter.",
    },
    {
      icon: Shield,
      title: "Verified drivers",
      description: "Every driver is verified, with ratings and reviews from real passengers.",
    },
    {
      icon: Wallet,
      title: "Fair, upfront pricing",
      description: "Transparent per-seat fares. No surge pricing, no hidden fees.",
    },
    {
      icon: MessageCircle,
      title: "In-app chat",
      description: "Coordinate pickup points and timings directly with your driver.",
    },
    {
      icon: Zap,
      title: "Real-time updates",
      description: "Get notified the moment a driver accepts your request or your ride starts.",
    },
    {
      icon: Leaf,
      title: "Greener travel",
      description: "Fill empty seats, split fuel costs and cut emissions on every trip.",
    },
  ];

  const steps = [
    { icon: Search, title: "Search", description: "Enter where you're going and when. Browse rides that fit." },
    { icon: Ticket, title: "Request a seat", description: "Send a request — the driver confirms in a tap." },
    { icon: Car, title: "Ride & pay", description: "Meet at pickup, travel together and pay securely." },
  ];

  const amenityFilters = [
    { active: filterPets, set: setFilterPets, icon: PawPrint, label: "Pets allowed" },
    { active: filterSmoking, set: setFilterSmoking, icon: Cigarette, label: "Smoking OK" },
    { active: filterInstant, set: setFilterInstant, icon: Zap, label: "Instant book" },
    { active: filterMax2, set: setFilterMax2, icon: Armchair, label: "Max 2 in back" },
  ];

  const hasFilters =
    !!(filterSource || filterDest || filterDate) || filterPets || filterSmoking || filterInstant || filterMax2;

  const confirmDialog = (
    <AlertDialog open={!!pendingRide} onOpenChange={(open) => !open && !booking && setPendingRide(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Book a seat on this ride?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            {pendingRide ? (
              <div className="space-y-3">
                <p>
                  {pendingRide.source} → {pendingRide.destination} ·{" "}
                  {format(new Date(pendingRide.departureTime), "EEE d MMM, h:mm a")}
                </p>
                <div className="flex items-center justify-between rounded-lg bg-muted p-3 text-foreground">
                  <span className="text-sm">1 seat</span>
                  <span className="font-display text-lg font-bold">₹{pendingRide.farePerSeat}</span>
                </div>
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
            {booking ? "Booking…" : "Confirm booking"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  // --- ADMIN VIEW ---
  if (user?.role === "ROLE_ADMIN") {
    return null;
  }

  // --- LOGGED IN USER VIEW (Passenger / Driver) ---
  if (user) {
    const isDriver = user.role === "ROLE_DRIVER" || user.role === "DRIVER";
    const firstName = user.name?.split(" ")[0] || "there";
    const hour = new Date().getHours();
    const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

    const quickActions = isDriver
      ? [
          { to: "/post-ride", icon: PlusCircle, title: "Offer a ride", description: "Publish a new trip" },
          { to: "/requests", icon: Inbox, title: "Ride requests", description: "Review passenger requests" },
          { to: "/ride-history", icon: History, title: "My rides", description: "Upcoming & past trips" },
        ]
      : [
          { to: "/dashboard", icon: Search, title: "Find a ride", description: "Search all routes" },
          { to: "/my-bookings", icon: Ticket, title: "My bookings", description: "Track your requests" },
          { to: "/history", icon: Wallet, title: "Payments", description: "Receipts & history" },
        ];

    return (
      <div className="page-container py-8 sm:py-10">
        {confirmDialog}

        {/* Welcome banner */}
        <section className="relative mb-8 overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-soft sm:p-8">
          <div className="hero-glow pointer-events-none absolute inset-0" aria-hidden />
          <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">{greeting},</p>
              <h1 className="mt-1 font-display text-3xl font-bold sm:text-4xl">
                {firstName} <span aria-hidden>👋</span>
              </h1>
              <p className="mt-2 max-w-lg text-muted-foreground">
                {isDriver
                  ? "Have empty seats on your next trip? Offer a ride and share the cost."
                  : "Where are you heading today? Find a seat on an upcoming ride."}
              </p>
            </div>
            <Button asChild size="xl" variant="gradient" className="w-full md:w-auto">
              <Link to={isDriver ? "/post-ride" : "/dashboard"}>
                {isDriver ? <PlusCircle /> : <Search />}
                {isDriver ? "Offer a new ride" : "Find a ride"}
              </Link>
            </Button>
          </div>
        </section>

        {/* Quick actions + stats */}
        <section className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {quickActions.map((a) => (
            <Link
              key={a.to}
              to={a.to}
              className="surface group flex items-center gap-4 p-5 transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-elevated"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                <a.icon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{a.title}</p>
                <p className="truncate text-sm text-muted-foreground">{a.description}</p>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
            </Link>
          ))}
          <StatCard label="Upcoming rides" value={allRides.length} icon={Car} tone="success" hint="Open for booking" />
        </section>

        <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
          {/* Ride feed */}
          <section className="min-w-0" aria-labelledby="available-heading">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="available-heading" className="font-display text-xl font-bold">
                  Available rides
                </h2>
                <p className="text-sm text-muted-foreground">
                  {filteredRides.length} upcoming ride{filteredRides.length === 1 ? "" : "s"} with open seats
                </p>
              </div>
              <select
                aria-label="Sort rides"
                className="h-9 rounded-lg border border-input bg-card px-3 text-sm shadow-sm focus:border-primary focus:outline-none focus:ring-4 focus:ring-ring/15"
                value={sortOption}
                onChange={(e) => setSortOption(e.target.value)}
              >
                <option value="earliest">Earliest departure</option>
                <option value="price_asc">Lowest price</option>
                <option value="price_desc">Highest price</option>
                <option value="seats">Most seats</option>
              </select>
            </div>

            <div className="surface mb-5 space-y-3 p-3 sm:p-4">
              <div className="grid gap-3 sm:grid-cols-[1fr_1fr_180px]">
                <div className="relative">
                  <MapPin className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-primary" />
                  <Input
                    aria-label="Filter by origin"
                    placeholder="From"
                    value={filterSource}
                    onChange={(e) => setFilterSource(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <div className="relative">
                  <MapPin className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
                  <Input
                    aria-label="Filter by destination"
                    placeholder="To"
                    value={filterDest}
                    onChange={(e) => setFilterDest(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <div className="relative">
                  <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    aria-label="Filter by date"
                    type="date"
                    value={filterDate}
                    onChange={(e) => setFilterDate(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {amenityFilters.map((f) => (
                  <button
                    key={f.label}
                    type="button"
                    aria-pressed={f.active}
                    onClick={() => f.set(!f.active)}
                    className={cn(
                      "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
                      f.active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground",
                    )}
                  >
                    <f.icon className="h-3.5 w-3.5" /> {f.label}
                  </button>
                ))}
                {hasFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex h-8 items-center gap-1 px-2 text-xs font-medium text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" /> Clear
                  </button>
                )}
              </div>
            </div>

            {loading ? (
              <CardGridSkeleton count={4} className="xl:grid-cols-2" />
            ) : filteredRides.length === 0 ? (
              <EmptyState
                icon={SearchX}
                title={allRides.length === 0 ? "No upcoming rides yet" : "No rides match your filters"}
                description={
                  allRides.length === 0
                    ? isDriver
                      ? "Be the first — offer a ride on a route you're driving."
                      : "Check back soon, new rides are posted every day."
                    : "Try widening your search or clearing some filters."
                }
                action={
                  allRides.length === 0 && isDriver ? (
                    <Button asChild>
                      <Link to="/post-ride">Offer a ride</Link>
                    </Button>
                  ) : hasFilters ? (
                    <Button variant="outline" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {filteredRides.map((ride) => (
                  <RideCard key={ride.id} ride={ride as any} onBook={handleBookRide} />
                ))}
              </div>
            )}
          </section>

          {/* Live feed sidebar */}
          <aside className="space-y-4">
            <div className="surface p-5 lg:sticky lg:top-24">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <Activity className="h-4 w-4 text-primary" />
                  Live feed
                </h3>
                <span className="relative flex h-2 w-2" aria-hidden>
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
                </span>
              </div>

              {allRides.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">No new rides right now.</p>
              ) : (
                <ul className="space-y-1">
                  {allRides.slice(0, 5).map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => handleBookRide(r)}
                        className="group flex w-full items-start gap-3 rounded-lg p-2 text-left transition-colors hover:bg-muted"
                      >
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary ring-4 ring-primary/15" />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium group-hover:text-primary">
                            {r.source} → {r.destination}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {format(new Date(r.departureTime), "d MMM, HH:mm")} · ₹{r.farePerSeat}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-4 flex items-center justify-center gap-1.5 border-t border-border pt-4 text-xs text-muted-foreground">
                <Users className="h-3.5 w-3.5" />
                {stats.activeRiders} members on TripLy
              </div>
            </div>
          </aside>
        </div>
      </div>
    );
  }

  // --- GUEST LANDING PAGE VIEW ---
  return (
    <div>
      {confirmDialog}

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="hero-glow pointer-events-none absolute inset-0" aria-hidden />
        <div className="bg-grid pointer-events-none absolute inset-0" aria-hidden />
        <div className="page-container relative pb-16 pt-12 sm:pb-24 sm:pt-20">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              {stats.ridesShared}+ rides shared and counting
            </span>
            <h1 className="text-balance mt-6 font-display text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">
              Share the ride. <span className="gradient-text">Split the cost.</span>
            </h1>
            <p className="text-balance mx-auto mt-5 max-w-xl text-base text-muted-foreground sm:text-lg">
              TripLy connects drivers with empty seats to passengers heading the same way. Travel between cities for
              less — with people you can trust.
            </p>
          </div>

          {/* Search card */}
          <form
            onSubmit={handleHeroSearch}
            className="mx-auto mt-10 grid max-w-4xl gap-2 rounded-2xl border border-border bg-card p-2 shadow-elevated md:grid-cols-[1fr_1fr_180px_auto]"
          >
            <div className="relative">
              <Label htmlFor="hero-from" className="sr-only">
                Leaving from
              </Label>
              <MapPin className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-primary" />
              <Input
                id="hero-from"
                placeholder="Leaving from"
                value={heroSearch.from}
                onChange={(e) => setHeroSearch({ ...heroSearch, from: e.target.value })}
                className="h-12 border-0 bg-muted/60 pl-10 shadow-none focus-visible:bg-card"
              />
            </div>
            <div className="relative">
              <Label htmlFor="hero-to" className="sr-only">
                Going to
              </Label>
              <MapPin className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
              <Input
                id="hero-to"
                placeholder="Going to"
                value={heroSearch.to}
                onChange={(e) => setHeroSearch({ ...heroSearch, to: e.target.value })}
                className="h-12 border-0 bg-muted/60 pl-10 shadow-none focus-visible:bg-card"
              />
            </div>
            <div className="relative">
              <Label htmlFor="hero-date" className="sr-only">
                Date
              </Label>
              <Calendar className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="hero-date"
                type="date"
                value={heroSearch.date}
                onChange={(e) => setHeroSearch({ ...heroSearch, date: e.target.value })}
                className="h-12 border-0 bg-muted/60 pl-10 shadow-none focus-visible:bg-card"
              />
            </div>
            <Button type="submit" size="xl" className="h-12">
              <Search /> Search
            </Button>
          </form>

          {/* Stats */}
          <dl className="mx-auto mt-12 grid max-w-3xl grid-cols-3 gap-4 text-center">
            {[
              { label: "Active riders", value: stats.activeRiders, icon: Users },
              { label: "Rides shared", value: stats.ridesShared, icon: Car },
              { label: "Cities", value: stats.cities, icon: Building2 },
            ].map((s) => (
              <div key={s.label}>
                <dt className="sr-only">{s.label}</dt>
                <dd className="font-display text-2xl font-bold sm:text-3xl">{s.value}+</dd>
                <p className="mt-1 flex items-center justify-center gap-1.5 text-xs text-muted-foreground sm:text-sm">
                  <s.icon className="hidden h-4 w-4 sm:block" /> {s.label}
                </p>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Latest rides */}
      <section className="border-y border-border bg-muted/30 py-16 sm:py-20">
        <div className="page-container">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">Departing soon</p>
              <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">Latest rides</h2>
            </div>
            <Button asChild variant="outline">
              <Link to="/dashboard">
                Browse all rides <ArrowRight />
              </Link>
            </Button>
          </div>
          {loading ? (
            <CardGridSkeleton count={3} />
          ) : allRides.length === 0 ? (
            <EmptyState
              icon={Car}
              title="No upcoming rides right now"
              description="New rides are posted every day. Create an account to get notified."
              action={
                <Button asChild>
                  <Link to="/register">Create free account</Link>
                </Button>
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {allRides.slice(0, 3).map((ride) => (
                <RideCard key={ride.id} ride={ride as any} onBook={handleBookRide} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* How it works */}
      <section className="py-16 sm:py-24">
        <div className="page-container">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">How it works</p>
            <h2 className="mt-2 font-display text-3xl font-bold sm:text-4xl">Your seat in three steps</h2>
          </div>
          <ol className="grid gap-6 md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title} className="surface relative p-6">
                <span className="absolute right-5 top-4 font-display text-5xl font-extrabold text-muted/80 dark:text-muted">
                  {i + 1}
                </span>
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-glow">
                  <s.icon className="h-6 w-6" />
                </div>
                <h3 className="font-display text-lg font-bold">{s.title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{s.description}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Features */}
      <section className="pb-16 sm:pb-24">
        <div className="page-container">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">Why TripLy</p>
            <h2 className="mt-2 font-display text-3xl font-bold sm:text-4xl">Built for safe, simple shared travel</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => (
              <div
                key={feature.title}
                className="group rounded-xl border border-border bg-card p-6 transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-elevated"
              >
                <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <feature.icon className="h-5 w-5" />
                </div>
                <h3 className="font-display text-base font-bold">{feature.title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="pb-20">
        <div className="page-container">
          <div className="bg-gradient-brand relative overflow-hidden rounded-3xl px-6 py-12 text-center text-white shadow-glow sm:px-12 sm:py-16">
            <div
              className="pointer-events-none absolute inset-0 opacity-20"
              style={{ backgroundImage: "radial-gradient(circle at 20% 20%, white 0, transparent 40%)" }}
              aria-hidden
            />
            <h2 className="relative font-display text-3xl font-bold sm:text-4xl">Ready for your next trip?</h2>
            <p className="relative mx-auto mt-3 max-w-lg text-white/85">
              Join travellers saving money and making connections on every journey.
            </p>
            <ul className="relative mx-auto mt-6 flex max-w-md flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-white/90">
              {["Free to join", "Verified drivers", "Secure payments"].map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4" /> {t}
                </li>
              ))}
            </ul>
            <div className="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Button asChild size="xl" className="bg-white text-primary hover:bg-white/90">
                <Link to="/register">Create free account</Link>
              </Button>
              <Button
                asChild
                size="xl"
                variant="outline"
                className="border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white"
              >
                <Link to="/post-ride">Offer a ride</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Home;
