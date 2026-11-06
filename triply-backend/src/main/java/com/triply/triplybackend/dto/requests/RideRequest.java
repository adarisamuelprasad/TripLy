package com.triply.triplybackend.dto.requests;

import lombok.Data;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Min;
import java.time.LocalDateTime;
import java.util.List;

@Data
public class RideRequest {

    @NotBlank(message = "Source is required")
    private String source;

    @NotBlank(message = "Destination is required")
    private String destination;

    @NotNull(message = "Departure time is required")
    private LocalDateTime departureTime;

    @Min(value = 1, message = "Available seats must be at least 1")
    private int availableSeats;

    private double farePerSeat;
    private Double sourceLat;
    private Double sourceLng;
    private Double destLat;
    private Double destLng;

    private Long vehicleId;

    // Vehicle details for update/post override
    private String model;
    private String plateNumber;
    private String imageUrl;
    private Boolean acAvailable;
    private Boolean sunroofAvailable;
    private List<String> extraImages;
}
