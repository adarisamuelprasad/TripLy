package com.triply.triplybackend.controller;

import com.triply.triplybackend.entity.Ride;
import com.triply.triplybackend.dto.requests.RideRequest;
import com.triply.triplybackend.dto.responses.RideDTO;
import com.triply.triplybackend.mapper.RideMapper;
import com.triply.triplybackend.service.RideService;
import com.triply.triplybackend.util.ApiResponse;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;

@RestController
@RequestMapping("/api/rides")
public class RideController {

    @Autowired
    private RideService rideService;

    @Autowired
    private RideMapper rideMapper;

    @PostMapping("/post")
    public ResponseEntity<ApiResponse<RideDTO>> postRide(@Valid @RequestBody RideRequest request, Principal principal) {
        if (principal == null) {
            return ResponseEntity.status(401).body(ApiResponse.error("Unauthorized"));
        }
        Ride ride = rideService.postRide(principal.getName(), request);
        return ResponseEntity.ok(ApiResponse.success(rideMapper.toDto(ride), "Ride posted successfully"));
    }

    @GetMapping("/search")
    public ResponseEntity<ApiResponse<List<RideDTO>>> searchRide(
            @RequestParam(required = false) String source,
            @RequestParam(required = false) String destination,
            @RequestParam(required = false) String date,
            @RequestParam(required = false) Double minFare,
            @RequestParam(required = false) Double maxFare,
            @RequestParam(required = false) String vehicleModel,
            Principal principal) {
        
        java.time.LocalDateTime dateParam = null;
        if (date != null && !date.isBlank()) {
            dateParam = java.time.LocalDate.parse(date).atStartOfDay();
        }
        
        List<Ride> rides = rideService.searchRide(source, destination, dateParam, minFare, maxFare, vehicleModel);
        return ResponseEntity.ok(ApiResponse.success(forViewer(rideMapper.toDtoList(rides), principal), "Rides fetched successfully"));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<RideDTO>>> allRides(Principal principal) {
        List<Ride> rides = rideService.findAll();
        return ResponseEntity.ok(ApiResponse.success(forViewer(rideMapper.toDtoList(rides), principal), "All rides fetched successfully"));
    }

    @GetMapping("/my-rides")
    public ResponseEntity<ApiResponse<List<RideDTO>>> getMyRides(Principal principal) {
        if (principal == null) {
            return ResponseEntity.status(401).body(ApiResponse.error("Unauthorized"));
        }
        List<Ride> rides = rideService.getRidesByDriver(principal.getName());
        return ResponseEntity.ok(ApiResponse.success(rideMapper.toDtoList(rides), "Your rides fetched successfully"));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<RideDTO>> updateRide(
            @PathVariable Long id, 
            @Valid @RequestBody RideRequest request,
            Principal principal) {
        if (principal == null) {
            return ResponseEntity.status(401).body(ApiResponse.error("Unauthorized"));
        }
        Ride updated = rideService.updateRide(id, principal.getName(), request);
        return ResponseEntity.ok(ApiResponse.success(rideMapper.toDto(updated), "Ride updated successfully"));
    }

    /** Ride listings are public; a driver's email and phone are shown only to signed-in users. */
    private static List<RideDTO> forViewer(List<RideDTO> rides, Principal principal) {
        if (principal == null) {
            rides.forEach(r -> {
                if (r.getDriver() != null) {
                    r.getDriver().setEmail(null);
                    r.getDriver().setPhone(null);
                }
            });
        }
        return rides;
    }
}
