import { authService } from "@/services/authService";
import { rideService } from "@/services/rideService";
import { userService } from "@/services/userService";
import { useState, useEffect } from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  MapPin,
  Calendar,
  Users,
  IndianRupee,
  Car,
  ArrowRight,
  Zap,
  Armchair,
  PawPrint,
  Cigarette,
  Lightbulb,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Route,
} from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/common/PageHeader";
import { cn } from "@/lib/utils";

type AmenityKey = "instantBooking" | "maxTwoInBack" | "petsAllowed" | "smokingAllowed";

const amenities: { key: AmenityKey; label: string; description: string; icon: React.ElementType }[] = [
  { key: "instantBooking", label: "Instant booking", description: "Passengers are confirmed without your approval", icon: Zap },
  { key: "maxTwoInBack", label: "Max 2 in the back", description: "Keep the back seat comfortable", icon: Armchair },
  { key: "petsAllowed", label: "Pets allowed", description: "Well-behaved pets are welcome", icon: PawPrint },
  { key: "smokingAllowed", label: "Smoking allowed", description: "Smoking permitted during breaks", icon: Cigarette },
];

/** Numbered section wrapper for the multi-part form. */
const Section = ({
  step,
  title,
  description,
  children,
}: {
  step: number;
  title: string;
  description?: string;
  children: React.ReactNode;
}) => (
  <section className="surface p-5 sm:p-6">
    <div className="mb-5 flex items-start gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
        {step}
      </span>
      <div>
        <h2 className="font-display text-base font-semibold text-foreground">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      </div>
    </div>
    {children}
  </section>
);

