package com.triply.triplybackend;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

/**
 * Starts the whole application on H2: every bean wires, Flyway applies the
 * migrations, and Hibernate's ddl-auto=validate confirms the entities match them.
 */
@SpringBootTest
@ActiveProfiles("test")
class TriplyBackendApplicationTests {

    @Test
    void contextLoads() {
    }
}
