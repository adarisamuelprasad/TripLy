package com.triply.triplybackend.repository;

import com.triply.triplybackend.entity.RideTracking;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface RideTrackingRepository extends JpaRepository<RideTracking, Long> {

    Optional<RideTracking> findByRideId(Long rideId);

    Optional<RideTracking> findByShareToken(String shareToken);

    List<RideTracking> findByRideIdIn(Collection<Long> rideIds);

    List<RideTracking> findByStatus(String status);

    long countByStatus(String status);
}
