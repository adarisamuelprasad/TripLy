package com.triply.triplybackend.core.scheduler;

import com.triply.triplybackend.demo.DemoDataSeeder;
import com.triply.triplybackend.booking.Booking;
import com.triply.triplybackend.booking.BookingRepository;
import com.triply.triplybackend.ride.RideRepository;
import com.triply.triplybackend.booking.BookingService;
import com.triply.triplybackend.notification.NotificationService;
import com.triply.triplybackend.payment.PaymentService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

@Component
public class MaintenanceJobs {

    private static final Logger log = LoggerFactory.getLogger(MaintenanceJobs.class);

    private final BookingRepository bookings;
    private final RideRepository rides;
    private final PaymentService paymentService;
    private final NotificationService notifications;
    private final DemoDataSeeder demoSeeder;

    public MaintenanceJobs(BookingRepository bookings, RideRepository rides, PaymentService paymentService,
            NotificationService notifications, DemoDataSeeder demoSeeder) {
        this.bookings = bookings;
        this.rides = rides;
        this.paymentService = paymentService;
        this.notifications = notifications;
        this.demoSeeder = demoSeeder;
    }

    /**
     * A request the driver never answered, or an approved booking that was never
     * paid, is useless once the ride has left: expire it and free the seats.
     */
    @Scheduled(fixedDelayString = "PT15M", initialDelayString = "PT1M")
    @Transactional
    public void expireStaleBookings() {
        List<Booking> stale = bookings.findByStatusInAndRide_DepartureTimeBefore(
                Set.of(BookingService.PENDING, BookingService.APPROVED), LocalDateTime.now());
        for (Booking b : stale) {
            paymentService.refundForBooking(b);
            b.setStatus(BookingService.EXPIRED);
            bookings.save(b);
            notifications.sendNotification(b.getPassenger().getEmail(), "BOOKING_EXPIRED",
                    "Your booking for " + b.getRide().getSource() + " → " + b.getRide().getDestination()
                            + " expired because the ride has already left.", b);
        }
        bookings.flush();
        // Bulk UPDATEs clear the persistence context, so they run after everything else.
        stale.forEach(b -> rides.releaseSeats(b.getRide().getId(), b.getSeatsBooked()));
        if (!stale.isEmpty()) {
            log.info("Expired {} stale bookings", stale.size());
        }
    }

    /** Keeps the demo's rolling week and guided states fresh on long-running instances. */
    @Scheduled(fixedDelayString = "PT3H", initialDelayString = "PT3H")
    public void refreshDemoData() {
        demoSeeder.run(null);
    }
}
