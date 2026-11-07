import { useId, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { ArrowRight, ArrowUpDown, Calendar, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Ride } from "@/services/rideService";
import { cn } from "@/lib/utils";

export interface RouteChip {
  from: string;
  to: string;
}

/** The most-offered routes among upcoming rides, most frequent first. */
export const popularRoutesOf = (rides: Ride[], limit = 3): RouteChip[] => {
  const counts = new Map<string, RouteChip & { n: number }>();
  rides.forEach((r) => {
    const key = `${r.source}|${r.destination}`;
    const entry = counts.get(key) ?? { from: r.source, to: r.destination, n: 0 };
    entry.n += 1;
    counts.set(key, entry);
  });
  return [...counts.values()].sort((a, b) => b.n - a.n).slice(0, limit);
};

export const placesOf = (rides: Ride[]) => [...new Set(rides.flatMap((r) => [r.source, r.destination]))].sort();

export const dashboardSearchUrl = (from: string, to: string, date?: string) => {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  if (date) params.set("date", date);
  const qs = params.toString();
  return qs ? `/dashboard?${qs}` : "/dashboard";
};

const fieldLabel = "block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground";
const fieldInput =
  "w-full bg-transparent text-base font-medium text-foreground outline-none placeholder:font-normal placeholder:text-muted-foreground/70";
const rowClass =
  "flex cursor-text items-center gap-3 py-3 pl-5 pr-16 transition-colors focus-within:bg-muted/50 hover:bg-muted/30";

interface RideSearchFormProps {
  places?: string[];
  routes?: RouteChip[];
  routesLabel?: string;
  className?: string;
}

/** Ticket-style From / To / When search that opens the full search page with the query filled in. */
const RideSearchForm = ({ places = [], routes = [], routesLabel = "Popular routes", className }: RideSearchFormProps) => {
  const navigate = useNavigate();
  const id = useId();
  const [search, setSearch] = useState({ from: "", to: "", date: "" });
  const today = format(new Date(), "yyyy-MM-dd");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(dashboardSearchUrl(search.from.trim(), search.to.trim(), search.date));
  };

  return (
    <div className={className}>
      <form
        onSubmit={submit}
        role="search"
        aria-label="Find a ride"
        className="overflow-hidden rounded-2xl border bg-card shadow-elevated"
      >
        <div className="relative">
          <span
            className="pointer-events-none absolute bottom-[40px] left-[27px] top-[40px] border-l-2 border-dotted border-muted-foreground/30"
            aria-hidden
          />
          <label htmlFor={`${id}-from`} className={rowClass}>
            <span className="flex h-4 w-4 shrink-0 items-center justify-center" aria-hidden>
              <span className="h-3 w-3 rounded-full border-[3px] border-success" />
            </span>
            <span className="min-w-0 flex-1">
              <span className={fieldLabel}>From</span>
              <input
                id={`${id}-from`}
                list={`${id}-places`}
                autoComplete="off"
                placeholder="City or town"
                value={search.from}
                onChange={(e) => setSearch({ ...search, from: e.target.value })}
                className={fieldInput}
              />
            </span>
          </label>
          <div className="ml-12 border-t" />
          <label htmlFor={`${id}-to`} className={rowClass}>
            <MapPin className="h-4 w-4 shrink-0 text-secondary" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className={fieldLabel}>To</span>
              <input
                id={`${id}-to`}
                list={`${id}-places`}
                autoComplete="off"
                placeholder="City or town"
                value={search.to}
                onChange={(e) => setSearch({ ...search, to: e.target.value })}
                className={fieldInput}
              />
            </span>
          </label>
          <button
            type="button"
            onClick={() => setSearch((s) => ({ ...s, from: s.to, to: s.from }))}
            aria-label="Swap from and to"
            className="absolute right-4 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border bg-card text-muted-foreground shadow-soft transition-colors hover:border-primary/40 hover:text-primary"
          >
            <ArrowUpDown className="h-4 w-4" />
          </button>
        </div>
        <div className="flex flex-col gap-2 border-t bg-muted/30 p-2 sm:flex-row">
          <label
            htmlFor={`${id}-date`}
            className="flex flex-1 cursor-text items-center gap-3 rounded-xl px-3 py-1.5 transition-colors focus-within:bg-card"
          >
            <Calendar className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className={fieldLabel}>
                When <span className="font-normal normal-case tracking-normal">(optional)</span>
              </span>
              <input
                id={`${id}-date`}
                type="date"
                min={today}
                value={search.date}
                onChange={(e) => setSearch({ ...search, date: e.target.value })}
                className="w-full bg-transparent text-sm font-medium text-foreground outline-none"
              />
            </span>
          </label>
          <Button type="submit" size="lg" className="h-12 sm:px-6">
            Search rides <ArrowRight />
          </Button>
        </div>
      </form>
      <datalist id={`${id}-places`}>
        {places.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>

      {routes.length > 0 && (
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <span className={cn(fieldLabel, "w-full")}>{routesLabel}</span>
          {routes.map((r) => (
            <button
              key={`${r.from}|${r.to}`}
              type="button"
              onClick={() => navigate(dashboardSearchUrl(r.from, r.to))}
              className="inline-flex items-center gap-1 rounded-full border bg-card px-3 py-1 text-sm font-medium transition-colors hover:border-primary/40 hover:text-primary"
            >
              {r.from} <ArrowRight className="h-3 w-3 text-muted-foreground" aria-label="to" /> {r.to}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default RideSearchForm;
