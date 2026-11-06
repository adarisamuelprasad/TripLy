import { Link } from "react-router-dom";
import { Calendar, Clock, CreditCard, Eye, MapPinned, MessageSquare, Star, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import StatusBadge from "@/components/common/StatusBadge";

interface BookingCardProps {
  booking: {
    id: number;
    seatsBooked: number;
    status: "CONFIRMED" | "PENDING" | "CANCELLED" | "COMPLETED" | "APPROVED" | "REJECTED" | "EXPIRED";
    fareAmount?: number;
    ride: {
      id: number;
      source: string;
      destination: string;
      departureTime?: string;
      farePerSeat?: number;
      driver?: {
        id: number;
        name: string;
        email: string;
      };
    };
    passenger?: {
      name: string;
      email: string;
    };
  };
  onCancel?: (id: number) => void;
  onViewDetails?: (booking: any) => void;
  onRate?: (booking: any) => void;
  onPay?: (booking: any) => void;
  onChat?: (booking: any) => void;
  /** Live trip status from the tracking API (SCHEDULED, IN_PROGRESS, COMPLETED) */
  tripStatus?: string;
}

/** Human-friendly status shown next to the badge for states that need passenger action. */
const statusHint: Partial<Record<BookingCardProps["booking"]["status"], string>> = {
  PENDING: "Waiting for driver approval",
  APPROVED: "Approved — complete payment to confirm",
};

const BookingCard = ({ booking, onCancel, onViewDetails, onRate, onPay, onChat, tripStatus }: BookingCardProps) => {
  const departure = booking.ride.departureTime ? new Date(booking.ride.departureTime) : null;
  const fare = booking.fareAmount ?? (booking.ride.farePerSeat ? booking.ride.farePerSeat * booking.seatsBooked : undefined);
  const isClosed = booking.status === "CANCELLED" || booking.status === "REJECTED" || booking.status === "EXPIRED";
  const canCancel = !isClosed && booking.status !== "COMPLETED" && !!onCancel;
  // Shown to the passenger, so the person on the card is the driver.
  const counterpart = booking.ride.driver?.name ?? booking.passenger?.name;
  const isLive = tripStatus === "IN_PROGRESS";
  const canTrack = (booking.status === "APPROVED" || booking.status === "CONFIRMED") && tripStatus !== "COMPLETED";
  const hasActions =
    canTrack ||
    !!onViewDetails ||
    (!!onChat && !isClosed) ||
    (booking.status === "APPROVED" && !!onPay) ||
    canCancel ||
    (booking.status === "COMPLETED" && !!onRate);

  return (
    <div className="surface flex h-full flex-col overflow-hidden transition-shadow hover:shadow-elevated">
      <div className="flex-1 p-5">
        {/* Header */}
        <div className="mb-4 flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">Booking #{booking.id}</span>
          <div className="flex items-center gap-1.5">
            {isLive && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2 py-0.5 text-xs font-semibold text-success">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-success" /> On trip
              </span>
            )}
            <StatusBadge status={tripStatus === "COMPLETED" ? "COMPLETED" : booking.status} />
          </div>
        </div>

        {/* Route timeline */}
        <div className="flex gap-3">
          <div className="flex flex-col items-center pt-1.5">
            <span className="h-2.5 w-2.5 rounded-full border-2 border-primary bg-card" />
            <span className="my-1 w-px flex-1 border-l-2 border-dashed border-border" />
            <span className="h-2.5 w-2.5 rounded-full bg-secondary" />
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <p className="truncate font-semibold text-foreground" title={booking.ride.source}>{booking.ride.source}</p>
            <p className="truncate font-semibold text-foreground" title={booking.ride.destination}>{booking.ride.destination}</p>
          </div>
        </div>

        {/* Meta */}
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted-foreground">
          {departure && (
            <>
              <span className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" />
                {departure.toLocaleDateString([], { day: "numeric", month: "short" })}
              </span>
              <span className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                {departure.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </span>
            </>
          )}
          <span className="flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5" />
            {booking.seatsBooked} seat{booking.seatsBooked === 1 ? "" : "s"}
          </span>
        </div>

        {(counterpart || fare !== undefined) && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-3 py-2.5">
            {counterpart ? (
              <div className="flex min-w-0 items-center gap-2">
                <img
                  src={`https://api.dicebear.com/9.x/initials/svg?seed=${counterpart}`}
                  alt=""
                  className="h-7 w-7 shrink-0 rounded-full"
                />
                <span className="truncate text-sm font-medium text-foreground">{counterpart}</span>
              </div>
            ) : <span />}
            {fare !== undefined && (
              <span className="shrink-0 font-display text-base font-bold text-foreground">₹{Number(fare).toFixed(0)}</span>
            )}
          </div>
        )}

        {statusHint[booking.status] && (
          <p className="mt-3 text-xs text-muted-foreground">{statusHint[booking.status]}</p>
        )}
      </div>

      {/* Actions */}
      {hasActions && (
        <div className="flex flex-wrap gap-2 border-t border-border bg-muted/20 p-3">
          {canTrack && (
            <Button asChild size="sm" variant={isLive ? "default" : "outline"} className="min-w-[100px] flex-1">
              <Link to={`/track/${booking.ride.id}`}>
                <MapPinned /> {isLive ? "Track live" : "Trip status"}
              </Link>
            </Button>
          )}

          {booking.status === "APPROVED" && onPay && (
            <Button size="sm" variant="success" className="min-w-[100px] flex-1" onClick={() => onPay(booking)}>
              <CreditCard /> Pay now
            </Button>
          )}

          {booking.status === "COMPLETED" && onRate && (
            <Button size="sm" variant="outline" className="min-w-[100px] flex-1" onClick={() => onRate(booking)}>
              <Star className="text-warning" /> Rate driver
            </Button>
          )}

          {onViewDetails && (
            <Button variant="outline" size="sm" className="min-w-[90px] flex-1" onClick={() => onViewDetails(booking)}>
              <Eye /> Details
            </Button>
          )}

          {onChat && !isClosed && (
            <Button variant="outline" size="sm" className="min-w-[90px] flex-1" onClick={() => onChat(booking)}>
              <MessageSquare /> Chat
            </Button>
          )}

          {canCancel && (
            <Button
              variant="ghost"
              size="sm"
              className="min-w-[90px] flex-1 text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() => onCancel!(booking.id)}
            >
              <X /> Cancel
            </Button>
          )}
        </div>
      )}
    </div>
  );
};

export default BookingCard;
