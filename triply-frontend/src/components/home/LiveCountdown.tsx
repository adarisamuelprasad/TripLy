import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { leavesIn } from "./rideFormat";

/** "Leaves in 1h 46m" pill with a live dot, refreshed every 30 seconds. */
const LiveCountdown = ({ iso, label, className }: { iso: string; label?: string; className?: string }) => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 rounded-full border bg-card/95 px-3 py-1.5 text-xs font-semibold shadow-soft backdrop-blur",
        className,
      )}
    >
      <span className="relative flex h-2 w-2" aria-hidden>
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
      </span>
      {label ?? leavesIn(iso, now)}
    </div>
  );
};

export default LiveCountdown;
