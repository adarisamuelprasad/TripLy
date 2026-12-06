package com.triply.triplybackend.core.config;

import com.triply.triplybackend.core.security.JwtProperties;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.autoconfigure.validation.ValidationAutoConfiguration;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Configuration;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;

/** The app must refuse to start with bad settings instead of failing later at runtime. */
class ConfigValidationTest {

    @Configuration
    @EnableConfigurationProperties({JwtProperties.class, HttpClientProperties.class})
    static class PropsOnly {
    }

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withConfiguration(AutoConfigurations.of(ValidationAutoConfiguration.class))
            .withUserConfiguration(PropsOnly.class)
            .withPropertyValues(
                    "triply.jwt.expiration=24h",
                    "triply.jwt.refresh-expiration=7d",
                    "triply.http.connect-timeout=4s",
                    "triply.http.read-timeout=10s");

    @Test
    void validSettingsBindIntoTypedValues() {
        runner.withPropertyValues("triply.jwt.secret=a-secret-that-is-at-least-32-characters")
                .run(ctx -> {
                    assertThat(ctx).hasNotFailed();
                    assertThat(ctx.getBean(JwtProperties.class).expiration()).isEqualTo(Duration.ofHours(24));
                    assertThat(ctx.getBean(HttpClientProperties.class).readTimeout()).isEqualTo(Duration.ofSeconds(10));
                });
    }

    @Test
    void shortJwtSecretStopsStartup() {
        runner.withPropertyValues("triply.jwt.secret=too-short")
                .run(ctx -> assertThat(ctx).hasFailed()
                        .getFailure().rootCause().hasMessageContaining("at least 32 characters"));
    }

    @Test
    void missingJwtSecretStopsStartup() {
        runner.run(ctx -> assertThat(ctx).hasFailed());
    }
}
