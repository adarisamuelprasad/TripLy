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
import org.springframework.web.bind.annotation.CrossOrigin;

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
        String recipientEmail = (String) chatMessage.get("recipientEmail");
        
        Long rideId = null;
        Object rideIdObj = chatMessage.get("rideId");
        if (rideIdObj instanceof Number) {
            rideId = ((Number) rideIdObj).longValue();
        } else if (rideIdObj instanceof String) {
            rideId = Long.parseLong((String) rideIdObj);
        }
        
        String content = (String) chatMessage.get("content");
        Long timestamp = System.currentTimeMillis();

        if (rideId != null && recipientEmail != null && content != null) {
            ChatMessage msg = new ChatMessage(rideId, senderEmail, recipientEmail, content, timestamp);
            chatMessageRepository.save(msg);
        }

        Map<String, Object> messagePayload = new HashMap<>(chatMessage);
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
        String recipientEmail = (String) typingEvent.get("recipientEmail");
        
        Map<String, Object> payload = new HashMap<>(typingEvent);
        payload.put("senderEmail", senderEmail);
        payload.put("type", "TYPING_INDICATOR");

        messagingTemplate.convertAndSendToUser(recipientEmail, "/queue/typing", payload);
    }

    @GetMapping("/api/chat/history")
    @ResponseBody
    @CrossOrigin(origins = "*")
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
