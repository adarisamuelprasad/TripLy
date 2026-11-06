package com.triply.triplybackend.controller;

import com.triply.triplybackend.exception.ApiException;
import com.triply.triplybackend.service.TrackingService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** Live trip tracking for the ride's driver and its booked passengers. */
@RestController
@RequestMapping("/api/tracking")
public class TrackingController {

    private final TrackingService trackingService;

    public TrackingController(TrackingService trackingService) {
        this.trackingService = trackingService;
    }

    @GetMapping("/rides/{rideId}")
    public ResponseEntity<?> getTracking(@PathVariable Long rideId, Authentication auth) {
        return ResponseEntity.ok(trackingService.getSnapshotForUser(rideId, email(auth)));
    }

    /** Trip status for several rides, e.g. {@code ?rideIds=1,2,3}. */
    @GetMapping("/status")
    public ResponseEntity<?> getStatuses(@RequestParam List<Long> rideIds) {
        return ResponseEntity.ok(trackingService.getStatuses(rideIds));
    }

    @PostMapping("/rides/{rideId}/start")
    public ResponseEntity<?> startTrip(@PathVariable Long rideId, Authentication auth) {
        return ResponseEntity.ok(trackingService.startTrip(rideId, email(auth)));
    }

    /** Body: {@code {"lat": 12.97, "lng": 77.59, "heading": 90, "speed": 13.4}} */
    @PostMapping("/rides/{rideId}/location")
    public ResponseEntity<?> updateLocation(@PathVariable Long rideId, @RequestBody Map<String, Object> body,
            Authentication auth) {
        return ResponseEntity.ok(trackingService.updateLocation(rideId, email(auth),
                toDouble(body.get("lat")), toDouble(body.get("lng")),
                toDouble(body.get("heading")), toDouble(body.get("speed"))));
    }

    @PostMapping("/rides/{rideId}/complete")
    public ResponseEntity<?> completeTrip(@PathVariable Long rideId, Authentication auth) {
        return ResponseEntity.ok(trackingService.completeTrip(rideId, email(auth)));
    }

    @PostMapping("/rides/{rideId}/share/reset")
    public ResponseEntity<?> resetShareLink(@PathVariable Long rideId, Authentication auth) {
        return ResponseEntity.ok(trackingService.resetShareLink(rideId, email(auth)));
    }

    private static String email(Authentication auth) {
        if (auth == null || auth.getPrincipal() == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Unauthorized");
        }
        return (String) auth.getPrincipal();
    }

    private static Double toDouble(Object value) {
        if (value instanceof Number n) return n.doubleValue();
        if (value instanceof String s && !s.isBlank()) {
            try {
                return Double.parseDouble(s);
            } catch (NumberFormatException ignored) {
                return null;
            }
        }
        return null;
    }
}
