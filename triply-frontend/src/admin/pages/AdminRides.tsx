import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Ban, Eye, MoreHorizontal, Pencil, Radio } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import StatusBadge from "@/components/common/StatusBadge";
import RouteMap, { rideEnds } from "@/components/home/RouteMap";
import SeatMap, { HELD } from "@/components/home/SeatMap";
import { adminApi, AdminBooking, AdminRide, apiError } from "../adminApi";
import {
  AdminPage,
  Avatar,
  ConfirmAction,
  day,
  EmptyRows,
  ErrorRows,
  Field,
  FilterPills,
  LoadingRows,
  money,
  Panel,
  SearchInput,
  Toolbar,
  useLoad,
  when,
} from "../kit";

type Filter = "UPCOMING" | "LIVE" | "PAST" | "CANCELLED" | "ALL";

const stateOf = (r: AdminRide, status?: string) => {
  if (r.cancelled || status === "CANCELLED") return "CANCELLED";
  if (status === "IN_PROGRESS") return "LIVE";
  if (status === "COMPLETED" || new Date(r.departureTime).getTime() < Date.now()) return "PAST";
  return "UPCOMING";
};

const stateBadge = (s: string) =>
  s === "LIVE" ? (
    <Badge variant="success">
      <Radio className="h-3 w-3" /> Live
    </Badge>
  ) : s === "CANCELLED" ? (
    <Badge variant="danger">Cancelled</Badge>
  ) : s === "PAST" ? (
    <Badge variant="muted">Done</Badge>
  ) : (
    <Badge variant="brand">Upcoming</Badge>
  );

const toLocalInput = (iso: string) => iso.slice(0, 16);

