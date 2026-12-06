package com.triply.triplybackend.core.security;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;

class JwtUtilTest {

    private static final String SECRET = "unit-test-secret-that-is-at-least-32-chars";

    private final JwtUtil jwt = new JwtUtil(new JwtProperties(SECRET, Duration.ofHours(1), Duration.ofDays(7)));

    @Test
    void accessTokenCarriesEmailUserIdAndRole() {
        String token = jwt.generateToken("rider@example.com", 42L, "ROLE_PASSENGER");

        assertThat(jwt.validate(token)).isTrue();
        assertThat(jwt.extractUsername(token)).isEqualTo("rider@example.com");
        assertThat(jwt.getClaims(token).get("uid", Long.class)).isEqualTo(42L);
        assertThat(jwt.getClaims(token).get("role")).isEqualTo("ROLE_PASSENGER");
    }

    @Test
    void refreshTokenHasNoRoleSoItCannotBeUsedAsAnAccessToken() {
        String refresh = jwt.generateRefreshToken("rider@example.com");

        assertThat(jwt.validate(refresh)).isTrue();
        assertThat(jwt.getClaims(refresh).get("role")).isNull();
    }

    @Test
    void tokenWithAnEditedPayloadIsRejected() {
        // A passenger rewrites their token's payload to claim ROLE_ADMIN but keeps the old signature.
        String[] parts = jwt.generateToken("rider@example.com", 42L, "ROLE_PASSENGER").split("\\.");
        String forgedPayload = Base64.getUrlEncoder().withoutPadding().encodeToString(
                "{\"sub\":\"rider@example.com\",\"uid\":42,\"role\":\"ROLE_ADMIN\"}".getBytes(StandardCharsets.UTF_8));

        assertThat(jwt.validate(parts[0] + "." + forgedPayload + "." + parts[2])).isFalse();
    }

    @Test
    void tokenSignedWithAnotherSecretIsRejected() {
        JwtUtil other = new JwtUtil(new JwtProperties("a-completely-different-secret-of-32+-chars",
                Duration.ofHours(1), Duration.ofDays(7)));

        assertThat(jwt.validate(other.generateToken("rider@example.com", 42L, "ROLE_ADMIN"))).isFalse();
    }

    @Test
    void expiredTokenIsRejected() {
        JwtUtil shortLived = new JwtUtil(new JwtProperties(SECRET, Duration.ofMillis(-1000), Duration.ofDays(7)));

        assertThat(jwt.validate(shortLived.generateToken("rider@example.com", 42L, "ROLE_PASSENGER"))).isFalse();
    }
}
