import { format, isToday, isTomorrow } from "date-fns";

/** "Today", "Tomorrow" or "Mon 10 Nov". */
export const departureDay = (iso: string) => {
  const d = new Date(iso);
  if (isToday(d)) return "Today";
  if (isTomorrow(d)) return "Tomorrow";
  return format(d, "EEE d MMM");
};

export const departureClock = (iso: string) => format(new Date(iso), "h:mm a");

/** "in 45 min", "in 2h 10m", or the day and time once it is more than a day away. */
export const leavesIn = (iso: string, now = Date.now()) => {
  const mins = Math.round((new Date(iso).getTime() - now) / 60000);
  if (mins <= 0) return "Leaving now";
  if (mins < 60) return `Leaves in ${mins} min`;
  if (mins < 24 * 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `Leaves in ${h}h${m ? ` ${m}m` : ""}`;
  }
  return `Leaves ${departureDay(iso)}, ${departureClock(iso)}`;
};

export const initials = (name?: string) =>
  (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

export const seatsLeft = (n: number) => (n === 1 ? "Last seat" : `${n} seats left`);

export const km = (distance?: number) => (distance && distance > 0 ? `${Math.round(distance)} km` : null);
