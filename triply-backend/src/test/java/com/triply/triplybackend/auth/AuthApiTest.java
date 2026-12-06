package com.triply.triplybackend.auth;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Real HTTP requests through the whole stack (security filter, controller,
 * service, JPA) against the H2 test database.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthApiTest {

    private static final String PASSWORD = "Passw0rd!x";

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;

    @Test
    void registerReturnsATokenThatOpensProtectedEndpoints() throws Exception {
        String token = register(uniqueEmail(), "PASSENGER").path("token").asText();
        assertThat(token).isNotBlank();

        mvc.perform(get("/api/bookings/my").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
    }

    @Test
    void protectedEndpointWithoutATokenIs401() throws Exception {
        mvc.perform(get("/api/bookings/my")).andExpect(status().isUnauthorized());
    }

    @Test
    void protectedEndpointWithAForgedTokenIs401() throws Exception {
        mvc.perform(get("/api/bookings/my").header("Authorization", "Bearer not.a.real-token"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void loginWorksWithTheRightPasswordAndIgnoresEmailCase() throws Exception {
        String email = uniqueEmail();
        register(email, "PASSENGER");

        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("email", email.toUpperCase(), "password", PASSWORD))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.role").value("ROLE_PASSENGER"));
    }

    @Test
    void loginWithAWrongPasswordIs401() throws Exception {
        String email = uniqueEmail();
        register(email, "PASSENGER");

        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("email", email, "password", "wrong-password"))))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void registeringTheSameEmailTwiceIs400() throws Exception {
        String email = uniqueEmail();
        register(email, "PASSENGER");

        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(body(registration(email, "PASSENGER"))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void shortPasswordIsRejected() throws Exception {
        Map<String, Object> r = registration(uniqueEmail(), "PASSENGER");
        r.put("password", "short");

        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON).content(body(r)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void driverMustRegisterWithAVehicle() throws Exception {
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(body(registration(uniqueEmail(), "DRIVER"))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void passengerCannotOpenAdminEndpoints() throws Exception {
        String token = register(uniqueEmail(), "PASSENGER").path("token").asText();

        mvc.perform(get("/api/admin/overview").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());
    }

    // ---- helpers ----

    private JsonNode register(String email, String role) throws Exception {
        MvcResult res = mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(body(registration(email, role))))
                .andExpect(status().isOk())
                .andReturn();
        return json.readTree(res.getResponse().getContentAsString()).path("data");
    }

    private static Map<String, Object> registration(String email, String role) {
        return new java.util.HashMap<>(Map.of("email", email, "password", PASSWORD, "name", "Test User",
                "phone", "9000000000", "role", role));
    }

    private static String uniqueEmail() {
        return "user." + UUID.randomUUID().toString().substring(0, 8) + "@example.com";
    }

    private String body(Object o) throws Exception {
        return json.writeValueAsString(o);
    }
}
