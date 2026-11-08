import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { format, isToday, isTomorrow } from "date-fns";
import {
  AlertTriangle,
  ArrowRight,
  Armchair,
  Ban,
  Car,
  CheckCircle2,
  Clock,
  Megaphone,
  Radio,
  Star,
  Ticket,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { HELD } from "@/components/home/SeatMap";
import { axisProps, ChartCard, DestinationsCard, RolesCard, token, tooltipProps } from "@/components/admin/OverviewCharts";
import { adminApi, AdminBooking, AdminRide, Overview } from "../adminApi";
import LiveTripsMap from "../LiveTripsMap";
import { AdminPage, ago, EmptyRows, ErrorRows, LoadingRows, Meter, money, Panel, Sparkline, Stat, useLoad } from "../kit";
import { cn } from "@/lib/utils";

const DAY = 864e5;
const dayKey = (d: Date) => format(d, "yyyy-MM-dd");
/** n consecutive day keys ending today (offset 0) or starting today (forward). */
const days = (n: number, forward = false) =>
  Array.from({ length: n }, (_, i) => dayKey(new Date(Date.now() + (forward ? i : i - (n - 1)) * DAY)));
const countBy = <T,>(items: T[], keyOf: (t: T) => string | null | undefined, weight: (t: T) => number = () => 1) =>
  items.reduce<Record<string, number>>((acc, t) => {
    const k = keyOf(t);
    if (k) acc[k] = (acc[k] ?? 0) + weight(t);
    return acc;
  }, {});
const dayOf = (iso?: string | null) => (iso ? iso.slice(0, 10) : null);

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

const whenLabel = (iso: string) => {
  const d = new Date(iso);
  return isToday(d) ? "Today" : isTomorrow(d) ? "Tomorrow" : format(d, "EEE d MMM");
};

/** The admin's control centre: what's happening now, what leaves soon, what needs a decision. */
const AdminOverview = () => {
  const { data, loading, error, reload } = useLoad(async () => {
    const [overview, users, rides, bookings, payments, live] = await Promise.all([
      adminApi.overview(),
      adminApi.users(),
      adminApi.rides(),
      adminApi.bookings(),
      adminApi.payments(),
      adminApi.liveTrips(),
    ]);
    const now = Date.now();
    const soon = rides.filter((r) => !r.cancelled && Math.abs(new Date(r.departureTime).getTime() - now) < DAY * 1.5).map((r) => r.id);
    const statuses = await adminApi.tripStatuses(soon).catch(() => ({}) as Record<number, string>);
    return { overview, users, rides, bookings, payments, live, statuses, at: new Date() };
  });
  const [, tick] = useState(0);

  // A control centre stays current on its own.
  useEffect(() => {
    const id = setInterval(() => reload(true), 30000);
    const clock = setInterval(() => tick((t) => t + 1), 15000);
    return () => {
      clearInterval(id);
      clearInterval(clock);
    };
  }, [reload]);

  const o: Overview | undefined = data?.overview;

  const derived = useMemo(() => {
    if (!data) return null;
    const now = Date.now();
    const heldBy = countBy(
      data.bookings.filter((b) => HELD.includes(b.status)),
      (b: AdminBooking) => String(b.ride?.id),
      (b) => b.seatsBooked,
    );
    const pendingBy = countBy(
      data.bookings.filter((b) => b.status === "PENDING"),
      (b: AdminBooking) => String(b.ride?.id),
    );
    const upcoming = data.rides.filter((r) => !r.cancelled && new Date(r.departureTime).getTime() > now);
    const offered = upcoming.reduce((s, r) => s + r.availableSeats + (heldBy[r.id] ?? 0), 0);
    const taken = upcoming.reduce((s, r) => s + (heldBy[r.id] ?? 0), 0);

    const live = (r: AdminRide) => data.statuses[r.id] === "IN_PROGRESS";
    const next24 = data.rides
      .filter((r) => !r.cancelled && data.statuses[r.id] !== "COMPLETED")
      .filter((r) => {
        const t = new Date(r.departureTime).getTime();
        return (t > now && t < now + DAY) || live(r);
      })
      .sort((a, b) => a.departureTime.localeCompare(b.departureTime));

    const past14 = days(14);
    const collected = countBy(
      data.payments.filter((p) => p.status === "COMPLETED"),
      (p) => dayOf(p.createdAt),
      (p) => p.amount,
    );
    const refunded = countBy(
      data.payments.filter((p) => p.status === "REFUNDED"),
      (p) => dayOf(p.createdAt),
      (p) => p.amount,
    );
    const money14 = past14.map((d) => ({ day: format(new Date(d), "d MMM"), collected: Math.round(collected[d] ?? 0), refunded: Math.round(refunded[d] ?? 0) }));
    const next14 = days(14, true);
    const departures = countBy(upcoming, (r) => dayOf(r.departureTime));
    const signups = countBy(data.users, (u) => dayOf(u.createdAt));

    return {
      heldBy,
      pendingBy,
      upcoming,
      offered,
      taken,
      fill: offered ? Math.round((taken / offered) * 100) : 0,
      next24,
      live,
      money14,
      collected7: past14.slice(7).reduce((s, d) => s + (collected[d] ?? 0), 0),
      refunded14: money14.reduce((s, d) => s + d.refunded, 0),
      departuresSpark: next14.map((d) => departures[d] ?? 0),
      departures7: next14.slice(0, 7).reduce((s, d) => s + (departures[d] ?? 0), 0),
      signupSpark: past14.map((d) => signups[d] ?? 0),
      moneySpark: past14.map((d) => collected[d] ?? 0),
    };
  }, [data]);

  return (
    <AdminPage
      title="Overview"
      description="What's happening on TripLy right now, what leaves soon and what needs a decision."
      meta={
        data && (
          <span className="inline-flex items-center gap-1.5">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-50" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
            </span>
            Live · updated {ago(data.at.toISOString()).replace("0 seconds ago", "just now")}
          </span>
        )
      }
      onRefresh={() => reload(true)}
      refreshing={loading}
      actions={
        <Button asChild size="sm">
          <Link to="/admin/announcements">
            <Megaphone /> Send announcement
          </Link>
        </Button>
      }
    >
      {error ? (
        <Panel>
          <ErrorRows message={error} onRetry={() => reload()} />
        </Panel>
      ) : (
        <>
          {/* Headline numbers */}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3">
            {loading || !o || !derived ? (
              Array.from({ length: 5 }, (_, i) => <div key={i} className="surface h-[92px] animate-pulse" />)
            ) : (
              <>
                <Stat
                  label="Collected"
                  value={money(o.payments.collected)}
                  icon={Wallet}
                  tone="success"
                  footer={<Sparkline values={derived.moneySpark} color="success" className="h-8" />}
                  hint={`${money(derived.collected7)} in the last 7 days`}
                  to="/admin/payments"
                />
                <Stat
                  label="Seats filled"
                  value={`${derived.fill}%`}
                  icon={Armchair}
                  footer={<Meter value={derived.fill} className="mb-1 h-1.5" />}
                  hint={`${derived.taken} of ${derived.offered} seats, ${derived.upcoming.length} rides`}
                  to="/admin/rides"
                />
                <Stat
                  label="Departures"
                  value={derived.departures7}
                  icon={Car}
                  tone="info"
                  footer={<Sparkline values={derived.departuresSpark} color="info" className="h-8" />}
                  hint="In the next 7 days"
                  to="/admin/rides"
                />
                <Stat
                  label="Requests waiting"
                  value={o.bookings.byStatus.PENDING ?? 0}
                  icon={Clock}
                  tone="warning"
                  footer={<Meter value={o.bookings.total ? ((o.bookings.byStatus.PENDING ?? 0) / o.bookings.total) * 100 : 0} className="mb-1 h-1.5" />}
                  hint={`${o.bookings.byStatus.APPROVED ?? 0} accepted, not yet paid`}
                  to="/admin/bookings?status=PENDING"
                />
                <Stat
                  label="Users"
                  value={o.users.total}
                  icon={Users}
                  tone="secondary"
                  footer={<Sparkline values={derived.signupSpark} color="secondary" className="h-8" />}
                  hint={`+${o.users.newThisWeek} this week, ${o.users.drivers} drivers`}
                  to="/admin/users"
                />
              </>
            )}
          </div>

          {/* Operations: what leaves soon, what's on the road, what needs a decision */}
          <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
            <Panel
              title="Departing in the next 24 hours"
              action={
                <Link to="/admin/rides" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
                  All rides <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              }
            >
              {loading || !derived ? (
                <LoadingRows rows={4} />
              ) : derived.next24.length === 0 ? (
                <EmptyRows title="Nothing leaves in the next 24 hours" hint="New rides show up here as drivers post them." />
              ) : (
                <ul className="divide-y">
                  {derived.next24.map((r) => {
                    const held = derived.heldBy[r.id] ?? 0;
                    const total = held + r.availableSeats;
                    const pending = derived.pendingBy[r.id] ?? 0;
                    return (
                      <li key={r.id}>
                        <Link
                          to={`/admin/rides?open=${r.id}`}
                          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3.5 transition-colors hover:bg-muted/50 sm:grid-cols-[92px_minmax(0,1fr)_150px_auto] sm:px-5"
                        >
                          <div>
                            <p className="text-sm font-bold tabular-nums">{format(new Date(r.departureTime), "h:mm a")}</p>
                            <p className="text-xs text-muted-foreground">{whenLabel(r.departureTime)}</p>
                          </div>
                          <div className="col-span-2 min-w-0 sm:col-span-1">
                            <p className="truncate font-medium">
                              {r.source} <span className="text-muted-foreground">to</span> {r.destination}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {r.driver?.name} · {money(r.farePerSeat)} a seat
                            </p>
                          </div>
                          <div className="col-span-2 sm:col-span-1">
                            <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                              <span>
                                {held} of {total} seats
                              </span>
                              {pending > 0 && <span className="font-medium text-warning">{pending} waiting</span>}
                            </div>
                            <Meter value={total ? (held / total) * 100 : 0} />
                          </div>
                          <div className="row-start-1 justify-self-end sm:row-auto">
                            {derived.live(r) ? (
                              <Badge variant="success">
                                <Radio className="h-3 w-3" /> Live
                              </Badge>
                            ) : (
                              <Badge variant="muted">Scheduled</Badge>
                            )}
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>

            <div className="space-y-6">
              <Panel
                title={
                  <h2 className="flex items-center gap-2 font-display text-base font-bold">
                    <Radio className="h-4 w-4 text-success" /> On the road
                    <span className="rounded-full bg-muted px-2 text-xs font-semibold">{data?.live.length ?? 0}</span>
                  </h2>
                }
                action={
                  <Link to="/admin/trips" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
                    Live trips <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                }
              >
                <Link to="/admin/trips" aria-label="Open live trips">
                  <LiveTripsMap trips={data?.live ?? []} interactive={false} className="h-48" emptyText="No cars on the road" />
                </Link>
              </Panel>

              <Panel
                title={
                  <h2 className="flex items-center gap-2 font-display text-base font-bold">
                    Needs attention
                    {!!o?.attention.length && <span className="rounded-full bg-warning/15 px-2 text-xs font-semibold text-warning">{o.attention.length}</span>}
                  </h2>
                }
                bodyClassName="divide-y"
              >
                {loading || !o ? (
                  <LoadingRows rows={2} />
                ) : o.attention.length === 0 ? (
                  <p className="flex items-center gap-2 px-5 py-5 text-sm text-muted-foreground">
                    <CheckCircle2 className="h-4 w-4 text-success" /> All clear. Nothing needs you right now.
                  </p>
                ) : (
                  o.attention.slice(0, 5).map((a, i) => {
                    const Icon = attentionIcon[a.kind] ?? AlertTriangle;
                    const to = linkFor(a);
                    const body = (
                      <>
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-warning/10 text-warning">
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="flex-1 text-sm">{a.text}</span>
                        {to && <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
                      </>
                    );
                    return to ? (
                      <Link key={i} to={to} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50 sm:px-5">
                        {body}
                      </Link>
                    ) : (
                      <div key={i} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                        {body}
                      </div>
                    );
                  })
                )}
              </Panel>
            </div>
          </div>

          {/* Money and activity */}
          <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
            <ChartCard title="Money, last 14 days" description="Collected per day (cards when paid, cash when the trip ends) and refunds">
              {!derived ? (
                <div className="h-[240px] animate-pulse rounded-lg bg-muted" />
              ) : (
                <>
                  <div className="mb-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                    <span>
                      <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-primary align-middle" />
                      Collected <strong className="tabular-nums">{money(derived.money14.reduce((s, d) => s + d.collected, 0))}</strong>
                    </span>
                    <span>
                      <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-secondary align-middle" />
                      Refunded <strong className="tabular-nums">{money(derived.refunded14)}</strong>
                    </span>
                  </div>
                  <div className="h-[240px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={derived.money14} margin={{ top: 4, right: 4, left: -12, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={token("border")} vertical={false} />
                        <XAxis dataKey="day" {...axisProps} interval="preserveStartEnd" minTickGap={16} />
                        <YAxis {...axisProps} axisLine={false} tickFormatter={(v) => `₹${v}`} width={56} />
                        <Tooltip {...tooltipProps} cursor={{ fill: token("muted"), opacity: 0.5 }} formatter={(v: number) => money(v)} />
                        <Bar dataKey="collected" name="Collected" fill={token("primary")} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                        <Bar dataKey="refunded" name="Refunded" fill={token("secondary")} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </>
              )}
            </ChartCard>

            <Panel title="Recent activity" bodyClassName="max-h-[340px] overflow-y-auto">
              {loading || !o ? (
                <LoadingRows rows={5} />
              ) : o.recent.length === 0 ? (
                <EmptyRows title="No activity yet" />
              ) : (
                <ol className="px-5 py-4">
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

          {/* Mix */}
          {o && data && (
            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2 xl:grid-cols-3">
              <ChartCard title="Bookings by status" description={`${o.bookings.total} bookings in total`}>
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
                    <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                      {Object.entries(o.bookings.byStatus).map(([s, n]) => (
                        <li key={s}>
                          <Link to={`/admin/bookings?status=${s}`} className="flex items-center justify-between gap-2 rounded-md px-1 py-0.5 hover:bg-muted">
                            <span className="flex items-center gap-2 text-muted-foreground">
                              <span className={cn("h-2.5 w-2.5 rounded-sm", STATUS_COLORS[s] ?? "bg-muted-foreground")} />
                              {s === "APPROVED" ? "To pay" : s.charAt(0) + s.slice(1).toLowerCase()}
                            </span>
                            <span className="font-semibold tabular-nums">{n}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </ChartCard>
              <RolesCard users={data.users} />
              <DestinationsCard rides={data.rides.filter((r) => !r.cancelled)} className="lg:col-span-2 xl:col-span-1" />
            </div>
          )}
        </>
      )}
    </AdminPage>
  );
};

export default AdminOverview;
