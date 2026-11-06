import React from 'react';
import { IndianRupee, Armchair, TrendingUp, MapPin, BarChart3 } from 'lucide-react';
import { User } from "@/services/adminService";
import { Ride } from "@/services/rideService";
import { Booking } from "@/services/bookingService";
import StatCard from "@/components/common/StatCard";
import EmptyState from "@/components/common/EmptyState";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  AreaChart,
  Area
} from 'recharts';

interface AnalyticsTabProps {
  users: User[];
  rides: Ride[];
  bookings: Booking[];
}

// Theme tokens resolve per light/dark mode, so charts follow the active theme.
const token = (name: string) => `hsl(var(--${name}))`;

const ROLE_COLORS: Record<string, string> = {
  Passenger: token('primary'),
  Driver: token('secondary'),
  Admin: token('warning'),
};

const STATUS_COLORS: Record<string, string> = {
  CONFIRMED: token('success'),
  COMPLETED: token('success'),
  APPROVED: token('info'),
  ACCEPTED: token('info'),
  PENDING: token('warning'),
  CANCELLED: token('destructive'),
  REJECTED: token('destructive'),
};

const axisProps = {
  tick: { fill: token('muted-foreground'), fontSize: 12 },
  axisLine: { stroke: token('border') },
  tickLine: false,
};

const tooltipProps = {
  contentStyle: {
    backgroundColor: token('popover'),
    border: `1px solid ${token('border')}`,
    borderRadius: 10,
    boxShadow: 'var(--shadow-elevated)',
    color: token('popover-foreground'),
    fontSize: 12,
  },
  labelStyle: { color: token('muted-foreground'), marginBottom: 4 },
  itemStyle: { color: token('popover-foreground') },
};

const ChartCard = ({ title, description, className, children }: { title: string; description?: string; className?: string; children: React.ReactNode }) => (
  <div className={`surface p-5 ${className ?? ''}`}>
    <div className="mb-4">
      <h3 className="font-display text-base font-bold text-foreground">{title}</h3>
      {description && <p className="text-xs text-muted-foreground">{description}</p>}
    </div>
    {children}
  </div>
);

const NoData = () => (
  <EmptyState className="h-[280px] border-0 bg-transparent py-6" icon={BarChart3} title="No data yet" />
);

