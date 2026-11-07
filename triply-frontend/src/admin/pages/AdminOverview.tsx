import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  Car,
  CheckCircle2,
  Clock,
  Radio,
  Star,
  Ticket,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import AnalyticsTab from "@/components/admin/AnalyticsTab";
import { adminApi, Overview } from "../adminApi";
import { AdminPage, ago, EmptyRows, ErrorRows, LoadingRows, money, Panel, Stat, useLoad } from "../kit";
import { cn } from "@/lib/utils";

const attentionIcon: Record<string, React.ComponentType<{ className?: string }>> = {
  UNVERIFIED_DRIVER: UserCheck,
  BLOCKED_USER: Ban,
  PENDING_SOON: Clock,
  STALE_TRIP: Radio,
};
const recentIcon: Record<string, React.ComponentType<{ className?: string }>> = {
  SIGNUP: UserPlus,
  BOOKING: Ticket,
  PAYMENT: Wallet,
  RIDE: Car,
  REVIEW: Star,
};

const linkFor = (x: { userId?: number; rideId?: number; bookingId?: number }) =>
  x.bookingId ? `/admin/bookings?open=${x.bookingId}` : x.rideId ? `/admin/rides?open=${x.rideId}` : x.userId ? `/admin/users?open=${x.userId}` : null;

const STATUS_COLORS: Record<string, string> = {
  PENDING: "bg-warning",
  APPROVED: "bg-info",
  CONFIRMED: "bg-primary",
  COMPLETED: "bg-success",
  REJECTED: "bg-destructive/70",
  CANCELLED: "bg-muted-foreground/50",
  EXPIRED: "bg-muted-foreground/30",
};

const AdminOverview = () => {
  const { data, loading, error, reload } = useLoad(async () => {
    const [overview, users, rides] = await Promise.all([adminApi.overview(), adminApi.users(), adminApi.rides()]);
    return { overview, users, rides };
  });
  const o: Overview | undefined = data?.overview;

  return (
    <AdminPage
      title="Overview"
      description="Everything happening on TripLy right now, and what needs you."
      onRefresh={() => reload(true)}
      refreshing={loading}
    >
      {error ? (
        <Panel>
          <ErrorRows message={error} onRetry={() => reload()} />
        </Panel>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {loading || !o ? (
              Array.from({ length: 5 }, (_, i) => <div key={i} className="surface h-[118px] animate-pulse" />)
            ) : (
              <>
                <Stat label="Users" value={o.users.total} icon={Users} hint={`+${o.users.newThisWeek} this week · ${o.users.drivers} drivers`} />
                <Stat label="Live trips" value={o.rides.live} icon={Radio} tone="success" hint={`${o.rides.upcoming} upcoming rides`} />
                <Stat
                  label="Requests waiting"
                  value={o.bookings.byStatus.PENDING ?? 0}
                  icon={Clock}
                  tone="warning"
                  hint={`${o.bookings.byStatus.APPROVED ?? 0} accepted, not yet paid`}
                />
                <Stat label="Collected" value={money(o.payments.collected)} icon={Wallet} tone="info" hint={`${money(o.payments.pendingCash)} cash due at pickup`} />
                <Stat label="Refunded" value={money(o.payments.refunded)} icon={Ticket} tone="secondary" hint={`${o.rides.cancelled} ride${o.rides.cancelled === 1 ? "" : "s"} cancelled`} />
              </>
            )}
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Panel title="Needs attention" bodyClassName="divide-y">
              {loading || !o ? (
                <LoadingRows rows={4} />
              ) : o.attention.length === 0 ? (
                <p className="flex items-center gap-2 px-5 py-6 text-sm text-muted-foreground">
                  <CheckCircle2 className="h-4 w-4 text-success" /> Nothing needs you right now.
                </p>
              ) : (
                o.attention.map((a, i) => {
                  const Icon = attentionIcon[a.kind] ?? AlertTriangle;
                  const to = linkFor(a);
                  const body = (
                    <>
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-warning/10 text-warning">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="flex-1 text-sm">{a.text}</span>
                      {to && <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
                    </>
                  );
                  return to ? (
                    <Link key={i} to={to} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-muted/50">
                      {body}
                    </Link>
                  ) : (
                    <div key={i} className="flex items-center gap-3 px-5 py-3">
                      {body}
                    </div>
                  );
                })
              )}
            </Panel>

            <Panel title="Recent activity" bodyClassName="max-h-[420px] overflow-y-auto">
              {loading || !o ? (
                <LoadingRows rows={5} />
              ) : o.recent.length === 0 ? (
                <EmptyRows title="No activity yet" />
              ) : (
                <ol className="relative px-5 py-4">
                  {o.recent.map((r, i) => {
                    const Icon = recentIcon[r.kind] ?? Clock;
                    const to = linkFor(r);
                    return (
                      <li key={i} className="relative flex gap-3 pb-4 last:pb-0">
                        {i < o.recent.length - 1 && <span className="absolute left-[15px] top-8 h-[calc(100%-24px)] w-px bg-border" aria-hidden />}
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0 flex-1 pt-1">
                          {to ? (
                            <Link to={to} className="text-sm hover:text-primary hover:underline">
                              {r.text}
                            </Link>
                          ) : (
                            <p className="text-sm">{r.text}</p>
                          )}
                          <p className="text-xs text-muted-foreground">{ago(r.at)}</p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </Panel>
          </div>

          {o && (
            <Panel title="Bookings by status" className="mt-6" bodyClassName="p-5">
              {o.bookings.total === 0 ? (
                <p className="text-sm text-muted-foreground">No bookings yet.</p>
              ) : (
                <>
                  <div className="flex h-3 overflow-hidden rounded-full bg-muted" aria-hidden>
                    {Object.entries(o.bookings.byStatus)
                      .filter(([, n]) => n > 0)
                      .map(([s, n]) => (
                        <div key={s} className={cn(STATUS_COLORS[s] ?? "bg-muted-foreground")} style={{ width: `${(n / o.bookings.total) * 100}%` }} />
                      ))}
                  </div>
                  <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                    {Object.entries(o.bookings.byStatus).map(([s, n]) => (
                      <li key={s}>
                        <Link to={`/admin/bookings?status=${s}`} className="inline-flex items-center gap-2 hover:text-primary">
                          <span className={cn("h-2.5 w-2.5 rounded-sm", STATUS_COLORS[s] ?? "bg-muted-foreground")} />
                          <span className="text-muted-foreground">{s.charAt(0) + s.slice(1).toLowerCase()}</span>
                          <span className="font-semibold tabular-nums">{n}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Panel>
          )}

          {data && (
            <div className="mt-6">
              <AnalyticsTab users={data.users} rides={data.rides} />
            </div>
          )}
        </>
      )}
    </AdminPage>
  );
};

export default AdminOverview;
