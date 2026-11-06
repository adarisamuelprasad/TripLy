package com.triply.triplybackend.controller;

import com.triply.triplybackend.entity.Booking;
import com.triply.triplybackend.service.BookingService;
import com.triply.triplybackend.service.PaymentService;
import com.triply.triplybackend.service.ReportService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.security.Principal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/bookings")
public class BookingController {

    private final BookingService bookingService;
    private final PaymentService paymentService;
    private final ReportService reportService;

    public BookingController(BookingService bookingService, PaymentService paymentService, ReportService reportService) {
        this.bookingService = bookingService;
        this.paymentService = paymentService;
        this.reportService = reportService;
    }

    @PostMapping("/book")
    public ResponseEntity<Booking> bookRide(@RequestBody Booking request, Principal principal) {
        return ResponseEntity.ok(bookingService.book(principal.getName(), request));
    }

    @PutMapping("/{id}/respond")
    public ResponseEntity<Booking> respondToBooking(@PathVariable Long id, @RequestParam String status, Principal principal) {
        return ResponseEntity.ok(bookingService.respond(id, principal.getName(), status));
    }

    /** Body: {"paymentMethod": "CASH" | "CARD"}. */
    @PostMapping("/{id}/pay")
    public ResponseEntity<Map<String, Object>> payForBooking(@PathVariable Long id,
            @RequestBody Map<String, String> payload, Principal principal) {
        String method = payload.getOrDefault("paymentMethod", "CASH");
        return ResponseEntity.ok(paymentService.startPayment(id, principal.getName(), method));
    }

    @PutMapping("/{id}/cancel")
    public ResponseEntity<Booking> cancelBooking(@PathVariable Long id, Principal principal) {
        return ResponseEntity.ok(bookingService.cancel(id, principal.getName()));
    }

    @GetMapping("/driver-requests")
    public ResponseEntity<List<Booking>> getDriverRequests(Principal principal) {
        return ResponseEntity.ok(bookingService.forDriver(principal.getName()));
    }

    @GetMapping("/my")
    public ResponseEntity<List<Booking>> myBookings(Principal principal) {
        return ResponseEntity.ok(bookingService.forPassenger(principal.getName()));
    }

    @GetMapping("/download")
    public ResponseEntity<byte[]> downloadCsv(Principal principal) {
        byte[] csv = reportService.generateBookingCSV(bookingService.visibleTo(principal.getName()))
                .getBytes(StandardCharsets.UTF_8);
        return file(csv, "triply-bookings-" + LocalDate.now() + ".csv", "text/csv");
    }

    /** PDF rendered server-side with Apache PDFBox. */
    @GetMapping("/download/pdf")
    public ResponseEntity<byte[]> downloadPdf(Principal principal) {
        byte[] pdf = reportService.generateBookingPDF(bookingService.visibleTo(principal.getName()));
        return file(pdf, "triply-bookings-" + LocalDate.now() + ".pdf", MediaType.APPLICATION_PDF_VALUE);
    }

    private static ResponseEntity<byte[]> file(byte[] body, String name, String type) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + name + "\"")
                .contentType(MediaType.parseMediaType(type))
                .body(body);
    }
}
