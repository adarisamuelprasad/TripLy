package com.triply.triplybackend.integration;

import com.triply.triplybackend.core.config.HttpClientProperties;
import org.junit.jupiter.api.Test;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

/** Outside-API wrappers in their offline modes: no network calls are made here. */
class IntegrationServicesTest {

    private final HttpClientProperties http = new HttpClientProperties(Duration.ofSeconds(4), Duration.ofSeconds(10));

    // ---- Stripe ----

    @Test
    void withoutAKeyPaymentsRunInDemoMode() {
        StripeService stripe = new StripeService(new StripeProperties("", "pk_test_x"), http);
        stripe.init();

        assertThat(stripe.isEnabled()).isFalse();
        assertThat(stripe.getPublishableKey()).isEmpty();
    }

    @Test
    void liveStripeKeyIsRefusedSoTheDemoCanNeverChargeARealCard() {
        StripeService stripe = new StripeService(new StripeProperties("sk_live_123", "pk_live_123"), http);
        stripe.init();

        assertThat(stripe.isEnabled()).isFalse();
    }

    @Test
    void rupeesAreConvertedToPaiseWithRounding() {
        assertThat(StripeService.toPaise(250.0)).isEqualTo(25_000L);
        assertThat(StripeService.toPaise(120.75)).isEqualTo(12_075L);
        assertThat(StripeService.toPaise(0.01)).isEqualTo(1L);
    }

    // ---- road distance ----

    @Test
    void withoutAnApiKeyDistanceFallsBackToStraightLine() {
        GoogleMapsService maps = new GoogleMapsService(
                new RoutingProperties("", "https://example.invalid/directions"), http);

        // One degree of latitude is about 111.2 km anywhere on Earth.
        assertThat(maps.calculateDistance(17.0, 78.0, 18.0, 78.0)).isCloseTo(111.2, within(0.5));
        assertThat(maps.calculateDistance(17.385, 78.4867, 17.385, 78.4867)).isZero();
    }
}
