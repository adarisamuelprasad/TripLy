package com.triply.triplybackend;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.security.servlet.SecurityAutoConfiguration;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * Demo users and rides are created by {@link com.triply.triplybackend.demo.DemoDataSeeder}.
 * There are deliberately no hardcoded admin credentials: on a public deploy the
 * only admin login is the demo admin, which can't touch real accounts.
 */
@SpringBootApplication(exclude = { SecurityAutoConfiguration.class })
@ConfigurationPropertiesScan
@EnableCaching
@EnableScheduling
public class TriplyBackendApplication {

    public static void main(String[] args) {
        SpringApplication.run(TriplyBackendApplication.class, args);
    }
}