const PostRide = () => {
  // "Post a route again" on the driver home links here with ?from=&to= filled in.
  const [searchParams] = useSearchParams();
  const [form, setForm] = useState({
    source: searchParams.get("from") ?? "",
    destination: searchParams.get("to") ?? "",
    departureTime: "",
    availableSeats: "3",
    farePerSeat: "",
    vehicleId: "",
    smokingAllowed: false,
    petsAllowed: false,
    instantBooking: false,
    maxTwoInBack: false,
  });
  const [loading, setLoading] = useState(false);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    if (!authService.isLoggedIn()) {
      navigate("/login?redirect=/post-ride");
      return;
    }

    const user = authService.currentUser;
    if (user?.role === "ROLE_ADMIN") {
      toast.error("Admins cannot participate in ride sharing activities.");
      navigate("/dashboard");
      return;
    }

    if (user?.role !== "ROLE_DRIVER") {
      toast.error("Only drivers can post rides. Please register as a driver.");
      navigate("/dashboard");
      return;
    }

    // Load vehicles
    loadVehicles();
  }, [navigate]);

  const loadVehicles = async () => {
    try {
      const data = await userService.getVehicles();
      const vehicleList = Array.isArray(data) ? data : [];
      setVehicles(vehicleList);

      // Safely pre-select first vehicle if available
      if (vehicleList.length > 0) {
        const firstVehicle = vehicleList[0];
        if (firstVehicle && firstVehicle.id) {
          setForm(prev => ({
            ...prev,
            vehicleId: firstVehicle.id.toString(),
            availableSeats: firstVehicle.capacity?.toString() || "3"
          }));
        }
      }
    } catch (err) {
      console.error("Failed to load vehicles", err);
      setVehicles([]);
    }
  };

  const update = (key: string, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleVehicleChange = (val: string) => {
    update("vehicleId", val);
    const selected = vehicles.find(v => v.id.toString() === val);
    if (selected && selected.capacity) {
      update("availableSeats", selected.capacity.toString());
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      await rideService.postRide({
        ...form,
        availableSeats: parseInt(form.availableSeats),
        farePerSeat: parseFloat(form.farePerSeat),
        vehicleId: form.vehicleId ? parseInt(form.vehicleId) : undefined
      });
      setLoading(false);
      toast.success("Ride posted successfully!");
      navigate("/dashboard");
    } catch (error) {
      setLoading(false);
      console.error(error);
      toast.error("Failed to post ride. Please try again.");
    }
  };

  if (!authService.isLoggedIn()) {
    return null;
  }

  const user = authService.currentUser;

  if (user?.role !== "ROLE_DRIVER") {
    // Navigate happens in useEffect; avoid flashing unauthorized content
    return (
      <div className="page-container flex items-center justify-center gap-2 py-24 text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Redirecting…
      </div>
    );
  }

  const selectedVehicle = vehicles.find(v => v?.id?.toString() === form.vehicleId);
  const seats = parseInt(form.availableSeats) || 0;
  const fare = parseFloat(form.farePerSeat) || 0;
  const potentialEarnings = seats * fare;
  const departure = form.departureTime ? new Date(form.departureTime) : null;
  const activeAmenities = amenities.filter(a => form[a.key]);

  return (
    <div className="page-container py-8 sm:py-10">
      <PageHeader
        eyebrow="Driver"
        icon={Car}
        title="Offer a ride"
        description="Share your journey, fill empty seats and split the cost of travel."
      />

      <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          {/* Vehicle */}
          <Section step={1} title="Vehicle" description="Choose which car you're driving for this trip.">
            {vehicles.length === 0 ? (
              <div className="flex items-start gap-3 rounded-lg border border-warning/30 bg-warning/10 p-4 text-sm text-foreground">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                <p>
                  You haven't added any vehicles yet.{" "}
                  <Link to="/profile" className="font-semibold text-primary underline-offset-4 hover:underline">
                    Add a vehicle in your profile
                  </Link>{" "}
                  to post a ride.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <Label htmlFor="vehicle">Vehicle</Label>
                <Select value={form.vehicleId} onValueChange={handleVehicleChange}>
                  <SelectTrigger id="vehicle">
                    <SelectValue placeholder="Select a vehicle" />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.isArray(vehicles) && vehicles.filter(v => v && v.id).map((v) => (
                      <SelectItem key={v.id} value={v.id.toString()}>
                        {v.model} · {v.plateNumber} ({v.capacity} seats)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </Section>

          {/* Route */}
          <Section step={2} title="Route" description="Where are you starting and where are you heading?">
            <div className="relative space-y-4 pl-8">
              <div className="absolute bottom-[34px] left-[11px] top-[34px] w-px border-l-2 border-dashed border-border" />
              <div className="space-y-2">
                <Label htmlFor="source">Pickup location</Label>
                <div className="relative">
                  <span className="absolute -left-8 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-primary/10">
                    <span className="h-2.5 w-2.5 rounded-full bg-primary" />
                  </span>
                  <Input
                    id="source"
                    placeholder="e.g., Mumbai Central"
                    value={form.source}
                    onChange={(e) => update("source", e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="destination">Drop-off location</Label>
                <div className="relative">
                  <span className="absolute -left-8 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-secondary/10">
                    <MapPin className="h-3.5 w-3.5 text-secondary" />
                  </span>
                  <Input
                    id="destination"
                    placeholder="e.g., Pune Station"
                    value={form.destination}
                    onChange={(e) => update("destination", e.target.value)}
                    required
                  />
                </div>
              </div>
            </div>
          </Section>

          {/* Schedule, seats & price */}
          <Section step={3} title="Schedule, seats & price" description="Set when you leave and what each seat costs.">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2 sm:col-span-3">
                <Label htmlFor="departureTime">Departure date & time</Label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="departureTime"
                    type="datetime-local"
                    className="pl-10"
                    value={form.departureTime}
                    onChange={(e) => update("departureTime", e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="availableSeats">Available seats</Label>
                <div className="relative">
                  <Users className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="availableSeats"
                    type="number"
                    min="1"
                    max="6"
                    className="pl-10"
                    value={form.availableSeats}
                    onChange={(e) => update("availableSeats", e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="farePerSeat">Fare per seat (₹)</Label>
                <div className="relative">
                  <IndianRupee className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="farePerSeat"
                    type="number"
                    min="0"
                    placeholder="450"
                    className="pl-10"
                    value={form.farePerSeat}
                    onChange={(e) => update("farePerSeat", e.target.value)}
                    required
                  />
                </div>
              </div>
            </div>

            {form.source && form.destination && (
              <div className="mt-4 flex items-start gap-3 rounded-lg border border-info/25 bg-info/10 p-3.5 text-sm text-foreground animate-fade-in">
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-info" />
                <p>
                  Suggested fare for <span className="font-semibold">{form.source}</span> →{" "}
                  <span className="font-semibold">{form.destination}</span>: ₹400–500 per seat
                </p>
              </div>
            )}
          </Section>

          {/* Preferences */}
          <Section step={4} title="Ride preferences" description="Let passengers know what to expect.">
            <div className="grid gap-3 sm:grid-cols-2">
              {amenities.map(({ key, label, description, icon: Icon }) => {
                const on = form[key];
                return (
                  <label
                    key={key}
                    htmlFor={key}
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors",
                      on ? "border-primary/40 bg-primary/5" : "border-border hover:bg-muted/50",
                    )}
                  >
                    <div
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                        on ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground",
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-foreground">{label}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
                    </div>
                    <Switch
                      id={key}
                      checked={on}
                      onCheckedChange={(checked) => setForm(prev => ({ ...prev, [key]: checked }))}
                    />
                  </label>
                );
              })}
            </div>
          </Section>

          {/* Mobile submit */}
          <Button type="submit" size="lg" className="w-full lg:hidden" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="animate-spin" /> Posting ride…
              </>
            ) : (
              <>
                Post ride <ArrowRight />
              </>
            )}
          </Button>
        </div>

        {/* Summary sidebar */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="surface overflow-hidden">
            <div className="border-b border-border bg-muted/40 px-5 py-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Ride preview</p>
            </div>
            <div className="space-y-5 p-5">
              <div className="flex gap-3">
                <div className="flex flex-col items-center pt-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-primary" />
                  <span className="my-1 w-px flex-1 border-l-2 border-dashed border-border" />
                  <span className="h-2.5 w-2.5 rounded-full bg-secondary" />
                </div>
                <div className="min-w-0 flex-1 space-y-4">
                  <div>
                    <p className="text-xs text-muted-foreground">From</p>
                    <p className="truncate font-semibold text-foreground">{form.source || "Pickup location"}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">To</p>
                    <p className="truncate font-semibold text-foreground">{form.destination || "Drop-off location"}</p>
                  </div>
                </div>
              </div>

              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-lg bg-muted/50 p-3">
                  <dt className="text-xs text-muted-foreground">Departure</dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {departure
                      ? departure.toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
                      : "—"}
                  </dd>
                </div>
                <div className="rounded-lg bg-muted/50 p-3">
                  <dt className="text-xs text-muted-foreground">Seats</dt>
                  <dd className="mt-0.5 font-medium text-foreground">{seats || "—"}</dd>
                </div>
                <div className="col-span-2 rounded-lg bg-muted/50 p-3">
                  <dt className="text-xs text-muted-foreground">Vehicle</dt>
                  <dd className="mt-0.5 truncate font-medium text-foreground">
                    {selectedVehicle ? `${selectedVehicle.model} · ${selectedVehicle.plateNumber}` : "Not selected"}
                  </dd>
                </div>
              </dl>

              {activeAmenities.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {activeAmenities.map(({ key, label, icon: Icon }) => (
                    <span
                      key={key}
                      className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary"
                    >
                      <Icon className="h-3 w-3" /> {label}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-end justify-between border-t border-border pt-4">
                <div>
                  <p className="text-xs text-muted-foreground">Potential earnings</p>
                  <p className="font-display text-2xl font-bold text-foreground">
                    ₹{potentialEarnings.toLocaleString("en-IN")}
                  </p>
                </div>
                <p className="text-right text-xs text-muted-foreground">
                  {seats || 0} × ₹{fare.toLocaleString("en-IN")}
                </p>
              </div>

              <Button type="submit" size="lg" className="hidden w-full lg:inline-flex" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="animate-spin" /> Posting ride…
                  </>
                ) : (
                  <>
                    Post ride <ArrowRight />
                  </>
                )}
              </Button>
            </div>
          </div>

          <div className="surface p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
              <Route className="h-4 w-4 text-primary" /> Tips for drivers
            </h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              {[
                "Set competitive fares to attract more passengers",
                "Provide accurate pickup and drop-off locations",
                "Keep your vehicle clean for better ratings",
                "Message passengers before the trip",
              ].map((tip) => (
                <li key={tip} className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                  {tip}
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </form>
    </div>
  );
};

export default PostRide;
