import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import BookingCard from "@/components/BookingCard";
import { toast } from "sonner";
import { bookingService, Booking } from "@/services/bookingService";
import { authService } from "@/services/authService";
import { trackingService, TripStatus } from "@/services/trackingService";
import { Link, useNavigate } from "react-router-dom";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "@/components/ui/dialog";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
    Calendar,
    CheckCircle2,
    Clock,
    CreditCard,
    Phone,
    Search,
    Star,
    Ticket,
    Car,
    Wallet,
} from "lucide-react";

import { ReviewModal } from "@/components/ReviewModal";
import { ChatDialog } from "@/components/ChatDialog";
import PageHeader from "@/components/common/PageHeader";
import StatCard from "@/components/common/StatCard";
import StatusBadge from "@/components/common/StatusBadge";
import EmptyState from "@/components/common/EmptyState";
import { CardGridSkeleton } from "@/components/common/LoadingState";
import { cn } from "@/lib/utils";

type BookingStatus = "CONFIRMED" | "PENDING" | "CANCELLED" | "COMPLETED" | "APPROVED" | "REJECTED" | "EXPIRED";
type Filter = "all" | "action" | "pending" | "confirmed" | "closed";

const filterMatch: Record<Filter, (b: Booking) => boolean> = {
    all: () => true,
    action: b => b.status === "APPROVED",
    pending: b => b.status === "PENDING",
    confirmed: b => b.status === "CONFIRMED" || b.status === "COMPLETED",
    closed: b => b.status === "CANCELLED" || b.status === "REJECTED" || b.status === "EXPIRED",
};

