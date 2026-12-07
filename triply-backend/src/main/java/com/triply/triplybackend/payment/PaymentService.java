package com.triply.triplybackend.payment;

import com.triply.triplybackend.booking.BookingService;
import com.triply.triplybackend.integration.StripeService;
import com.triply.triplybackend.notification.NotificationService;

import com.stripe.exception.StripeException;
import com.stripe.model.PaymentIntent;
import com.triply.triplybackend.payment.dto.PaymentReportResponse;
import com.triply.triplybackend.booking.Booking;
import com.triply.triplybackend.user.ERole;
import com.triply.triplybackend.user.User;
import com.triply.triplybackend.core.exception.ApiException;
import com.triply.triplybackend.booking.BookingRepository;
import com.triply.triplybackend.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Every amount comes from the booking row, never from the client, and every
 * card payment is checked against Stripe before a booking is confirmed.
 */
@Service
public class PaymentService {

    private static final Logger log = LoggerFactory.getLogger(PaymentService.class);

    public static final String COMPLETED = "COMPLETED";
    public static final String PENDING = "PENDING";
    public static final String UNPAID = "UNPAID";
    public static final String REFUNDED = "REFUNDED";
    public static final String CANCELLED = "CANCELLED";
    public static final String BOOKING_PAYMENT = "BOOKING_PAYMENT";

    /** PaymentIntent states that can still be paid with the same client secret. */
    private static final Set<String> REUSABLE_INTENT = Set.of("requires_payment_method", "requires_confirmation",
            "requires_action", "processing");

    private final PaymentRepository paymentRepository;
    private final BookingRepository bookingRepository;
    private final UserRepository userRepository;
    private final StripeService stripeService;
    private final NotificationService notificationService;

    public PaymentService(PaymentRepository paymentRepository, BookingRepository bookingRepository,
            UserRepository userRepository, StripeService stripeService, NotificationService notificationService) {
        this.paymentRepository = paymentRepository;
        this.bookingRepository = bookingRepository;
        this.userRepository = userRepository;
        this.stripeService = stripeService;
        this.notificationService = notificationService;
    }

    /**
     * Step 1 of paying for an APPROVED booking.
     * CASH confirms immediately (paid to the driver at pickup). CARD returns a
     * Stripe client secret, or {@code mode=demo} when Stripe isn't configured.
     */
    @Transactional
    public Map<String, Object> startPayment(Long bookingId, String email, String method) {
        Booking booking = ownedBooking(bookingId, email);
        requireStatus(booking, BookingService.APPROVED);
        Map<String, Object> response = new HashMap<>();
        response.put("amount", booking.getFareAmount());

        if ("CASH".equalsIgnoreCase(method)) {
            Payment payment = newPayment(booking, UNPAID, "CASH-" + UUID.randomUUID().toString().substring(0, 8));
            paymentRepository.save(payment);
            booking.setPaymentMethod("CASH");
            booking.setStatus(BookingService.CONFIRMED);
            bookingRepository.save(booking);
            notificationService.sendNotification(booking.getRide().getDriver().getEmail(), "PAYMENT_SUCCESS",
                    booking.getPassenger().getName() + " confirmed the booking and will pay cash at pickup.", booking);
            response.put("mode", "cash");
            response.put("booking", booking);
            return response;
        }

        if (!stripeService.isEnabled()) {
            response.put("mode", "demo");
            return response;
        }

        try {
            List<Payment> existing = paymentRepository.findByBooking_Id(bookingId);
            for (Payment p : existing) {
                if (PENDING.equals(p.getStatus()) && p.getTransactionId() != null && p.getTransactionId().startsWith("pi_")) {
                    PaymentIntent intent = stripeService.retrieve(p.getTransactionId());
                    if (REUSABLE_INTENT.contains(intent.getStatus())
                            && intent.getAmount() == StripeService.toPaise(booking.getFareAmount())) {
                        return stripeResponse(response, intent);
                    }
                }
            }
            PaymentIntent intent = stripeService.createPaymentIntent(bookingId, booking.getFareAmount(), existing.size() + 1);
            paymentRepository.save(newPayment(booking, PENDING, intent.getId()));
            return stripeResponse(response, intent);
        } catch (StripeException e) {
            log.error("Stripe error for booking {}", bookingId, e);
            throw new ApiException(HttpStatus.BAD_GATEWAY, "Card payments are unavailable right now. Try cash instead.");
        }
    }

