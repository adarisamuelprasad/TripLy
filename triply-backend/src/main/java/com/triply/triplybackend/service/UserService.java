package com.triply.triplybackend.service;

import com.triply.triplybackend.entity.User;
import com.triply.triplybackend.entity.VerificationToken;
import com.triply.triplybackend.repository.UserRepository;
import com.triply.triplybackend.repository.VerificationTokenRepository;
import com.triply.triplybackend.exception.ApiException;
import com.triply.triplybackend.exception.ResourceNotFoundException;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.Optional;
import java.util.UUID;

@Service
public class UserService {

    @Autowired private UserRepository repo;
    @Autowired private VerificationTokenRepository tokenRepo;
    @Autowired private BCryptPasswordEncoder encoder;

    public User register(User u) {
        u.setPassword(encoder.encode(u.getPassword()));
        return repo.save(u);
    }

    public Optional<User> find(String email) {
        return repo.findByEmail(email);
    }

    /**
     * The token table allows one token per user (user_id is unique), so a new token replaces the old one.
     * Without this, asking for a password reset after sign-up hit a duplicate-key error (500).
     */
    @org.springframework.transaction.annotation.Transactional
    public String generateVerificationToken(User user, String purpose) {
        tokenRepo.deleteByUser(user);
        tokenRepo.flush();
        String token = UUID.randomUUID().toString();
        // 15 minutes expiration
        VerificationToken verificationToken = new VerificationToken(token, user, purpose, 15);
        tokenRepo.save(verificationToken);
        return token;
    }

    public void verifyEmail(String token) {
        VerificationToken verificationToken = tokenRepo.findByTokenAndPurpose(token, "EMAIL_VERIFICATION")
                .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "Invalid token"));

        if (verificationToken.isExpired()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Token expired");
        }

        User user = verificationToken.getUser();
        user.setEmailVerified(true);
        repo.save(user);
        
        tokenRepo.delete(verificationToken);
    }

    public void resetPassword(String token, String newPassword) {
        VerificationToken verificationToken = tokenRepo.findByTokenAndPurpose(token, "PASSWORD_RESET")
                .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "Invalid token"));

        if (verificationToken.isExpired()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Token expired");
        }

        User user = verificationToken.getUser();
        com.triply.triplybackend.demo.DemoAccounts.forbidPasswordChange(user);
        if (newPassword == null || newPassword.length() < 8) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Password must be at least 8 characters");
        }
        user.setPassword(encoder.encode(newPassword));
        repo.save(user);

        tokenRepo.delete(verificationToken);
    }
}
