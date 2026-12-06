package com.triply.triplybackend.notification;

import com.triply.triplybackend.booking.Booking;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.HashMap;
import java.util.Map;

/**
 * Pushes real-time notifications over STOMP.
 *
 * Two rules: the payload is a small summary built right away (never a live
 * entity graph, which can't be serialized once the session is gone), and it is
 * sent only after the surrounding transaction commits, so a rolled-back booking
 * never produces a notification and a failed push never fails the booking.
 */
@Service
public class NotificationService {

    private static final Logger log = LoggerFactory.getLogger(NotificationService.class);

    private final SimpMessagingTemplate messagingTemplate;

    public NotificationService(SimpMessagingTemplate messagingTemplate) {
        this.messagingTemplate = messagingTemplate;
    }

    public void sendNotification(String userEmail, String type, String message, Object data) {
        if (userEmail == null) {
            return;
        }
        Map<String, Object> payload = new HashMap<>();
        payload.put("type", type);
        payload.put("message", message);
        payload.put("data", summarize(data));
        payload.put("timestamp", System.currentTimeMillis());
        afterCommit(() -> messagingTemplate.convertAndSendToUser(userEmail, "/queue/notifications", payload));
    }

    public void broadcastRideUpdate(Long rideId, String type, String message) {
        Map<String, Object> payload = new HashMap<>();
        payload.put("type", type);
        payload.put("message", message);
        payload.put("rideId", rideId);
        afterCommit(() -> messagingTemplate.convertAndSend("/topic/ride/" + rideId, payload));
    }

    private static Object summarize(Object data) {
        if (data instanceof Booking b) {
            Map<String, Object> m = new HashMap<>();
            m.put("bookingId", b.getId());
            m.put("status", b.getStatus());
            m.put("seats", b.getSeatsBooked());
            m.put("fareAmount", b.getFareAmount());
            if (b.getRide() != null) {
                m.put("rideId", b.getRide().getId());
                m.put("source", b.getRide().getSource());
                m.put("destination", b.getRide().getDestination());
                m.put("departureTime", String.valueOf(b.getRide().getDepartureTime()));
            }
            return m;
        }
        return data instanceof Map<?, ?> ? data : null;
    }

    private static void afterCommit(Runnable send) {
        Runnable safe = () -> {
            try {
                send.run();
            } catch (RuntimeException e) {
                log.warn("Could not push notification", e);
            }
        };
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    safe.run();
                }
            });
        } else {
            safe.run();
        }
    }
}
