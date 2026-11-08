import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { format, formatDistanceToNowStrict } from "date-fns";
import { Loader2, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { apiError } from "./adminApi";

/** Loads data for a page; `reload` re-runs it, `silent` reloads keep the current data on screen. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadRef = useRef(load);
  loadRef.current = load;

  const reload = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      setData(await loadRef.current());
    } catch (e) {
      setError(apiError(e, "Couldn't load this page"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, setData, loading, error, reload };
}

export const money = (n?: number | null) =>
  `₹${Math.round(n ?? 0).toLocaleString("en-IN")}`;

export const when = (iso?: string | null) => (iso ? format(new Date(iso), "d MMM yyyy, h:mm a") : "—");
export const day = (iso?: string | null) => (iso ? format(new Date(iso), "d MMM, h:mm a") : "—");
export const ago = (iso?: string | null) => (iso ? `${formatDistanceToNowStrict(new Date(iso))} ago` : "—");

export const initials = (name?: string) =>
  (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

export const roleMeta: Record<string, { label: string; variant: "danger" | "brand" | "muted" }> = {
  ROLE_ADMIN: { label: "Admin", variant: "danger" },
  ROLE_DRIVER: { label: "Driver", variant: "brand" },
  ROLE_PASSENGER: { label: "Passenger", variant: "muted" },
};

export const RoleBadge = ({ role }: { role?: string }) => {
  const meta = roleMeta[role ?? ""] ?? { label: role ?? "Unknown", variant: "muted" as const };
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
};

export const Avatar = ({ name, className }: { name?: string; className?: string }) => (
  <span
    className={cn(
      "flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary",
      className,
    )}
  >
    {initials(name)}
  </span>
);

/** Page title row used by every admin section. */
export const AdminPage = ({
  title,
  description,
  actions,
  onRefresh,
  refreshing,
  meta,
  children,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
  /** Small status line under the description, e.g. "Updated 10:31 PM". */
  meta?: ReactNode;
  children: ReactNode;
}) => (
  <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-display text-xl font-bold sm:text-2xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        {meta && <div className="mt-2 text-xs text-muted-foreground">{meta}</div>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {actions}
        {onRefresh && (
          <Button variant="outline" size="sm" onClick={onRefresh} disabled={refreshing}>
            <RefreshCw className={cn(refreshing && "animate-spin")} /> Refresh
          </Button>
        )}
      </div>
    </div>
    {children}
  </div>
);

export const Panel = ({
  title,
  action,
  className,
  bodyClassName,
  children,
}: {
  title?: ReactNode;
  action?: ReactNode;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}) => (
  <section className={cn("surface overflow-hidden", className)}>
    {(title || action) && (
      <div className="flex items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
        {typeof title === "string" ? <h2 className="font-display text-base font-bold">{title}</h2> : title}
        {action}
      </div>
    )}
    <div className={bodyClassName}>{children}</div>
  </section>
);

export const SearchInput = ({
  value,
  onChange,
  placeholder,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  className?: string;
}) => (
  <div className={cn("relative w-full sm:w-72", className)}>
    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
    <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="h-9 pl-9" aria-label={placeholder} />
  </div>
);

/** Segmented filter with counts: All 12 | Upcoming 8 | Live 1 … */
export function FilterPills<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; count?: number }[];
}) {
  return (
    <div className="-mx-1 flex max-w-full gap-1 overflow-x-auto px-1 pb-1 sm:pb-0" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors",
            value === o.value ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          {o.label}
          {o.count != null && (
            <span
              className={cn(
                "rounded-full px-1.5 text-[11px] font-semibold tabular-nums",
                value === o.value ? "bg-primary/15" : "bg-muted",
              )}
            >
              {o.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

export const Toolbar = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col gap-3 border-b p-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">{children}</div>
);

export const LoadingRows = ({ rows = 6 }: { rows?: number }) => (
  <div className="divide-y" aria-label="Loading">
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="flex animate-pulse items-center gap-4 px-4 py-4">
        <div className="h-9 w-9 rounded-full bg-muted" />
        <div className="h-4 flex-1 rounded bg-muted" />
        <div className="hidden h-4 w-32 rounded bg-muted sm:block" />
      </div>
    ))}
  </div>
);

export const EmptyRows = ({ title, hint }: { title: string; hint?: string }) => (
  <div className="px-4 py-12 text-center">
    <p className="font-medium">{title}</p>
    {hint && <p className="mt-1 text-sm text-muted-foreground">{hint}</p>}
  </div>
);

export const ErrorRows = ({ message, onRetry }: { message: string; onRetry: () => void }) => (
  <div className="px-4 py-12 text-center">
    <p className="font-medium text-destructive">{message}</p>
    <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
      Try again
    </Button>
  </div>
);

/**
 * Confirmation for anything that changes the platform. With `withReason`, the admin can say why
 * (sent to the people affected).
 */
export const ConfirmAction = ({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive,
  withReason,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  withReason?: boolean;
  onConfirm: (reason: string) => Promise<void>;
}) => {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setReason("");
  }, [open]);
  return (
    <AlertDialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3 text-sm text-muted-foreground">{description}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {withReason && (
          <div className="space-y-2">
            <Label htmlFor="admin-reason">Reason (sent to the people affected)</Label>
            <Textarea
              id="admin-reason"
              rows={3}
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="For example: the driver's car broke down"
            />
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Keep it</AlertDialogCancel>
          <Button
            variant={destructive ? "destructive" : "default"}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm(reason.trim());
                onOpenChange(false);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy && <Loader2 className="animate-spin" />}
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

