import React from "react";
import { BarChart3 } from "lucide-react";
import { AdminUser as User } from "@/admin/adminApi";
import { Ride } from "@/services/rideService";
import EmptyState from "@/components/common/EmptyState";
import { ResponsiveContainer, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, AreaChart, Area } from "recharts";

interface AnalyticsTabProps {
  users: User[];
  rides: Ride[];
}

// Theme tokens resolve per light/dark mode, so charts follow the active theme.
const token = (name: string) => `hsl(var(--${name}))`;

const ROLE_COLORS: Record<string, string> = {
  Passenger: token("primary"),
  Driver: token("secondary"),
  Admin: token("warning"),
};

const axisProps = {
  tick: { fill: token("muted-foreground"), fontSize: 12 },
  axisLine: { stroke: token("border") },
  tickLine: false,
};

const tooltipProps = {
  contentStyle: {
    backgroundColor: token("popover"),
    border: `1px solid ${token("border")}`,
    borderRadius: 10,
    boxShadow: "var(--shadow-elevated)",
    color: token("popover-foreground"),
    fontSize: 12,
  },
  labelStyle: { color: token("muted-foreground"), marginBottom: 4 },
  itemStyle: { color: token("popover-foreground") },
};

const ChartCard = ({ title, description, className, children }: { title: string; description?: string; className?: string; children: React.ReactNode }) => (
  <div className={`surface p-5 ${className ?? ""}`}>
    <div className="mb-4">
      <h3 className="font-display text-base font-bold text-foreground">{title}</h3>
      {description && <p className="text-xs text-muted-foreground">{description}</p>}
    </div>
    {children}
  </div>
);

const NoData = () => <EmptyState className="h-[240px] border-0 bg-transparent py-6" icon={BarChart3} title="No data yet" />;

/**
 * Charts for the admin overview. The headline numbers live in the overview's own cards
 * (from the server's totals), so this only draws trends: rides over time, who uses TripLy, where people go.
 */
const AnalyticsTab: React.FC<AnalyticsTabProps> = ({ users, rides }) => {
  const userRoles = users.reduce(
    (acc, user) => {
      const role = user.role === "ROLE_ADMIN" ? "Admin" : user.role === "ROLE_DRIVER" ? "Driver" : "Passenger";
      acc[role] = (acc[role] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );
  const userRoleData = Object.keys(userRoles).map((role) => ({ name: role, value: userRoles[role] }));

  const ridesPerDay = rides.reduce(
    (acc, ride) => {
      const d = new Date(ride.departureTime);
      if (!isNaN(d.getTime())) {
        const key = d.toISOString().slice(0, 10);
        acc[key] = (acc[key] || 0) + 1;
      }
      return acc;
    },
    {} as Record<string, number>,
  );
  const ridesData = Object.keys(ridesPerDay)
    .sort()
    .map((key) => ({ date: new Date(key).toLocaleDateString([], { day: "numeric", month: "short" }), rides: ridesPerDay[key] }));

  const topDestinations = Object.entries(
    rides.reduce(
      (acc, ride) => {
        acc[ride.destination] = (acc[ride.destination] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>,
    ),
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
      <ChartCard title="Ride activity" description="Rides by departure date" className="lg:col-span-2 xl:col-span-1">
        {ridesData.length === 0 ? (
          <NoData />
        ) : (
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={ridesData} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={token("border")} vertical={false} />
                <XAxis dataKey="date" {...axisProps} />
                <YAxis allowDecimals={false} {...axisProps} axisLine={false} />
                <Tooltip {...tooltipProps} cursor={{ stroke: token("border") }} />
                <Area type="monotone" dataKey="rides" name="Rides" stroke={token("primary")} strokeWidth={2} fill={token("primary")} fillOpacity={0.15} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </ChartCard>

      <ChartCard title="Who uses TripLy" description="Accounts by role">
        {userRoleData.length === 0 ? (
          <NoData />
        ) : (
          <div className="flex items-center gap-6">
            <div className="h-[160px] w-[160px] shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={userRoleData} cx="50%" cy="50%" innerRadius={48} outerRadius={72} paddingAngle={3} dataKey="value" stroke={token("card")} strokeWidth={2}>
                    {userRoleData.map((entry) => (
                      <Cell key={entry.name} fill={ROLE_COLORS[entry.name] ?? token("muted-foreground")} />
                    ))}
                  </Pie>
                  <Tooltip {...tooltipProps} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="flex-1 space-y-2">
              {userRoleData.map((entry) => (
                <li key={entry.name} className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: ROLE_COLORS[entry.name] }} />
                    {entry.name}
                  </span>
                  <span className="font-medium text-foreground">{entry.value}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </ChartCard>

      <ChartCard title="Popular destinations" description="Top 5 by rides offered">
        {topDestinations.length === 0 ? (
          <NoData />
        ) : (
          <ol className="space-y-3.5">
            {topDestinations.map(([dest, count], i) => {
              const pct = (count / rides.length) * 100;
              return (
                <li key={dest}>
                  <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-semibold text-muted-foreground">{i + 1}</span>
                      <span className="truncate font-medium text-foreground">{dest}</span>
                    </span>
                    <span className="shrink-0 text-muted-foreground">
                      {count} ride{count > 1 ? "s" : ""}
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
  );
};

export default AnalyticsTab;
