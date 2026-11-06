import React, { useState } from "react";
import { useStripe, useElements, CardElement } from "@stripe/react-stripe-js";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Loader2, Lock } from "lucide-react";

/** Stripe renders inside an iframe, so resolve our theme tokens to concrete colors. */
const cardStyle = () => {
    const css = getComputedStyle(document.documentElement);
    const token = (name: string) => `hsl(${css.getPropertyValue(name).trim().split(" ").join(", ")})`;
    return {
        base: {
            fontSize: "16px",
            fontFamily: "Inter, system-ui, sans-serif",
            color: token("--foreground"),
            iconColor: token("--muted-foreground"),
            "::placeholder": { color: token("--muted-foreground") },
        },
        invalid: { color: token("--destructive"), iconColor: token("--destructive") },
    };
};

interface StripePaymentFormProps {
    clientSecret: string;
    onSuccess: (paymentIntentId: string) => void;
    onCancel: () => void;
    amount: number;
}

const StripePaymentForm = ({ clientSecret, onSuccess, onCancel, amount }: StripePaymentFormProps) => {
    const stripe = useStripe();
    const elements = useElements();
    const [isProcessing, setIsProcessing] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!stripe || !elements) {
            return;
        }

        setIsProcessing(true);

        const cardElement = elements.getElement(CardElement);

        if (!cardElement) {
            setIsProcessing(false);
            return;
        }

        try {
            // For mock testing, if clientSecret starts with pi_mock, skip real confirmation
            if (clientSecret.startsWith("pi_mock")) {
                setTimeout(() => {
                    toast.success("Mock payment successful!");
                    onSuccess(clientSecret);
                    setIsProcessing(false);
                }, 1500);
                return;
            }

            const { error, paymentIntent } = await stripe.confirmCardPayment(clientSecret, {
                payment_method: {
                    card: cardElement,
                },
            });

            if (error) {
                toast.error(error.message || "Payment failed");
                console.error(error);
            } else if (paymentIntent && paymentIntent.status === "succeeded") {
                toast.success("Payment successful!");
                onSuccess(paymentIntent.id);
            }
        } catch (err) {
            toast.error("An unexpected error occurred.");
            console.error(err);
        } finally {
            setIsProcessing(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-5 py-4">
            <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Card details</label>
                <div className="rounded-lg border border-input bg-card px-3 py-3.5 shadow-sm transition-colors focus-within:border-primary focus-within:ring-4 focus-within:ring-ring/15">
                    <CardElement options={{ style: cardStyle() }} />
                </div>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Lock className="h-3 w-3" /> Card details are sent directly to Stripe and never touch our servers.
                </p>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-muted/60 px-4 py-3 text-sm">
                <span className="text-muted-foreground">Amount to pay</span>
                <span className="font-display text-lg font-bold text-foreground">₹{amount.toFixed(2)}</span>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button
                    type="button"
                    variant="outline"
                    className="flex-1"
                    onClick={onCancel}
                    disabled={isProcessing}
                >
                    Cancel
                </Button>
                <Button
                    type="submit"
                    className="flex-1"
                    disabled={!stripe || isProcessing}
                >
                    {isProcessing ? (
                        <>
                            <Loader2 className="animate-spin" /> Processing…
                        </>
                    ) : (
                        <>
                            <Lock /> Pay ₹{amount.toFixed(2)}
                        </>
                    )}
                </Button>
            </div>
        </form>
    );
};

export default StripePaymentForm;
