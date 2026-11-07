import { Armchair } from "lucide-react";
import { Booking } from "@/services/bookingService";
import { cn } from "@/lib/utils";

type SeatState = "CONFIRMED" | "APPROVED" | "PENDING" | "FREE";

const seatStyle: Record<SeatState, { cls: string; label: string }> = {
  CONFIRMED: { cls: "border-primary bg-primary text-primary-foreground", label: "Confirmed" },
  APPROVED: { cls: "border-primary/40 bg-primary/10 text-primary", label: "Awaiting payment" },
  PENDING: { cls: "border-dashed border-warning bg-warning/10 text-warning", label: "Requested" },
  FREE: { cls: "border-dashed border-border text-muted-foreground/60", label: "Free" },
};

export const HELD = ["CONFIRMED", "APPROVED", "PENDING"];

/** Seats held on a ride by its bookings, plus the ride's free seats, gives the car's offered capacity. */
export const seatsFor = (availableSeats: number, bookings: Booking[]) => {
  const seats: { state: SeatState; name?: string }[] = [];
  (["CONFIRMED", "APPROVED", "PENDING"] as const).forEach((state) =>
    bookings
      .filter((b) => b.status === state)
      .forEach((b) => {
        for (let i = 0; i < b.seatsBooked; i++) seats.push({ state, name: b.passenger?.name });
      }),
  );
  for (let i = 0; i < Math.max(0, availableSeats); i++) seats.push({ state: "FREE" });
  return seats;
};

/** One chair per offered seat, coloured by who holds it. */
const SeatMap = ({ availableSeats, bookings, className }: { availableSeats: number; bookings: Booking[]; className?: string }) => {
  const seats = seatsFor(availableSeats, bookings);
  const counts = seats.reduce<Record<string, number>>((acc, s) => ({ ...acc, [s.state]: (acc[s.state] ?? 0) + 1 }), {});
  return (
    <div className={className}>
      <ul className="flex flex-wrap gap-2" aria-label="Seats on this ride">
        {seats.map((s, i) => (
          <li
            key={i}
            title={s.name ? `${s.name} · ${seatStyle[s.state].label}` : seatStyle[s.state].label}
            className={cn("flex h-11 w-11 items-center justify-center rounded-xl border-2", seatStyle[s.state].cls)}
          >
            <Armchair className="h-5 w-5" aria-hidden />
            <span className="sr-only">
              {seatStyle[s.state].label}
              {s.name ? `, ${s.name}` : ""}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {(Object.keys(seatStyle) as SeatState[])
          .filter((k) => counts[k])
          .map((k) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <span className={cn("h-2.5 w-2.5 rounded-sm border-2", seatStyle[k].cls)} aria-hidden />
              {counts[k]} {seatStyle[k].label.toLowerCase()}
            </span>
          ))}
      </p>
    </div>
  );
};

export default SeatMap;
