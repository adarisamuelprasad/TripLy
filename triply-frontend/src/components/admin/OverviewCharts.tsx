import React from "react";
import { BarChart3 } from "lucide-react";
import { AdminUser as User } from "@/admin/adminApi";
import { Ride } from "@/services/rideService";
import EmptyState from "@/components/common/EmptyState";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from "recharts";

// Theme tokens resolve per light/dark mode, so charts follow the active theme.
export const token = (name: string) => `hsl(var(--${name}))`;

const ROLE_COLORS: Record<string, string> = {
  Passenger: token("primary"),
  Driver: token("secondary"),
  Admin: token("warning"),
};

export const axisProps = {
  tick: { fill: token("muted-foreground"), fontSize: 12 },
  axisLine: { stroke: token("border") },
  tickLine: false,
};

export const tooltipProps = {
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

export const ChartCard = ({ title, description, className, children }: { title: string; description?: string; className?: string; children: React.ReactNode }) => (
  <div className={`surface p-5 ${className ?? ""}`}>
    <div className="mb-4">
      <h3 className="font-display text-base font-bold text-foreground">{title}</h3>
      {description && <p className="text-xs text-muted-foreground">{description}</p>}
    </div>
    {children}
  </div>
);

const NoData = () => <EmptyState className="h-[240px] border-0 bg-transparent py-6" icon={BarChart3} title="No data yet" />;

/** Accounts by role, as a donut with a legend. */
export const RolesCard = ({ users, className }: { users: User[]; className?: string }) => {
  const counts = users.reduce(
    (acc, user) => {
      const role = user.role === "ROLE_ADMIN" ? "Admin" : user.role === "ROLE_DRIVER" ? "Driver" : "Passenger";
      acc[role] = (acc[role] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );
  const data = Object.keys(counts).map((role) => ({ name: role, value: counts[role] }));
  return (
    <ChartCard title="Who uses TripLy" description="Accounts by role" className={className}>
      {data.length === 0 ? (
        <NoData />
      ) : (
        <div className="flex items-center gap-6">
          <div className="h-[140px] w-[140px] shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data} cx="50%" cy="50%" innerRadius={42} outerRadius={64} paddingAngle={3} dataKey="value" stroke={token("card")} strokeWidth={2}>
                  {data.map((entry) => (
                    <Cell key={entry.name} fill={ROLE_COLORS[entry.name] ?? token("muted-foreground")} />
                  ))}
                </Pie>
                <Tooltip {...tooltipProps} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="flex-1 space-y-2">
            {data.map((entry) => (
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
  );
};

/** Top destinations by rides offered. */
export const DestinationsCard = ({ rides, className }: { rides: Ride[]; className?: string }) => {
  const top = Object.entries(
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
    <ChartCard title="Popular destinations" description="Top 5 by rides offered" className={className}>
      {top.length === 0 ? (
        <NoData />
      ) : (
        <ol className="space-y-3">
          {top.map(([dest, count], i) => (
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
                <div className="h-full rounded-full bg-primary" style={{ width: `${(count / top[0][1]) * 100}%` }} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </ChartCard>
  );
};
