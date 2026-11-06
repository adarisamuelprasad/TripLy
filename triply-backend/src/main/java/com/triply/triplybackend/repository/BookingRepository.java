package com.triply.triplybackend.repository;

import com.triply.triplybackend.entity.Booking;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface BookingRepository extends JpaRepository<Booking, Long> {
    List<Booking> findByPassengerId(Long passengerId);

    List<Booking> findByPassengerIdAndRide_Id(Long passengerId, Long rideId);

    List<Booking> findByRide_Driver_Id(Long driverId);

    List<Booking> findByRide_Id(Long rideId);

    List<Booking> findByStatusInAndRide_DepartureTimeBefore(java.util.Collection<String> statuses, java.time.LocalDateTime before);

    /** Row lock so two concurrent payment confirmations can't both credit the driver. */
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("SELECT b FROM Booking b WHERE b.id = :id")
    java.util.Optional<Booking> findByIdForUpdate(@org.springframework.data.repository.query.Param("id") Long id);

    boolean existsByRide_IdAndPassenger_EmailAndStatusIn(Long rideId, String passengerEmail, java.util.Collection<String> statuses);
}
