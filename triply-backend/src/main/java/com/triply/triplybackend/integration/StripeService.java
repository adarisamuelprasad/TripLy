package com.triply.triplybackend.integration;

import com.stripe.Stripe;
import com.stripe.exception.StripeException;
import com.stripe.model.PaymentIntent;
import com.stripe.model.Refund;
import com.stripe.net.RequestOptions;
import com.stripe.param.PaymentIntentCreateParams;
import com.stripe.param.RefundCreateParams;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * Thin wrapper over the Stripe API.
 *
 * When STRIPE_SECRET_KEY is not set the app runs in demo payment mode: no
 * PaymentIntent is created and the booking is confirmed with a "demo_"
 * transaction id. Live keys are refused so a deployed demo can never charge a
 * real card.
 */
@Service
public class StripeService {

    private static final Logger log = LoggerFactory.getLogger(StripeService.class);

    @Value("${stripe.secret-key:}")
    private String secretKey;

    @Value("${stripe.publishable-key:}")
    private String publishableKey;

    @PostConstruct
    void init() {
        if (secretKey != null && secretKey.startsWith("sk_live")) {
            log.warn("Refusing a live Stripe key: TripLy only runs Stripe in test mode. Falling back to demo payments.");
            secretKey = "";
        }
        if (isEnabled()) {
            Stripe.apiKey = secretKey;
            log.info("Stripe payments enabled (test mode)");
        } else {
            log.info("Stripe not configured: card payments run in demo mode");
        }
    }

    public boolean isEnabled() {
        return secretKey != null && !secretKey.isBlank();
    }

    public String getPublishableKey() {
        return isEnabled() ? publishableKey : "";
    }

    /** Amount is in rupees; Stripe wants the smallest unit (paise). */
    public PaymentIntent createPaymentIntent(long bookingId, double amountRupees, int attempt) throws StripeException {
        PaymentIntentCreateParams params = PaymentIntentCreateParams.builder()
                .setAmount(toPaise(amountRupees))
                .setCurrency("inr")
                .addPaymentMethodType("card")
                .setDescription("TripLy ride booking #" + bookingId)
                .putMetadata("bookingId", String.valueOf(bookingId))
                .build();
        RequestOptions options = RequestOptions.builder()
                .setIdempotencyKey("triply-booking-" + bookingId + "-" + attempt)
                .build();
        return PaymentIntent.create(params, options);
    }

    public PaymentIntent retrieve(String paymentIntentId) throws StripeException {
        return PaymentIntent.retrieve(paymentIntentId);
    }

    public Refund refund(String paymentIntentId) throws StripeException {
        return Refund.create(RefundCreateParams.builder().setPaymentIntent(paymentIntentId).build());
    }

    public static long toPaise(double amountRupees) {
        return Math.round(amountRupees * 100);
    }
}
