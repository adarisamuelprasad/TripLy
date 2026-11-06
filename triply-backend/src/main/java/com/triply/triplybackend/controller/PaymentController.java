package com.triply.triplybackend.controller;

import com.triply.triplybackend.dto.PaymentReportResponse;
import com.triply.triplybackend.entity.Payment;
import com.triply.triplybackend.service.PaymentService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;

@RestController
@RequestMapping("/api/payments")
public class PaymentController {

    private final PaymentService paymentService;

    public PaymentController(PaymentService paymentService) {
        this.paymentService = paymentService;
    }

    /** Body: {"bookingId": 12, "paymentIntentId": "pi_..."} (paymentIntentId is omitted in demo mode). */
    @PostMapping("/confirm")
    public ResponseEntity<Payment> confirm(@RequestBody ConfirmRequest request, Principal principal) {
        return ResponseEntity.ok(paymentService.confirmCardPayment(request.bookingId(), request.paymentIntentId(),
                principal.getName()));
    }

    /** The caller's own payments (as passenger, or earnings as driver). */
    @GetMapping("/history")
    public ResponseEntity<List<Payment>> history(Principal principal) {
        return ResponseEntity.ok(paymentService.historyFor(principal.getName()));
    }

    @GetMapping("/report")
    public ResponseEntity<PaymentReportResponse> report(Principal principal) {
        return ResponseEntity.ok(paymentService.getPaymentReport(principal.getName()));
    }

    public record ConfirmRequest(Long bookingId, String paymentIntentId) {
    }
}
