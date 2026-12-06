package com.triply.triplybackend.booking;

import com.triply.triplybackend.core.exception.ApiException;
import com.triply.triplybackend.integration.GoogleMapsService;
import com.triply.triplybackend.notification.NotificationService;
import com.triply.triplybackend.payment.PaymentService;
import com.triply.triplybackend.ride.Ride;
import com.triply.triplybackend.ride.RideRepository;
import com.triply.triplybackend.user.ERole;
import com.triply.triplybackend.user.User;
import com.triply.triplybackend.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Booking rules, tested without Spring or a database: every dependency is a Mockito mock. */
@ExtendWith(MockitoExtension.class)
class BookingServiceTest {

    private static final String PASSENGER_EMAIL = "passenger@example.com";

    @Mock BookingRepository bookingRepository;
    @Mock RideRepository rideRepository;
    @Mock UserRepository userRepository;
    @Mock GoogleMapsService mapsService;
    @Mock NotificationService notificationService;
    @Mock PaymentService paymentService;

    @InjectMocks BookingService bookingService;

    private User passenger;
    private User driver;
    private Ride ride;

    @BeforeEach
    void setUp() {
        passenger = user(1L, PASSENGER_EMAIL, ERole.ROLE_PASSENGER);
        driver = user(2L, "driver@example.com", ERole.ROLE_DRIVER);
        ride = new Ride();
        ride.setId(10L);
        ride.setDriver(driver);
        ride.setFarePerSeat(250.0);
        ride.setAvailableSeats(3);
        ride.setDepartureTime(LocalDateTime.now().plusDays(1));
    }

    // ---- who can book ----

    @Test
    void driverCannotBookSeats() {
        when(userRepository.findByEmail("driver@example.com")).thenReturn(Optional.of(driver));

        assertApiError(() -> bookingService.book("driver@example.com", request(1)), HttpStatus.FORBIDDEN);
    }

    @Test
    void passengerCannotBookTheirOwnRide() {
        ride.setDriver(passenger);
        givenPassengerAndRide();

        assertApiError(() -> bookingService.book(PASSENGER_EMAIL, request(1)), HttpStatus.BAD_REQUEST);
    }

    // ---- request checks ----

    @Test
    void moreThanSixSeatsIsRejectedBeforeLookingUpTheRide() {
        when(userRepository.findByEmail(PASSENGER_EMAIL)).thenReturn(Optional.of(passenger));

        assertApiError(() -> bookingService.book(PASSENGER_EMAIL, request(7)), HttpStatus.BAD_REQUEST);
        verify(rideRepository, never()).findById(any());
    }

    @Test
    void cancelledRideCannotBeBooked() {
        ride.setCancelled(true);
        givenPassengerAndRide();

        assertApiError(() -> bookingService.book(PASSENGER_EMAIL, request(1)), HttpStatus.CONFLICT);
    }

    @Test
    void departedRideCannotBeBooked() {
        ride.setDepartureTime(LocalDateTime.now().minusMinutes(5));
        givenPassengerAndRide();

        assertApiError(() -> bookingService.book(PASSENGER_EMAIL, request(1)), HttpStatus.BAD_REQUEST);
    }

    @Test
    void passengerCannotHoldTwoBookingsOnTheSameRide() {
        givenPassengerAndRide();
        Booking existing = new Booking();
        existing.setStatus(BookingService.PENDING);
        when(bookingRepository.findByPassengerIdAndRide_Id(1L, 10L)).thenReturn(List.of(existing));

        assertApiError(() -> bookingService.book(PASSENGER_EMAIL, request(1)), HttpStatus.CONFLICT);
    }

    @Test
    void lastSeatRaceLosesWithConflict() {
        givenPassengerAndRide();
        when(bookingRepository.findByPassengerIdAndRide_Id(1L, 10L)).thenReturn(List.of());
        when(rideRepository.holdSeats(10L, 2)).thenReturn(0); // another passenger took the seats first

        assertApiError(() -> bookingService.book(PASSENGER_EMAIL, request(2)), HttpStatus.CONFLICT);
        verify(bookingRepository, never()).save(any());
    }

    // ---- success ----

    @Test
    void successfulBookingIsPendingChargesPerSeatAndNotifiesTheDriver() {
        givenPassengerAndRide();
        when(bookingRepository.findByPassengerIdAndRide_Id(1L, 10L)).thenReturn(List.of());
        when(rideRepository.holdSeats(10L, 2)).thenReturn(1);

        Booking booking = bookingService.book(PASSENGER_EMAIL, request(2));

        assertThat(booking.getStatus()).isEqualTo(BookingService.PENDING);
        assertThat(booking.getSeatsBooked()).isEqualTo(2);
        assertThat(booking.getFareAmount()).isEqualTo(500.0);
        assertThat(booking.getPaymentMethod()).isEqualTo("CASH");
        verify(bookingRepository).save(booking);
        verify(notificationService).sendNotification(eq("driver@example.com"), eq("NEW_REQUEST"), any(), eq(booking));
    }

    // ---- fare for part of the route ----

    @Test
    void halfTheRoutePaysHalfTheFare() {
        assertThat(fareForSegment(100.0, 50.0)).isEqualTo(125.0);
    }

    @Test
    void shortSegmentStillPaysAtLeastTwentyPercent() {
        assertThat(fareForSegment(100.0, 5.0)).isEqualTo(50.0);
    }

    @Test
    void segmentLongerThanTheRouteNeverPaysMoreThanTheFullFare() {
        assertThat(fareForSegment(100.0, 150.0)).isEqualTo(250.0);
    }

    // ---- helpers ----

    private double fareForSegment(double routeKm, double segmentKm) {
        ride.setDistanceKm(routeKm);
        Booking req = request(1);
        req.setPickupLat(17.0);
        req.setPickupLng(78.0);
        req.setDropoffLat(17.5);
        req.setDropoffLng(78.5);
        when(mapsService.calculateDistance(anyDouble(), anyDouble(), anyDouble(), anyDouble())).thenReturn(segmentKm);

        Booking booking = new Booking();
        booking.setSeatsBooked(1);
        bookingService.applyFare(booking, ride, req);
        return booking.getFareAmount();
    }

    private void givenPassengerAndRide() {
        when(userRepository.findByEmail(PASSENGER_EMAIL)).thenReturn(Optional.of(passenger));
        when(rideRepository.findById(10L)).thenReturn(Optional.of(ride));
    }

    private static Booking request(int seats) {
        Booking b = new Booking();
        b.setRideId(10L);
        b.setSeatsBooked(seats);
        return b;
    }

    private static User user(long id, String email, ERole role) {
        User u = new User();
        u.setId(id);
        u.setEmail(email);
        u.setName(email.substring(0, email.indexOf('@')));
        u.setRole(role);
        return u;
    }

    private static void assertApiError(Runnable call, HttpStatus expected) {
        assertThatThrownBy(call::run)
                .isInstanceOf(ApiException.class)
                .extracting(e -> ((ApiException) e).getStatus())
                .isEqualTo(expected);
    }
}
