package com.triply.triplybackend.demo;

import com.triply.triplybackend.booking.Booking;
import com.triply.triplybackend.booking.BookingRepository;
import com.triply.triplybackend.payment.Payment;
import com.triply.triplybackend.payment.PaymentRepository;
import com.triply.triplybackend.review.Review;
import com.triply.triplybackend.review.ReviewRepository;
import com.triply.triplybackend.ride.Ride;
import com.triply.triplybackend.ride.RideRepository;
import com.triply.triplybackend.user.ERole;
import com.triply.triplybackend.user.User;
import com.triply.triplybackend.user.UserRepository;
import com.triply.triplybackend.user.Vehicle;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Keeps the public demo usable. Runs on every start (free hosts restart often)
 * and only tops up what's missing:
 * <ul>
 * <li>three demo logins (passenger, driver, admin) plus sample users;</li>
 * <li>a rolling week of upcoming intercity rides;</li>
 * <li>one of each state a visitor should be able to try: a request waiting for
 * the demo driver, a booking waiting for the demo passenger to pay, a trip
 * about to start, and a finished trip to review.</li>
 * </ul>
 * Disable with DEMO_SEED=false.
 */
@Component
public class DemoDataSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DemoDataSeeder.class);

    record Place(String name, double lat, double lng) {
    }

    record Route(Place from, Place to, double fare) {
    }

    private static final Place HYDERABAD = new Place("Hyderabad", 17.3850, 78.4867);
    private static final Place BENGALURU = new Place("Bengaluru", 12.9716, 77.5946);
    private static final Place CHENNAI = new Place("Chennai", 13.0827, 80.2707);
    private static final Place VIJAYAWADA = new Place("Vijayawada", 16.5062, 80.6480);
    private static final Place WARANGAL = new Place("Warangal", 17.9689, 79.5941);
    private static final Place PUNE = new Place("Pune", 18.5204, 73.8567);
    private static final Place MUMBAI = new Place("Mumbai", 19.0760, 72.8777);
    private static final Place MYSURU = new Place("Mysuru", 12.2958, 76.6394);
    private static final Place VIZAG = new Place("Visakhapatnam", 17.6868, 83.2185);
    private static final Place TIRUPATI = new Place("Tirupati", 13.6288, 79.4192);
    private static final Place DELHI = new Place("Delhi", 28.6139, 77.2090);
    private static final Place JAIPUR = new Place("Jaipur", 26.9124, 75.7873);
    private static final Place AGRA = new Place("Agra", 27.1767, 78.0081);
    private static final Place KOCHI = new Place("Kochi", 9.9312, 76.2673);
    private static final Place COIMBATORE = new Place("Coimbatore", 11.0168, 76.9558);
    private static final Place GOA = new Place("Goa", 15.4909, 73.8278);

    private static final List<Route> ROUTES = List.of(
            new Route(HYDERABAD, BENGALURU, 950),
            new Route(BENGALURU, MYSURU, 260),
            new Route(MUMBAI, PUNE, 320),
            new Route(HYDERABAD, VIJAYAWADA, 480),
            new Route(CHENNAI, TIRUPATI, 240),
            new Route(BENGALURU, CHENNAI, 620),
            new Route(VIJAYAWADA, VIZAG, 560),
            new Route(PUNE, MUMBAI, 320),
            new Route(BENGALURU, HYDERABAD, 950),
            new Route(HYDERABAD, WARANGAL, 230),
            new Route(CHENNAI, BENGALURU, 620),
            new Route(VIJAYAWADA, HYDERABAD, 480),
            new Route(MYSURU, BENGALURU, 260),
            new Route(TIRUPATI, CHENNAI, 240),
            new Route(DELHI, JAIPUR, 540),
            new Route(DELHI, AGRA, 420),
            new Route(KOCHI, COIMBATORE, 380),
            new Route(PUNE, GOA, 780),
            new Route(JAIPUR, DELHI, 540),
            new Route(COIMBATORE, BENGALURU, 650));

    private static final LocalTime[] SLOTS = {
            LocalTime.of(6, 30), LocalTime.of(9, 15), LocalTime.of(14, 0), LocalTime.of(17, 45) };

    record SampleDriver(String email, String name, String phone, String car, String plate, int seats, boolean ac) {
    }

    private static final List<SampleDriver> SAMPLE_DRIVERS = List.of(
            new SampleDriver("kiran.sample@triply.app", "Kiran Kumar", "9000000011", "Hyundai Creta", "TS 07 GH 4521", 4, true),
            new SampleDriver("sneha.sample@triply.app", "Sneha Iyer", "9000000012", "Honda City", "KA 05 MJ 8890", 4, true),
            new SampleDriver("vikram.sample@triply.app", "Vikram Rao", "9000000013", "Toyota Innova Crysta", "AP 39 TT 2207", 6, true),
            new SampleDriver("meera.sample@triply.app", "Meera Nair", "9000000014", "Tata Nexon EV", "MH 12 QR 7310", 4, true),
            new SampleDriver("arjun.sample@triply.app", "Arjun Singh", "9000000015", "Mahindra XUV700", "DL 3C BK 5521", 6, true),
            new SampleDriver("divya.sample@triply.app", "Divya Pillai", "9000000016", "Maruti Baleno", "KL 07 CD 3398", 4, false),
            new SampleDriver("farhan.sample@triply.app", "Farhan Qureshi", "9000000017", "Kia Seltos", "RJ 14 UA 6612", 4, true));

    // The first three also write the sample drivers' reviews (see ensureSampleRatings).
    private static final String[][] SAMPLE_PASSENGERS = {
            { "ananya.sample@triply.app", "Ananya Gupta", "9000000021" },
            { "rohit.sample@triply.app", "Rohit Menon", "9000000022" },
            { "fatima.sample@triply.app", "Fatima Sheikh", "9000000023" },
            { "karthik.sample@triply.app", "Karthik Reddy", "9000000024" },
            { "neha.sample@triply.app", "Neha Joshi", "9000000025" },
            { "sameer.sample@triply.app", "Sameer Khan", "9000000026" },
            { "lakshmi.sample@triply.app", "Lakshmi Rao", "9000000027" } };

    private static final Set<String> HOLDING = Set.of("PENDING", "APPROVED", "CONFIRMED");

    private final boolean enabled;
    private final UserRepository users;
    private final RideRepository rides;
    private final BookingRepository bookings;
    private final PaymentRepository payments;
    private final ReviewRepository reviews;
    private final BCryptPasswordEncoder encoder;
    private final TransactionTemplate tx;

    public DemoDataSeeder(DemoProperties props, UserRepository users,
            RideRepository rides, BookingRepository bookings, PaymentRepository payments, ReviewRepository reviews,
            BCryptPasswordEncoder encoder, TransactionTemplate tx) {
        this.enabled = props.enabled();
        this.users = users;
        this.rides = rides;
        this.bookings = bookings;
        this.payments = payments;
        this.reviews = reviews;
        this.encoder = encoder;
        this.tx = tx;
    }

    /** False when the server runs with triply.demo.enabled=false (no demo accounts are seeded). */
    public boolean isEnabled() {
        return enabled;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!enabled) {
            return;
        }
        try {
            tx.executeWithoutResult(status -> seed());
        } catch (RuntimeException e) {
            // A broken seed must never stop the API from starting.
            log.error("Demo data seeding failed", e);
        }
    }

    void seed() {
        User passenger = login(DemoAccounts.PASSENGER, "Priya Sharma", "9000000001", ERole.ROLE_PASSENGER);
        User driver = login(DemoAccounts.DRIVER, "Rahul Verma", "9000000002", ERole.ROLE_DRIVER);
        login(DemoAccounts.ADMIN, "TripLy Admin", "9000000003", ERole.ROLE_ADMIN);
        ensureVehicle(driver, "Maruti Suzuki Dzire", "TS 09 EX 1234", 4, true);

        List<User> sampleDrivers = SAMPLE_DRIVERS.stream().map(d -> {
            User u = sample(d.email(), d.name(), d.phone(), ERole.ROLE_DRIVER);
            ensureVehicle(u, d.car(), d.plate(), d.seats(), d.ac());
            return u;
        }).toList();
        List<User> samplePassengers = java.util.Arrays.stream(SAMPLE_PASSENGERS)
                .map(p -> sample(p[0], p[1], p[2], ERole.ROLE_PASSENGER)).toList();

        int created = scheduleWeek(driver, sampleDrivers);
        ensureDriverHasRequest(driver, samplePassengers.get(0));
        ensureTripAboutToStart(driver, samplePassengers.get(1));
        ensurePassengerCanPay(passenger, sampleDrivers.get(0));
        ensurePassengerHasPastTrip(passenger, sampleDrivers.get(1));
        ensureSampleRatings(sampleDrivers, samplePassengers.subList(0, 3));
        fillSomeSeats(sampleDrivers, samplePassengers);
        log.info("Demo data ready ({} new rides)", created);
    }

    // ------------------------------------------------------------------ users

    private User login(String email, String name, String phone, ERole role) {
        User u = users.findByEmail(email).orElseGet(User::new);
        if (u.getId() == null) {
            u.setEmail(email);
            u.setRole(role);
        }
        // Reset every start, in case someone changed them before profile edits were locked.
        u.setName(name);
        u.setPhone(phone);
        if (u.getPassword() == null || !encoder.matches(DemoAccounts.PASSWORD, u.getPassword())) {
            u.setPassword(encoder.encode(DemoAccounts.PASSWORD));
        }
        u.setDemoAccount(true);
        u.setBlocked(false);
        u.setEmailVerified(true);
        if (role == ERole.ROLE_DRIVER) {
            u.setDriverVerified(true);
        }
        return users.save(u);
    }

    /** Sample users get a random password nobody knows: they exist to be booked with, not logged into. */
    private User sample(String email, String name, String phone, ERole role) {
        return users.findByEmail(email).orElseGet(() -> {
            User u = new User();
            u.setEmail(email);
            u.setName(name);
            u.setPhone(phone);
            u.setRole(role);
            u.setPassword(encoder.encode(UUID.randomUUID().toString()));
            u.setDemoAccount(true);
            u.setEmailVerified(true);
            u.setDriverVerified(role == ERole.ROLE_DRIVER);
            return users.save(u);
        });
    }

    private void ensureVehicle(User driver, String model, String plate, int seats, boolean ac) {
        if (!driver.getVehicles().isEmpty()) {
            return;
        }
        Vehicle v = new Vehicle();
        v.setModel(model);
        v.setPlateNumber(plate);
        v.setCapacity(seats);
        v.setAcAvailable(ac);
        v.setSunroofAvailable(false);
        v.setUser(driver);
        driver.getVehicles().add(v);
        driver.setVehicleModel(model);
        driver.setLicensePlate(plate);
        driver.setCapacity(seats);
        users.save(driver);
    }

    // ------------------------------------------------------------------ rides

    /** Two rides a day for the next 7 days, rotating routes and drivers. Existing slots are left alone. */
    private int scheduleWeek(User demoDriver, List<User> sampleDrivers) {
        List<User> drivers = new java.util.ArrayList<>(sampleDrivers);
        drivers.add(1, demoDriver);
        LocalDate today = LocalDate.now();
        int created = 0;
        for (int day = 1; day <= 7; day++) {
            for (int slot = 0; slot < SLOTS.length; slot++) {
                int n = (int) ((today.plusDays(day).toEpochDay() * SLOTS.length + slot) % ROUTES.size());
                Route route = ROUTES.get(n);
                User driver = drivers.get(n % drivers.size());
                LocalDateTime departure = LocalDateTime.of(today.plusDays(day), SLOTS[slot]);
                // A slot an admin cancelled gets a fresh ride on the next refresh.
                boolean exists = rides.findByDriverId(driver.getId()).stream()
                        .anyMatch(r -> !r.getCancelled() && departure.equals(r.getDepartureTime()));
                if (!exists) {
                    newRide(driver, route, departure);
                    created++;
                }
            }
        }
        return created;
    }

    private Ride newRide(User driver, Route route, LocalDateTime departure) {
        Vehicle v = driver.getVehicles().isEmpty() ? null : driver.getVehicles().get(0);
        Ride r = new Ride();
        r.setDriver(driver);
        r.setSource(route.from().name());
        r.setDestination(route.to().name());
        r.setSourceLat(route.from().lat());
        r.setSourceLng(route.from().lng());
        r.setDestLat(route.to().lat());
        r.setDestLng(route.to().lng());
        r.setDistanceKm(roadKm(route.from(), route.to()));
        r.setDepartureTime(departure);
        r.setFarePerSeat(route.fare());
        int seats = v != null ? Math.max(1, v.getCapacity() - 1) : 3;
        r.setAvailableSeats(seats);
        if (v != null) {
            r.setVehicleModel(v.getModel());
            r.setVehiclePlate(v.getPlateNumber());
            r.setAcAvailable(v.getAcAvailable());
            r.setSunroofAvailable(v.getSunroofAvailable());
        }
        r.setSmokingAllowed(false);
        r.setPetsAllowed(false);
        r.setInstantBooking(false);
        r.setMaxTwoInBack(true);
        return rides.save(r);
    }

    /** Straight-line distance times a typical road-winding factor. */
    static double roadKm(Place a, Place b) {
        double dLat = Math.toRadians(b.lat() - a.lat());
        double dLng = Math.toRadians(b.lng() - a.lng());
        double h = Math.pow(Math.sin(dLat / 2), 2)
                + Math.cos(Math.toRadians(a.lat())) * Math.cos(Math.toRadians(b.lat())) * Math.pow(Math.sin(dLng / 2), 2);
        double km = 2 * 6371 * Math.asin(Math.sqrt(h));
        return Math.round(km * 1.25 * 10) / 10.0;
    }

    private List<Ride> upcoming(User driver) {
        LocalDateTime now = LocalDateTime.now();
        return rides.findByDriverId(driver.getId()).stream()
                .filter(r -> !r.getCancelled())
                .filter(r -> r.getDepartureTime() != null && r.getDepartureTime().isAfter(now))
                .sorted(java.util.Comparator.comparing(Ride::getDepartureTime))
                .toList();
    }

    // ------------------------------------------------------- guided states

    /** The demo driver always has a passenger request to approve or reject. */
    private void ensureDriverHasRequest(User driver, User from) {
        boolean has = bookings.findByRide_Driver_Id(driver.getId()).stream()
                .anyMatch(b -> "PENDING".equals(b.getStatus()) && b.getRide().getDepartureTime().isAfter(LocalDateTime.now()));
        if (has) {
            return;
        }
        upcoming(driver).stream()
                .filter(r -> r.getAvailableSeats() >= 2 && !bookedBy(from, r))
                .findFirst()
                .ifPresent(r -> newBooking(r, from, 2, "PENDING", "CASH"));
    }

    /** A confirmed trip departing within a few hours, so "Start trip" and live tracking can be tried. */
    private void ensureTripAboutToStart(User driver, User rider) {
        LocalDateTime now = LocalDateTime.now();
        boolean has = bookings.findByRide_Driver_Id(driver.getId()).stream()
                .anyMatch(b -> "CONFIRMED".equals(b.getStatus())
                        && b.getRide().getDepartureTime().isAfter(now)
                        && b.getRide().getDepartureTime().isBefore(now.plusHours(24)));
        if (has) {
            return;
        }
        LocalDateTime departure = now.plusHours(2).truncatedTo(ChronoUnit.HOURS);
        Ride ride = newRide(driver, new Route(HYDERABAD, WARANGAL, 230), departure);
        Booking b = newBooking(ride, rider, 1, "CONFIRMED", "CARD_DEMO");
        newPayment(b, "COMPLETED", "demo_seed_" + b.getId(), LocalDateTime.now());
        // A real card payment credits the driver's wallet (PaymentService.confirmCardPayment); match it.
        adjustWallet(driver, b.getFareAmount());
    }

    /** The demo passenger always has an accepted booking waiting for payment. */
    private void ensurePassengerCanPay(User passenger, User driver) {
        boolean has = bookings.findByPassengerId(passenger.getId()).stream()
                .anyMatch(b -> "APPROVED".equals(b.getStatus()) && b.getRide().getDepartureTime().isAfter(LocalDateTime.now()));
        if (has) {
            return;
        }
        upcoming(driver).stream()
                .filter(r -> r.getAvailableSeats() >= 1 && !bookedBy(passenger, r))
                .findFirst()
                .ifPresent(r -> newBooking(r, passenger, 1, "APPROVED", "CARD"));
    }

    /** A finished trip the demo passenger can rate. */
    private void ensurePassengerHasPastTrip(User passenger, User driver) {
        boolean has = bookings.findByPassengerId(passenger.getId()).stream()
                .anyMatch(b -> "COMPLETED".equals(b.getStatus()));
        if (has) {
            return;
        }
        Ride ride = newRide(driver, new Route(BENGALURU, MYSURU, 260),
                LocalDate.now().minusDays(2).atTime(8, 0));
        Booking b = newBooking(ride, passenger, 1, "COMPLETED", "CARD_DEMO");
        newPayment(b, "COMPLETED", "demo_seed_" + b.getId(), ride.getDepartureTime().minusDays(1));
        adjustWallet(driver, b.getFareAmount());
    }

    /** Past trips with reviews, so sample drivers have real ratings behind them. */
    private void ensureSampleRatings(List<User> drivers, List<User> passengers) {
        int[][] scores = { { 5, 4, 5 }, { 5, 5, 4 }, { 4, 5, 4 }, { 5, 4, 4 }, { 4, 4, 5 }, { 5, 5, 5 }, { 4, 3, 5 } };
        String[] comments = { "Smooth drive and right on time.", "Friendly, clean car, would ride again.",
                "Comfortable trip, good music." };
        for (int d = 0; d < drivers.size(); d++) {
            User driver = drivers.get(d);
            if (!reviews.findByRevieweeId(driver.getId()).isEmpty()) {
                continue;
            }
            Route route = ROUTES.get((d * 3) % ROUTES.size());
            Ride ride = newRide(driver, route, LocalDate.now().minusDays(5 + d).atTime(7, 0));
            double total = 0;
            for (int p = 0; p < passengers.size(); p++) {
                User rider = passengers.get(p);
                Booking b = newBooking(ride, rider, 1, "COMPLETED", "CASH");
                newPayment(b, "COMPLETED", "CASH-seed-" + b.getId(), ride.getDepartureTime());
                Review review = new Review();
                review.setReviewer(rider);
                review.setReviewee(driver);
                review.setRide(ride);
                int score = scores[d % scores.length][p % 3];
                review.setRating(score);
                review.setComment(comments[p % comments.length]);
                reviews.save(review);
                total += score;
            }
            driver.setAverageRating(Math.round(total / passengers.size() * 10) / 10.0);
            driver.setReviewCount(passengers.size());
            users.save(driver);
        }
    }

    /**
     * Every other upcoming sample-driver ride gets a confirmed seat or two, so search results look like a
     * live marketplace. Rides that already have bookings are skipped, so restarts don't pile on more.
     */
    private void fillSomeSeats(List<User> drivers, List<User> passengers) {
        int i = 0;
        for (User driver : drivers) {
            for (Ride ride : upcoming(driver)) {
                i++;
                if (i % 2 == 0 || ride.getAvailableSeats() < 3
                        || !bookings.findByRide_Id(ride.getId()).isEmpty()) {
                    continue;
                }
                User rider = passengers.get(i % passengers.size());
                // Cash is collected on the trip, so a confirmed cash booking has no payment row yet.
                newBooking(ride, rider, 1 + (i % 3 == 0 ? 1 : 0), "CONFIRMED", "CASH");
            }
        }
    }

    // ---------------------------------------------------------------- helpers

    private boolean bookedBy(User passenger, Ride ride) {
        return bookings.findByPassengerIdAndRide_Id(passenger.getId(), ride.getId()).stream()
                .anyMatch(b -> HOLDING.contains(b.getStatus()) || "COMPLETED".equals(b.getStatus()));
    }

    private Booking newBooking(Ride ride, User passenger, int seats, String status, String method) {
        Booking b = new Booking();
        b.setRide(ride);
        b.setPassenger(passenger);
        b.setSeatsBooked(seats);
        b.setStatus(status);
        b.setPaymentMethod(method);
        b.setFareAmount(ride.getFarePerSeat() * seats);
        b.setPickupLat(ride.getSourceLat());
        b.setPickupLng(ride.getSourceLng());
        b.setDropoffLat(ride.getDestLat());
        b.setDropoffLng(ride.getDestLng());
        b.setDistanceKm(ride.getDistanceKm());
        if (!"COMPLETED".equals(status)) {
            ride.setAvailableSeats(Math.max(0, ride.getAvailableSeats() - seats));
            rides.save(ride);
        }
        return bookings.save(b);
    }

    private void newPayment(Booking booking, String status, String txn, LocalDateTime when) {
        Payment p = new Payment();
        p.setBooking(booking);
        p.setAmount(booking.getFareAmount());
        p.setStatus(status);
        p.setType("BOOKING_PAYMENT");
        p.setTransactionId(txn);
        p.setCreatedAt(when);
        payments.save(p);
    }

    private void adjustWallet(User driver, double delta) {
        double current = driver.getWalletBalance() != null ? driver.getWalletBalance() : 0.0;
        driver.setWalletBalance(current + delta);
        users.save(driver);
    }
}
