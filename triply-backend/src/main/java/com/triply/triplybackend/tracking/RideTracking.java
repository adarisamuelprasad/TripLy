package com.triply.triplybackend.tracking;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/**
 * Live trip state for a ride: lifecycle status, the driver's last known
 * position and the token used for public share links.
 */
@Entity
@Table(name = "ride_tracking", indexes = {
        @Index(name = "idx_tracking_share_token", columnList = "shareToken", unique = true)
})
@Getter
@Setter
public class RideTracking {

    public static final String SCHEDULED = "SCHEDULED";
    public static final String IN_PROGRESS = "IN_PROGRESS";
    public static final String COMPLETED = "COMPLETED";
    public static final String CANCELLED = "CANCELLED";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private Long rideId;

    @Column(nullable = false)
    private String status = SCHEDULED;

    private Double currentLat;
    private Double currentLng;
    private Double heading;
    /** Metres per second, as reported by the device. */
    private Double speed;
    private LocalDateTime lastLocationAt;

    private LocalDateTime startedAt;
    private LocalDateTime completedAt;

    @Column(length = 64)
    private String shareToken;
}
