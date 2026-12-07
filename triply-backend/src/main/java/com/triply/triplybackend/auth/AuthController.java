package com.triply.triplybackend.auth;

import com.triply.triplybackend.auth.dto.LoginRequest;
import com.triply.triplybackend.auth.dto.RegisterRequest;
import com.triply.triplybackend.user.ERole;
import com.triply.triplybackend.user.User;
import com.triply.triplybackend.user.Vehicle;

import com.triply.triplybackend.core.security.JwtUtil;
import com.triply.triplybackend.user.UserService;
import com.triply.triplybackend.auth.dto.JwtResponse;
import com.triply.triplybackend.user.UserRepository;
import com.triply.triplybackend.core.web.ApiResponse;
import com.triply.triplybackend.core.exception.ApiException;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.Optional;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    @Autowired
    private UserService userService;
    @Autowired
    private UserRepository repo;
    @Autowired
    private JwtUtil jwt;
    @Autowired
    private AuthThrottle throttle;

    private static final BCryptPasswordEncoder ENCODER = new BCryptPasswordEncoder();
    /** Compared against when the email is unknown, so a miss costs the same time as a wrong password. */
    private static final String DUMMY_HASH = ENCODER.encode("not-a-real-password");

    @PostMapping("/register")
    public ResponseEntity<ApiResponse<JwtResponse>> register(@RequestBody RegisterRequest r, HttpServletRequest http) {
        throttle.checkRegistration(http.getRemoteAddr());

        if (r.getEmail() == null || !r.getEmail().matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$"))
            throw new ApiException(HttpStatus.BAD_REQUEST, "Enter a valid email address");
        if (r.getPassword() == null || r.getPassword().length() < 8 || r.getPassword().length() > 72
                || !r.getPassword().matches(".*[A-Za-z].*") || !r.getPassword().matches(".*\\d.*"))
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Password must be 8 to 72 characters and include a letter and a number");
        if (r.getName() == null || r.getName().isBlank())
            throw new ApiException(HttpStatus.BAD_REQUEST, "Name is required");
        r.setEmail(r.getEmail().trim().toLowerCase());
        if (repo.existsByEmail(r.getEmail()))
            throw new ApiException(HttpStatus.BAD_REQUEST, "Email already exists");

        User u = new User();
        u.setEmail(r.getEmail());
        u.setPassword(r.getPassword());
        u.setName(r.getName());
        u.setPhone(r.getPhone());

        if ("DRIVER".equalsIgnoreCase(r.getRole())) {
            // A driver signs up with their car; without these the vehicle row fails a NOT NULL constraint (500).
            if (r.getVehicleModel() == null || r.getVehicleModel().isBlank()
                    || r.getLicensePlate() == null || r.getLicensePlate().isBlank())
                throw new ApiException(HttpStatus.BAD_REQUEST, "Drivers need a vehicle model and licence plate");
            if (r.getCapacity() == null || r.getCapacity() < 1 || r.getCapacity() > 7)
                throw new ApiException(HttpStatus.BAD_REQUEST, "Seats must be between 1 and 7");
            u.setRole(ERole.ROLE_DRIVER);

            u.setVehicleModel(r.getVehicleModel());
            u.setLicensePlate(r.getLicensePlate());
            u.setCapacity(r.getCapacity());

            Vehicle v = new Vehicle();
            v.setModel(r.getVehicleModel());
            v.setPlateNumber(r.getLicensePlate());
            v.setCapacity(r.getCapacity());
            v.setAcAvailable(r.getAcAvailable() != null ? r.getAcAvailable() : false);
            v.setSunroofAvailable(r.getSunroofAvailable() != null ? r.getSunroofAvailable() : false);
            v.setImageUrl(r.getImageUrl());
            v.setUser(u); 

            u.getVehicles().add(v);
        } else {
            u.setRole(ERole.ROLE_PASSENGER);
        }

        User saved = userService.register(u);

        String token = jwt.generateToken(saved.getEmail(), saved.getId(), saved.getRole().name());
        String refreshToken = jwt.generateRefreshToken(saved.getEmail());
        
        // Email delivery isn't wired up (free hosts block SMTP), so the verification token is only created.
        userService.generateVerificationToken(saved, "EMAIL_VERIFICATION");

        return ResponseEntity.ok(ApiResponse.success(
                new JwtResponse(token, "Bearer", refreshToken, saved.getId(), saved.getEmail(), saved.getRole().name(),
                        saved.getName(), saved.getPhone()), "User registered successfully"));
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<JwtResponse>> login(@RequestBody LoginRequest r, HttpServletRequest http) {

        String email = r.getEmail() == null ? "" : r.getEmail().trim().toLowerCase();
        String ip = http.getRemoteAddr();
        throttle.checkLogin(email, ip);
        String password = r.getPassword() == null ? "" : r.getPassword();
        User user = repo.findByEmail(email).orElse(null);
        // Always run bcrypt, so an unknown email answers as slowly as a wrong password (no account probing).
        boolean ok = ENCODER.matches(password, user != null ? user.getPassword() : DUMMY_HASH) && user != null;
        if (!ok) {
            throttle.loginFailed(email, ip);
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid credentials");
        }
        throttle.loginSucceeded(email);

        if (user.getBlocked() != null && user.getBlocked()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Account is blocked");
        }

        String token = jwt.generateToken(user.getEmail(), user.getId(), user.getRole().name());
        String refreshToken = jwt.generateRefreshToken(user.getEmail());

        return ResponseEntity.ok(ApiResponse.success(
                new JwtResponse(token, "Bearer", refreshToken, user.getId(), user.getEmail(), user.getRole().name(), user.getName(),
                        user.getPhone()), "Login successful"));
    }

    @PostMapping("/refresh-token")
    public ResponseEntity<ApiResponse<JwtResponse>> refreshToken(@RequestBody TokenRefreshRequest request) {
        String requestRefreshToken = request.refreshToken();

        // Access tokens carry a role claim and refresh tokens don't. Without this check a stolen
        // short-lived access token could be traded for a long-lived refresh token.
        if (requestRefreshToken != null && jwt.validate(requestRefreshToken)
                && jwt.getClaims(requestRefreshToken).get("role") == null) {
            String email = jwt.extractUsername(requestRefreshToken);
            User user = repo.findByEmail(email)
                    .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "User not found"));
            // A blocked user must not keep their session alive by refreshing.
            if (Boolean.TRUE.equals(user.getBlocked())) {
                throw new ApiException(HttpStatus.FORBIDDEN, "Account is blocked");
            }

            String token = jwt.generateToken(user.getEmail(), user.getId(), user.getRole().name());
            String newRefreshToken = jwt.generateRefreshToken(user.getEmail());

            return ResponseEntity.ok(ApiResponse.success(
                new JwtResponse(token, "Bearer", newRefreshToken, user.getId(), user.getEmail(), user.getRole().name(), user.getName(),
                        user.getPhone()), "Token refreshed successfully"));
        }
        throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid refresh token");
    }

    @GetMapping("/verify-email")
    public ResponseEntity<ApiResponse<String>> verifyEmail(@RequestParam String token) {
        userService.verifyEmail(token);
        return ResponseEntity.ok(ApiResponse.success(null, "Email verified successfully"));
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<ApiResponse<String>> forgotPassword(@RequestBody ForgotPasswordRequest request) {
        // Same answer whether or not the account exists, so this can't be used to find out who is registered.
        String email = request.email() == null ? "" : request.email().trim().toLowerCase();
        repo.findByEmail(email).ifPresent(user -> {
            // Email delivery isn't wired up (free hosts block SMTP), so the token is only created.
            userService.generateVerificationToken(user, "PASSWORD_RESET");
            org.slf4j.LoggerFactory.getLogger(AuthController.class).info("Password reset requested for user {}", user.getId());
        });
        return ResponseEntity.ok(ApiResponse.success(null, "If that account exists, a reset link has been sent"));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<ApiResponse<String>> resetPassword(@RequestBody ResetPasswordRequest request) {
        userService.resetPassword(request.token(), request.newPassword());
        return ResponseEntity.ok(ApiResponse.success(null, "Password reset successfully"));
    }

    public record TokenRefreshRequest(String refreshToken) {}
    public record ForgotPasswordRequest(String email) {}
    public record ResetPasswordRequest(String token, String newPassword) {}
}
