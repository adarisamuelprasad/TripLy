package com.triply.triplybackend.service;

import com.triply.triplybackend.entity.Ride;
import com.triply.triplybackend.entity.User;
import com.triply.triplybackend.dto.requests.RideRequest;
import com.triply.triplybackend.repository.RideRepository;
import com.triply.triplybackend.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import org.springframework.cache.annotation.Cacheable;
import org.springframework.cache.annotation.CacheEvict;

import java.util.List;

@Service
public class RideService {

    @Autowired
    private RideRepository rideRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private com.triply.triplybackend.repository.VehicleRepository vehicleRepository;

    @Autowired
    private GoogleMapsService googleMapsService;

    @CacheEvict(value = "rides", allEntries = true)
    public Ride postRide(String email, RideRequest request) {

        User driver = userRepository.findByEmail(email)
                .orElseThrow(() -> new com.triply.triplybackend.exception.ResourceNotFoundException("User", "email", email));
        if (driver.getRole() != com.triply.triplybackend.entity.ERole.ROLE_DRIVER) {
            throw new com.triply.triplybackend.exception.ApiException(org.springframework.http.HttpStatus.FORBIDDEN,
                    "Only drivers can offer rides");
        }
        if (request.getDepartureTime() == null || !request.getDepartureTime().isAfter(java.time.LocalDateTime.now())) {
            throw new com.triply.triplybackend.exception.ApiException(org.springframework.http.HttpStatus.BAD_REQUEST,
                    "The departure time must be in the future");
        }
        if (request.getAvailableSeats() < 1 || request.getAvailableSeats() > 7) {
            throw new com.triply.triplybackend.exception.ApiException(org.springframework.http.HttpStatus.BAD_REQUEST,
                    "Seats must be between 1 and 7");
        }
        if (request.getFarePerSeat() < 0) {
            throw new com.triply.triplybackend.exception.ApiException(org.springframework.http.HttpStatus.BAD_REQUEST,
                    "The fare can't be negative");
        }

        Ride ride = new Ride();
        ride.setSource(request.getSource());
        ride.setDestination(request.getDestination());
        ride.setDepartureTime(request.getDepartureTime());
        ride.setAvailableSeats(request.getAvailableSeats());

        Double sLat = request.getSourceLat();
        Double sLng = request.getSourceLng();
        Double dLat = request.getDestLat();
        Double dLng = request.getDestLng();

        if ((sLat == null || sLng == null) && request.getSource() != null) {
            double[] coords = googleMapsService.getCoordinates(request.getSource());
            if (coords != null) {
                sLat = coords[0];
                sLng = coords[1];
            }
        }

        if ((dLat == null || dLng == null) && request.getDestination() != null) {
            double[] coords = googleMapsService.getCoordinates(request.getDestination());
            if (coords != null) {
                dLat = coords[0];
                dLng = coords[1];
            }
        }

        ride.setSourceLat(sLat);
        ride.setSourceLng(sLng);
        ride.setDestLat(dLat);
        ride.setDestLng(dLng);

        double distance = 0.0;
        if (sLat != null && sLng != null && dLat != null && dLng != null) {
            distance = googleMapsService.calculateDistance(sLat, sLng, dLat, dLng);
            ride.setDistanceKm(distance);
        }

        if (request.getVehicleId() != null) {
            com.triply.triplybackend.entity.Vehicle v = vehicleRepository.findById(request.getVehicleId()).orElse(null);
            if (v != null) {
                ride.setVehicleModel(v.getModel());
                ride.setVehiclePlate(v.getPlateNumber());
                ride.setVehicleImage(v.getImageUrl());
                ride.setAcAvailable(v.getAcAvailable());
                ride.setSunroofAvailable(v.getSunroofAvailable());
                if (v.getExtraImages() != null) {
                    ride.setExtraImages(new java.util.ArrayList<>(v.getExtraImages()));
                }
            } else {
                // Fallback
                ride.setVehicleModel(driver.getVehicleModel());
                ride.setVehiclePlate(driver.getLicensePlate());
            }
        } else {
            // Fallback
            ride.setVehicleModel(driver.getVehicleModel());
            ride.setVehiclePlate(driver.getLicensePlate());
        }

        double fare = request.getFarePerSeat();
        if (fare <= 0 && distance > 0.0) {
            double basePerKm = 5.0; // simple base rate per km
            fare = Math.max(1.0, Math.round(distance * basePerKm));
        }
        ride.setFarePerSeat(fare);
        ride.setDriver(driver);

        return rideRepository.save(ride);
    }

