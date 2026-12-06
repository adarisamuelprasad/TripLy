package com.triply.triplybackend.core.config;

import com.triply.triplybackend.core.security.JwtUtil;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import com.triply.triplybackend.core.security.SecurityConfig;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    @Autowired
    private JwtUtil jwtUtil;

    @Value("${app.allowed-origins:http://localhost:8080,http://localhost:5173}")
    private String allowedOrigins;

    @Override
    public void configureMessageBroker(@org.springframework.lang.NonNull MessageBrokerRegistry config) {
        config.enableSimpleBroker("/topic", "/queue");
        config.setApplicationDestinationPrefixes("/app");
        config.setUserDestinationPrefix("/user");
    }

    @Override
    public void registerStompEndpoints(@org.springframework.lang.NonNull StompEndpointRegistry registry) {
        registry.addEndpoint("/ws")
                .setAllowedOriginPatterns(SecurityConfig.originPatterns(allowedOrigins).toArray(String[]::new))
                .withSockJS();
    }

    @Override
    public void configureClientInboundChannel(@org.springframework.lang.NonNull ChannelRegistration registration) {
        registration.interceptors(new ChannelInterceptor() {
            @Override
            public Message<?> preSend(@org.springframework.lang.NonNull Message<?> message, @org.springframework.lang.NonNull MessageChannel channel) {
                StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
                if (accessor == null || accessor.getCommand() == null) {
                    return message;
                }
                String destination = accessor.getDestination();
                switch (accessor.getCommand()) {
                    case CONNECT, STOMP -> {
                        String authHeader = accessor.getFirstNativeHeader("Authorization");
                        if (authHeader != null && authHeader.startsWith("Bearer ")) {
                            String token = authHeader.substring(7);
                            // Access tokens only: refresh tokens carry no role claim (same rule as JwtFilter).
                            if (jwtUtil.validate(token) && jwtUtil.getClaims(token).get("role") != null) {
                                accessor.setUser(new UsernamePasswordAuthenticationToken(jwtUtil.extractUsername(token), null, null));
                            }
                        }
                    }
                    case SEND -> {
                        // Only the app's handlers, which check who may do what. Sending straight to /user/... or
                        // /topic/... skipped those checks: spoofed chat and notifications, fake car positions.
                        if (destination == null || !destination.startsWith("/app/")) {
                            return null;
                        }
                    }
                    case SUBSCRIBE -> {
                        // Your own queues (Spring resolves /user/queue/... per session) and trip share links.
                        if (destination == null
                                || !(destination.startsWith("/user/queue/") || destination.startsWith("/topic/track/"))) {
                            return null;
                        }
                    }
                    default -> {
                    }
                }
                return message;
            }
        });
    }
}
