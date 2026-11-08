import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Banknote, CreditCard, Download, RotateCcw, Undo2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import StatusBadge from "@/components/common/StatusBadge";
import { HELD } from "@/components/home/SeatMap";
import { adminApi, AdminPayment, apiError } from "../adminApi";
import {
  AdminPage,
  ConfirmAction,
  day,
  EmptyRows,
  ErrorRows,
  FilterPills,
  LoadingRows,
  money,
  Panel,
  SearchInput,
  Stat,
  Toolbar,
  useLoad,
} from "../kit";

type Filter = "ALL" | "COMPLETED" | "UNPAID" | "REFUNDED" | "CANCELLED" | "PENDING";

const method = (p: AdminPayment) => {
  if (p.booking?.paymentMethod === "CASH" || p.transactionId?.startsWith("CASH")) return "Cash";
  if (p.transactionId?.startsWith("pi_")) return "Card (Stripe)";
  if (p.transactionId?.startsWith("demo")) return "Card (demo)";
  return "Card";
};

const AdminPayments = () => {
  const { data, loading, error, reload } = useLoad(() => adminApi.payments());
  const payments = useMemo(() => [...(data ?? [])].sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? "") || b.id - a.id), [data]);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [query, setQuery] = useState("");
  const [refunding, setRefunding] = useState<AdminPayment | null>(null);

  const sum = (s: string) => payments.filter((p) => p.status === s).reduce((t, p) => t + p.amount, 0);
  const count = (s: string) => payments.filter((p) => p.status === s).length;
  const shown = payments
    .filter((p) => filter === "ALL" || p.status === filter)
    .filter((p) => {
      const q = query.trim().toLowerCase();
      return !q || [p.transactionId, p.booking?.passenger?.name, p.booking?.ride?.driver?.name, String(p.booking?.id ?? "")].some((v) => v?.toLowerCase().includes(q));
    });

  // A completed card payment on a booking that still holds its seat can be refunded by cancelling the booking.
  const refundable = (p: AdminPayment) => p.status === "COMPLETED" && method(p) !== "Cash" && !!p.booking && HELD.includes(p.booking.status);

  const exportCsv = () => {
    const rows = [
      ["Date", "Payment ID", "Booking ID", "Passenger", "Driver", "Route", "Method", "Amount", "Status", "Transaction"],
      ...shown.map((p) => [
        p.createdAt ?? "",
        p.id,
        p.booking?.id ?? "",
        p.booking?.passenger?.name ?? "",
        p.booking?.ride?.driver?.name ?? "",
        p.booking?.ride ? `${p.booking.ride.source} to ${p.booking.ride.destination}` : "",
        method(p),
        p.amount,
        p.status,
        p.transactionId ?? "",
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "triply-payments.csv" });
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AdminPage
      title="Payments"
      description="Money moving through TripLy: card payments, cash collected at pickup, and refunds."
      onRefresh={() => reload(true)}
      refreshing={loading}
      actions={
        <Button variant="outline" size="sm" onClick={exportCsv} disabled={!shown.length}>
          <Download /> Export CSV
        </Button>
      }
    >
      <div className="mb-6 grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3">
        <Stat label="Collected" value={money(sum("COMPLETED"))} icon={Wallet} tone="success" hint={`${count("COMPLETED")} payments`} />
        <Stat label="Cash due at pickup" value={money(sum("UNPAID"))} icon={Banknote} tone="warning" hint={`${count("UNPAID")} confirmed seats`} />
        <Stat label="Refunded" value={money(sum("REFUNDED"))} icon={Undo2} tone="secondary" hint={`${count("REFUNDED")} refunds`} />
        <Stat label="Card payments started" value={count("PENDING")} icon={CreditCard} tone="info" hint="Waiting for the card to go through" />
      </div>

      <Panel>
        <Toolbar>
          <FilterPills<Filter>
            value={filter}
            onChange={setFilter}
            options={[
              { value: "ALL", label: "All", count: payments.length },
              { value: "COMPLETED", label: "Collected", count: count("COMPLETED") },
              { value: "UNPAID", label: "Cash due", count: count("UNPAID") },
              { value: "REFUNDED", label: "Refunded", count: count("REFUNDED") },
              { value: "CANCELLED", label: "Cancelled", count: count("CANCELLED") },
              { value: "PENDING", label: "Started", count: count("PENDING") },
            ]}
          />
          <SearchInput value={query} onChange={setQuery} placeholder="Search name, booking or transaction" />
        </Toolbar>
        {error ? (
          <ErrorRows message={error} onRetry={() => reload()} />
        ) : loading ? (
          <LoadingRows />
        ) : shown.length === 0 ? (
          <EmptyRows title="No payments here" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead className="pl-4">Payment</TableHead>
                <TableHead className="hidden md:table-cell">Ride</TableHead>
                <TableHead className="hidden lg:table-cell">Method</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="hidden sm:table-cell">Status</TableHead>
                <TableHead className="pr-4 text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="pl-4">
                    <p className="font-medium">{p.booking?.passenger?.name ?? "—"}</p>
                    <p className="text-xs text-muted-foreground">
                      {day(p.createdAt)} ·{" "}
                      {p.booking ? (
                        <Link to={`/admin/bookings?open=${p.booking.id}`} className="hover:text-primary hover:underline">
                          booking #{p.booking.id}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </p>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <p className="text-sm">
                      {p.booking?.ride?.source} <span className="text-muted-foreground">to</span> {p.booking?.ride?.destination}
                    </p>
                    <p className="text-xs text-muted-foreground">driver {p.booking?.ride?.driver?.name}</p>
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <p className="text-sm">{method(p)}</p>
                    <p className="max-w-[180px] truncate font-mono text-[11px] text-muted-foreground" title={p.transactionId}>
                      {p.transactionId || "—"}
                    </p>
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{money(p.amount)}</TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <StatusBadge status={p.status} />
                  </TableCell>
                  <TableCell className="pr-4 text-right">
                    {refundable(p) && (
                      <Button size="sm" variant="outline" onClick={() => setRefunding(p)}>
                        <RotateCcw /> Refund
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>

      <ConfirmAction
        open={!!refunding}
        onOpenChange={(o) => !o && setRefunding(null)}
        title={`Refund ${money(refunding?.amount)}?`}
        description={
          <p>
            This cancels booking #{refunding?.booking?.id} for {refunding?.booking?.passenger?.name}, returns the money to their card,
            takes it back out of the driver's wallet and releases the seat. Both are notified.
          </p>
        }
        confirmLabel="Refund and cancel"
        destructive
        withReason
        onConfirm={async (reason) => {
          if (!refunding?.booking) return;
          try {
            await adminApi.cancelBooking(refunding.booking.id, reason || undefined);
            toast.success(`${money(refunding.amount)} refunded`);
            reload(true);
          } catch (e) {
            toast.error(apiError(e, "Couldn't refund"));
          }
        }}
      />
    </AdminPage>
  );
};

export default AdminPayments;
