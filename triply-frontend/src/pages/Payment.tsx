import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
    ArrowLeft,
    ArrowRight,
    CalendarClock,
    Car,
    CreditCard,
    Loader2,
    Lock,
    MapPin,
    ShieldCheck,
    Users,
    AlertCircle,
} from 'lucide-react';
import { processPayment } from '../services/paymentService';
import { bookingService } from '../services/bookingService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import EmptyState from '@/components/common/EmptyState';

const formatDeparture = (value: any) => {
    if (!value) return 'Departure time TBD';
    const date = Array.isArray(value) ? new Date(value[0], value[1] - 1, value[2], value[3] || 0, value[4] || 0) : new Date(value);
    if (isNaN(date.getTime())) return 'Departure time TBD';
    return date.toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

const Payment = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const rideDetails = location.state?.ride;
    const bookingDetails = location.state?.booking; // If we passed a booking object

    const [loading, setLoading] = useState(false);
    const [cardNumber, setCardNumber] = useState('');
    const [expiry, setExpiry] = useState('');
    const [cvc, setCvc] = useState('');
    const [cardHolder, setCardHolder] = useState('');

    const seats = bookingDetails?.seats || 1;
    // Calculate total if not passed explicitly (assuming ride fare)
    const totalAmount = rideDetails ? (rideDetails.farePerSeat * seats) : 0;

    const handleFormatCardNumber = (e: React.ChangeEvent<HTMLInputElement>) => {
        let val = e.target.value.replace(/\D/g, '');
        val = val.substring(0, 16);
        val = val.match(/.{1,4}/g)?.join(' ') || val;
        setCardNumber(val);
    };

    const handleFormatExpiry = (e: React.ChangeEvent<HTMLInputElement>) => {
        const digits = e.target.value.replace(/\D/g, '').substring(0, 4);
        setExpiry(digits.length > 2 ? `${digits.slice(0, 2)} / ${digits.slice(2)}` : digits);
    };

    const handlePay = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            // 1. Get or Create Booking ID
            let bookingId = location.state?.bookingId;

            if (!bookingId) {
                const bookingRes = await bookingService.bookRide(
                    rideDetails.id,
                    seats,
                    'STRIPE_CARD'
                );

                bookingId = bookingRes.id;
            }

            if (!bookingId) throw new Error("Could not generate Booking ID");

            // 2. Process Payment
            await processPayment(bookingId, totalAmount, 'STRIPE_CARD');

            // 3. Success
            navigate('/payment-success', {
                state: {
                    amount: totalAmount,
                    transactionId: 'txn_' + Math.random().toString(36).substr(2, 9),
                    ride: rideDetails,
                    bookingId: bookingId,
                    bookingDetails: bookingDetails
                }
            });

        } catch (err: any) {
            console.error("Payment Flow Error:", err);
            const data = err.response?.data;
            const errorMessage = typeof data === 'string' ? data : data?.message || err.message || "Payment processing failed";
            toast.error("Payment failed", { description: errorMessage });
        } finally {
            setLoading(false);
        }
    };

    if (!rideDetails) {
        return (
            <div className="page-container py-16">
                <EmptyState
                    icon={AlertCircle}
                    title="Checkout session expired"
                    description="We couldn't find the ride you were paying for. Pick a ride again to start a new checkout."
                    action={
                        <Button asChild>
                            <Link to="/dashboard">Find a ride</Link>
                        </Button>
                    }
                />
            </div>
        );
    }

    return (
        <div className="page-container py-8 sm:py-10">
            <button
                type="button"
                onClick={() => navigate(-1)}
                className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
                <ArrowLeft className="h-4 w-4" /> Back
            </button>

            <div className="mb-8">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-primary">Checkout</p>
                <h1 className="font-display text-2xl font-bold text-foreground sm:text-3xl">Complete your booking</h1>
                <p className="mt-1.5 text-sm text-muted-foreground sm:text-base">
                    Review your trip and pay securely to reserve your seat.
                </p>
            </div>

            <div className="grid gap-6 lg:grid-cols-[1fr_420px] lg:items-start">
                {/* Payment form */}
                <section className="surface order-2 p-5 sm:p-8 lg:order-1">
                    <div className="mb-6 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                <CreditCard className="h-5 w-5" />
                            </div>
                            <div>
                                <h2 className="font-display text-lg font-bold text-foreground">Pay with card</h2>
                                <p className="text-xs text-muted-foreground">Visa, Mastercard, RuPay accepted</p>
                            </div>
                        </div>
                        <span className="hidden items-center gap-1 rounded-full bg-success/10 px-2.5 py-1 text-xs font-medium text-success sm:inline-flex">
                            <Lock className="h-3 w-3" /> Encrypted
                        </span>
                    </div>

                    <form onSubmit={handlePay} className="space-y-5">
                        <div className="space-y-2">
                            <Label htmlFor="pay-email">Email for receipt</Label>
                            <Input id="pay-email" type="email" placeholder="you@example.com" autoComplete="email" required />
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="pay-card">Card information</Label>
                            <div className="overflow-hidden rounded-lg border border-input bg-card shadow-sm focus-within:border-primary focus-within:ring-4 focus-within:ring-ring/15">
                                <div className="relative">
                                    <CreditCard className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                                    <input
                                        id="pay-card"
                                        type="text"
                                        inputMode="numeric"
                                        autoComplete="cc-number"
                                        value={cardNumber}
                                        onChange={handleFormatCardNumber}
                                        placeholder="1234 1234 1234 1234"
                                        className="h-11 w-full bg-transparent pl-10 pr-3 font-mono text-sm text-foreground outline-none placeholder:text-muted-foreground"
                                        maxLength={19}
                                        required
                                    />
                                </div>
                                <div className="grid grid-cols-2 border-t border-input">
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        autoComplete="cc-exp"
                                        aria-label="Expiry date"
                                        placeholder="MM / YY"
                                        value={expiry}
                                        onChange={handleFormatExpiry}
                                        className="h-11 w-full border-r border-input bg-transparent px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground"
                                        required
                                    />
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        autoComplete="cc-csc"
                                        aria-label="CVC"
                                        placeholder="CVC"
                                        value={cvc}
                                        onChange={e => setCvc(e.target.value.replace(/\D/g, ''))}
                                        className="h-11 w-full bg-transparent px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground"
                                        maxLength={3}
                                        required
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="pay-holder">Cardholder name</Label>
                            <Input
                                id="pay-holder"
                                type="text"
                                autoComplete="cc-name"
                                placeholder="Full name on card"
                                value={cardHolder}
                                onChange={e => setCardHolder(e.target.value)}
                                required
                            />
                        </div>

                        <Button type="submit" size="xl" className="w-full" disabled={loading}>
                            {loading ? (
                                <>
                                    <Loader2 className="animate-spin" /> Processing payment…
                                </>
                            ) : (
                                <>
                                    <Lock /> Pay ₹{totalAmount.toFixed(2)}
                                </>
                            )}
                        </Button>

                        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1.5">
                                <ShieldCheck className="h-3.5 w-3.5 text-success" /> 256-bit SSL encryption
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <Lock className="h-3.5 w-3.5" /> We never store your card details
                            </span>
                        </div>
                    </form>
                </section>

                {/* Order summary */}
                <aside className="surface order-1 overflow-hidden lg:sticky lg:top-24 lg:order-2">
                    {rideDetails.vehicleImage ? (
                        <img src={rideDetails.vehicleImage} className="h-40 w-full object-cover" alt="Vehicle" />
                    ) : (
                        <div className="hero-glow flex h-24 items-center justify-center bg-muted/50">
                            <Car className="h-8 w-8 text-primary" />
                        </div>
                    )}
                    <div className="space-y-5 p-5 sm:p-6">
                        <div>
                            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Order summary</h2>
                            <div className="mt-4 flex gap-3">
                                <div className="flex flex-col items-center pt-1">
                                    <span className="h-2.5 w-2.5 rounded-full border-2 border-primary" />
                                    <span className="my-1 w-px flex-1 bg-border" />
                                    <MapPin className="h-3.5 w-3.5 text-secondary" />
                                </div>
                                <div className="min-w-0 space-y-3">
                                    <p className="truncate font-semibold text-foreground">{rideDetails.source}</p>
                                    <p className="truncate font-semibold text-foreground">{rideDetails.destination}</p>
                                </div>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-sm">
                            <div className="rounded-lg bg-muted/60 p-3">
                                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                    <CalendarClock className="h-3.5 w-3.5" /> Departure
                                </p>
                                <p className="mt-1 font-medium text-foreground">{formatDeparture(rideDetails.departureTime)}</p>
                            </div>
                            <div className="rounded-lg bg-muted/60 p-3">
                                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                    <Users className="h-3.5 w-3.5" /> Seats
                                </p>
                                <p className="mt-1 font-medium text-foreground">{seats} seat{seats > 1 ? 's' : ''}</p>
                            </div>
                        </div>

                        <Separator />

                        <dl className="space-y-2.5 text-sm">
                            <div className="flex justify-between text-muted-foreground">
                                <dt>Fare per seat</dt>
                                <dd className="text-foreground">₹{Number(rideDetails.farePerSeat).toFixed(2)}</dd>
                            </div>
                            <div className="flex justify-between text-muted-foreground">
                                <dt>Seats</dt>
                                <dd className="text-foreground">× {seats}</dd>
                            </div>
                            <div className="flex justify-between text-muted-foreground">
                                <dt>Booking fee</dt>
                                <dd className="font-medium text-success">Free</dd>
                            </div>
                        </dl>

                        <Separator />

                        <div className="flex items-end justify-between">
                            <span className="text-sm font-medium text-muted-foreground">Total due</span>
                            <span className="font-display text-2xl font-bold text-foreground">₹{totalAmount.toFixed(2)}</span>
                        </div>

                        <p className="flex items-start gap-2 rounded-lg bg-accent p-3 text-xs text-accent-foreground">
                            <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            Your ticket and invoice are available to download right after payment.
                        </p>
                    </div>
                </aside>
            </div>
        </div>
    );
};

export default Payment;
