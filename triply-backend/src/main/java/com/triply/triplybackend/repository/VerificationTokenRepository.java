package com.triply.triplybackend.repository;

import com.triply.triplybackend.entity.VerificationToken;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface VerificationTokenRepository extends JpaRepository<VerificationToken, Long> {
    Optional<VerificationToken> findByToken(String token);
    Optional<VerificationToken> findByTokenAndPurpose(String token, String purpose);

    void deleteByUser(com.triply.triplybackend.entity.User user);
}
