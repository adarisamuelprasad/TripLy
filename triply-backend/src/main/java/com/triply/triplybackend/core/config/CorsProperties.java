package com.triply.triplybackend.core.config;

import jakarta.validation.constraints.NotBlank;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * Browser origins allowed to call the API and open the WebSocket ({@code triply.cors.*}).
 *
 * @param allowedOrigins comma-separated origin patterns, wildcards allowed,
 *                       e.g. "https://triply.vercel.app,https://*.vercel.app" (env ALLOWED_ORIGINS)
 */
@Validated
@ConfigurationProperties(prefix = "triply.cors")
public record CorsProperties(@NotBlank String allowedOrigins) {
}
