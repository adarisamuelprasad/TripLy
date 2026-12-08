package com.triply.triplybackend.booking;

import com.triply.triplybackend.integration.GoogleMapsService;
import com.triply.triplybackend.notification.NotificationService;
import com.triply.triplybackend.payment.PaymentService;

import com.triply.triplybackend.user.ERole;
import com.triply.triplybackend.ride.Ride;
import com.triply.triplybackend.user.User;
import com.triply.triplybackend.core.exception.ApiException;
import com.triply.triplybackend.ride.RideRepository;
import com.triply.triplybackend.user.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

/**
 * Booking lifecycle:
 * PENDING (seats held) -> APPROVED (driver accepted) -> CONFIRMED (paid or cash)
 * -> COMPLETED (trip ended). Side exits: REJECTED, CANCELLED, EXPIRED, all of
 * which give the held seats back.
 */
@Service
public class BookingService {

    public static final String PENDING = "PENDING";
    public static final String APPROVED = "APPROVED";
    public static final String CONFIRMED = "CONFIRMED";
    public static final String COMPLETED = "COMPLETED";
    public static final String REJECTED = "REJECTED";
    public static final String CANCELLED = "CANCELLED";
    public static final String EXPIRED = "EXPIRED";

    /** Statuses that still hold seats on the ride. */
    public static final Set<String> HOLDING = Set.of(PENDING, APPROVED, CONFIRMED);

    private static final int MAX_SEATS_PER_BOOKING = 6;

    private final BookingRepository bookingRepository;
    private final RideRepository rideRepository;
    private final UserRepository userRepository;
    private final GoogleMapsService mapsService;
    private final NotificationService notificationService;
    private final PaymentService paymentService;

    public BookingService(BookingRepository bookingRepository, RideRepository rideRepository,
            UserRepository userRepository, GoogleMapsService mapsService,
            NotificationService notificationService, PaymentService paymentService) {
        this.bookingRepository = bookingRepository;
        this.rideRepository = rideRepository;
        this.userRepository = userRepository;
        this.mapsService = mapsService;
        this.notificationService = notificationService;
        this.paymentService = paymentService;
    }

