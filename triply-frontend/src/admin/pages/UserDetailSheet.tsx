import { Link } from "react-router-dom";
import { BadgeCheck, Ban, Mail, Pencil, Phone, ShieldCheck, Star, UserCheck } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import StatusBadge from "@/components/common/StatusBadge";
import { adminApi, AdminUser } from "../adminApi";
import { Avatar, day, EmptyRows, ErrorRows, Field, LoadingRows, money, RoleBadge, useLoad, when } from "../kit";

interface Props {
  userId: number | null;
  onClose: () => void;
  onEdit: (u: AdminUser) => void;
  onBlock: (u: AdminUser) => void;
  onVerify: (u: AdminUser) => void;
  /** Bumped by the parent after an action so the sheet reloads. */
  version: number;
}

/** Everything about one person: profile, rides they drive, bookings, payments and reviews. */
const UserDetailSheet = ({ userId, onClose, onEdit, onBlock, onVerify, version }: Props) => {
  const { data, loading, error, reload } = useLoad(
    () => (userId ? adminApi.userDetails(userId) : Promise.resolve(null)),
    [userId, version],
  );
  const u = data?.user;
  const isDriver = u?.role === "ROLE_DRIVER";
  const paid = (data?.payments ?? []).filter((p) => p.status === "COMPLETED").reduce((s, p) => s + p.amount, 0);

  return (
    <Sheet open={userId != null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto p-0 sm:max-w-xl">
        <SheetTitle className="sr-only">User details</SheetTitle>
        <SheetDescription className="sr-only">Profile, rides, bookings, payments and reviews</SheetDescription>
        {error ? (
          <ErrorRows message={error} onRetry={() => reload()} />
        ) : loading || !u ? (
          <LoadingRows rows={6} />
        ) : (
          <>
            <div className="border-b p-5 sm:p-6">
              <div className="flex items-start gap-4">
                <Avatar name={u.name} className="h-14 w-14 text-base" />
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-display text-xl font-bold">{u.name}</h2>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <RoleBadge role={u.role} />
                    {u.blocked && <Badge variant="danger">Blocked</Badge>}
                    {isDriver && (u.driverVerified ? <Badge variant="success"><BadgeCheck className="h-3 w-3" /> Verified</Badge> : <Badge variant="warning">Unverified</Badge>)}
                    {u.demoAccount && <Badge variant="muted">Sample data</Badge>}
                  </div>
                </div>
              </div>
              <dl className="mt-5 grid grid-cols-2 gap-4">
                <Field label="Email">
                  <span className="inline-flex items-center gap-1.5"><Mail className="h-3.5 w-3.5 text-muted-foreground" /> {u.email}</span>
                </Field>
                <Field label="Phone">
                  <span className="inline-flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 text-muted-foreground" /> {u.phone || "—"}</span>
                </Field>
                <Field label="Joined">{when(u.createdAt)}</Field>
                <Field label="User ID">#{u.id}</Field>
                {isDriver && (
                  <>
                    <Field label="Car">{[u.vehicleModel, u.licensePlate].filter(Boolean).join(" · ") || "—"}</Field>
                    <Field label="Wallet">{money(u.walletBalance)}</Field>
                  </>
                )}
              </dl>
              <div className="mt-5 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-muted/60 p-2">
                  <p className="font-display text-lg font-bold">{isDriver ? data.ridesAsDriver.length : data.bookings.length}</p>
                  <p className="text-xs text-muted-foreground">{isDriver ? "Rides posted" : "Bookings"}</p>
                </div>
                <div className="rounded-lg bg-muted/60 p-2">
                  <p className="font-display text-lg font-bold">{money(paid)}</p>
                  <p className="text-xs text-muted-foreground">{isDriver ? "Earned" : "Paid"}</p>
                </div>
                <div className="rounded-lg bg-muted/60 p-2">
                  <p className="inline-flex items-center gap-1 font-display text-lg font-bold">
                    {u.reviewCount ? (u.averageRating ?? 0).toFixed(1) : "—"} <Star className="h-4 w-4 fill-warning text-warning" />
                  </p>
                  <p className="text-xs text-muted-foreground">{u.reviewCount ?? 0} reviews</p>
                </div>
              </div>
              {u.role !== "ROLE_ADMIN" && (
                <div className="mt-5 flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => onEdit(u)}>
                    <Pencil /> Edit
                  </Button>
                  {isDriver && !u.driverVerified && (
                    <Button size="sm" variant="outline" onClick={() => onVerify(u)}>
                      <UserCheck /> Verify driver
                    </Button>
                  )}
                  <Button size="sm" variant={u.blocked ? "outline" : "destructive"} onClick={() => onBlock(u)}>
                    {u.blocked ? <ShieldCheck /> : <Ban />} {u.blocked ? "Unblock" : "Block"}
                  </Button>
                </div>
              )}
            </div>

            <Tabs defaultValue={isDriver ? "rides" : "bookings"} className="p-5 sm:p-6">
              <TabsList className="h-auto w-full flex-wrap justify-start gap-1">
                {isDriver && <TabsTrigger value="rides">Rides {data.ridesAsDriver.length}</TabsTrigger>}
                <TabsTrigger value="bookings">Bookings {data.bookings.length}</TabsTrigger>
                <TabsTrigger value="payments">Payments {data.payments.length}</TabsTrigger>
                <TabsTrigger value="reviews">Reviews {data.reviewsReceived.length + data.reviewsGiven.length}</TabsTrigger>
              </TabsList>

              {isDriver && (
                <TabsContent value="rides" className="mt-4 divide-y rounded-xl border">
                  {data.ridesAsDriver.length === 0 ? (
                    <EmptyRows title="No rides posted" />
                  ) : (
                    [...data.ridesAsDriver]
                      .sort((a, b) => b.departureTime.localeCompare(a.departureTime))
                      .map((r) => (
                        <Link key={r.id} to={`/admin/rides?open=${r.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-muted/50">
                          <span className="min-w-0">
                            <span className="block truncate font-medium">{r.source} to {r.destination}</span>
                            <span className="text-xs text-muted-foreground">{day(r.departureTime)} · {money(r.farePerSeat)} a seat</span>
                          </span>
                          {r.cancelled ? <Badge variant="danger">Cancelled</Badge> : <span className="text-xs text-muted-foreground">{r.availableSeats} free</span>}
                        </Link>
                      ))
                  )}
                </TabsContent>
              )}

              <TabsContent value="bookings" className="mt-4 divide-y rounded-xl border">
                {data.bookings.length === 0 ? (
                  <EmptyRows title="No bookings" />
                ) : (
                  data.bookings.map((b) => (
                    <Link key={b.id} to={`/admin/bookings?open=${b.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-muted/50">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">#{b.id} · {b.ride?.source} to {b.ride?.destination}</span>
                        <span className="text-xs text-muted-foreground">{day(b.ride?.departureTime)} · {b.seatsBooked} seat · {money(b.fareAmount)}</span>
                      </span>
                      <StatusBadge status={b.status} />
                    </Link>
                  ))
                )}
              </TabsContent>

              <TabsContent value="payments" className="mt-4 divide-y rounded-xl border">
                {data.payments.length === 0 ? (
                  <EmptyRows title="No payments" />
                ) : (
                  data.payments.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                      <span className="min-w-0">
                        <span className="block font-medium">{money(p.amount)}</span>
                        <span className="block truncate text-xs text-muted-foreground">{day(p.createdAt)} · {p.transactionId || "—"}</span>
                      </span>
                      <StatusBadge status={p.status} />
                    </div>
                  ))
                )}
              </TabsContent>

              <TabsContent value="reviews" className="mt-4 space-y-4">
                {[
                  { label: "Received", list: data.reviewsReceived, who: (r: (typeof data.reviewsReceived)[number]) => r.reviewer?.name },
                  { label: "Given", list: data.reviewsGiven, who: (r: (typeof data.reviewsGiven)[number]) => r.reviewee?.name },
                ].map((g) => (
                  <div key={g.label}>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{g.label}</p>
                    <div className="divide-y rounded-xl border">
                      {g.list.length === 0 ? (
                        <EmptyRows title={`No reviews ${g.label.toLowerCase()}`} />
                      ) : (
                        g.list.map((r) => (
                          <div key={r.id} className="px-4 py-3 text-sm">
                            <p className="flex items-center gap-1 font-medium">
                              {Array.from({ length: 5 }, (_, i) => (
                                <Star key={i} className={i < r.rating ? "h-3.5 w-3.5 fill-warning text-warning" : "h-3.5 w-3.5 text-muted-foreground/40"} />
                              ))}
                              <span className="ml-2 text-xs text-muted-foreground">{g.label === "Received" ? "from" : "for"} {g.who(r)}</span>
                            </p>
                            {r.comment && <p className="mt-1 text-muted-foreground">{r.comment}</p>}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                ))}
              </TabsContent>
            </Tabs>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
};

export default UserDetailSheet;
