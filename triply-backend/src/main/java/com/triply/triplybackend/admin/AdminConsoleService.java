package com.triply.triplybackend.admin;

import com.triply.triplybackend.booking.Booking;
import com.triply.triplybackend.booking.BookingRepository;
import com.triply.triplybackend.booking.BookingService;
import com.triply.triplybackend.integration.StripeService;
import com.triply.triplybackend.notification.NotificationService;
import com.triply.triplybackend.payment.Payment;
import com.triply.triplybackend.payment.PaymentRepository;
import com.triply.triplybackend.payment.PaymentService;
import com.triply.triplybackend.review.Review;
import com.triply.triplybackend.review.ReviewRepository;
import com.triply.triplybackend.ride.Ride;
import com.triply.triplybackend.ride.RideRepository;
import com.triply.triplybackend.tracking.RideTracking;
import com.triply.triplybackend.tracking.RideTrackingRepository;
import com.triply.triplybackend.tracking.TrackingService;
import com.triply.triplybackend.user.ERole;
import com.triply.triplybackend.user.User;
import com.triply.triplybackend.user.UserRepository;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.triply.triplybackend.demo.DemoAccounts;
import com.triply.triplybackend.demo.DemoDataSeeder;
import com.triply.triplybackend.core.exception.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.lang.management.ManagementFactory;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * The admin console's operations: platform overview, ride/booking/trip interventions,
 * review moderation, announcements and system status.
 *
 * Every write goes through {@link DemoAccounts#checkAdminMayTouch}: the public demo admin
 * may only act on demo-world data, so visitors trying the demo can't touch real users' trips.
 */
@Service
public class AdminConsoleService {

    private static final List<String> BOOKING_STATUSES = List.of(BookingService.PENDING, BookingService.APPROVED,
            BookingService.CONFIRMED, BookingService.COMPLETED, BookingService.REJECTED, BookingService.CANCELLED,
            BookingService.EXPIRED);
    private static final Set<String> IN_CAR = Set.of(BookingService.APPROVED, BookingService.CONFIRMED);
    private static final DateTimeFormatter WHEN = DateTimeFormatter.ofPattern("EEE d MMM, h:mm a", Locale.ENGLISH);

    private final UserRepository users;
    private final RideRepository rides;
    private final BookingRepository bookings;
    private final PaymentRepository payments;
    private final ReviewRepository reviews;
    private final AnnouncementRepository announcements;
    private final RideTrackingRepository trackings;
    private final TrackingService trackingService;
    private final PaymentService paymentService;
    private final NotificationService notifications;
    private final StripeService stripeService;
    private final DemoDataSeeder demoSeeder;
    private final ObjectMapper mapper;

    public AdminConsoleService(UserRepository users, RideRepository rides, BookingRepository bookings,
            PaymentRepository payments, ReviewRepository reviews, AnnouncementRepository announcements,
            RideTrackingRepository trackings, TrackingService trackingService, PaymentService paymentService,
            NotificationService notifications, StripeService stripeService, DemoDataSeeder demoSeeder,
            ObjectMapper mapper) {
        this.users = users;
        this.rides = rides;
        this.bookings = bookings;
        this.payments = payments;
        this.reviews = reviews;
        this.announcements = announcements;
        this.trackings = trackings;
        this.trackingService = trackingService;
        this.paymentService = paymentService;
        this.notifications = notifications;
        this.stripeService = stripeService;
        this.demoSeeder = demoSeeder;
        this.mapper = mapper;
    }

    // ============================================================ overview

    @Transactional(readOnly = true)
    public Map<String, Object> overview(String adminEmail) {
        LocalDateTime now = LocalDateTime.now();
        // The public demo admin's console shows only the demo world: no real names, routes or revenue.
        boolean demo = DemoAccounts.isDemoLogin(findUser(adminEmail));
        List<User> allUsers = users.findAll().stream().filter(x -> !demo || DemoAccounts.isDemoWorld(x)).toList();
        List<Ride> allRides = rides.findAll().stream()
                .filter(r -> !demo || DemoAccounts.isDemoWorld(r.getDriver())).toList();
        List<Booking> allBookings = bookings.findAll().stream()
                .filter(b -> !demo || DemoAccounts.isDemoWorld(b)).toList();
        List<Payment> allPayments = payments.findAll().stream()
                .filter(p -> !demo || DemoAccounts.isDemoWorld(p.getBooking())).toList();
        Set<Long> rideIds = allRides.stream().map(Ride::getId).collect(Collectors.toSet());
        Map<Long, RideTracking> trackingByRide = trackings.findAll().stream()
                .filter(t -> rideIds.contains(t.getRideId()))
                .collect(Collectors.toMap(RideTracking::getRideId, t -> t, (a, b) -> a));

        Map<String, Object> u = new LinkedHashMap<>();
        u.put("total", allUsers.size());
        u.put("drivers", allUsers.stream().filter(x -> x.getRole() == ERole.ROLE_DRIVER).count());
        u.put("passengers", allUsers.stream().filter(x -> x.getRole() == ERole.ROLE_PASSENGER).count());
        u.put("admins", allUsers.stream().filter(x -> x.getRole() == ERole.ROLE_ADMIN).count());
        u.put("blocked", allUsers.stream().filter(x -> Boolean.TRUE.equals(x.getBlocked())).count());
        u.put("unverifiedDrivers", allUsers.stream().filter(this::unverifiedDriver).count());
        u.put("newThisWeek", allUsers.stream()
                .filter(x -> x.getCreatedAt() != null && x.getCreatedAt().isAfter(now.minusDays(7))).count());

        long live = 0, completed = 0, cancelled = 0, upcoming = 0;
        for (Ride r : allRides) {
            String status = statusOf(r, trackingByRide);
            if (RideTracking.CANCELLED.equals(status)) cancelled++;
            else if (RideTracking.IN_PROGRESS.equals(status)) live++;
            else if (RideTracking.COMPLETED.equals(status)) completed++;
            else if (r.getDepartureTime() != null && r.getDepartureTime().isAfter(now)) upcoming++;
        }
        Map<String, Object> rd = new LinkedHashMap<>();
        rd.put("total", allRides.size());
        rd.put("upcoming", upcoming);
        rd.put("live", live);
        rd.put("completed", completed);
        rd.put("cancelled", cancelled);

        Map<String, Long> byStatus = new LinkedHashMap<>();
        BOOKING_STATUSES.forEach(s -> byStatus.put(s, 0L));
        allBookings.forEach(b -> byStatus.merge(b.getStatus(), 1L, Long::sum));
        Map<String, Object> bk = new LinkedHashMap<>();
        bk.put("total", allBookings.size());
        bk.put("byStatus", byStatus);

        Map<String, Object> pay = new LinkedHashMap<>();
        pay.put("collected", sum(allPayments, PaymentService.COMPLETED));
        pay.put("pendingCash", sum(allPayments, PaymentService.UNPAID));
        pay.put("refunded", sum(allPayments, PaymentService.REFUNDED));
        pay.put("count", allPayments.size());

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("users", u);
        result.put("rides", rd);
        result.put("bookings", bk);
        result.put("payments", pay);
        result.put("attention", attention(now, allUsers, allBookings, trackingByRide));
        result.put("recent", recent(allUsers, allRides, allBookings, allPayments, demo));
        return result;
    }

    private List<Map<String, Object>> attention(LocalDateTime now, List<User> allUsers, List<Booking> allBookings,
            Map<Long, RideTracking> trackingByRide) {
        List<Map<String, Object>> items = new ArrayList<>();
        // Most urgent first: a live trip that went quiet, then requests about to lapse.
        for (RideTracking t : trackingByRide.values()) {
            if (!RideTracking.IN_PROGRESS.equals(t.getStatus())) continue;
            LocalDateTime last = t.getLastLocationAt() != null ? t.getLastLocationAt() : t.getStartedAt();
            if (last == null || last.isBefore(now.minusMinutes(30))) {
                rides.findById(t.getRideId()).ifPresent(r -> {
                    long mins = last == null ? 0 : ChronoUnit.MINUTES.between(last, now);
                    items.add(item("STALE_TRIP", name(r.getDriver()) + "'s trip " + route(r)
                            + (last == null ? " has never sent a location" : " hasn't sent a location for " + mins + " min"),
                            r.getDriver(), r, null));
                });
            }
        }
        allBookings.stream()
                .filter(b -> BookingService.PENDING.equals(b.getStatus()) && b.getRide() != null
                        && b.getRide().getDepartureTime() != null
                        && b.getRide().getDepartureTime().isAfter(now)
                        && b.getRide().getDepartureTime().isBefore(now.plusHours(24)))
                .sorted(Comparator.comparing(b -> b.getRide().getDepartureTime()))
                .forEach(b -> items.add(item("PENDING_SOON", name(b.getPassenger()) + "'s seat request for "
                        + route(b.getRide()) + " (" + b.getRide().getDepartureTime().format(WHEN) + ") still needs "
                        + name(b.getRide().getDriver()) + "'s answer", b.getPassenger(), b.getRide(), b)));
        allUsers.stream().filter(x -> Boolean.TRUE.equals(x.getBlocked()))
                .forEach(x -> items.add(item("BLOCKED_USER", name(x) + " is blocked and can't sign in", x, null, null)));
        allUsers.stream().filter(this::unverifiedDriver)
                .forEach(x -> items.add(item("UNVERIFIED_DRIVER", name(x) + "'s driver profile isn't verified yet",
                        x, null, null)));
        return items.stream().limit(8).toList();
    }

    private List<Map<String, Object>> recent(List<User> allUsers, List<Ride> allRides, List<Booking> allBookings,
            List<Payment> allPayments, boolean demo) {
        List<Map<String, Object>> events = new ArrayList<>();
        allUsers.stream().filter(x -> x.getCreatedAt() != null && x.getRole() != ERole.ROLE_ADMIN)
                .forEach(x -> events.add(event("SIGNUP", name(x) + " joined as a "
                        + (x.getRole() == ERole.ROLE_DRIVER ? "driver" : "passenger"), x.getCreatedAt(), x, null, null)));
        allRides.stream().filter(r -> r.getCreatedAt() != null)
                .forEach(r -> events.add(event("RIDE", name(r.getDriver()) + " posted " + route(r)
                        + (r.getDepartureTime() != null ? " for " + r.getDepartureTime().format(WHEN) : ""),
                        r.getCreatedAt(), r.getDriver(), r, null)));
        allBookings.stream().filter(b -> b.getCreatedAt() != null && b.getRide() != null)
                .forEach(b -> events.add(event("BOOKING", name(b.getPassenger()) + " requested " + b.getSeatsBooked()
                        + (b.getSeatsBooked() == 1 ? " seat" : " seats") + " on " + route(b.getRide()),
                        b.getCreatedAt(), b.getPassenger(), b.getRide(), b)));
        allPayments.stream().filter(p -> p.getCreatedAt() != null && p.getBooking() != null)
                .forEach(p -> {
                    Booking b = p.getBooking();
                    String what = switch (String.valueOf(p.getStatus())) {
                        case PaymentService.UNPAID -> " to be paid in cash by ";
                        case PaymentService.REFUNDED -> " refunded to ";
                        case PaymentService.CANCELLED -> " voided for ";
                        default -> " paid by ";
                    };
                    events.add(event("PAYMENT", "₹" + Math.round(p.getAmount()) + what + name(b.getPassenger())
                            + " for " + route(b.getRide()), p.getCreatedAt(), b.getPassenger(), b.getRide(), b));
                });
        reviews.findAll().stream().filter(r -> r.getCreatedAt() != null)
                .filter(r -> !demo || demoWorldReview(r))
                .forEach(r -> events.add(event("REVIEW", name(r.getReviewer()) + " rated " + name(r.getReviewee()) + " "
                        + r.getRating() + "/5", r.getCreatedAt(), r.getReviewer(), r.getRide(), null)));
        events.sort(Comparator.comparing((Map<String, Object> e) -> (LocalDateTime) e.get("at")).reversed());
        return events.stream().limit(15).toList();
    }

    // ======================================================== user details

    @Transactional(readOnly = true)
    public Map<String, Object> userDetails(String adminEmail, Long id) {
        User user = users.findById(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));
        if (DemoAccounts.isDemoLogin(findUser(adminEmail)) && !DemoAccounts.isDemoWorld(user)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "The demo admin can only view sample accounts");
        }
        Map<String, Object> userJson = mapper.convertValue(user, new TypeReference<Map<String, Object>>() {});
        userJson.put("walletBalance", user.getWalletBalance());

        Map<Long, Payment> pays = new LinkedHashMap<>();
        Stream.concat(payments.findByBooking_Passenger_Id(id).stream(), payments.findByBooking_Ride_Driver_Id(id).stream())
                .forEach(p -> pays.putIfAbsent(p.getId(), p));

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("user", userJson);
        result.put("ridesAsDriver", newestFirst(rides.findByDriverId(id), Ride::getDepartureTime));
        result.put("bookings", newestFirst(bookings.findByPassengerId(id), b -> b.getRide() == null ? null : b.getRide().getDepartureTime()));
        result.put("payments", newestFirst(new ArrayList<>(pays.values()), Payment::getCreatedAt));
        result.put("reviewsReceived", newestFirst(reviews.findByRevieweeId(id), Review::getCreatedAt));
        result.put("reviewsGiven", newestFirst(reviews.findByReviewerId(id), Review::getCreatedAt));
        return result;
    }

    // ============================================================== rides

    @Transactional
    public Ride updateRide(String adminEmail, Long rideId, Double fare, Integer seats, LocalDateTime departure) {
        Ride ride = findRide(rideId);
        DemoAccounts.checkAdminMayTouch(findUser(adminEmail), peopleOn(ride));
        if (ride.getCancelled()) {
            throw new ApiException(HttpStatus.CONFLICT, "This ride was cancelled");
        }
        if (fare != null && fare < 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "The fare can't be negative");
        }
        if (seats != null && (seats < 0 || seats > 7)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Free seats must be between 0 and 7");
        }
        if (departure != null && !departure.isAfter(LocalDateTime.now())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "The departure time must be in the future");
        }
        if (fare != null) ride.setFarePerSeat(fare);
        if (seats != null) ride.setAvailableSeats(seats);
        if (departure != null) ride.setDepartureTime(departure);
        return rides.save(ride);
    }

    @Transactional
    public Map<String, Object> cancelRide(String adminEmail, Long rideId, String reason) {
        Ride ride = findRide(rideId);
        DemoAccounts.checkAdminMayTouch(findUser(adminEmail), peopleOn(ride));
        if (ride.getCancelled()) {
            throw new ApiException(HttpStatus.CONFLICT, "This ride is already cancelled");
        }
        String trip = trackings.findByRideId(rideId).map(RideTracking::getStatus).orElse(RideTracking.SCHEDULED);
        if (RideTracking.IN_PROGRESS.equals(trip)) {
            throw new ApiException(HttpStatus.CONFLICT, "This trip is under way. End it instead of cancelling.");
        }
        if (RideTracking.COMPLETED.equals(trip)) {
            throw new ApiException(HttpStatus.CONFLICT, "This trip has already been completed");
        }

        String why = clean(reason);
        List<Booking> holding = bookings.findByRide_Id(rideId).stream()
                .filter(b -> BookingService.HOLDING.contains(b.getStatus())).toList();
        double refunded = 0;
        int seats = 0;
        for (Booking b : holding) {
            refunded += collected(b);
            paymentService.refundForBooking(b);
            b.setStatus(BookingService.CANCELLED);
            seats += b.getSeatsBooked();
            notifications.sendNotification(b.getPassenger().getEmail(), "RIDE_CANCELLED",
                    "Your ride " + route(ride) + " on " + ride.getDepartureTime().format(WHEN)
                            + " was cancelled by TripLy" + (why != null ? ": " + why : "")
                            + ". Any card payment has been refunded.", b);
        }
        bookings.saveAll(holding);

        ride.setCancelled(true);
        ride.setCancelledAt(LocalDateTime.now());
        rides.saveAndFlush(ride);
        trackingService.markCancelled(rideId);
        notifications.sendNotification(ride.getDriver().getEmail(), "ADMIN_ACTION",
                "Your ride " + route(ride) + " on " + ride.getDepartureTime().format(WHEN) + " was cancelled by TripLy"
                        + (why != null ? ": " + why : "") + ".",
                Map.of("rideId", rideId));
        int cancelledBookings = holding.size();
        bookings.flush();
        // Last: the bulk UPDATE clears the persistence context.
        if (seats > 0) {
            rides.releaseSeats(rideId, seats);
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("rideId", rideId);
        result.put("cancelledBookings", cancelledBookings);
        result.put("refunded", round(refunded));
        return result;
    }

    // ============================================================ bookings

    @Transactional
    public Booking cancelBooking(String adminEmail, Long bookingId, String reason) {
        Booking booking = bookings.findById(bookingId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Booking not found"));
        DemoAccounts.checkAdminMayTouch(findUser(adminEmail),
                Arrays.asList(booking.getPassenger(), booking.getRide().getDriver()));
        if (!BookingService.HOLDING.contains(booking.getStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "This booking is already " + booking.getStatus().toLowerCase());
        }
        String why = clean(reason);
        boolean paidByCard = collected(booking) > 0;
        paymentService.refundForBooking(booking);
        booking.setStatus(BookingService.CANCELLED);
        bookings.saveAndFlush(booking);

        Ride ride = booking.getRide();
        notifications.sendNotification(booking.getPassenger().getEmail(), "RIDE_CANCELLED",
                "Your booking for " + route(ride) + " was cancelled by TripLy" + (why != null ? ": " + why : "")
                        + (paidByCard ? ". Your card payment has been refunded." : "."), booking);
        notifications.sendNotification(ride.getDriver().getEmail(), "ADMIN_ACTION",
                "TripLy cancelled " + name(booking.getPassenger()) + "'s booking on " + route(ride)
                        + ". The seat" + (booking.getSeatsBooked() == 1 ? " is" : "s are") + " free again.", booking);

        // Last: the bulk UPDATE clears the persistence context.
        rides.releaseSeats(ride.getId(), booking.getSeatsBooked());
        return bookings.findById(bookingId).orElseThrow();
    }

    // =============================================================== trips

    @Transactional(readOnly = true)
    public List<Map<String, Object>> liveTrips(String adminEmail) {
        boolean demo = DemoAccounts.isDemoLogin(findUser(adminEmail));
        List<Map<String, Object>> out = new ArrayList<>();
        for (RideTracking t : trackingService.liveTrips()) {
            Ride r = rides.findById(t.getRideId()).orElse(null);
            if (r == null) continue;
            // Real drivers' phones, live position and share links never reach the public demo admin.
            if (demo && !DemoAccounts.isDemoWorld(r.getDriver())) continue;
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("rideId", r.getId());
            m.put("source", r.getSource());
            m.put("destination", r.getDestination());
            m.put("departureTime", r.getDepartureTime());
            m.put("driverName", name(r.getDriver()));
            m.put("driverPhone", r.getDriver() == null ? null : r.getDriver().getPhone());
            m.put("vehicle", Stream.of(r.getVehicleModel(), r.getVehiclePlate()).filter(Objects::nonNull)
                    .collect(Collectors.joining(" · ")));
            m.put("startedAt", t.getStartedAt());
            m.put("currentLat", t.getCurrentLat());
            m.put("currentLng", t.getCurrentLng());
            m.put("heading", t.getHeading());
            m.put("lastLocationAt", t.getLastLocationAt());
            m.put("passengers", bookings.findByRide_Id(r.getId()).stream()
                    .filter(b -> IN_CAR.contains(b.getStatus())).mapToInt(Booking::getSeatsBooked).sum());
            m.put("shareToken", t.getShareToken());
            out.add(m);
        }
        out.sort(Comparator.comparing(m -> String.valueOf(m.get("startedAt"))));
        return out;
    }

    @Transactional
    public Map<String, Object> completeTrip(String adminEmail, Long rideId) {
        Ride ride = findRide(rideId);
        DemoAccounts.checkAdminMayTouch(findUser(adminEmail), peopleOn(ride));
        return trackingService.adminCompleteTrip(rideId);
    }

    // ============================================================= reviews

    @Transactional(readOnly = true)
    public List<Map<String, Object>> reviewList(String adminEmail) {
        boolean demo = DemoAccounts.isDemoLogin(findUser(adminEmail));
        return reviews.findAll().stream()
                .filter(r -> !demo || demoWorldReview(r))
                .sorted(Comparator.comparing(Review::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(Review::getId, Comparator.reverseOrder()))
                .map(r -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", r.getId());
                    m.put("rating", r.getRating());
                    m.put("comment", r.getComment());
                    m.put("createdAt", r.getCreatedAt());
                    m.put("reviewer", person(r.getReviewer(), false));
                    m.put("reviewee", person(r.getReviewee(), true));
                    Map<String, Object> ride = new LinkedHashMap<>();
                    if (r.getRide() != null) {
                        ride.put("id", r.getRide().getId());
                        ride.put("source", r.getRide().getSource());
                        ride.put("destination", r.getRide().getDestination());
                        ride.put("departureTime", r.getRide().getDepartureTime());
                    }
                    m.put("ride", ride);
                    return m;
                }).toList();
    }

    @Transactional
    public void deleteReview(String adminEmail, Long reviewId) {
        Review review = reviews.findById(reviewId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Review not found"));
        DemoAccounts.checkAdminMayTouch(findUser(adminEmail), Arrays.asList(review.getReviewer(), review.getReviewee()));
        User reviewee = review.getReviewee();
        reviews.delete(review);
        reviews.flush();
        // Recount from what is left rather than reversing the running average.
        List<Review> left = reviews.findByRevieweeId(reviewee.getId());
        reviewee.setReviewCount(left.size());
        reviewee.setAverageRating(left.isEmpty() ? 0.0
                : left.stream().mapToInt(Review::getRating).average().orElse(0.0));
        users.save(reviewee);
    }

    // ======================================================= announcements

    @Transactional
    public Map<String, Object> announce(String adminEmail, String title, String message, String audience) {
        User admin = findUser(adminEmail);
        String t = title == null ? "" : title.trim();
        String msg = message == null ? "" : message.trim();
        String who = audience == null ? "" : audience.trim().toUpperCase();
        if (t.isEmpty() || t.length() > 80) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "The title must be 1 to 80 characters");
        }
        if (msg.isEmpty() || msg.length() > 500) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "The message must be 1 to 500 characters");
        }
        if (!Set.of(Announcement.ALL, Announcement.DRIVERS, Announcement.PASSENGERS).contains(who)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Audience must be ALL, DRIVERS or PASSENGERS");
        }
        boolean demoAdmin = DemoAccounts.isDemoLogin(admin);
        List<User> recipients = users.findAll().stream()
                .filter(u -> u.getRole() != ERole.ROLE_ADMIN && !Boolean.TRUE.equals(u.getBlocked()))
                .filter(u -> switch (who) {
                    case Announcement.DRIVERS -> u.getRole() == ERole.ROLE_DRIVER;
                    case Announcement.PASSENGERS -> u.getRole() == ERole.ROLE_PASSENGER;
                    default -> true;
                })
                // The public demo admin only reaches the demo world, never real people's inboxes.
                .filter(u -> !demoAdmin || DemoAccounts.isDemoWorld(u))
                .toList();

        Announcement a = new Announcement();
        a.setTitle(t);
        a.setMessage(msg);
        a.setAudience(who);
        a.setRecipients(recipients.size());
        a.setSentBy(admin.getName() != null ? admin.getName() : admin.getEmail());
        a.setCreatedAt(LocalDateTime.now());
        a = announcements.save(a);

        Map<String, Object> data = new HashMap<>();
        data.put("title", t);
        data.put("message", msg);
        data.put("announcementId", a.getId());
        for (User u : recipients) {
            notifications.sendNotification(u.getEmail(), "ANNOUNCEMENT", msg, data);
        }
        return announcementJson(a);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> announcementHistory(String adminEmail) {
        User admin = findUser(adminEmail);
        boolean demo = DemoAccounts.isDemoLogin(admin);
        String me = admin.getName() != null ? admin.getName() : admin.getEmail();
        return announcements.findAllByOrderByCreatedAtDescIdDesc().stream()
                .filter(a -> !demo || me.equals(a.getSentBy()))
                .map(this::announcementJson).toList();
    }

    private static boolean demoWorldReview(Review r) {
        return DemoAccounts.isDemoWorld(r.getReviewer()) && DemoAccounts.isDemoWorld(r.getReviewee());
    }

    private Map<String, Object> announcementJson(Announcement a) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", a.getId());
        m.put("title", a.getTitle());
        m.put("message", a.getMessage());
        m.put("audience", a.getAudience());
        m.put("recipients", a.getRecipients());
        m.put("createdAt", a.getCreatedAt());
        m.put("sentBy", a.getSentBy());
        return m;
    }

    // ============================================================== system

    public Map<String, Object> refreshDemo() {
        if (!demoSeeder.isEnabled()) {
            throw new ApiException(HttpStatus.CONFLICT, "Demo data is turned off on this server");
        }
        demoSeeder.run(null);
        return Map.of("ok", true,
                "message", "Demo data refreshed: the guided states are back and a week of rides is scheduled.");
    }

    public Map<String, Object> system() {
        String database;
        try {
            users.count();
            database = "UP";
        } catch (RuntimeException e) {
            database = "DOWN";
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("paymentsMode", stripeService.isEnabled() ? "stripe-test" : "demo");
        m.put("demoData", demoSeeder.isEnabled());
        m.put("database", database);
        m.put("uptimeSeconds", ManagementFactory.getRuntimeMXBean().getUptime() / 1000);
        m.put("javaVersion", System.getProperty("java.version"));
        m.put("serverTime", LocalDateTime.now().truncatedTo(ChronoUnit.SECONDS).toString());
        m.put("timezone", ZoneId.systemDefault().getId());
        m.put("liveTrips", "UP".equals(database) ? trackingService.liveTripCount() : 0);
        return m;
    }

    // ============================================================= helpers

    private User findUser(String email) {
        return users.findByEmail(email).orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "User not found"));
    }

    private Ride findRide(Long id) {
        return rides.findById(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Ride not found"));
    }

    /** The driver plus everyone holding a seat: the people an intervention on this ride affects. */
    private List<User> peopleOn(Ride ride) {
        List<User> people = new ArrayList<>();
        people.add(ride.getDriver());
        bookings.findByRide_Id(ride.getId()).stream()
                .filter(b -> BookingService.HOLDING.contains(b.getStatus()) || BookingService.COMPLETED.equals(b.getStatus()))
                .forEach(b -> people.add(b.getPassenger()));
        return people;
    }

    private String statusOf(Ride r, Map<Long, RideTracking> trackingByRide) {
        if (r.getCancelled()) return RideTracking.CANCELLED;
        RideTracking t = trackingByRide.get(r.getId());
        return t == null ? RideTracking.SCHEDULED : t.getStatus();
    }

    private boolean unverifiedDriver(User u) {
        return u.getRole() == ERole.ROLE_DRIVER && !Boolean.TRUE.equals(u.getDriverVerified());
    }

    /** Money actually taken from the passenger for this booking (card payments that went through). */
    private double collected(Booking b) {
        return payments.findByBooking_Id(b.getId()).stream()
                .filter(p -> PaymentService.COMPLETED.equals(p.getStatus())).mapToDouble(Payment::getAmount).sum();
    }

    private static double sum(List<Payment> list, String status) {
        return round(list.stream().filter(p -> status.equals(p.getStatus())).mapToDouble(Payment::getAmount).sum());
    }

    private static double round(double v) {
        return Math.round(v * 100.0) / 100.0;
    }

    private static String clean(String reason) {
        if (reason == null || reason.isBlank()) return null;
        String r = reason.trim();
        return r.length() > 200 ? r.substring(0, 200) : r;
    }

    private static String name(User u) {
        return u == null || u.getName() == null ? "Someone" : u.getName();
    }

    private static String route(Ride r) {
        return r == null ? "a ride" : r.getSource() + " → " + r.getDestination();
    }

    private static Map<String, Object> person(User u, boolean withRole) {
        Map<String, Object> m = new LinkedHashMap<>();
        if (u != null) {
            m.put("id", u.getId());
            m.put("name", u.getName());
            if (withRole) m.put("role", u.getRole() == null ? null : u.getRole().name());
        }
        return m;
    }

    private static Map<String, Object> item(String kind, String text, User user, Ride ride, Booking booking) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("kind", kind);
        m.put("text", text);
        if (user != null) m.put("userId", user.getId());
        if (ride != null) m.put("rideId", ride.getId());
        if (booking != null) m.put("bookingId", booking.getId());
        return m;
    }

    private static Map<String, Object> event(String kind, String text, LocalDateTime at, User user, Ride ride,
            Booking booking) {
        Map<String, Object> m = item(kind, text, user, ride, booking);
        m.put("at", at.truncatedTo(ChronoUnit.SECONDS));
        return m;
    }

    private static <T> List<T> newestFirst(List<T> list, java.util.function.Function<T, LocalDateTime> key) {
        List<T> copy = new ArrayList<>(list);
        copy.sort(Comparator.comparing(key, Comparator.nullsLast(Comparator.reverseOrder())));
        return copy;
    }
}
