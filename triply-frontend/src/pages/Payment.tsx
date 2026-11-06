import React, { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { loadStripe } from '@stripe/stripe-js';
import { Elements } from '@stripe/react-stripe-js';
import {
    AlertCircle,
    ArrowLeft,
    ArrowRight,
    Banknote,
    CalendarClock,
    Car,
    CreditCard,
    FlaskConical,
    Loader2,
    Lock,
    MapPin,
    Users,
} from 'lucide-react';
import { confirmPayment, startPayment, StartPaymentResponse } from '../services/paymentService';
import StripePaymentForm from '@/components/StripePaymentForm';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import EmptyState from '@/components/common/EmptyState';
import { cn } from '@/lib/utils';

const formatDeparture = (value: any) => {
    if (!value) return 'Departure time TBD';
    const date = Array.isArray(value) ? new Date(value[0], value[1] - 1, value[2], value[3] || 0, value[4] || 0) : new Date(value);
    if (isNaN(date.getTime())) return 'Departure time TBD';
    return date.toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

const errorMessage = (err: any) => {
    const data = err?.response?.data;
    return typeof data === 'string' ? data : data?.message || err?.message || 'Payment failed';
};

type Method = 'CARD' | 'CASH';

const METHODS: { id: Method; name: string; description: string; icon: typeof CreditCard }[] = [
    { id: 'CARD', name: 'Card', description: 'Pay online now with Stripe', icon: CreditCard },
    { id: 'CASH', name: 'Cash', description: 'Pay the driver at pickup', icon: Banknote },
];

const Payment = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const ride = location.state?.ride;
    const bookingId: number | undefined = location.state?.bookingId;
    const seats: number = location.state?.booking?.seats || 1;
    const amount: number = Number(location.state?.amount ?? (ride ? ride.farePerSeat * seats : 0));

    const [method, setMethod] = useState<Method>('CARD');
    const [loading, setLoading] = useState(false);
    const [session, setSession] = useState<StartPaymentResponse | null>(null);

    const stripePromise = useMemo(() => {
        const key = session?.publishableKey || import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY;
        return session?.mode === 'stripe' && key ? loadStripe(key) : null;
    }, [session]);

    const finish = (payment: any, paidWith: string) => {
        navigate('/payment-success', {
            replace: true,
            state: {
                amount: payment?.amount ?? amount,
                transactionId: payment?.transactionId,
                ride,
                bookingId,
                bookingDetails: { seats },
                paymentMethod: paidWith,
            },
        });
    };

    const handleContinue = async () => {
        if (!bookingId) return;
        setLoading(true);
        try {
            const res = await startPayment(bookingId, method);
            if (res.mode === 'cash') {
                toast.success('Booking confirmed', { description: 'Pay the driver in cash at pickup.' });
                finish({ amount: res.amount, transactionId: 'CASH' }, 'CASH');
                return;
            }
            setSession(res);
        } catch (err) {
            toast.error('Could not start payment', { description: errorMessage(err) });
        } finally {
            setLoading(false);
        }
    };

    const handleCardSuccess = async (paymentIntentId: string) => {
        if (!bookingId) return;
        try {
            const payment = await confirmPayment(bookingId, paymentIntentId);
            finish(payment, 'CARD');
        } catch (err) {
            toast.error('Payment received but confirmation failed', { description: errorMessage(err) });
        }
    };

    const handleDemoPay = async () => {
        if (!bookingId) return;
        setLoading(true);
        try {
            const payment = await confirmPayment(bookingId);
            toast.success('Demo payment complete');
            finish(payment, 'CARD_DEMO');
        } catch (err) {
            toast.error('Payment failed', { description: errorMessage(err) });
        } finally {
            setLoading(false);
        }
    };

    if (!ride || !bookingId) {
        return (
            <div className="page-container py-16">
                <EmptyState
                    icon={AlertCircle}
                    title="Checkout session expired"
                    description="Open the booking from My bookings once the driver has accepted it, then pay from there."
                    action={
                        <Button asChild>
                            <Link to="/my-bookings">My bookings</Link>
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
                    Your driver accepted the request. Pay to lock in your seat.
                </p>
            </div>

            <div className="grid gap-6 lg:grid-cols-[1fr_420px] lg:items-start">
                <section className="surface order-2 p-5 sm:p-8 lg:order-1">
                    {!session && (
                        <div className="space-y-5">
                            <h2 className="font-display text-lg font-bold text-foreground">How would you like to pay?</h2>
                            <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Payment method">
                                {METHODS.map(({ id, name, description, icon: Icon }) => (
                                    <button
                                        key={id}
                                        type="button"
                                        role="radio"
                                        aria-checked={method === id}
                                        onClick={() => setMethod(id)}
                                        className={cn(
                                            'flex items-start gap-3 rounded-xl border p-4 text-left transition-colors',
                                            method === id
                                                ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                                                : 'border-border hover:border-primary/40',
                                        )}
                                    >
                                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                            <Icon className="h-5 w-5" />
                                        </span>
                                        <span>
                                            <span className="block font-semibold text-foreground">{name}</span>
                                            <span className="block text-sm text-muted-foreground">{description}</span>
                                        </span>
                                    </button>
                                ))}
                            </div>
                            <Button size="xl" className="w-full" onClick={handleContinue} disabled={loading}>
                                {loading ? <Loader2 className="animate-spin" /> : method === 'CASH' ? <Banknote /> : <Lock />}
                                {method === 'CASH' ? 'Confirm with cash' : `Continue to pay ₹${amount.toFixed(2)}`}
                            </Button>
                        </div>
                    )}

                    {session?.mode === 'stripe' && stripePromise && session.clientSecret && (
                        <div>
                            <h2 className="font-display text-lg font-bold text-foreground">Pay with card</h2>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Stripe test mode: use card 4242 4242 4242 4242, any future expiry and any CVC.
                            </p>
                            <Elements stripe={stripePromise}>
                                <StripePaymentForm
                                    clientSecret={session.clientSecret}
                                    amount={session.amount}
                                    onSuccess={handleCardSuccess}
                                    onCancel={() => setSession(null)}
                                />
                            </Elements>
                        </div>
                    )}

                    {session?.mode === 'demo' && (
                        <div className="space-y-5">
                            <div className="flex items-start gap-3 rounded-xl border border-warning/40 bg-warning/10 p-4">
                                <FlaskConical className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
                                <div className="text-sm">
                                    <p className="font-semibold text-foreground">Demo payment</p>
                                    <p className="mt-1 text-muted-foreground">
                                        Stripe keys aren't configured on this deployment, so no card is collected or
                                        charged. The server still records the payment and confirms the booking.
                                    </p>
                                </div>
                            </div>
                            <div className="flex flex-col-reverse gap-2 sm:flex-row">
                                <Button variant="outline" className="flex-1" onClick={() => setSession(null)} disabled={loading}>
                                    Back
                                </Button>
                                <Button className="flex-1" onClick={handleDemoPay} disabled={loading}>
                                    {loading ? <Loader2 className="animate-spin" /> : <Lock />} Pay ₹{session.amount.toFixed(2)} (demo)
                                </Button>
                            </div>
                        </div>
                    )}
                </section>

                <aside className="surface order-1 overflow-hidden lg:sticky lg:top-24 lg:order-2">
                    {ride.vehicleImage ? (
                        <img src={ride.vehicleImage} className="h-40 w-full object-cover" alt="Vehicle" />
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
                                    <p className="truncate font-semibold text-foreground">{ride.source}</p>
                                    <p className="truncate font-semibold text-foreground">{ride.destination}</p>
                                </div>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-sm">
                            <div className="rounded-lg bg-muted/60 p-3">
                                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                    <CalendarClock className="h-3.5 w-3.5" /> Departure
                                </p>
                                <p className="mt-1 font-medium text-foreground">{formatDeparture(ride.departureTime)}</p>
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
                                <dd className="text-foreground">₹{Number(ride.farePerSeat).toFixed(2)}</dd>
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
                            <span className="font-display text-2xl font-bold text-foreground">₹{amount.toFixed(2)}</span>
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
