package com.triply.triplybackend.service;

import com.triply.triplybackend.entity.Booking;
import com.triply.triplybackend.entity.Ride;
import com.triply.triplybackend.entity.RideTracking;
import com.triply.triplybackend.entity.User;
import com.triply.triplybackend.exception.ApiException;
import com.triply.triplybackend.repository.BookingRepository;
import com.triply.triplybackend.repository.RideRepository;
import com.triply.triplybackend.repository.RideTrackingRepository;
import com.triply.triplybackend.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Live trip tracking: trip lifecycle, driver location updates and share links.
 *
 * Every change is pushed to the STOMP topic {@code /topic/track/{shareToken}}.
 * The token is random and unguessable, so the topic doubles as the access
 * control for share-link viewers.
 */
@Service
public class TrackingService {

    /** Booking statuses that entitle a passenger to follow the trip. */
    private static final Set<String> TRACKABLE_BOOKINGS = Set.of("APPROVED", "CONFIRMED");

    /** Share links keep working this long after the trip ends. */
    private static final long SHARE_GRACE_HOURS = 2;

    private static final SecureRandom RANDOM = new SecureRandom();

    private final RideTrackingRepository trackingRepository;
    private final RideRepository rideRepository;
    private final BookingRepository bookingRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final SimpMessagingTemplate messagingTemplate;
    private final PaymentService paymentService;

    public TrackingService(RideTrackingRepository trackingRepository, RideRepository rideRepository,
            BookingRepository bookingRepository, UserRepository userRepository,
            NotificationService notificationService, SimpMessagingTemplate messagingTemplate,
            PaymentService paymentService) {
        this.paymentService = paymentService;
        this.trackingRepository = trackingRepository;
        this.rideRepository = rideRepository;
        this.bookingRepository = bookingRepository;
        this.userRepository = userRepository;
        this.notificationService = notificationService;
        this.messagingTemplate = messagingTemplate;
    }

    public enum Viewer {
        DRIVER, PASSENGER, PUBLIC
    }

    // ---------------------------------------------------------------- reads

    @Transactional
    public Map<String, Object> getSnapshotForUser(Long rideId, String email) {
        Ride ride = findRide(rideId);
        User user = findUser(email);
        Viewer viewer = resolveViewer(ride, user);
        return toSnapshot(ride, getOrCreate(rideId), viewer);
    }