const AdminRides = () => {
  const [params, setParams] = useSearchParams();
  const { data, loading, error, reload } = useLoad(async () => {
    const [rides, bookings] = await Promise.all([adminApi.rides(), adminApi.bookings()]);
    const statuses = await adminApi.tripStatuses(rides.map((r) => r.id)).catch(() => ({}) as Record<number, string>);
    return { rides, bookings, statuses };
  });
  const [filter, setFilter] = useState<Filter>("UPCOMING");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<AdminRide | null>(null);
  const [cancelling, setCancelling] = useState<AdminRide | null>(null);
  const openId = params.get("open") ? Number(params.get("open")) : null;

  const open = (id: number | null) => {
    const next = new URLSearchParams(params);
    if (id == null) next.delete("open");
    else next.set("open", String(id));
    setParams(next, { replace: true });
  };

  const rides = useMemo(() => data?.rides ?? [], [data]);
  const bookingsOf = (rideId: number): AdminBooking[] => (data?.bookings ?? []).filter((b) => b.ride?.id === rideId);
  const state = (r: AdminRide) => stateOf(r, data?.statuses?.[r.id]);

  const counts = rides.reduce<Record<string, number>>((acc, r) => ({ ...acc, [state(r)]: (acc[state(r)] ?? 0) + 1 }), {});
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rides
      .filter((r) => filter === "ALL" || state(r) === filter)
      .filter((r) => !q || [r.source, r.destination, r.driver?.name, String(r.id)].some((v) => v?.toLowerCase().includes(q)))
      .sort((a, b) =>
        filter === "UPCOMING" || filter === "LIVE"
          ? a.departureTime.localeCompare(b.departureTime)
          : b.departureTime.localeCompare(a.departureTime),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rides, filter, query, data]);

  const openRide = rides.find((r) => r.id === openId) ?? null;

  const saveEdit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editing) return;
    const f = new FormData(e.currentTarget);
    try {
      await adminApi.updateRide(editing.id, {
        farePerSeat: Number(f.get("fare")),
        availableSeats: Number(f.get("seats")),
        departureTime: String(f.get("departure")) + ":00",
      });
      toast.success("Ride updated");
      setEditing(null);
      reload(true);
    } catch (err) {
      toast.error(apiError(err, "Couldn't update the ride"));
    }
  };

  return (
    <AdminPage title="Rides" description="Every trip drivers have offered. Change a fare or seats, or cancel a ride for everyone on it." onRefresh={() => reload(true)} refreshing={loading}>
      <Panel>
        <Toolbar>
          <FilterPills<Filter>
            value={filter}
            onChange={setFilter}
            options={[
              { value: "UPCOMING", label: "Upcoming", count: counts.UPCOMING ?? 0 },
              { value: "LIVE", label: "Live", count: counts.LIVE ?? 0 },
              { value: "PAST", label: "Past", count: counts.PAST ?? 0 },
              { value: "CANCELLED", label: "Cancelled", count: counts.CANCELLED ?? 0 },
              { value: "ALL", label: "All", count: rides.length },
            ]}
          />
          <SearchInput value={query} onChange={setQuery} placeholder="Search city, driver or ride ID" />
        </Toolbar>
        {error ? (
          <ErrorRows message={error} onRetry={() => reload()} />
        ) : loading ? (
          <LoadingRows />
        ) : shown.length === 0 ? (
          <EmptyRows title="No rides here" hint="Try another filter." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead className="pl-4">Route</TableHead>
                <TableHead className="hidden md:table-cell">Driver</TableHead>
                <TableHead className="hidden sm:table-cell">Departure</TableHead>
                <TableHead className="hidden lg:table-cell">Seats taken</TableHead>
                <TableHead className="text-right">Fare</TableHead>
                <TableHead className="hidden sm:table-cell">Status</TableHead>
                <TableHead className="w-12 pr-4">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((r) => {
                const held = bookingsOf(r.id).filter((b) => HELD.includes(b.status)).reduce((s, b) => s + b.seatsBooked, 0);
                const s = state(r);
                return (
                  <TableRow key={r.id} className="cursor-pointer" onClick={() => open(r.id)}>
                    <TableCell className="pl-4">
                      <p className="font-medium">
                        {r.source} <span className="text-muted-foreground">to</span> {r.destination}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Ride #{r.id}
                        {r.distanceKm ? ` · ${Math.round(r.distanceKm)} km` : ""}
                      </p>
                    </TableCell>
                    <TableCell className="hidden text-sm md:table-cell">{r.driver?.name}</TableCell>
                    <TableCell className="hidden whitespace-nowrap text-sm text-muted-foreground sm:table-cell">{day(r.departureTime)}</TableCell>
                    <TableCell className="hidden text-sm tabular-nums lg:table-cell">
                      {held} of {held + r.availableSeats}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">{money(r.farePerSeat)}</TableCell>
                    <TableCell className="hidden sm:table-cell">{stateBadge(s)}</TableCell>
                    <TableCell className="pr-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Actions for ride ${r.id}`}>
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                          <DropdownMenuItem onClick={() => open(r.id)}>
                            <Eye className="mr-2 h-4 w-4" /> View ride
                          </DropdownMenuItem>
                          {s === "UPCOMING" && (
                            <>
                              <DropdownMenuItem onClick={() => setEditing(r)}>
                                <Pencil className="mr-2 h-4 w-4" /> Edit fare or seats
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onClick={() => setCancelling(r)} className="text-destructive focus:text-destructive">
                                <Ban className="mr-2 h-4 w-4" /> Cancel ride
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Panel>

      {/* Ride detail */}
      <Sheet open={openId != null} onOpenChange={(o) => !o && open(null)}>
        <SheetContent side="right" className="w-full overflow-y-auto p-0 sm:max-w-xl">
          <SheetTitle className="sr-only">Ride details</SheetTitle>
          <SheetDescription className="sr-only">Route, seats and bookings</SheetDescription>
          {!openRide ? (
            loading ? <LoadingRows /> : <EmptyRows title="Ride not found" />
          ) : (
            (() => {
              const bookings = bookingsOf(openRide.id);
              const s = state(openRide);
              const { from, to } = rideEnds(openRide);
              return (
                <>
                  <RouteMap from={from} to={to} padTop={40} padBottom={32} className="h-56 border-b" />
                  <div className="space-y-6 p-5 sm:p-6">
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Ride #{openRide.id}</p>
                        {stateBadge(s)}
                      </div>
                      <h2 className="mt-1 font-display text-2xl font-bold">
                        {openRide.source} <span className="text-muted-foreground">to</span> {openRide.destination}
                      </h2>
                    </div>
                    <dl className="grid grid-cols-2 gap-4">
                      <Field label="Departure">{when(openRide.departureTime)}</Field>
                      <Field label="Fare">{money(openRide.farePerSeat)} a seat</Field>
                      <Field label="Driver">
                        <Link to={`/admin/users?open=${openRide.driver?.id}`} className="text-primary hover:underline">
                          {openRide.driver?.name}
                        </Link>
                      </Field>
                      <Field label="Car">{[openRide.vehicleModel, openRide.vehiclePlate].filter(Boolean).join(" · ") || "—"}</Field>
                      <Field label="Distance">{openRide.distanceKm ? `${Math.round(openRide.distanceKm)} km` : "—"}</Field>
                      <Field label="Driver phone">{openRide.driver?.phone || "—"}</Field>
                    </dl>
                    <div>
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Seats</p>
                      <SeatMap availableSeats={openRide.availableSeats} bookings={bookings.filter((b) => HELD.includes(b.status))} />
                    </div>
                    <div>
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Bookings ({bookings.length})</p>
                      <div className="divide-y rounded-xl border">
                        {bookings.length === 0 ? (
                          <EmptyRows title="No bookings yet" />
                        ) : (
                          bookings.map((b) => (
                            <Link key={b.id} to={`/admin/bookings?open=${b.id}`} className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-muted/50">
                              <Avatar name={b.passenger?.name} className="h-8 w-8" />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-medium">{b.passenger?.name}</span>
                                <span className="text-xs text-muted-foreground">
                                  #{b.id} · {b.seatsBooked} seat · {money(b.fareAmount)} · {b.paymentMethod || "—"}
                                </span>
                              </span>
                              <StatusBadge status={b.status} />
                            </Link>
                          ))
                        )}
                      </div>
                    </div>
                    {s === "UPCOMING" && (
                      <div className="flex flex-wrap gap-2 border-t pt-5">
                        <Button variant="outline" onClick={() => setEditing(openRide)}>
                          <Pencil /> Edit fare or seats
                        </Button>
                        <Button variant="destructive" onClick={() => setCancelling(openRide)}>
                          <Ban /> Cancel ride
                        </Button>
                      </div>
                    )}
                    {s === "LIVE" && (
                      <Button asChild variant="outline">
                        <Link to="/admin/trips">
                          <Radio /> Watch on Live trips
                        </Link>
                      </Button>
                    )}
                  </div>
                </>
              );
            })()
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit ride #{editing?.id}</DialogTitle>
            <DialogDescription>
              {editing?.source} to {editing?.destination}. Existing bookings keep the fare they were booked at.
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <form onSubmit={saveEdit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="ride-fare">Fare per seat (₹)</Label>
                  <Input id="ride-fare" name="fare" type="number" min={0} step={1} defaultValue={editing.farePerSeat} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ride-seats">Free seats</Label>
                  <Input id="ride-seats" name="seats" type="number" min={0} max={7} defaultValue={editing.availableSeats} required />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="ride-departure">Departure</Label>
                <Input id="ride-departure" name="departure" type="datetime-local" defaultValue={toLocalInput(editing.departureTime)} required />
              </div>
              <DialogFooter className="gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
                <Button type="submit">Save changes</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmAction
        open={!!cancelling}
        onOpenChange={(o) => !o && setCancelling(null)}
        title={`Cancel ride #${cancelling?.id}?`}
        description={
          <>
            <p>
              {cancelling?.source} to {cancelling?.destination}, {day(cancelling?.departureTime)}.
            </p>
            <p>
              Every booking on it is cancelled, card payments are refunded, and the driver and passengers are notified. The ride
              disappears from search. This can't be undone.
            </p>
          </>
        }
        confirmLabel="Cancel ride"
        destructive
        withReason
        onConfirm={async (reason) => {
          if (!cancelling) return;
          try {
            const res = await adminApi.cancelRide(cancelling.id, reason || undefined);
            toast.success(
              `Ride cancelled${res.cancelledBookings ? `: ${res.cancelledBookings} booking${res.cancelledBookings === 1 ? "" : "s"} cancelled, ${money(res.refunded)} refunded` : ""}`,
            );
            reload(true);
          } catch (e) {
            toast.error(apiError(e, "Couldn't cancel the ride"));
          }
        }}
      />
    </AdminPage>
  );
};

export default AdminRides;
