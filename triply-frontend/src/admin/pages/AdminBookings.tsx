import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Ban, Eye, MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import StatusBadge from "@/components/common/StatusBadge";
import { HELD } from "@/components/home/SeatMap";
import { adminApi, AdminBooking, apiError } from "../adminApi";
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

const STATUSES = ["ALL", "PENDING", "APPROVED", "CONFIRMED", "COMPLETED", "CANCELLED", "REJECTED", "EXPIRED"] as const;
type Filter = (typeof STATUSES)[number];
const label = (s: string) => (s === "ALL" ? "All" : s === "APPROVED" ? "Awaiting payment" : s.charAt(0) + s.slice(1).toLowerCase());

const AdminBookings = () => {
  const [params, setParams] = useSearchParams();
  const { data, loading, error, reload } = useLoad(async () => {
    const [bookings, payments] = await Promise.all([adminApi.bookings(), adminApi.payments()]);
    return { bookings, payments };
  });
  const initial = (params.get("status") ?? "ALL") as Filter;
  const [filter, setFilter] = useState<Filter>(STATUSES.includes(initial) ? initial : "ALL");
  const [query, setQuery] = useState("");
  const [cancelling, setCancelling] = useState<AdminBooking | null>(null);
  const openId = params.get("open") ? Number(params.get("open")) : null;

  const open = (id: number | null) => {
    const next = new URLSearchParams(params);
    if (id == null) next.delete("open");
    else next.set("open", String(id));
    setParams(next, { replace: true });
  };

  const bookings = useMemo(() => data?.bookings ?? [], [data]);
  const counts = bookings.reduce<Record<string, number>>((a, b) => ({ ...a, [b.status]: (a[b.status] ?? 0) + 1 }), {});
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^#/, "");
    return bookings
      .filter((b) => filter === "ALL" || b.status === filter)
      .filter((b) => !q || [String(b.id), b.passenger?.name, b.passenger?.email, b.ride?.source, b.ride?.destination, b.ride?.driver?.name].some((v) => v?.toLowerCase().includes(q)))
      .sort((a, b) => b.id - a.id);
  }, [bookings, filter, query]);

  const openBooking = bookings.find((b) => b.id === openId) ?? null;
  const paymentsOf = (id: number) => (data?.payments ?? []).filter((p) => p.booking?.id === id);
  const paidByCard = (b: AdminBooking) => paymentsOf(b.id).some((p) => p.status === "COMPLETED") && b.paymentMethod !== "CASH";

  return (
    <AdminPage title="Bookings" description="Every seat request. Cancel one and any card payment is refunded automatically." onRefresh={() => reload(true)} refreshing={loading}>
      <Panel>
        <Toolbar>
          <FilterPills<Filter>
            value={filter}
            onChange={setFilter}
            options={STATUSES.filter((s) => s === "ALL" || counts[s]).map((s) => ({ value: s, label: label(s), count: s === "ALL" ? bookings.length : counts[s] }))}
          />
          <SearchInput value={query} onChange={setQuery} placeholder="Search #ID, passenger, city or driver" />
        </Toolbar>
        {error ? (
          <ErrorRows message={error} onRetry={() => reload()} />
        ) : loading ? (
          <LoadingRows />
        ) : shown.length === 0 ? (
          <EmptyRows title="No bookings here" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead className="pl-4">Booking</TableHead>
                <TableHead className="hidden md:table-cell">Ride</TableHead>
                <TableHead className="hidden lg:table-cell">Driver</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="hidden sm:table-cell">Status</TableHead>
                <TableHead className="w-12 pr-4">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((b) => (
                <TableRow key={b.id} className="cursor-pointer" onClick={() => open(b.id)}>
                  <TableCell className="pl-4">
                    <div className="flex items-center gap-3">
                      <Avatar name={b.passenger?.name} />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{b.passenger?.name}</p>
                        <p className="text-xs text-muted-foreground">
                          #{b.id} · {b.seatsBooked} seat{b.seatsBooked === 1 ? "" : "s"}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <p className="text-sm font-medium">
                      {b.ride?.source} <span className="text-muted-foreground">to</span> {b.ride?.destination}
                    </p>
                    <p className="text-xs text-muted-foreground">{day(b.ride?.departureTime)}</p>
                  </TableCell>
                  <TableCell className="hidden text-sm lg:table-cell">{b.ride?.driver?.name}</TableCell>
                  <TableCell className="text-right">
                    <p className="font-semibold tabular-nums">{money(b.fareAmount)}</p>
                    <p className="text-xs text-muted-foreground">{b.paymentMethod === "CASH" ? "Cash" : b.paymentMethod ? "Card" : "—"}</p>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <StatusBadge status={b.status} />
                  </TableCell>
                  <TableCell className="pr-4 text-right" onClick={(e) => e.stopPropagation()}>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Actions for booking ${b.id}`}>
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-52">
                        <DropdownMenuItem onClick={() => open(b.id)}>
                          <Eye className="mr-2 h-4 w-4" /> View booking
                        </DropdownMenuItem>
                        {HELD.includes(b.status) && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => setCancelling(b)} className="text-destructive focus:text-destructive">
                              <Ban className="mr-2 h-4 w-4" /> {paidByCard(b) ? "Cancel and refund" : "Cancel booking"}
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>

      <Sheet open={openId != null} onOpenChange={(o) => !o && open(null)}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
          <SheetTitle>Booking #{openId}</SheetTitle>
          <SheetDescription className="sr-only">Booking details and payments</SheetDescription>
          {!openBooking ? (
            loading ? <LoadingRows /> : <EmptyRows title="Booking not found" />
          ) : (
            <div className="mt-4 space-y-6">
              <div className="flex items-center justify-between">
                <StatusBadge status={openBooking.status} />
                <span className="font-display text-2xl font-bold">{money(openBooking.fareAmount)}</span>
              </div>
              <dl className="grid grid-cols-2 gap-4">
                <Field label="Passenger">
                  <Link to={`/admin/users?open=${openBooking.passenger?.id}`} className="text-primary hover:underline">
                    {openBooking.passenger?.name}
                  </Link>
                </Field>
                <Field label="Phone">{openBooking.passenger?.phone || "—"}</Field>
                <Field label="Ride">
                  <Link to={`/admin/rides?open=${openBooking.ride?.id}`} className="text-primary hover:underline">
                    {openBooking.ride?.source} to {openBooking.ride?.destination}
                  </Link>
                </Field>
                <Field label="Departure">{when(openBooking.ride?.departureTime)}</Field>
                <Field label="Driver">{openBooking.ride?.driver?.name}</Field>
                <Field label="Seats">{openBooking.seatsBooked}</Field>
                <Field label="Payment method">{openBooking.paymentMethod === "CASH" ? "Cash at pickup" : openBooking.paymentMethod ? "Card" : "Not chosen yet"}</Field>
                <Field label="Requested">{when(openBooking.createdAt)}</Field>
              </dl>
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Payments</p>
                <div className="divide-y rounded-xl border">
                  {paymentsOf(openBooking.id).length === 0 ? (
                    <EmptyRows title="No payments yet" />
                  ) : (
                    paymentsOf(openBooking.id).map((p) => (
                      <div key={p.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                        <span className="min-w-0">
                          <span className="block font-medium">{money(p.amount)}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {day(p.createdAt)} · {p.transactionId || "—"}
                          </span>
                        </span>
                        <StatusBadge status={p.status} />
                      </div>
                    ))
                  )}
                </div>
              </div>
              {HELD.includes(openBooking.status) && (
                <Button variant="destructive" onClick={() => setCancelling(openBooking)}>
                  <Ban /> {paidByCard(openBooking) ? "Cancel and refund" : "Cancel booking"}
                </Button>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>

      <ConfirmAction
        open={!!cancelling}
        onOpenChange={(o) => !o && setCancelling(null)}
        title={`Cancel booking #${cancelling?.id}?`}
        description={
          <>
            <p>
              {cancelling?.passenger?.name}, {cancelling?.ride?.source} to {cancelling?.ride?.destination}.
            </p>
            <p>
              {cancelling && paidByCard(cancelling)
                ? `${money(cancelling.fareAmount)} goes back to their card and comes out of the driver's wallet. `
                : ""}
              The seat is released and both the passenger and the driver are notified.
            </p>
          </>
        }
        confirmLabel={cancelling && paidByCard(cancelling) ? "Cancel and refund" : "Cancel booking"}
        destructive
        withReason
        onConfirm={async (reason) => {
          if (!cancelling) return;
          try {
            await adminApi.cancelBooking(cancelling.id, reason || undefined);
            toast.success(`Booking #${cancelling.id} cancelled`);
            reload(true);
          } catch (e) {
            toast.error(apiError(e, "Couldn't cancel the booking"));
          }
        }}
      />
    </AdminPage>
  );
};

export default AdminBookings;
