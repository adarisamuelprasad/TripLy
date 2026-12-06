package com.triply.triplybackend.integration;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Stripe keys ({@code triply.stripe.*}). Both empty = demo payment mode.
 *
 * @param secretKey      sk_test_... (env STRIPE_SECRET_KEY); live keys are refused
 * @param publishableKey pk_test_... (env STRIPE_PUBLISHABLE_KEY), handed to the frontend
 */
@ConfigurationProperties(prefix = "triply.stripe")
public record StripeProperties(String secretKey, String publishableKey) {
}
