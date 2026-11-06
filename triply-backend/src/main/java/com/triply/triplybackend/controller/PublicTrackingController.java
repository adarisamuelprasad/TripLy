package com.triply.triplybackend.controller;

import com.triply.triplybackend.service.TrackingService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Read-only trip view for people who were sent a share link (no login). */
@RestController
@RequestMapping("/api/public/track")
public class PublicTrackingController {

    private final TrackingService trackingService;

    public PublicTrackingController(TrackingService trackingService) {
        this.trackingService = trackingService;
    }

    @GetMapping("/{token}")
    public ResponseEntity<?> getSharedTrip(@PathVariable String token) {
        return ResponseEntity.ok(trackingService.getSnapshotByToken(token));
    }
}
