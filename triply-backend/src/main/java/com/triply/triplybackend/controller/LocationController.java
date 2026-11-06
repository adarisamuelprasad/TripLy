package com.triply.triplybackend.controller;

import com.triply.triplybackend.service.TrackingService;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.stereotype.Controller;

import java.security.Principal;
import java.util.Map;

@Controller
public class LocationController {

    private final TrackingService trackingService;

    public LocationController(TrackingService trackingService) {
        this.trackingService = trackingService;
    }

    /**
     * STOMP alternative to {@code POST /api/tracking/rides/{rideId}/location}.
     * Payload: {@code {"rideId": 12, "lat": 12.9716, "lng": 77.5946, "heading": 90, "speed": 12.5}}
     */
    @MessageMapping("/location.update")
    public void updateLocation(@Payload Map<String, Object> locationData, Principal principal) {
        if (principal == null || !(locationData.get("rideId") instanceof Number rideId)) return;

        trackingService.updateLocation(rideId.longValue(), principal.getName(),
                asDouble(locationData.get("lat")), asDouble(locationData.get("lng")),
                asDouble(locationData.get("heading")), asDouble(locationData.get("speed")));
    }

    private static Double asDouble(Object value) {
        return value instanceof Number n ? n.doubleValue() : null;
    }
}
