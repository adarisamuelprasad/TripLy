package com.triply.triplybackend.auth;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import java.time.Duration;

/** Brute-force limits for sign-in and sign-up ({@code triply.auth.*}). */
@Validated
@ConfigurationProperties(prefix = "triply.auth")
public record AuthLimitsProperties(
        @Min(1) int maxFailedLogins,
        @NotNull Duration lockout,
        @Min(1) int maxRegistrationsPerHour) {
}