    /**
     * Matches upcoming rides with a free seat whose endpoints either contain the
     * searched place names or lie within 25 km of them. Not cached: seat counts
     * change on every booking. Geocoding is cached in GoogleMapsService instead.
     */
    public List<Ride> searchRide(String source, String destination, java.time.LocalDateTime date,
            Double minFare, Double maxFare, String vehicleModel) {

        final boolean anySource = source == null || source.isBlank();
        final boolean anyDest = destination == null || destination.isBlank();
        final double[] searchSourceCoords = anySource ? null : googleMapsService.getCoordinates(source);
        final double[] searchDestCoords = anyDest ? null : googleMapsService.getCoordinates(destination);

        List<Ride> allRides = rideRepository.findByDepartureTimeAfterAndAvailableSeatsGreaterThan(
                java.time.LocalDateTime.now(), 0);

        return allRides.stream()
                .filter(r -> !r.getCancelled())
                .filter(r -> {
                    if (date != null) {
                        return r.getDepartureTime().toLocalDate().equals(date.toLocalDate());
                    }
                    return true;
                })
                .filter(r -> {
                    if (anySource) return true;
                    // Match source: exact/contains or proximity (25km)
                    boolean sourceMatched = r.getSource().toLowerCase().contains(source.toLowerCase()) || 
                                             source.toLowerCase().contains(r.getSource().toLowerCase());
                    if (!sourceMatched && searchSourceCoords != null && r.getSourceLat() != null && r.getSourceLng() != null) {
                        double dist = haversine(searchSourceCoords[0], searchSourceCoords[1], r.getSourceLat(), r.getSourceLng());
                        if (dist <= 25.0) {
                            sourceMatched = true;
                        }
                    }
                    return sourceMatched;
                })
                .filter(r -> {
                    if (anyDest) return true;
                    // Match destination: exact/contains or proximity (25km)
                    boolean destMatched = r.getDestination().toLowerCase().contains(destination.toLowerCase()) || 
                                           destination.toLowerCase().contains(r.getDestination().toLowerCase());
                    if (!destMatched && searchDestCoords != null && r.getDestLat() != null && r.getDestLng() != null) {
                        double dist = haversine(searchDestCoords[0], searchDestCoords[1], r.getDestLat(), r.getDestLng());
                        if (dist <= 25.0) {
                            destMatched = true;
                        }
                    }
                    return destMatched;
                })
                .filter(r -> minFare == null || r.getFarePerSeat() >= minFare)
                .filter(r -> maxFare == null || r.getFarePerSeat() <= maxFare)
                .filter(r -> vehicleModel == null || r.getVehicleModel() != null
                        && r.getVehicleModel().toLowerCase().contains(vehicleModel.toLowerCase()))
                .sorted(java.util.Comparator.comparing(Ride::getDepartureTime))
                .toList();
    }

    /** Upcoming rides with seats left, soonest first. */
    public List<Ride> findAll() {
        return rideRepository.findByDepartureTimeAfterAndAvailableSeatsGreaterThan(java.time.LocalDateTime.now(), 0)
                .stream().filter(r -> !r.getCancelled())
                .sorted(java.util.Comparator.comparing(Ride::getDepartureTime)).toList();
    }

    private double haversine(double lat1, double lon1, double lat2, double lon2) {
        final int R = 6371; // Earth radius in km
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                        * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }

    public List<Ride> getRidesByDriver(String email) {
        User driver = userRepository.findByEmail(email)
                .orElseThrow(() -> new com.triply.triplybackend.exception.ResourceNotFoundException("User", "email", email));
        return rideRepository.findByDriverId(driver.getId());
    }

    @CacheEvict(value = "rides", allEntries = true)
    public Ride updateRide(Long rideId, String email, RideRequest req) {
        Ride ride = rideRepository.findById(rideId)
                .orElseThrow(() -> new com.triply.triplybackend.exception.ResourceNotFoundException("Ride", "id", rideId));

        User driver = userRepository.findByEmail(email)
                .orElseThrow(() -> new com.triply.triplybackend.exception.ResourceNotFoundException("User", "email", email));

        if (!ride.getDriver().getId().equals(driver.getId())) {
            throw new com.triply.triplybackend.exception.ApiException(org.springframework.http.HttpStatus.FORBIDDEN, "You do not have permission to update this ride");
        }
        if (ride.getCancelled()) {
            throw new com.triply.triplybackend.exception.ApiException(org.springframework.http.HttpStatus.CONFLICT,
                    "This ride was cancelled");
        }

        if (req.getFarePerSeat() < 0 || req.getAvailableSeats() < 0 || req.getAvailableSeats() > 7) {
            throw new com.triply.triplybackend.exception.ApiException(org.springframework.http.HttpStatus.BAD_REQUEST,
                    "Seats must be between 1 and 7 and the fare can't be negative");
        }

        // Update basic fields if provided
        if (req.getSource() != null)
            ride.setSource(req.getSource());
        if (req.getDestination() != null)
            ride.setDestination(req.getDestination());
        if (req.getAvailableSeats() != 0)
            ride.setAvailableSeats(req.getAvailableSeats());
        if (req.getFarePerSeat() != 0)
            ride.setFarePerSeat(req.getFarePerSeat());

        // Update vehicle details if provided (this is the key requirement)
        if (req.getModel() != null)
            ride.setVehicleModel(req.getModel());
        if (req.getPlateNumber() != null)
            ride.setVehiclePlate(req.getPlateNumber());
        if (req.getImageUrl() != null)
            ride.setVehicleImage(req.getImageUrl());
        if (req.getExtraImages() != null)
            ride.setExtraImages(req.getExtraImages());

        // Also update boolean flags if they are part of "details"
        if (req.getAcAvailable() != null)
            ride.setAcAvailable(req.getAcAvailable());
        if (req.getSunroofAvailable() != null)
            ride.setSunroofAvailable(req.getSunroofAvailable());

        return rideRepository.save(ride);
    }
}
