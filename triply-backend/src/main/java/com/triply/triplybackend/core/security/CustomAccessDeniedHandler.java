package com.triply.triplybackend.core.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.triply.triplybackend.core.web.ApiResponse;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.stereotype.Component;

import java.io.IOException;

@Component
public class CustomAccessDeniedHandler implements AccessDeniedHandler {

    /** Spring's own mapper: it knows how to write java.time values like ApiResponse.timestamp. */
    private final ObjectMapper objectMapper;

    public CustomAccessDeniedHandler(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @Override
    public void handle(HttpServletRequest request, HttpServletResponse response,
                       AccessDeniedException accessDeniedException) throws IOException, ServletException {
        
        response.setContentType("application/json");
        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
        
        ApiResponse<String> apiResponse = ApiResponse.error("Access Denied: You do not have permissions for this action");
        
        objectMapper.writeValue(response.getOutputStream(), apiResponse);
    }
}
