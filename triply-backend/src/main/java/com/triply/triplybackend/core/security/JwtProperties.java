package com.triply.triplybackend.core.security;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import java.time.Duration;

/**
 * JWT settings ({@code triply.jwt.*} in application.properties).
 * Validated at startup: the app refuses to start with a missing or short secret.
 *
 * @param secret            HMAC key for HS256; at least 32 characters (env JWT_SECRET)
 * @param expiration        lifetime of an access token
 * @param refreshExpiration lifetime of a refresh token
 */
@Validated
@ConfigurationProperties(prefix = "triply.jwt")
public record JwtProperties(
        @NotBlank @Size(min = 32, message = "must be at least 32 characters for HS256") String secret,
        @NotNull Duration expiration,
        @NotNull Duration refreshExpiration) {
}
