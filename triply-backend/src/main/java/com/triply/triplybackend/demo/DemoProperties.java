package com.triply.triplybackend.demo;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Demo data switch ({@code triply.demo.*}).
 *
 * @param enabled seed demo logins and sample rides on startup (env DEMO_SEED)
 */
@ConfigurationProperties(prefix = "triply.demo")
public record DemoProperties(boolean enabled) {
}
