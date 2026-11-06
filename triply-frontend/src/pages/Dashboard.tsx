import { useState, useEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import RideCard from "@/components/RideCard";
import BookingCard from "@/components/BookingCard";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import { CardGridSkeleton } from "@/components/common/LoadingState";
import {
  Search,
  MapPin,
  Calendar,
  ArrowRightLeft,
  Loader2,
  SearchX,
  Ticket,
  PawPrint,
  Cigarette,
  Zap,
  Armchair,
  Wind,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { rideService, Ride } from "@/services/rideService";
import { bookingService, Booking } from "@/services/bookingService";
import { authService } from "@/services/authService";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { cn } from "@/lib/utils";

const FILTERS = [
  { key: "instantBooking", label: "Instant book", icon: Zap },
  { key: "acAvailable", label: "AC", icon: Wind },
  { key: "petsAllowed", label: "Pets allowed", icon: PawPrint },
  { key: "smokingAllowed", label: "Smoking OK", icon: Cigarette },
  { key: "maxTwoInBack", label: "Max 2 in back", icon: Armchair },
] as const;

type FilterKey = (typeof FILTERS)[number]["key"];

const SORTS = [
  { value: "earliest", label: "Earliest departure" },
  { value: "price_asc", label: "Lowest price" },
  { value: "price_desc", label: "Highest price" },
  { value: "seats", label: "Most seats" },
];

const Dashboard = () => {
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState({
    source: searchParams.get("from") || "",
    destination: searchParams.get("to") || "",
    date: searchParams.get("date") || "",
  });
  const [rides, setRides] = useState<Ride[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(authService.isLoggedIn());
  const [activeFilters, setActiveFilters] = useState<FilterKey[]>([]);
  const [sortOption, setSortOption] = useState("earliest");
  const navigate = useNavigate();

  const fetchRides = async (params?: any) => {
    try {
      const data = await rideService.searchRides(params || { source: search.source, destination: search.destination });
      setRides(data);
      return data;
    } catch (error) {
      console.error("Failed to fetch rides", error);
      return [];
    }
  };

  const fetchBookings = async () => {
    try {
      const data = await bookingService.getMyBookings();
      setBookings(data);
    } catch (error) {
      console.error("Failed to fetch bookings", error);
    }
  };

  useEffect(() => {
    // Initial fetch — honour ?from=&to=&date= coming from the landing page search
    const initial: any = { source: search.source, destination: search.destination };
    fetchRides(search.source || search.destination ? initial : {}).then((data) => {
      if (search.date) setRides(data.filter((r) => r.departureTime.startsWith(search.date)));
      setInitialLoading(false);
    });

    // Subscribe to auth state changes
    const unsubscribe = authService.subscribe((user) => {
      const loggedIn = !!user;
      setIsLoggedIn(loggedIn);
      if (loggedIn) {
        fetchBookings();
      } else {
        setBookings([]);
      }
    });

    if (authService.isLoggedIn()) {
      fetchBookings();
    }

    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const params: any = {
        source: search.source,
        destination: search.destination,
      };
      if (search.date) {
        params.date = search.date;
      }

      const allRides = await rideService.searchRides(params);

      // Client side date filtering if API doesn't fully support it yet or for exact match
      let filtered = allRides;
      if (search.date) {
        filtered = allRides.filter((r) => r.departureTime.startsWith(search.date));
      }
      setRides(filtered);

      toast.success(`Found ${filtered.length} ride${filtered.length === 1 ? "" : "s"}`);
    } catch (error) {
      toast.error("Failed to search rides");
    } finally {
      setLoading(false);
    }
  };

  const clearSearch = () => {
    setSearch({ source: "", destination: "", date: "" });
    setActiveFilters([]);
    fetchRides({});
  };

  const handleBook = async (ride: Ride) => {
    if (!isLoggedIn) {
      toast.error("Please login to book a ride");
      navigate("/login");
      return;
    }

    const currentUser = authService.currentUser;
    if (currentUser?.role === "ROLE_DRIVER" || currentUser?.role === "DRIVER") {
      toast.error("Drivers cannot book rides. Please log in as a Passenger to book.");
      return;
    }

    try {
      await bookingService.bookRide(ride.id, 1); // Default to 1 seat
      toast.success(`Booking confirmed for ${ride.source} → ${ride.destination}`);
      fetchBookings(); // Refresh bookings
      fetchRides(); // Refresh rides (seat count updates)
    } catch (error) {
      toast.error("Failed to book ride");
    }
  };

  const toggleFilter = (key: FilterKey) =>
    setActiveFilters((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));

  const visibleRides = useMemo(() => {
    const list = rides.filter((r) => activeFilters.every((k) => r[k]));
    return [...list].sort((a, b) => {
      if (sortOption === "price_asc") return a.farePerSeat - b.farePerSeat;
      if (sortOption === "price_desc") return b.farePerSeat - a.farePerSeat;
      if (sortOption === "seats") return b.availableSeats - a.availableSeats;
      return new Date(a.departureTime).getTime() - new Date(b.departureTime).getTime();
    });
  }, [rides, activeFilters, sortOption]);

  const hasQuery = !!(search.source || search.destination || search.date || activeFilters.length);

  return (
    <div className="page-container py-8 sm:py-10">
      <PageHeader
        eyebrow="Find a ride"
        title="Where are you heading?"
        description="Search intercity rides from verified drivers and request a seat in seconds."
      />

      {/* Search bar */}
      <form
        onSubmit={handleSearch}
        className="surface mb-6 grid gap-3 p-3 sm:p-4 md:grid-cols-[1fr_auto_1fr_200px_auto] md:items-end"
      >
        <div className="space-y-1.5">
          <Label htmlFor="source" className="text-xs font-medium text-muted-foreground">
            From
          </Label>
          <div className="relative">
            <MapPin className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-primary" />
            <Input
              id="source"
              placeholder="Leaving from"
              className="h-11 pl-9"
              value={search.source}
              onChange={(e) => setSearch({ ...search, source: e.target.value })}
            />
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="hidden h-11 w-11 text-muted-foreground md:inline-flex"
          aria-label="Swap origin and destination"
          onClick={() => setSearch({ ...search, source: search.destination, destination: search.source })}
        >
          <ArrowRightLeft />
        </Button>
        <div className="space-y-1.5">
          <Label htmlFor="destination" className="text-xs font-medium text-muted-foreground">
            To
          </Label>
          <div className="relative">
            <MapPin className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
            <Input
              id="destination"
              placeholder="Going to"
              className="h-11 pl-9"
              value={search.destination}
              onChange={(e) => setSearch({ ...search, destination: e.target.value })}
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="date" className="text-xs font-medium text-muted-foreground">
            Date
          </Label>
          <div className="relative">
            <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="date"
              type="date"
              className="h-11 pl-9"
              value={search.date}
              onChange={(e) => setSearch({ ...search, date: e.target.value })}
            />
          </div>
        </div>
        <Button type="submit" size="lg" className="h-11 w-full md:w-auto" disabled={loading}>
          {loading ? <Loader2 className="animate-spin" /> : <Search />}
          {loading ? "Searching…" : "Search"}
        </Button>
      </form>

      {/* Filters & sort */}
      <div className="mb-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((f) => {
            const active = activeFilters.includes(f.key);
            return (
              <button
                key={f.key}
                type="button"
                aria-pressed={active}
                onClick={() => toggleFilter(f.key)}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground",
                )}
              >
                <f.icon className="h-3.5 w-3.5" />
                {f.label}
              </button>
            );
          })}
          {hasQuery && (
            <button
              type="button"
              onClick={clearSearch}
              className="inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" /> Clear all
            </button>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 lg:justify-end">
          <p className="text-sm text-muted-foreground">
            <span className="font-semibold text-foreground">{visibleRides.length}</span> ride
            {visibleRides.length === 1 ? "" : "s"} available
          </p>
          <select
            aria-label="Sort rides"
            className="h-9 rounded-lg border border-input bg-card px-3 text-sm shadow-sm focus:border-primary focus:outline-none focus:ring-4 focus:ring-ring/15"
            value={sortOption}
            onChange={(e) => setSortOption(e.target.value)}
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Results */}
      <section className="mb-14" aria-label="Available rides">
        {initialLoading ? (
          <CardGridSkeleton />
        ) : visibleRides.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {visibleRides.map((ride, index) => (
              <div
                key={ride.id}
                className="animate-fade-in opacity-0"
                style={{ animationDelay: `${Math.min(index, 8) * 0.05}s` }}
              >
                <RideCard ride={ride} onBook={handleBook} />
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={SearchX}
            title="No rides match your search"
            description="Try a nearby city, a different date, or remove some filters."
            action={
              hasQuery ? (
                <Button variant="outline" onClick={clearSearch}>
                  Clear search
                </Button>
              ) : undefined
            }
          />
        )}
      </section>

      {/* My Bookings - Only visible if logged in */}
      {isLoggedIn && (
        <section aria-labelledby="my-bookings-heading">
          <div className="mb-4 flex items-center justify-between">
            <h2 id="my-bookings-heading" className="font-display text-xl font-bold">
              Your recent bookings
            </h2>
            {bookings.length > 0 && (
              <Button asChild variant="link" className="px-0">
                <Link to="/my-bookings">View all</Link>
              </Button>
            )}
          </div>
          {bookings.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {bookings.slice(0, 6).map((booking) => (
                <BookingCard
                  key={booking.id}
                  booking={{
                    ...booking,
                    status: booking.status as "CONFIRMED" | "PENDING" | "CANCELLED",
                  }}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={Ticket}
              title="No bookings yet"
              description="When you request a seat, it'll show up here."
            />
          )}
        </section>
      )}
    </div>
  );
};

export default Dashboard;