const MyBookings = () => {
    const [bookings, setBookings] = useState<Booking[]>([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState<Filter>("all");
    const [selectedBookingDetails, setSelectedBookingDetails] = useState<Booking | null>(null);
    const [reviewModalOpen, setReviewModalOpen] = useState(false);
    const [reviewRideId, setReviewRideId] = useState<number | null>(null);
    const [revieweeId, setRevieweeId] = useState<number | null>(null);
    const [cancelId, setCancelId] = useState<number | null>(null);
    const [cancelling, setCancelling] = useState(false);
    const [tripStatuses, setTripStatuses] = useState<Record<number, TripStatus>>({});

    // Chat States
    const [chatOpen, setChatOpen] = useState(false);
    const [chatRideId, setChatRideId] = useState<number | null>(null);
    const [chatRecipientEmail, setChatRecipientEmail] = useState("");
    const [chatRecipientName, setChatRecipientName] = useState("");
    const navigate = useNavigate();

    const fetchBookings = async () => {
        try {
            const data = await bookingService.getMyBookings();
            setBookings(data);
            // Live trip status is best-effort; bookings still render without it
            trackingService
                .getStatuses([...new Set(data.map(b => b.ride?.id).filter(Boolean))] as number[])
                .then(setTripStatuses)
                .catch(() => {});
        } catch (error) {
            console.error("Failed to fetch bookings", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (!authService.isLoggedIn()) {
            navigate('/login');
            return;
        }
        fetchBookings();
    }, []);

    const handleCancelBooking = (bookingId: number) => {
        setCancelId(bookingId);
    };

    const confirmCancel = async () => {
        if (cancelId == null) return;
        setCancelling(true);
        try {
            await bookingService.cancelBooking(cancelId);
            toast.success("Booking cancelled successfully");
            fetchBookings(); // Refresh list to show updated status
        } catch (error) {
            console.error("Failed to cancel booking", error);
            toast.error("Failed to cancel booking");
        } finally {
            setCancelling(false);
            setCancelId(null);
        }
    };

    const handlePay = (booking: Booking) => {
        navigate('/payments', {
            state: {
                ride: booking.ride,
                booking: { seats: booking.seatsBooked },
                bookingId: booking.id,
                amount: booking.fareAmount
            }
        });
    };

    const openRating = (b: Booking) => {
        if (b.ride && b.ride.driver) {
            setReviewRideId(b.ride.id);
            setRevieweeId(b.ride.driver.id);
            setReviewModalOpen(true);
        }
    };

    const countOf = (f: Filter) => bookings.filter(filterMatch[f]).length;
    const totalSpent = bookings
        .filter(b => b.status === "CONFIRMED" || b.status === "COMPLETED")
        .reduce((sum, b) => sum + (b.fareAmount || 0), 0);

    const tabs: { key: Filter; label: string }[] = [
        { key: "all", label: "All" },
        { key: "action", label: "Awaiting payment" },
        { key: "pending", label: "Pending" },
        { key: "confirmed", label: "Confirmed" },
        { key: "closed", label: "Cancelled" },
    ];

    const visible = bookings
        .filter(filterMatch[filter])
        .sort((a, b) => new Date(b.ride.departureTime).getTime() - new Date(a.ride.departureTime).getTime());

    const details = selectedBookingDetails;

    return (
        <div className="page-container py-8 sm:py-10">
            <PageHeader
                eyebrow="Passenger"
                icon={Ticket}
                title="My bookings"
                description="Track requests, complete payments and manage your upcoming trips."
                actions={
                    <Button asChild>
                        <Link to="/dashboard"><Search /> Find a ride</Link>
                    </Button>
                }
            />

            <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
                <StatCard label="Total bookings" value={loading ? "—" : bookings.length} icon={Ticket} />
                <StatCard label="Awaiting payment" value={loading ? "—" : countOf("action")} icon={CreditCard} tone="warning" />
                <StatCard label="Confirmed trips" value={loading ? "—" : countOf("confirmed")} icon={CheckCircle2} tone="success" />
                <StatCard label="Total spent" value={loading ? "—" : `₹${totalSpent.toLocaleString("en-IN")}`} icon={Wallet} tone="info" />
            </div>

            {!loading && countOf("action") > 0 && filter !== "action" && (
                <div className="mb-6 flex flex-col gap-3 rounded-xl border border-warning/30 bg-warning/10 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-3">
                        <CreditCard className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
                        <div>
                            <p className="text-sm font-semibold text-foreground">
                                {countOf("action")} booking{countOf("action") > 1 ? "s" : ""} approved by the driver
                            </p>
                            <p className="text-sm text-muted-foreground">Complete payment to lock in your seat.</p>
                        </div>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => setFilter("action")}>Review now</Button>
                </div>
            )}

            <div className="mb-6 flex max-w-full overflow-x-auto">
                <div className="inline-flex rounded-lg border border-border bg-muted/50 p-1">
                    {tabs.map(t => (
                        <button
                            key={t.key}
                            onClick={() => setFilter(t.key)}
                            className={cn(
                                "flex items-center gap-2 whitespace-nowrap rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors",
                                filter === t.key ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                            )}
                        >
                            {t.label}
                            <span className={cn(
                                "rounded-full px-1.5 text-xs",
                                filter === t.key ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
                            )}>
                                {countOf(t.key)}
                            </span>
                        </button>
                    ))}
                </div>
            </div>

            {loading ? (
                <CardGridSkeleton />
            ) : visible.length > 0 ? (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {visible.map((booking, index) => (
                        <div
                            key={booking.id}
                            className="animate-fade-in"
                            style={{ animationDelay: `${Math.min(index, 8) * 0.05}s` }}
                        >
                            <BookingCard
                                booking={{
                                    ...booking,
                                    status: booking.status as BookingStatus
                                }}
                                tripStatus={tripStatuses[booking.ride?.id]}
                                onCancel={handleCancelBooking}
                                onPay={handlePay}
                                onViewDetails={setSelectedBookingDetails}
                                onChat={(b) => {
                                    if (b.ride && b.ride.driver) {
                                        setChatRideId(b.ride.id);
                                        setChatRecipientEmail(b.ride.driver.email);
                                        setChatRecipientName(b.ride.driver.name);
                                        setChatOpen(true);
                                    }
                                }}
                                onRate={openRating}
                            />
                        </div>
                    ))}
                </div>
            ) : (
                <EmptyState
                    icon={Ticket}
                    title={bookings.length === 0 ? "No bookings yet" : "Nothing here"}
                    description={bookings.length === 0
                        ? "Find a ride heading your way and request a seat — it'll show up here."
                        : "No bookings match this filter."}
                    action={bookings.length === 0
                        ? <Button onClick={() => navigate('/dashboard')}><Search /> Find a ride</Button>
                        : <Button variant="outline" onClick={() => setFilter("all")}>Show all bookings</Button>}
                />
            )}

            {/* Booking Details Modal */}
            <Dialog open={!!details} onOpenChange={(open) => !open && setSelectedBookingDetails(null)}>
                <DialogContent className="sm:max-w-[520px]">
                    <DialogHeader>
                        <DialogTitle>Booking #{details?.id}</DialogTitle>
                        <DialogDescription>
                            Your ride to {details?.ride?.destination}
                        </DialogDescription>
                    </DialogHeader>

                    {details && (
                        <div className="space-y-4">
                            <div className="flex items-center justify-between rounded-lg bg-muted/50 px-4 py-3">
                                <span className="text-sm font-medium text-muted-foreground">Status</span>
                                <StatusBadge status={details.status} />
                            </div>

                            {/* Route */}
                            <div className="flex gap-3 rounded-lg border border-border p-4">
                                <div className="flex flex-col items-center pt-1.5">
                                    <span className="h-2.5 w-2.5 rounded-full border-2 border-primary bg-card" />
                                    <span className="my-1 w-px flex-1 border-l-2 border-dashed border-border" />
                                    <span className="h-2.5 w-2.5 rounded-full bg-secondary" />
                                </div>
                                <div className="min-w-0 flex-1 space-y-3">
                                    <div>
                                        <p className="text-xs text-muted-foreground">From</p>
                                        <p className="font-semibold text-foreground">{details.ride.source}</p>
                                    </div>
                                    <div>
                                        <p className="text-xs text-muted-foreground">To</p>
                                        <p className="font-semibold text-foreground">{details.ride.destination}</p>
                                    </div>
                                </div>
                                <div className="shrink-0 space-y-1 text-right text-sm">
                                    <p className="flex items-center justify-end gap-1.5 font-medium text-foreground">
                                        <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                                        {new Date(details.ride.departureTime).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" })}
                                    </p>
                                    <p className="flex items-center justify-end gap-1.5 text-muted-foreground">
                                        <Clock className="h-3.5 w-3.5" />
                                        {new Date(details.ride.departureTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                    </p>
                                </div>
                            </div>

                            {/* Driver */}
                            {details.ride.driver && (
                                <div className="rounded-lg border border-border p-4">
                                    <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Driver</p>
                                    <div className="flex items-center gap-3">
                                        <img
                                            src={`https://api.dicebear.com/9.x/initials/svg?seed=${details.ride.driver.name}`}
                                            alt=""
                                            className="h-10 w-10 rounded-full"
                                        />
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate font-semibold text-foreground">{details.ride.driver.name}</p>
                                            <p className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                                                <Car className="h-3 w-3" />
                                                {details.ride.driver.vehicleModel || 'Vehicle N/A'} · {details.ride.driver.licensePlate || details.ride.vehiclePlate || 'N/A'}
                                            </p>
                                        </div>
                                        {details.ride.driver.phone && (
                                            <Button asChild size="sm" variant="outline">
                                                <a href={`tel:${details.ride.driver.phone}`}><Phone /> Call</a>
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* Payment */}
                            <dl className="space-y-2 rounded-lg bg-primary/5 p-4 text-sm">
                                <div className="flex justify-between">
                                    <dt className="text-muted-foreground">Seats</dt>
                                    <dd className="font-medium text-foreground">{details.seatsBooked}</dd>
                                </div>
                                <div className="flex justify-between">
                                    <dt className="text-muted-foreground">Payment method</dt>
                                    <dd className="font-medium text-foreground">{details.paymentMethod || '—'}</dd>
                                </div>
                                <div className="flex justify-between border-t border-border pt-2">
                                    <dt className="font-medium text-foreground">Fare</dt>
                                    <dd className="font-display text-lg font-bold text-foreground">₹{details.fareAmount?.toFixed(2) || '0.00'}</dd>
                                </div>
                            </dl>
                        </div>
                    )}

                    <DialogFooter className="flex-wrap gap-2 sm:justify-end">
                        <Button variant="ghost" onClick={() => setSelectedBookingDetails(null)}>Close</Button>
                        {(details?.status === 'CONFIRMED' || details?.status === 'COMPLETED') && (
                            <>
                                {new Date(details.ride.departureTime) < new Date() && (
                                    <Button variant="outline" onClick={() => openRating(details)}>
                                        <Star className="text-warning" /> Rate driver
                                    </Button>
                                )}
                                <Button
                                    variant="outline"
                                    onClick={() => {
                                        navigate('/payment-success', {
                                            state: {
                                                amount: details.fareAmount,
                                                ride: details.ride,
                                                bookingId: details.id,
                                                bookingDetails: { seats: details.seatsBooked },
                                                transactionId: 'VIEW_RECEIPT',
                                                paymentMethod: details.paymentMethod
                                            }
                                        });
                                    }}
                                >
                                    <Ticket /> View ticket
                                </Button>
                            </>
                        )}
                        {details?.status === 'APPROVED' && (
                            <Button variant="success" onClick={() => handlePay(details)}>
                                <CreditCard /> Pay now
                            </Button>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Cancel confirmation */}
            <AlertDialog open={cancelId !== null} onOpenChange={(open) => !open && !cancelling && setCancelId(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Cancel this booking?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Your seat will be released to other passengers. This can't be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={cancelling}>Keep booking</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={(e) => { e.preventDefault(); confirmCancel(); }}
                            disabled={cancelling}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                            {cancelling ? "Cancelling…" : "Cancel booking"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <ReviewModal
                isOpen={reviewModalOpen}
                onClose={() => setReviewModalOpen(false)}
                rideId={reviewRideId || 0}
                revieweeId={revieweeId || 0}
            />

            {chatRideId && chatRecipientEmail && (
                <ChatDialog
                    isOpen={chatOpen}
                    onClose={() => setChatOpen(false)}
                    rideId={chatRideId}
                    recipientEmail={chatRecipientEmail}
                    recipientName={chatRecipientName}
                />
            )}
        </div>
    );
};

export default MyBookings;
