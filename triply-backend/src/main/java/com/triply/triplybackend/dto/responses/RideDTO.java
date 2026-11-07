package com.triply.triplybackend.dto.responses;

import lombok.Data;
import java.time.LocalDateTime;
import java.util.List;

@Data
public class RideDTO {
    private Long id;
    private String source;
    private String destination;
    private LocalDateTime departureTime;
    private int availableSeats;
    private double farePerSeat;
    private Double sourceLat;
    private Double sourceLng;
    private Double destLat;
    private Double destLng;
    /** Worked out when the ride is posted; the UI shows it next to the route. */
    private Double distanceKm;
    /** True once an admin has cancelled the ride. */
    private Boolean cancelled;

    private DriverDTO driver;

    private String vehicleModel;
    private String vehiclePlate;
    private String vehicleImage;
    private Boolean acAvailable;
    private Boolean sunroofAvailable;
    private List<String> extraImages;

    @Data
    public static class DriverDTO {
        private Long id;
        private String name;
        private String email;
        private String phone;
        private String vehicleModel;
        private String licensePlate;
        private Integer capacity;
        private Boolean driverVerified;
        private Double averageRating;
        private Integer reviewCount;
    }
}
