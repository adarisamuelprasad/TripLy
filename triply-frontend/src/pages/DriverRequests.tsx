import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { bookingService, Booking } from "@/services/bookingService";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
    Check,
    CheckCircle2,
    Clock,
    Inbox,
    IndianRupee,
    Loader2,
    MessageSquare,
    Phone,
    Plus,
    Users,
    X,
} from "lucide-react";
import { ChatDialog } from "@/components/ChatDialog";
import PageHeader from "@/components/common/PageHeader";
import StatCard from "@/components/common/StatCard";
import StatusBadge from "@/components/common/StatusBadge";
import EmptyState from "@/components/common/EmptyState";
import { ListSkeleton } from "@/components/common/LoadingState";
import { cn } from "@/lib/utils";

type Filter = "PENDING" | "ACCEPTED" | "CLOSED" | "ALL";

const filterMatch: Record<Filter, (b: Booking) => boolean> = {
    PENDING: b => b.status === "PENDING",
    ACCEPTED: b => b.status === "APPROVED" || b.status === "CONFIRMED" || b.status === "COMPLETED",
    CLOSED: b => b.status === "REJECTED" || b.status === "CANCELLED",
    ALL: () => true,
};

const DriverRequests = () => {
    const [requests, setRequests] = useState<Booking[]>([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState<Filter>("PENDING");
    const [busyId, setBusyId] = useState<number | null>(null);
    const [rejectTarget, setRejectTarget] = useState<Booking | null>(null);

    // Chat States
    const [chatOpen, setChatOpen] = useState(false);
    const [chatRideId, setChatRideId] = useState<number | null>(null);
    const [chatRecipientEmail, setChatRecipientEmail] = useState("");
    const [chatRecipientName, setChatRecipientName] = useState("");

    useEffect(() => {
        fetchRequests();
    }, []);

    const fetchRequests = async () => {
        try {
            const data = await bookingService.getDriverRequests();
            setRequests(data);
        } catch (error) {
            console.error("Failed to fetch requests", error);
            toast.error("Failed to load requests");
        } finally {
            setLoading(false);
        }
    };

    const handleRespond = async (bookingId: number, status: 'APPROVED' | 'REJECTED') => {
        setBusyId(bookingId);
        try {
            await bookingService.respondToBooking(bookingId, status);
            toast.success(`Request ${status.toLowerCase()} successfully`);
            fetchRequests();
        } catch (error) {
            toast.error("Failed to update request");
        } finally {
            setBusyId(null);
        }
    };

    const countOf = (f: Filter) => requests.filter(filterMatch[f]).length;
    const confirmedEarnings = requests
        .filter(b => b.status === "CONFIRMED" || b.status === "COMPLETED")
        .reduce((sum, b) => sum + (b.fareAmount || 0), 0);

    const tabs: { key: Filter; label: string }[] = [
        { key: "PENDING", label: "Pending" },
        { key: "ACCEPTED", label: "Accepted" },
        { key: "CLOSED", label: "Declined" },
        { key: "ALL", label: "All" },
    ];

    const visible = requests.filter(filterMatch[filter]);

    return (
        <div className="page-container py-8 sm:py-10">
            <PageHeader
                eyebrow="Driver"
                icon={Inbox}
                title="Ride requests"
                description="Review passengers who want to join your rides and respond quickly."
                actions={
                    <Button asChild variant="outline">
                        <Link to="/post-ride"><Plus /> Offer a ride</Link>
                    </Button>
                }
            />

            <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
                <StatCard label="Pending" value={loading ? "—" : countOf("PENDING")} icon={Clock} tone="warning" />
                <StatCard label="Accepted" value={loading ? "—" : countOf("ACCEPTED")} icon={CheckCircle2} tone="success" />
                <StatCard label="Total requests" value={loading ? "—" : requests.length} icon={Users} />
                <StatCard label="Confirmed earnings" value={loading ? "—" : `₹${confirmedEarnings.toLocaleString("en-IN")}`} icon={IndianRupee} tone="info" />
            </div>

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
                <ListSkeleton rows={4} />
            ) : visible.length === 0 ? (
                <EmptyState
                    icon={Inbox}
                    title={filter === "PENDING" ? "No pending requests" : "No requests here"}
                    description={requests.length === 0
                        ? "When passengers request seats on your rides, they'll appear here."
                        : "You're all caught up for this filter."}
                    action={requests.length === 0
                        ? <Button asChild><Link to="/post-ride"><Plus /> Offer a ride</Link></Button>
                        : filter !== "ALL" && <Button variant="outline" onClick={() => setFilter("ALL")}>View all requests</Button>}
                />
            ) : (
                <div className="grid gap-4">
                    {visible.map((booking) => {
                        const departure = booking.ride?.departureTime ? new Date(booking.ride.departureTime) : null;
                        const busy = busyId === booking.id;
                        return (
                            <div key={booking.id} className="surface overflow-hidden animate-fade-in">
                                <div className="flex flex-col gap-5 p-5 md:flex-row md:items-center">
                                    {/* Passenger */}
                                    <div className="flex min-w-0 items-center gap-3 md:w-56 md:shrink-0">
                                        <img
                                            src={`https://api.dicebear.com/9.x/initials/svg?seed=${booking.passenger?.name || "P"}`}
                                            alt=""
                                            className="h-11 w-11 shrink-0 rounded-full"
                                        />
                                        <div className="min-w-0">
                                            <p className="truncate font-semibold text-foreground">{booking.passenger?.name}</p>
                                            {booking.passenger?.phone ? (
                                                <a href={`tel:${booking.passenger.phone}`} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                                                    <Phone className="h-3 w-3" /> {booking.passenger.phone}
                                                </a>
                                            ) : (
                                                <p className="truncate text-xs text-muted-foreground">{booking.passenger?.email}</p>
                                            )}
                                        </div>
                                    </div>

                                    {/* Trip */}
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-semibold text-foreground">
                                            {booking.ride.source} <span className="text-muted-foreground">→</span> {booking.ride.destination}
                                        </p>
                                        <div className="mt-2 flex flex-wrap gap-2 text-xs">
                                            {departure && (
                                                <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-muted-foreground">
                                                    <Calendar className="h-3 w-3" />
                                                    {departure.toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                                                </span>
                                            )}
                                            <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-muted-foreground">
                                                <Users className="h-3 w-3" /> {booking.seatsBooked} seat{booking.seatsBooked === 1 ? "" : "s"}
                                            </span>
                                            <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 font-semibold text-foreground">
                                                ₹{booking.fareAmount ?? "—"}
                                            </span>
                                            {booking.paymentMethod && (
                                                <span className="inline-flex items-center rounded-md bg-muted px-2 py-1 text-muted-foreground">
                                                    {booking.paymentMethod}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Actions */}
                                    <div className="flex flex-wrap items-center gap-2 md:justify-end">
                                        {booking.status !== 'PENDING' && <StatusBadge status={booking.status === 'APPROVED' ? 'ACCEPTED' : booking.status} />}
                                        {booking.status !== 'REJECTED' && booking.status !== 'CANCELLED' && booking.passenger && (
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => {
                                                    setChatRideId(booking.ride.id);
                                                    setChatRecipientEmail(booking.passenger.email);
                                                    setChatRecipientName(booking.passenger.name);
                                                    setChatOpen(true);
                                                }}
                                            >
                                                <MessageSquare /> Chat
                                            </Button>
                                        )}
                                        {booking.status === 'PENDING' && (
                                            <>
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                                                    disabled={busy}
                                                    onClick={() => setRejectTarget(booking)}
                                                >
                                                    <X /> Decline
                                                </Button>
                                                <Button
                                                    variant="success"
                                                    size="sm"
                                                    disabled={busy}
                                                    onClick={() => handleRespond(booking.id, 'APPROVED')}
                                                >
                                                    {busy ? <Loader2 className="animate-spin" /> : <Check />} Accept
                                                </Button>
                                            </>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            <AlertDialog open={!!rejectTarget} onOpenChange={(open) => !open && setRejectTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Decline this request?</AlertDialogTitle>
                        <AlertDialogDescription>
                            {rejectTarget?.passenger?.name} will be notified and their seat will be released.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Keep request</AlertDialogCancel>
                        <AlertDialogAction
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            onClick={() => {
                                if (rejectTarget) handleRespond(rejectTarget.id, 'REJECTED');
                                setRejectTarget(null);
                            }}
                        >
                            Decline request
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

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

export default DriverRequests;