    private Map<String, Object> stripeResponse(Map<String, Object> response, PaymentIntent intent) {
        response.put("mode", "stripe");
        response.put("clientSecret", intent.getClientSecret());
        response.put("paymentIntentId", intent.getId());
        response.put("publishableKey", stripeService.getPublishableKey());
        return response;
    }

    /**
     * Step 2: the browser says the card payment went through. We ask Stripe
     * ourselves before confirming. Calling this twice is harmless.
     */
    @Transactional
    public Payment confirmCardPayment(Long bookingId, String paymentIntentId, String email) {
        Booking booking = ownedBooking(bookingId, email);

        if (BookingService.CONFIRMED.equals(booking.getStatus()) || BookingService.COMPLETED.equals(booking.getStatus())) {
            return paymentRepository.findByBooking_Id(bookingId).stream()
                    .filter(p -> COMPLETED.equals(p.getStatus()) || UNPAID.equals(p.getStatus()))
                    .findFirst()
                    .orElseThrow(() -> new ApiException(HttpStatus.CONFLICT, "Booking is already confirmed"));
        }
        requireStatus(booking, BookingService.APPROVED);

        Payment payment;
        if (stripeService.isEnabled()) {
            if (paymentIntentId == null || !paymentIntentId.startsWith("pi_")) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "paymentIntentId is required");
            }
            PaymentIntent intent;
            try {
                intent = stripeService.retrieve(paymentIntentId);
            } catch (StripeException e) {
                throw new ApiException(HttpStatus.BAD_GATEWAY, "Could not verify the payment with Stripe");
            }
            if (!String.valueOf(bookingId).equals(intent.getMetadata().get("bookingId"))) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "This payment belongs to a different booking");
            }
            if (intent.getAmount() != StripeService.toPaise(booking.getFareAmount())) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Paid amount does not match the fare");
            }
            if (!"succeeded".equals(intent.getStatus())) {
                throw new ApiException(HttpStatus.PAYMENT_REQUIRED, "Payment has not gone through yet (" + intent.getStatus() + ")");
            }
            payment = paymentRepository.findFirstByTransactionId(paymentIntentId)
                    .orElseGet(() -> newPayment(booking, PENDING, paymentIntentId));
            booking.setPaymentMethod("CARD");
        } else {
            payment = newPayment(booking, PENDING, "demo_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
            booking.setPaymentMethod("CARD_DEMO");
        }

        payment.setStatus(COMPLETED);
        paymentRepository.save(payment);
        booking.setStatus(BookingService.CONFIRMED);
        bookingRepository.save(booking);
        adjustWallet(booking.getRide().getDriver(), payment.getAmount());

        notificationService.sendNotification(booking.getRide().getDriver().getEmail(), "PAYMENT_SUCCESS",
                booking.getPassenger().getName() + " paid ₹" + String.format("%.2f", payment.getAmount()) + " by card.", booking);
        return payment;
    }

    /** Called when a booking is cancelled: refund card payments, void the rest. */
    @Transactional
    public void refundForBooking(Booking booking) {
        for (Payment p : paymentRepository.findByBooking_Id(booking.getId())) {
            if (COMPLETED.equals(p.getStatus())) {
                String txn = p.getTransactionId();
                if (txn != null && txn.startsWith("pi_") && stripeService.isEnabled()) {
                    try {
                        stripeService.refund(txn);
                    } catch (StripeException e) {
                        log.error("Stripe refund failed for {}", txn, e);
                        throw new ApiException(HttpStatus.BAD_GATEWAY, "Refund failed, please try again");
                    }
                }
                p.setStatus(REFUNDED);
                adjustWallet(booking.getRide().getDriver(), -p.getAmount());
            } else if (PENDING.equals(p.getStatus()) || UNPAID.equals(p.getStatus())) {
                p.setStatus(CANCELLED);
            }
            paymentRepository.save(p);
        }
    }

    /** Cash is collected when the trip ends. */
    @Transactional
    public void markCashCollected(Booking booking) {
        for (Payment p : paymentRepository.findByBooking_Id(booking.getId())) {
            if (UNPAID.equals(p.getStatus())) {
                p.setStatus(COMPLETED);
                paymentRepository.save(p);
            }
        }
    }

    @Transactional(readOnly = true)
    public List<Payment> historyFor(String email) {
        User user = findUser(email);
        return user.getRole() == ERole.ROLE_DRIVER
                ? paymentRepository.findByBooking_Ride_Driver_Id(user.getId())
                : paymentRepository.findByBooking_Passenger_Id(user.getId());
    }

    /** The role and user come from the token, never from request parameters. */
    @Transactional(readOnly = true)
    public PaymentReportResponse getPaymentReport(String email) {
        User user = findUser(email);
        PaymentReportResponse report = new PaymentReportResponse();

        if (user.getRole() == ERole.ROLE_ADMIN) {
            // The public demo admin sees only sample payments, never real people's.
            boolean demo = com.triply.triplybackend.demo.DemoAccounts.isDemoLogin(user);
            List<Payment> all = paymentRepository.findAll().stream()
                    .filter(p -> !demo || com.triply.triplybackend.demo.DemoAccounts.isDemoWorld(p.getBooking()))
                    .toList();
            report.setTransactions(all);
            report.setTotalTransactions((long) all.size());
            report.setTotalRevenue(sumCollected(all));
        } else if (user.getRole() == ERole.ROLE_DRIVER) {
            List<Payment> earnings = paymentRepository.findByBooking_Ride_Driver_Id(user.getId());
            report.setEarningsHistory(earnings);
            report.setTransactions(earnings);
            report.setTotalEarnings(sumCollected(earnings));
            report.setWalletBalance(user.getWalletBalance());
        } else {
            List<Payment> spent = paymentRepository.findByBooking_Passenger_Id(user.getId());
            report.setTransactions(spent);
            report.setTotalSpent(sumCollected(spent));
        }
        return report;
    }

    private static double sumCollected(List<Payment> payments) {
        return payments.stream().filter(p -> COMPLETED.equals(p.getStatus())).mapToDouble(Payment::getAmount).sum();
    }

    private void adjustWallet(User driver, double delta) {
        if (driver == null) return;
        double current = driver.getWalletBalance() != null ? driver.getWalletBalance() : 0.0;
        driver.setWalletBalance(Math.round((current + delta) * 100.0) / 100.0);
        userRepository.save(driver);
    }

    private Payment newPayment(Booking booking, String status, String transactionId) {
        Payment payment = new Payment();
        payment.setBooking(booking);
        payment.setAmount(booking.getFareAmount());
        payment.setCreatedAt(LocalDateTime.now());
        payment.setStatus(status);
        payment.setType(BOOKING_PAYMENT);
        payment.setTransactionId(transactionId);
        return payment;
    }

    private Booking ownedBooking(Long bookingId, String email) {
        User user = findUser(email);
        Booking booking = bookingRepository.findByIdForUpdate(bookingId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Booking not found"));
        if (!booking.getPassenger().getId().equals(user.getId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You can only pay for your own bookings");
        }
        return booking;
    }

    private static void requireStatus(Booking booking, String expected) {
        if (!expected.equals(booking.getStatus())) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "Booking is " + booking.getStatus() + "; it must be " + expected + " to continue");
        }
    }

    private User findUser(String email) {
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "User not found"));
    }
}
