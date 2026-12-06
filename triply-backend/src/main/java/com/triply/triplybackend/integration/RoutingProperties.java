package com.triply.triplybackend.integration;

import jakarta.validation.constraints.NotBlank;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * OpenRouteService road-distance API ({@code triply.routing.*}).
 * Without an API key, distances fall back to the straight-line (Haversine) formula.
 *
 * @param apiKey        OpenRouteService key (env OPENROUTE_API_KEY), optional
 * @param directionsUrl directions endpoint
 */
@Validated
@ConfigurationProperties(prefix = "triply.routing")
public record RoutingProperties(String apiKey, @NotBlank String directionsUrl) {
}
