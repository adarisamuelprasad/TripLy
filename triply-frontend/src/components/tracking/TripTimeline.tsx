import { Check, Flag, MapPin, Navigation } from "lucide-react";
import { TripStatus } from "@/services/trackingService";
import { cn } from "@/lib/utils";

interface Step {
  key: string;
  label: string;
  detail?: string | null;
  icon: React.ElementType;
}

interface TripTimelineProps {
  status: TripStatus;
  source: string;
  destination: string;
  scheduledAt?: Date | null;
  startedAt?: Date | null;
  completedAt?: Date | null;
  arrival?: Date | null;
}

const time = (d?: Date | null) =>
  d ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : null;

/** Vertical progress of a trip: scheduled → on the way → arrived. */
const TripTimeline = ({ status, source, destination, scheduledAt, startedAt, completedAt, arrival }: TripTimelineProps) => {
  const reached = status === "COMPLETED" ? 3 : status === "IN_PROGRESS" ? 2 : 1;

  const steps: Step[] = [
    {
      key: "scheduled",
      label: "Trip scheduled",
      detail: scheduledAt
        ? `Departs ${scheduledAt.toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`
        : null,
      icon: Check,
    },
    {
      key: "pickup",
      label: `Left ${source}`,
      detail: startedAt ? `Started at ${time(startedAt)}` : "Waiting for the driver to start",
      icon: MapPin,
    },
    {
      key: "enroute",
      label: "On the way",
      detail:
        status === "IN_PROGRESS" && arrival
          ? `Arriving around ${time(arrival)}`
          : status === "COMPLETED"
            ? "Journey completed"
            : null,
      icon: Navigation,
    },
    {
      key: "arrived",
      label: `Arrived at ${destination}`,
      detail: completedAt ? `Dropped off at ${time(completedAt)}` : null,
      icon: Flag,
    },
  ];

  const stepState = (i: number) => {
    // index: 0 scheduled, 1 pickup, 2 en route, 3 arrived
    const done = i === 0 || (i === 1 && reached >= 2) || (i === 2 && reached >= 3) || (i === 3 && reached >= 3);
    const current = !done && ((i === 1 && reached === 1) || (i === 2 && reached === 2));
    return { done, current };
  };

  return (
    <ol className="relative space-y-5">
      {steps.map((s, i) => {
        const { done, current } = stepState(i);
        return (
          <li key={s.key} className="relative flex gap-3.5">
            {i < steps.length - 1 && (
              <span
                className={cn(
                  "absolute left-[15px] top-8 h-[calc(100%-4px)] w-0.5 rounded-full",
                  done ? "bg-primary" : "bg-border",
                )}
                aria-hidden
              />
            )}
            <span
              className={cn(
                "relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
                done && "border-primary bg-primary text-primary-foreground",
                current && "border-primary bg-primary/10 text-primary",
                !done && !current && "border-border bg-card text-muted-foreground",
              )}
            >
              {current && <span className="absolute inset-0 animate-ping rounded-full bg-primary/20" />}
              <s.icon className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0 pt-1">
              <p className={cn("text-sm font-semibold", done || current ? "text-foreground" : "text-muted-foreground")}>
                {s.label}
              </p>
              {s.detail && <p className="mt-0.5 text-xs text-muted-foreground">{s.detail}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
};

export default TripTimeline;
