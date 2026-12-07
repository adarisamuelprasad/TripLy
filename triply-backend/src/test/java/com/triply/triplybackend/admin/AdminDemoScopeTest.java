package com.triply.triplybackend.admin;

import com.triply.triplybackend.demo.DemoAccounts;
import com.triply.triplybackend.user.ERole;
import com.triply.triplybackend.user.User;
import com.triply.triplybackend.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import com.triply.triplybackend.core.security.JwtUtil;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * The demo admin's password is printed on the login page, so anyone can be it.
 * It must never see people who registered for real.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AdminDemoScopeTest {

    private static final String REAL_ADMIN = "real.admin@example.com";

    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired JwtUtil jwt;

    private String realEmail;
    private String sampleEmail;

    @BeforeEach
    void setUp() {
        user(DemoAccounts.ADMIN, ERole.ROLE_ADMIN, true);
        user(REAL_ADMIN, ERole.ROLE_ADMIN, false);
        realEmail = "real." + UUID.randomUUID() + "@example.com";
        sampleEmail = "sample." + UUID.randomUUID() + "@triply.app";
        user(realEmail, ERole.ROLE_PASSENGER, false);
        user(sampleEmail, ERole.ROLE_PASSENGER, true);
    }

    @Test
    void demoAdminSeesSampleUsersButNeverRealOnes() throws Exception {
        String body = mvc.perform(get("/api/admin/users").header("Authorization", bearer(DemoAccounts.ADMIN)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        assertThat(body).contains(sampleEmail).doesNotContain(realEmail).doesNotContain(REAL_ADMIN);
    }

    @Test
    void realAdminSeesEveryone() throws Exception {
        String body = mvc.perform(get("/api/admin/users").header("Authorization", bearer(REAL_ADMIN)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        assertThat(body).contains(sampleEmail).contains(realEmail);
    }

    @Test
    void demoAdminListsOfRidesBookingsAndPaymentsLoad() throws Exception {
        mvc.perform(get("/api/admin/rides").header("Authorization", bearer(DemoAccounts.ADMIN))).andExpect(status().isOk());
        mvc.perform(get("/api/admin/bookings").header("Authorization", bearer(DemoAccounts.ADMIN))).andExpect(status().isOk());
        mvc.perform(get("/api/admin/payments").header("Authorization", bearer(DemoAccounts.ADMIN))).andExpect(status().isOk());
    }

    private String bearer(String email) {
        User u = users.findByEmail(email).orElseThrow();
        return "Bearer " + jwt.generateToken(email, u.getId(), u.getRole().name());
    }

    private void user(String email, ERole role, boolean demo) {
        if (users.findByEmail(email).isPresent()) {
            return;
        }
        User u = new User();
        u.setEmail(email);
        u.setName("Test " + role);
        u.setPhone(String.valueOf(7_000_000_000L + Math.abs(email.hashCode() % 999_999_999)));
        u.setRole(role);
        u.setPassword("{noop}unused");
        u.setDemoAccount(demo);
        users.save(u);
    }
}