const AnalyticsTab: React.FC<AnalyticsTabProps> = ({ users, rides, bookings }) => {

  // Process User Data
  const userRoles = users.reduce((acc, user) => {
    const role = user.role === 'ROLE_ADMIN' ? 'Admin' :
      user.role === 'ROLE_DRIVER' ? 'Driver' : 'Passenger';
    acc[role] = (acc[role] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const userRoleData = Object.keys(userRoles).map(role => ({
    name: role,
    value: userRoles[role]
  }));

  // Process Booking Data
  const bookingStatus = bookings.reduce((acc, booking) => {
    const status = booking.status || 'UNKNOWN';
    acc[status] = (acc[status] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const bookingStatusData = Object.keys(bookingStatus).map(status => ({
    name: status.charAt(0) + status.slice(1).toLowerCase(),
    key: status,
    value: bookingStatus[status]
  }));

  // Rides per day (departureTime is an ISO string)
  const ridesPerDay = rides.reduce((acc, ride) => {
    const d = new Date(ride.departureTime);
    if (!isNaN(d.getTime())) {
      const key = d.toISOString().slice(0, 10);
      acc[key] = (acc[key] || 0) + 1;
    }
    return acc;
  }, {} as Record<string, number>);

  const ridesData = Object.keys(ridesPerDay)
    .sort()
    .map(key => ({
      date: new Date(key).toLocaleDateString([], { day: 'numeric', month: 'short' }),
      rides: ridesPerDay[key]
    }));

  // Revenue Estimate (Confirmed Bookings * Seats * Fare)
  const revenue = bookings.reduce((total, booking) => {
    if (booking.status === 'CONFIRMED' && booking.ride) {
      return total + (booking.seatsBooked * (booking.ride.farePerSeat || 0));
    }
    return total;
  }, 0);

  const avgSeats = rides.length > 0
    ? (rides.reduce((acc, r) => acc + (r.availableSeats || 0), 0) / rides.length).toFixed(1)
    : '0';

  const confirmed = bookings.filter(b => b.status === 'CONFIRMED').length;
  const conversion = bookings.length ? `${Math.round((confirmed / bookings.length) * 100)}%` : '—';

  const topDestinations = Object.entries(rides.reduce((acc, ride) => {
    acc[ride.destination] = (acc[ride.destination] || 0) + 1;
    return acc;
  }, {} as Record<string, number>))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Estimated revenue" value={`₹${revenue.toLocaleString('en-IN')}`} icon={IndianRupee} tone="success" hint="From confirmed bookings" />
        <StatCard label="Avg. seats per ride" value={avgSeats} icon={Armchair} tone="info" hint="Available seats average" />
        <StatCard label="Booking confirmation rate" value={conversion} icon={TrendingUp} tone="primary" hint={`${confirmed} of ${bookings.length} confirmed`} />
        <StatCard label="Destinations served" value={new Set(rides.map(r => r.destination)).size} icon={MapPin} tone="secondary" />
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <ChartCard title="Ride activity" description="Rides by departure date" className="lg:col-span-3">
          {ridesData.length === 0 ? <NoData /> : (
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={ridesData} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="ridesFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={token('primary')} stopOpacity={0.35} />
                      <stop offset="100%" stopColor={token('primary')} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={token('border')} vertical={false} />
                  <XAxis dataKey="date" {...axisProps} />
                  <YAxis allowDecimals={false} {...axisProps} axisLine={false} />
                  <Tooltip {...tooltipProps} cursor={{ stroke: token('border') }} />
                  <Area type="monotone" dataKey="rides" name="Rides" stroke={token('primary')} strokeWidth={2} fill="url(#ridesFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>

        <ChartCard title="User distribution" description="Accounts by role" className="lg:col-span-2">
          {userRoleData.length === 0 ? <NoData /> : (
            <>
              <div className="h-[200px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={userRoleData}
                      cx="50%"
                      cy="50%"
                      innerRadius={58}
                      outerRadius={84}
                      paddingAngle={3}
                      dataKey="value"
                      stroke={token('card')}
                      strokeWidth={2}
                    >
                      {userRoleData.map((entry) => (
                        <Cell key={entry.name} fill={ROLE_COLORS[entry.name] ?? token('muted-foreground')} />
                      ))}
                    </Pie>
                    <Tooltip {...tooltipProps} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="mt-4 space-y-2">
                {userRoleData.map((entry) => (
                  <li key={entry.name} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: ROLE_COLORS[entry.name] }} />
                      {entry.name}
                    </span>
                    <span className="font-medium text-foreground">
                      {entry.value} <span className="text-muted-foreground">({Math.round((entry.value / users.length) * 100)}%)</span>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Booking status" description="Current state of all bookings">
          {bookingStatusData.length === 0 ? <NoData /> : (
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={bookingStatusData} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={token('border')} vertical={false} />
                  <XAxis dataKey="name" {...axisProps} />
                  <YAxis allowDecimals={false} {...axisProps} axisLine={false} />
                  <Tooltip {...tooltipProps} cursor={{ fill: token('muted'), opacity: 0.5 }} />
                  <Bar dataKey="value" name="Bookings" radius={[6, 6, 0, 0]} maxBarSize={56}>
                    {bookingStatusData.map((entry) => (
                      <Cell key={entry.key} fill={STATUS_COLORS[entry.key] || token('muted-foreground')} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>

        <ChartCard title="Popular destinations" description="Top 5 by rides offered">
          {topDestinations.length === 0 ? <NoData /> : (
            <ol className="space-y-4">
              {topDestinations.map(([dest, count], i) => {
                const pct = (count / rides.length) * 100;
                return (
                  <li key={dest}>
                    <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-semibold text-muted-foreground">
                          {i + 1}
                        </span>
                        <span className="truncate font-medium text-foreground">{dest}</span>
                      </span>
                      <span className="shrink-0 text-muted-foreground">
                        {count} ride{count > 1 ? 's' : ''} · {pct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </ChartCard>
      </div>
    </div>
  );
};

export default AnalyticsTab;
