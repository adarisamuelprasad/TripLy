package com.triply.triplybackend.controller;

import com.triply.triplybackend.entity.ChatMessage;
import com.triply.triplybackend.repository.ChatMessageRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseBody;

import java.security.Principal;
import java.util.Map;
import java.util.HashMap;
import java.util.List;

@Controller
public class ChatController {

    @Autowired
    private SimpMessagingTemplate messagingTemplate;

    @Autowired
    private ChatMessageRepository chatMessageRepository;

    @Autowired
    private com.triply.triplybackend.repository.RideRepository rideRepository;

    @Autowired
    private com.triply.triplybackend.repository.BookingRepository bookingRepository;

    private static final int MAX_MESSAGE_LENGTH = 1000;
    private static final java.util.Set<String> CHAT_STATUSES = java.util.Set.of("PENDING", "APPROVED", "CONFIRMED", "COMPLETED");

    /** Chat is only between a ride's driver and someone who requested or booked a seat on it. */
    private boolean shareRide(Long rideId, String a, String b) {
        if (rideId == null || a == null || b == null || a.equalsIgnoreCase(b)) return false;
        return (rideRepository.existsByIdAndDriver_Email(rideId, a)
                && bookingRepository.existsByRide_IdAndPassenger_EmailAndStatusIn(rideId, b, CHAT_STATUSES))
                || (rideRepository.existsByIdAndDriver_Email(rideId, b)
                && bookingRepository.existsByRide_IdAndPassenger_EmailAndStatusIn(rideId, a, CHAT_STATUSES));
    }

    private static Long asLong(Object value) {
        if (value instanceof Number n) return n.longValue();
        if (value instanceof String str && str.matches("\\d+")) return Long.parseLong(str);
        return null;
    }

    /**
     * Payload expected:
     * {
     *   "recipientEmail": "driver@example.com",
     *   "content": "Hello, where are you?",
     *   "rideId": 12
     * }
     */
    @MessageMapping("/chat.sendMessage")
    public void sendMessage(@Payload Map<String, Object> chatMessage, Principal principal) {
        if (principal == null) return;
        
        String senderEmail = principal.getName();
        String recipientEmail = chatMessage.get("recipientEmail") instanceof String r ? r : null;
        Long rideId = asLong(chatMessage.get("rideId"));
        String content = chatMessage.get("content") instanceof String c ? c.trim() : "";
        if (content.isEmpty() || content.length() > MAX_MESSAGE_LENGTH || !shareRide(rideId, senderEmail, recipientEmail)) {
            return;
        }
        Long timestamp = System.currentTimeMillis();
        chatMessageRepository.save(new ChatMessage(rideId, senderEmail, recipientEmail, content, timestamp));

        Map<String, Object> messagePayload = new HashMap<>();
        messagePayload.put("rideId", rideId);
        messagePayload.put("recipientEmail", recipientEmail);
        messagePayload.put("content", content);
        messagePayload.put("senderEmail", senderEmail);
        messagePayload.put("timestamp", timestamp);
        messagePayload.put("type", "CHAT_MESSAGE");

        // Send to the recipient's private queue
        messagingTemplate.convertAndSendToUser(recipientEmail, "/queue/messages", messagePayload);
        
        // Echo back to sender so their UI can confirm it was sent
        messagingTemplate.convertAndSendToUser(senderEmail, "/queue/messages", messagePayload);
    }

    /**
     * Payload expected:
     * {
     *   "recipientEmail": "driver@example.com",
     *   "isTyping": true,
     *   "rideId": 12
     * }
     */
    @MessageMapping("/chat.typing")
    public void typingIndicator(@Payload Map<String, Object> typingEvent, Principal principal) {
        if (principal == null) return;

        String senderEmail = principal.getName();
        String recipientEmail = typingEvent.get("recipientEmail") instanceof String r ? r : null;
        Long rideId = asLong(typingEvent.get("rideId"));
        if (!shareRide(rideId, senderEmail, recipientEmail)) return;

        Map<String, Object> payload = new HashMap<>();
        payload.put("rideId", rideId);
        payload.put("isTyping", Boolean.TRUE.equals(typingEvent.get("isTyping")));
        payload.put("senderEmail", senderEmail);
        payload.put("type", "TYPING_INDICATOR");

        messagingTemplate.convertAndSendToUser(recipientEmail, "/queue/typing", payload);
    }

    @GetMapping("/api/chat/history")
    @ResponseBody
    public ResponseEntity<?> getChatHistory(
            @RequestParam Long rideId,
            @RequestParam String otherUserEmail,
            Principal principal) {
        if (principal == null) {
            return ResponseEntity.status(401).body("Unauthorized");
        }
        String currentUserEmail = principal.getName();
        List<ChatMessage> history = chatMessageRepository.findChatHistory(rideId, currentUserEmail, otherUserEmail);
        return ResponseEntity.ok(history);
    }
}