/** Small key/value line used in detail sheets. */
export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="min-w-0">
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="mt-0.5 truncate text-sm font-medium">{children}</dd>
  </div>
);

/** Tiny trend line for a metric card: solid stroke, flat translucent fill (no gradient). */
export const Sparkline = ({ values, className, color = "primary" }: { values: number[]; className?: string; color?: string }) => {
  const max = Math.max(...values, 0);
  if (values.length < 2 || max === 0) return <div className={cn("h-9", className)} />;
  const w = 100;
  const h = 32;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 2 - (v / max) * (h - 6)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className={cn("h-9 w-full", className)} aria-hidden>
      <path d={`${line} L${w},${h} L0,${h} Z`} fill={`hsl(var(--${color}) / 0.12)`} />
      <path d={line} fill="none" stroke={`hsl(var(--${color}))`} strokeWidth={1.75} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
};

export const Meter = ({ value, className }: { value: number; className?: string }) => (
  <div className={cn("h-2 overflow-hidden rounded-full bg-primary/15", className)} aria-hidden>
    <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
  </div>
);

export const Stat = ({
  label,
  value,
  hint,
  icon: Icon,
  tone = "primary",
  footer,
  to,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon: React.ComponentType<{ className?: string }>;
  tone?: "primary" | "success" | "warning" | "info" | "danger" | "secondary";
  /** A sparkline or meter under the number. */
  footer?: ReactNode;
  to?: string;
}) => {
  const tones = {
    primary: "text-primary",
    success: "text-success",
    warning: "text-warning",
    info: "text-info",
    danger: "text-destructive",
    secondary: "text-secondary",
  };
  // Compact tile: a label line, the number with its trend beside it, one line of context.
  const body = (
    <>
      <div className="flex items-center gap-1.5 text-muted-foreground">
        <Icon className={cn("h-3.5 w-3.5 shrink-0", tones[tone])} />
        <p className="truncate text-xs font-medium">{label}</p>
      </div>
      <div className={cn("mt-2 flex items-end justify-between gap-3", footer && "min-h-8")}>
        <p className="text-xl font-semibold leading-none tabular-nums">{value}</p>
        {footer && <div className="w-16 shrink-0 sm:w-20">{footer}</div>}
      </div>
      {hint && (
        <p className="mt-2 truncate text-xs text-muted-foreground" title={typeof hint === "string" ? hint : undefined}>
          {hint}
        </p>
      )}
    </>
  );
  return to ? (
    <Link to={to} className="surface block min-w-0 px-4 py-3 transition-colors hover:border-primary/30">
      {body}
    </Link>
  ) : (
    <div className="surface min-w-0 px-4 py-3">{body}</div>
  );
};