    @Transactional
    public Booking book(String email, Booking request) {
        User passenger = findUser(email);
        // Matches the UI: drivers and admins don't book seats.
        if (passenger.getRole() != ERole.ROLE_PASSENGER) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Only passengers can book seats");
        }
        if (request.getRideId() == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "rideId is required");
        }
        int seats = request.getSeatsBooked() <= 0 ? 1 : request.getSeatsBooked();
        if (seats > MAX_SEATS_PER_BOOKING) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "You can book at most " + MAX_SEATS_PER_BOOKING + " seats at once");
        }

        Ride ride = rideRepository.findById(request.getRideId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Ride not found"));
        if (ride.getDriver().getId().equals(passenger.getId())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "You can't book your own ride");
        }
        // The three public demo logins are shared by everyone, so they never meet a real user: otherwise
        // whoever holds the printed demo password would see that person's phone and chats. Sample drivers
        // have random passwords nobody knows, so real users may book their rides.
        if (com.triply.triplybackend.demo.DemoAccounts.isDemoLogin(passenger)
                && !com.triply.triplybackend.demo.DemoAccounts.isDemoWorld(ride.getDriver())) {
            throw new ApiException(HttpStatus.FORBIDDEN,
                    "Demo accounts can only book sample rides. Create a free account to book this one.");
        }
        if (com.triply.triplybackend.demo.DemoAccounts.isDemoLogin(ride.getDriver())
                && !com.triply.triplybackend.demo.DemoAccounts.isDemoWorld(passenger)) {
            throw new ApiException(HttpStatus.FORBIDDEN,
                    "This ride belongs to the shared demo driver account and can't be booked. Pick another ride.");
        }
        if (ride.getCancelled()) {
            throw new ApiException(HttpStatus.CONFLICT, "This ride has been cancelled");
        }
        if (ride.getDepartureTime() != null && ride.getDepartureTime().isBefore(LocalDateTime.now())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "This ride has already departed");
        }
        boolean alreadyBooked = bookingRepository.findByPassengerIdAndRide_Id(passenger.getId(), ride.getId())
                .stream().anyMatch(b -> HOLDING.contains(b.getStatus()));
        if (alreadyBooked) {
            throw new ApiException(HttpStatus.CONFLICT, "You have already booked or requested this ride");
        }

        // Conditional UPDATE: two passengers racing for the last seat can't both win.
        if (rideRepository.holdSeats(ride.getId(), seats) == 0) {
            throw new ApiException(HttpStatus.CONFLICT, "Not enough seats available");
        }
        // The bulk UPDATE cleared the persistence context: reload what we keep using.
        ride = rideRepository.findById(ride.getId()).orElseThrow();
        passenger = findUser(email);

        Booking booking = new Booking();
        booking.setRide(ride);
        booking.setPassenger(passenger);
        booking.setSeatsBooked(seats);
        booking.setStatus(PENDING);
        booking.setPaymentMethod(request.getPaymentMethod() != null ? request.getPaymentMethod() : "CASH");
        applyFare(booking, ride, request);
        bookingRepository.save(booking);

        notificationService.sendNotification(ride.getDriver().getEmail(), "NEW_REQUEST",
                "New ride request from " + passenger.getName() + " for " + seats + " seat(s). Please review.", booking);
        return booking;
    }

    /**
     * The driver's fare per seat is the price. A passenger who rides only part
     * of the route (custom pickup/drop-off) pays the same share of it, never
     * less than 20% and never more than the full fare.
     */
    void applyFare(Booking booking, Ride ride, Booking request) {
        double fullFare = ride.getFarePerSeat();
        double perSeat = fullFare;

        boolean customSegment = isSet(request.getPickupLat()) && isSet(request.getPickupLng())
                && isSet(request.getDropoffLat()) && isSet(request.getDropoffLng());
        if (customSegment) {
            booking.setPickupLat(request.getPickupLat());
            booking.setPickupLng(request.getPickupLng());
            booking.setDropoffLat(request.getDropoffLat());
            booking.setDropoffLng(request.getDropoffLng());
            double segmentKm = mapsService.calculateDistance(request.getPickupLat(), request.getPickupLng(),
                    request.getDropoffLat(), request.getDropoffLng());
            booking.setDistanceKm(segmentKm);
            Double routeKm = ride.getDistanceKm();
            if (routeKm != null && routeKm > 0) {
                double share = Math.max(0.2, Math.min(1.0, segmentKm / routeKm));
                perSeat = fullFare * share;
            }
        } else {
            booking.setPickupLat(ride.getSourceLat());
            booking.setPickupLng(ride.getSourceLng());
            booking.setDropoffLat(ride.getDestLat());
            booking.setDropoffLng(ride.getDestLng());
            booking.setDistanceKm(ride.getDistanceKm());
        }
        booking.setFareAmount(Math.round(perSeat * booking.getSeatsBooked() * 100.0) / 100.0);
    }

    @Transactional
    public Booking respond(Long bookingId, String email, String status) {
        User driver = findUser(email);
        Booking booking = findBooking(bookingId);
        if (!booking.getRide().getDriver().getId().equals(driver.getId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Not authorized to manage this booking");
        }
        if (!PENDING.equals(booking.getStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "This request was already " + booking.getStatus().toLowerCase());
        }

        if (APPROVED.equalsIgnoreCase(status)) {
            booking.setStatus(APPROVED);
            notificationService.sendNotification(booking.getPassenger().getEmail(), "REQUEST_APPROVED",
                    "Your ride request has been accepted! Please proceed to payment.", booking);
            return bookingRepository.save(booking);
        }
        if (REJECTED.equalsIgnoreCase(status)) {
            booking.setStatus(REJECTED);
            notificationService.sendNotification(booking.getPassenger().getEmail(), "REQUEST_REJECTED",
                    "Your ride request was declined by the driver.", booking);
            bookingRepository.saveAndFlush(booking);
            // Last: the bulk UPDATE clears the persistence context.
            rideRepository.releaseSeats(booking.getRide().getId(), booking.getSeatsBooked());
            return findBooking(bookingId);
        }
        throw new ApiException(HttpStatus.BAD_REQUEST, "Status must be APPROVED or REJECTED");
    }

    @Transactional
    public Booking cancel(Long bookingId, String email) {
        User user = findUser(email);
        Booking booking = findBooking(bookingId);
        boolean isPassenger = booking.getPassenger().getId().equals(user.getId());
        boolean isDriver = booking.getRide().getDriver().getId().equals(user.getId());
        if (!isPassenger && !isDriver) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Not authorized to cancel this booking");
        }
        if (!HOLDING.contains(booking.getStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "This booking is already " + booking.getStatus().toLowerCase());
        }

        paymentService.refundForBooking(booking);
        booking.setStatus(CANCELLED);
        bookingRepository.saveAndFlush(booking);

        String recipient = isPassenger ? booking.getRide().getDriver().getEmail() : booking.getPassenger().getEmail();
        notificationService.sendNotification(recipient, "RIDE_CANCELLED",
                (isPassenger ? "Passenger " : "Driver ") + user.getName() + " has cancelled the booking.", booking);

        // Last: the bulk UPDATE clears the persistence context.
        rideRepository.releaseSeats(booking.getRide().getId(), booking.getSeatsBooked());
        return findBooking(bookingId);
    }

    /** Bookings the caller can see in reports: own (passenger), on own rides (driver), or all (admin). */
    @Transactional(readOnly = true)
    public List<Booking> visibleTo(String email) {
        User user = findUser(email);
        if (user.getRole() == ERole.ROLE_ADMIN) {
            boolean demo = com.triply.triplybackend.demo.DemoAccounts.isDemoLogin(user);
            return bookingRepository.findAll().stream()
                    .filter(b -> !demo || com.triply.triplybackend.demo.DemoAccounts.isDemoWorld(b)).toList();
        }
        if (user.getRole() == ERole.ROLE_DRIVER) {
            return bookingRepository.findByRide_Driver_Id(user.getId());
        }
        return bookingRepository.findByPassengerId(user.getId());
    }

    @Transactional(readOnly = true)
    public List<Booking> forPassenger(String email) {
        return bookingRepository.findByPassengerId(findUser(email).getId());
    }

    @Transactional(readOnly = true)
    public List<Booking> forDriver(String email) {
        return bookingRepository.findByRide_Driver_Id(findUser(email).getId());
    }

    private static boolean isSet(Double v) {
        return v != null && v != 0;
    }

    private User findUser(String email) {
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "User not found"));
    }

    private Booking findBooking(Long id) {
        return bookingRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Booking not found"));
    }
}
