package com.triply.triplybackend.controller;

import com.triply.triplybackend.entity.Review;
import com.triply.triplybackend.dto.requests.ReviewRequest;
import com.triply.triplybackend.service.ReviewService;
import com.triply.triplybackend.service.UserService;
import com.triply.triplybackend.entity.User;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/reviews")
public class ReviewController {

    @Autowired
    private ReviewService reviewService;

    @Autowired
    private UserService userService;

    @PostMapping
    public ResponseEntity<Review> addReview(@RequestBody ReviewRequest request, java.security.Principal principal) {
        User reviewer = userService.find(principal.getName())
                .orElseThrow(() -> new com.triply.triplybackend.exception.ApiException(
                        org.springframework.http.HttpStatus.UNAUTHORIZED, "User not found"));
        return ResponseEntity.ok(reviewService.addReview(reviewer.getId(), request));
    }

    @GetMapping("/user/{userId}")
    public ResponseEntity<List<Review>> getUserReviews(@PathVariable Long userId) {
        return ResponseEntity.ok(reviewService.getReviewsForUser(userId));
    }
}
