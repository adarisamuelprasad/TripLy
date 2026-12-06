package com.triply.triplybackend.demo;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Keeps the demo's rolling week and guided states fresh on long-running instances. */
@Component
public class DemoRefreshJob {

    private final DemoDataSeeder demoSeeder;

    public DemoRefreshJob(DemoDataSeeder demoSeeder) {
        this.demoSeeder = demoSeeder;
    }

    @Scheduled(fixedDelayString = "PT3H", initialDelayString = "PT3H")
    public void refreshDemoData() {
        demoSeeder.run(null);
    }
}
