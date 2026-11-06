package com.triply.triplybackend.dto.responses;

import lombok.Data;

@Data
public class JwtResponse {
    private String token;
    private String type = "Bearer";
    private String refreshToken;
    private Long id;
    private String email;
    private String role;
    private String name;
    private String phone;

    public JwtResponse() {
    }

    public JwtResponse(String token, String type, String refreshToken, Long id, String email, String role,
            String name, String phone) {
        this.token = token;
        this.type = type;
        this.refreshToken = refreshToken;
        this.id = id;
        this.email = email;
        this.role = role;
        this.name = name;
        this.phone = phone;
    }

    public JwtResponse(String token, String type, Long id, String email, String role, String name, String phone) {
        this(token, type, null, id, email, role, name, phone);
    }
}