    @Transactional
    public Map<String, Object> getSnapshotByToken(String token) {
        RideTracking tracking = trackingRepository.findByShareToken(token)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "This tracking link is invalid"));

        if (tracking.getCompletedAt() != null
                && tracking.getCompletedAt().plusHours(SHARE_GRACE_HOURS).isBefore(LocalDateTime.now())) {
            throw new ApiException(HttpStatus.GONE, "This trip has ended and the tracking link has expired");
        }
        return toSnapshot(findRide(tracking.getRideId()), tracking, Viewer.PUBLIC);
    }

    /** Trip status for many rides at once (rides without tracking are SCHEDULED). */
    @Transactional(readOnly = true)
    public Map<Long, String> getStatuses(Collection<Long> rideIds) {
        Map<Long, String> result = new HashMap<>();
        rideIds.forEach(id -> result.put(id, RideTracking.SCHEDULED));
        trackingRepository.findByRideIdIn(rideIds).forEach(t -> result.put(t.getRideId(), t.getStatus()));
        return result;
    }

    // -------------------------------------------------------------- driver

    @Transactional
    public Map<String, Object> startTrip(Long rideId, String email) {
        Ride ride = findRide(rideId);
        requireDriver(ride, email);
        if (ride.getCancelled()) {
            throw new ApiException(HttpStatus.CONFLICT, "This ride was cancelled");
        }
        RideTracking tracking = getOrCreate(rideId);

        if (RideTracking.COMPLETED.equals(tracking.getStatus()) || RideTracking.CANCELLED.equals(tracking.getStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "This trip has already ended");
        }
        if (!RideTracking.IN_PROGRESS.equals(tracking.getStatus())) {
            tracking.setStatus(RideTracking.IN_PROGRESS);
            tracking.setStartedAt(LocalDateTime.now());
            // Until the first GPS fix arrives, show the car at the pickup point
            if (tracking.getCurrentLat() == null && ride.getSourceLat() != null) {
                tracking.setCurrentLat(ride.getSourceLat());
                tracking.setCurrentLng(ride.getSourceLng());
                tracking.setLastLocationAt(LocalDateTime.now());
            }
            trackingRepository.save(tracking);

            notifyPassengers(ride, "TRIP_STARTED",
                    "Your trip " + ride.getSource() + " → " + ride.getDestination() + " has started. Track it live.");
            broadcast(tracking, "STATUS");
        }
        return toSnapshot(ride, tracking, Viewer.DRIVER);
    }

    @Transactional
    public Map<String, Object> updateLocation(Long rideId, String email, Double lat, Double lng, Double heading,
            Double speed) {
        if (lat == null || lng == null || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid coordinates");
        }
        Ride ride = findRide(rideId);
        requireDriver(ride, email);
        RideTracking tracking = getOrCreate(rideId);

        if (!RideTracking.IN_PROGRESS.equals(tracking.getStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "Start the trip before sharing your location");
        }

        tracking.setCurrentLat(lat);
        tracking.setCurrentLng(lng);
        tracking.setHeading(heading);
        tracking.setSpeed(speed);
        tracking.setLastLocationAt(LocalDateTime.now());
        trackingRepository.save(tracking);

        broadcast(tracking, "LOCATION");
        return locationEvent(tracking, "LOCATION");
    }

    @Transactional
    public Map<String, Object> completeTrip(Long rideId, String email) {
        Ride ride = findRide(rideId);
        requireDriver(ride, email);
        return finish(ride, getOrCreate(rideId));
    }

    // --------------------------------------------------------------- admin

    /** Admin console: ends a trip that is under way, exactly as the driver would. */
    @Transactional
    public Map<String, Object> adminCompleteTrip(Long rideId) {
        Ride ride = findRide(rideId);
        RideTracking tracking = trackingRepository.findByRideId(rideId).orElse(null);
        if (tracking == null || !RideTracking.IN_PROGRESS.equals(tracking.getStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "This trip isn't in progress");
        }
        return finish(ride, tracking);
    }

    /** Admin console: marks a cancelled ride's trip CANCELLED and tells share-link viewers. */
    @Transactional
    public void markCancelled(Long rideId) {
        RideTracking tracking = getOrCreate(rideId);
        tracking.setStatus(RideTracking.CANCELLED);
        trackingRepository.save(tracking);
        broadcast(tracking, "STATUS");
    }

    @Transactional(readOnly = true)
    public List<RideTracking> liveTrips() {
        return trackingRepository.findByStatus(RideTracking.IN_PROGRESS);
    }

    @Transactional(readOnly = true)
    public long liveTripCount() {
        return trackingRepository.countByStatus(RideTracking.IN_PROGRESS);
    }

    private Map<String, Object> finish(Ride ride, RideTracking tracking) {
        Long rideId = ride.getId();
        if (!RideTracking.COMPLETED.equals(tracking.getStatus())) {
            tracking.setStatus(RideTracking.COMPLETED);
            tracking.setCompletedAt(LocalDateTime.now());
            if (ride.getDestLat() != null) {
                tracking.setCurrentLat(ride.getDestLat());
                tracking.setCurrentLng(ride.getDestLng());
            }
            tracking.setSpeed(0d);
            trackingRepository.save(tracking);

            notifyPassengers(ride, "TRIP_COMPLETED",
                    "You've arrived at " + ride.getDestination() + ". Thanks for riding with TripLy!");
            for (Booking b : bookingRepository.findByRide_Id(rideId)) {
                if ("CONFIRMED".equals(b.getStatus())) {
                    b.setStatus("COMPLETED");
                    bookingRepository.save(b);
                    paymentService.markCashCollected(b);
                }
            }
            broadcast(tracking, "STATUS");
        }
        return toSnapshot(ride, tracking, Viewer.DRIVER);
    }

    /** Issues a new share token, invalidating every previously shared link. */
    @Transactional
    public Map<String, Object> resetShareLink(Long rideId, String email) {
        Ride ride = findRide(rideId);
        requireDriver(ride, email);
        RideTracking tracking = getOrCreate(rideId);
        tracking.setShareToken(newToken());
        trackingRepository.save(tracking);
        return toSnapshot(ride, tracking, Viewer.DRIVER);
    }

    // ------------------------------------------------------------- helpers

    private Ride findRide(Long rideId) {
        return rideRepository.findById(rideId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Ride not found"));
    }

    private User findUser(String email) {
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "User not found"));
    }

    private void requireDriver(Ride ride, String email) {
        if (ride.getDriver() == null || !ride.getDriver().getEmail().equals(email)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Only the driver of this ride can do that");
        }
    }

    private Viewer resolveViewer(Ride ride, User user) {
        if (ride.getDriver() != null && ride.getDriver().getId().equals(user.getId())) {
            return Viewer.DRIVER;
        }
        boolean booked = bookingRepository.findByPassengerIdAndRide_Id(user.getId(), ride.getId()).stream()
                .anyMatch(b -> TRACKABLE_BOOKINGS.contains(b.getStatus()));
        if (booked) {
            return Viewer.PASSENGER;
        }
        throw new ApiException(HttpStatus.FORBIDDEN, "You can only track rides you drive or have a confirmed seat on");
    }

    private RideTracking getOrCreate(Long rideId) {
        return trackingRepository.findByRideId(rideId).orElseGet(() -> {
            RideTracking t = new RideTracking();
            t.setRideId(rideId);
            t.setStatus(RideTracking.SCHEDULED);
            t.setShareToken(newToken());
            return trackingRepository.save(t);
        });
    }

    private static String newToken() {
        byte[] bytes = new byte[18];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private List<Booking> activeBookings(Ride ride) {
        return bookingRepository.findByRide_Id(ride.getId()).stream()
                .filter(b -> TRACKABLE_BOOKINGS.contains(b.getStatus()))
                .collect(Collectors.toList());
    }

    private void notifyPassengers(Ride ride, String type, String message) {
        Map<String, Object> data = Map.of("rideId", ride.getId());
        for (Booking b : activeBookings(ride)) {
            if (b.getPassenger() != null) {
                notificationService.sendNotification(b.getPassenger().getEmail(), type, message, data);
            }
        }
    }

    private void broadcast(RideTracking tracking, String type) {
        if (tracking.getShareToken() == null) {
            return;
        }
        messagingTemplate.convertAndSend("/topic/track/" + tracking.getShareToken(), locationEvent(tracking, type));
    }

    private Map<String, Object> locationEvent(RideTracking t, String type) {
        Map<String, Object> event = new HashMap<>();
        event.put("type", type);
        event.put("rideId", t.getRideId());
        event.put("status", t.getStatus());
        event.put("lat", t.getCurrentLat());
        event.put("lng", t.getCurrentLng());
        event.put("heading", t.getHeading());
        event.put("speed", t.getSpeed());
        event.put("lastLocationAt", t.getLastLocationAt());
        event.put("startedAt", t.getStartedAt());
        event.put("completedAt", t.getCompletedAt());
        event.put("timestamp", System.currentTimeMillis());
        return event;
    }

    private Map<String, Object> toSnapshot(Ride ride, RideTracking t, Viewer viewer) {
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("rideId", ride.getId());
        s.put("viewer", viewer.name());
        s.put("status", t.getStatus());
        s.put("source", ride.getSource());
        s.put("destination", ride.getDestination());
        s.put("sourceLat", ride.getSourceLat());
        s.put("sourceLng", ride.getSourceLng());
        s.put("destLat", ride.getDestLat());
        s.put("destLng", ride.getDestLng());
        s.put("distanceKm", ride.getDistanceKm());
        s.put("departureTime", ride.getDepartureTime());
        s.put("startedAt", t.getStartedAt());
        s.put("completedAt", t.getCompletedAt());
        s.put("currentLat", t.getCurrentLat());
        s.put("currentLng", t.getCurrentLng());
        s.put("heading", t.getHeading());
        s.put("speed", t.getSpeed());
        s.put("lastLocationAt", t.getLastLocationAt());
        // Viewers subscribe to /topic/track/{shareToken} for live updates
        s.put("shareToken", t.getShareToken());

        Map<String, Object> vehicle = new HashMap<>();
        vehicle.put("model", ride.getVehicleModel());
        vehicle.put("plate", ride.getVehiclePlate());
        vehicle.put("image", ride.getVehicleImage());
        s.put("vehicle", vehicle);

        User driver = ride.getDriver();
        if (driver != null) {
            Map<String, Object> d = new HashMap<>();
            String name = driver.getName() == null ? "Driver" : driver.getName();
            // Public viewers only see the first name
            d.put("name", viewer == Viewer.PUBLIC ? name.split(" ")[0] : name);
            if (viewer != Viewer.PUBLIC) {
                d.put("phone", driver.getPhone());
            }
            s.put("driver", d);
        }

        if (viewer == Viewer.DRIVER) {
            List<Map<String, Object>> passengers = new ArrayList<>();
            for (Booking b : activeBookings(ride)) {
                if (b.getPassenger() == null) continue;
                Map<String, Object> p = new HashMap<>();
                p.put("name", b.getPassenger().getName());
                p.put("phone", b.getPassenger().getPhone());
                p.put("seats", b.getSeatsBooked());
                p.put("status", b.getStatus());
                passengers.add(p);
            }
            s.put("passengers", passengers);
        }
        return s;
    }
}
