package com.triply.triplybackend.admin;

import com.triply.triplybackend.booking.Booking;
import com.triply.triplybackend.ride.Ride;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * The admin console's platform controls. Like everything under /api/admin it requires ROLE_ADMIN
 * (SecurityConfig); the public demo admin is further limited to sample data in the service.
 */
@RestController
@RequestMapping("/api/admin")
public class AdminConsoleController {

    private final AdminConsoleService console;

    public AdminConsoleController(AdminConsoleService console) {
        this.console = console;
    }

    @GetMapping("/overview")
    public Map<String, Object> overview(Principal principal) {
        return console.overview(principal.getName());
    }

    @GetMapping("/users/{id}/details")
    public Map<String, Object> userDetails(@PathVariable Long id, Principal principal) {
        return console.userDetails(principal.getName(), id);
    }

    public record RideEdit(Double farePerSeat, Integer availableSeats, LocalDateTime departureTime) {}

    @PutMapping("/rides/{id}")
    public Ride updateRide(@PathVariable Long id, @RequestBody RideEdit body, Principal principal) {
        return console.updateRide(principal.getName(), id, body.farePerSeat(), body.availableSeats(), body.departureTime());
    }

    public record Reason(String reason) {}

    @PostMapping("/rides/{id}/cancel")
    public Map<String, Object> cancelRide(@PathVariable Long id, @RequestBody(required = false) Reason body,
            Principal principal) {
        return console.cancelRide(principal.getName(), id, body == null ? null : body.reason());
    }

    @PostMapping("/bookings/{id}/cancel")
    public Booking cancelBooking(@PathVariable Long id, @RequestBody(required = false) Reason body, Principal principal) {
        return console.cancelBooking(principal.getName(), id, body == null ? null : body.reason());
    }

    @GetMapping("/trips/live")
    public List<Map<String, Object>> liveTrips(Principal principal) {
        return console.liveTrips(principal.getName());
    }

    @PostMapping("/trips/{rideId}/complete")
    public Map<String, Object> completeTrip(@PathVariable Long rideId, Principal principal) {
        return console.completeTrip(principal.getName(), rideId);
    }

    @GetMapping("/reviews")
    public List<Map<String, Object>> reviews(Principal principal) {
        return console.reviewList(principal.getName());
    }

    @DeleteMapping("/reviews/{id}")
    public ResponseEntity<Void> deleteReview(@PathVariable Long id, Principal principal) {
        console.deleteReview(principal.getName(), id);
        return ResponseEntity.noContent().build();
    }

    public record AnnouncementRequest(String title, String message, String audience) {}

    @PostMapping("/announcements")
    public Map<String, Object> announce(@RequestBody AnnouncementRequest body, Principal principal) {
        return console.announce(principal.getName(), body.title(), body.message(), body.audience());
    }

    @GetMapping("/announcements")
    public List<Map<String, Object>> announcements(Principal principal) {
        return console.announcementHistory(principal.getName());
    }

    @PostMapping("/demo/refresh")
    public Map<String, Object> refreshDemo() {
        return console.refreshDemo();
    }

    @GetMapping("/system")
    public Map<String, Object> system() {
        return console.system();
    }
}
