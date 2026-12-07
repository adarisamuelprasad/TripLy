package com.triply.triplybackend.admin;

import com.triply.triplybackend.demo.DemoAccounts;
import com.triply.triplybackend.admin.dto.AdminUpdateUserRequest;
import com.triply.triplybackend.booking.Booking;
import com.triply.triplybackend.user.ERole;
import com.triply.triplybackend.payment.Payment;
import com.triply.triplybackend.ride.Ride;
import com.triply.triplybackend.user.User;
import com.triply.triplybackend.core.exception.ApiException;
import com.triply.triplybackend.booking.BookingRepository;
import com.triply.triplybackend.payment.PaymentRepository;
import com.triply.triplybackend.ride.RideRepository;
import com.triply.triplybackend.user.UserRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;

/** Everything under /api/admin requires ROLE_ADMIN (see SecurityConfig). */
@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final UserRepository users;
    private final RideRepository rides;
    private final BookingRepository bookings;
    private final PaymentRepository payments;

    private final com.fasterxml.jackson.databind.ObjectMapper mapper;

    public AdminController(UserRepository users, RideRepository rides, BookingRepository bookings,
            PaymentRepository payments, com.fasterxml.jackson.databind.ObjectMapper mapper) {
        this.users = users;
        this.rides = rides;
        this.bookings = bookings;
        this.payments = payments;
        this.mapper = mapper;
    }

    /**
     * The one place wallet balances are listed: User hides them everywhere else.
     * The public demo admin sees only demo-world users, never people who registered for real.
     */
    @GetMapping("/users")
    public List<java.util.Map<String, Object>> allUsers(Principal principal) {
        boolean demoAdmin = isDemoAdmin(principal);
        return users.findAll().stream()
                .filter(u -> !demoAdmin || DemoAccounts.isDemoWorld(u))
                .map(u -> {
            java.util.Map<String, Object> row = mapper.convertValue(u,
                    new com.fasterxml.jackson.core.type.TypeReference<java.util.Map<String, Object>>() {});
            row.put("walletBalance", u.getWalletBalance());
            return row;
        }).toList();
    }

    @PutMapping("/users/{id}")
    public ResponseEntity<User> updateUser(@PathVariable Long id, @RequestBody AdminUpdateUserRequest body,
            Principal principal) {
        User u = modifiable(id, principal);
        if (body.getName() != null) u.setName(body.getName());
        if (body.getPhone() != null) u.setPhone(body.getPhone());
        if (body.getBlocked() != null) u.setBlocked(body.getBlocked());
        if (body.getDriverVerified() != null) u.setDriverVerified(body.getDriverVerified());
        if (body.getVehicleModel() != null) u.setVehicleModel(body.getVehicleModel());
        if (body.getLicensePlate() != null) u.setLicensePlate(body.getLicensePlate());
        if (body.getCapacity() != null) u.setCapacity(body.getCapacity());
        if (body.getRole() != null) {
            try {
                u.setRole(ERole.valueOf(body.getRole()));
            } catch (IllegalArgumentException e) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown role " + body.getRole());
            }
        }
        return ResponseEntity.ok(users.save(u));
    }

    @DeleteMapping("/users/{id}")
    public ResponseEntity<Void> deleteUser(@PathVariable Long id, Principal principal) {
        User u = modifiable(id, principal);
        try {
            users.delete(u);
            users.flush();
        } catch (DataIntegrityViolationException e) {
            throw new ApiException(HttpStatus.CONFLICT, "This user has rides or bookings. Block them instead.");
        }
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/users/{id}/block")
    public ResponseEntity<Void> blockUser(@PathVariable Long id, @RequestParam boolean blocked, Principal principal) {
        User u = modifiable(id, principal);
        u.setBlocked(blocked);
        users.save(u);
        return ResponseEntity.ok().build();
    }

    @PostMapping("/users/{id}/verify-driver")
    public ResponseEntity<Void> verifyDriver(@PathVariable Long id, Principal principal) {
        User u = modifiable(id, principal);
        u.setDriverVerified(true);
        users.save(u);
        return ResponseEntity.ok().build();
    }

    @GetMapping("/rides")
    public List<Ride> allRides(Principal principal) {
        boolean demoAdmin = isDemoAdmin(principal);
        return rides.findAll().stream()
                .filter(r -> !demoAdmin || DemoAccounts.isDemoWorld(r.getDriver()))
                .toList();
    }

    @GetMapping("/bookings")
    public List<Booking> allBookings(Principal principal) {
        boolean demoAdmin = isDemoAdmin(principal);
        return bookings.findAll().stream()
                .filter(b -> !demoAdmin || demoWorldBooking(b))
                .toList();
    }

    @GetMapping("/payments")
    public List<Payment> allPayments(Principal principal) {
        boolean demoAdmin = isDemoAdmin(principal);
        return payments.findAll().stream()
                .filter(p -> !demoAdmin || (p.getBooking() != null && demoWorldBooking(p.getBooking())))
                .toList();
    }

    /** A booking is demo data only when both the passenger and the ride's driver are. */
    private static boolean demoWorldBooking(Booking b) {
        return DemoAccounts.isDemoWorld(b.getPassenger())
                && b.getRide() != null && DemoAccounts.isDemoWorld(b.getRide().getDriver());
    }

    private boolean isDemoAdmin(Principal principal) {
        return users.findByEmail(principal.getName()).map(DemoAccounts::isDemoLogin).orElse(true);
    }

    private User modifiable(Long id, Principal principal) {
        User target = users.findById(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));
        User admin = users.findByEmail(principal.getName())
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "User not found"));
        if (admin.getId().equals(target.getId())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "You can't change your own admin account here");
        }
        DemoAccounts.checkAdminMayModify(admin, target);
        return target;
    }
}
