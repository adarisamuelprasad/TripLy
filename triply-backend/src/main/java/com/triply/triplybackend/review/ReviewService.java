package com.triply.triplybackend.review;

import com.triply.triplybackend.core.exception.ApiException;
import org.springframework.http.HttpStatus;

import com.triply.triplybackend.ride.Ride;
import com.triply.triplybackend.user.User;
import com.triply.triplybackend.review.dto.ReviewRequest;
import com.triply.triplybackend.ride.RideRepository;
import com.triply.triplybackend.user.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;

@Service
public class ReviewService {

    @Autowired
    private ReviewRepository reviewRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RideRepository rideRepository;

    @Autowired
    private com.triply.triplybackend.booking.BookingRepository bookingRepository;

    private static final java.util.Set<String> RODE = java.util.Set.of("CONFIRMED", "COMPLETED");

    @Transactional
    public Review addReview(Long reviewerId, ReviewRequest request) {
        User reviewer = userRepository.findById(reviewerId)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Reviewer not found"));
        User reviewee = userRepository.findById(request.getRevieweeId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));
        Ride ride = rideRepository.findById(request.getRideId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Ride not found"));

        if (request.getRating() < 1 || request.getRating() > 5) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Rating must be between 1 and 5");
        }
        if (reviewer.getId().equals(reviewee.getId())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "You can't review yourself");
        }
        if (ride.getDepartureTime() != null && ride.getDepartureTime().isAfter(java.time.LocalDateTime.now())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "You can review once the ride has departed");
        }
        // Only people who actually shared this ride can review each other.
        Long driverId = ride.getDriver().getId();
        Long passengerId = reviewer.getId().equals(driverId) ? reviewee.getId() : reviewer.getId();
        boolean otherIsDriver = reviewee.getId().equals(driverId) || reviewer.getId().equals(driverId);
        boolean rodeTogether = otherIsDriver && bookingRepository.findByPassengerIdAndRide_Id(passengerId, ride.getId())
                .stream().anyMatch(b -> RODE.contains(b.getStatus()));
        if (!rodeTogether) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You can only review people you rode with");
        }

        if (reviewRepository.existsByReviewerIdAndRideIdAndRevieweeId(reviewerId, ride.getId(), reviewee.getId())) {
            throw new ApiException(HttpStatus.CONFLICT, "You have already reviewed this user for this ride.");
        }

        Review review = new Review();
        review.setReviewer(reviewer);
        review.setReviewee(reviewee);
        review.setRide(ride);
        review.setRating(request.getRating());
        review.setComment(request.getComment());

        review = reviewRepository.save(review);
        updateUserRating(reviewee, request.getRating());

        return review;
    }

    private void updateUserRating(User user, int newRating) {
        double currentAvg = user.getAverageRating() != null ? user.getAverageRating() : 0.0;
        int currentCount = user.getReviewCount() != null ? user.getReviewCount() : 0;

        double newTotal = (currentAvg * currentCount) + newRating;
        int newCount = currentCount + 1;
        double newAvg = newTotal / newCount;

        user.setAverageRating(newAvg);
        user.setReviewCount(newCount);
        userRepository.save(user);
    }

    public List<Review> getReviewsForUser(Long userId) {
        return reviewRepository.findByRevieweeId(userId);
    }
}
