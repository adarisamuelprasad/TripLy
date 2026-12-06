package com.triply.triplybackend.core.config;

import jakarta.validation.constraints.NotNull;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import java.time.Duration;

/**
 * Timeouts for every call that leaves this process (maps API, Stripe).
 * No outbound call may wait forever ({@code triply.http.*}).
 *
 * @param connectTimeout time allowed to open the connection (env HTTP_CONNECT_TIMEOUT)
 * @param readTimeout    time allowed to wait for the response (env HTTP_READ_TIMEOUT)
 */
@Validated
@ConfigurationProperties(prefix = "triply.http")
public record HttpClientProperties(@NotNull Duration connectTimeout, @NotNull Duration readTimeout) {
}
