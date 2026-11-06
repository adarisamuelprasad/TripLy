import { Badge, BadgeProps } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const statusVariant: Record<string, BadgeProps["variant"]> = {
  PENDING: "warning",
  ACCEPTED: "info",
  CONFIRMED: "success",
  APPROVED: "success",
  COMPLETED: "success",
  SUCCESS: "success",
  PAID: "success",
  TRANSFERRED: "success",
  REFUNDED: "info",
  ACTIVE: "brand",
  SCHEDULED: "brand",
  ONGOING: "info",
  IN_PROGRESS: "info",
  STARTED: "info",
  REJECTED: "danger",
  EXPIRED: "muted",
  UNPAID: "warning",
  CANCELLED: "danger",
  FAILED: "danger",
  BLOCKED: "danger",
};

/** Colored pill for booking/ride/payment statuses. Unknown statuses render muted. */
const StatusBadge = ({ status, className }: { status?: string | null; className?: string }) => {
  const key = (status || "UNKNOWN").toUpperCase();
  const label = key.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
  return (
    <Badge variant={statusVariant[key] ?? "muted"} className={cn("font-medium", className)}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label}
    </Badge>
  );
};

export default StatusBadge;
