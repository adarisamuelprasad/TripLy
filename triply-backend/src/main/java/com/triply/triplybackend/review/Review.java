package com.triply.triplybackend.review;

import com.triply.triplybackend.ride.Ride;
import com.triply.triplybackend.user.User;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "reviews")
@com.fasterxml.jackson.annotation.JsonIgnoreProperties({ "hibernateLazyInitializer", "handler" })
public class Review {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // Reviews are readable by anyone signed in, so the people in them carry only what a review card shows:
    // no email, phone or account flags (these used to leak every reviewer's contact details).
    @ManyToOne
    @JoinColumn(name = "reviewer_id", nullable = false)
    @com.fasterxml.jackson.annotation.JsonIgnoreProperties({ "email", "phone", "blocked", "emailVerified", "demoAccount",
            "licensePlate", "capacity", "vehicles", "hibernateLazyInitializer", "handler" })
    private User reviewer;

    @ManyToOne
    @JoinColumn(name = "reviewee_id", nullable = false)
    @com.fasterxml.jackson.annotation.JsonIgnoreProperties({ "email", "phone", "blocked", "emailVerified", "demoAccount",
            "licensePlate", "capacity", "vehicles", "hibernateLazyInitializer", "handler" })
    private User reviewee;

    @ManyToOne
    @JoinColumn(name = "ride_id", nullable = false)
    @com.fasterxml.jackson.annotation.JsonIgnoreProperties({ "driver", "extraImages", "hibernateLazyInitializer", "handler" })
    private Ride ride;

    @Column(nullable = false)
    private Integer rating; // 1-5

    private String comment;

    private LocalDateTime createdAt = LocalDateTime.now();

    public Review() {
    }

    public Review(User reviewer, User reviewee, Ride ride, Integer rating, String comment) {
        this.reviewer = reviewer;
        this.reviewee = reviewee;
        this.ride = ride;
        this.rating = rating;
        this.comment = comment;
        this.createdAt = LocalDateTime.now();
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public User getReviewer() {
        return reviewer;
    }

    public void setReviewer(User reviewer) {
        this.reviewer = reviewer;
    }

    public User getReviewee() {
        return reviewee;
    }

    public void setReviewee(User reviewee) {
        this.reviewee = reviewee;
    }

    public Ride getRide() {
        return ride;
    }

    public void setRide(Ride ride) {
        this.ride = ride;
    }

    public Integer getRating() {
        return rating;
    }

    public void setRating(Integer rating) {
        this.rating = rating;
    }

    public String getComment() {
        return comment;
    }

    public void setComment(String comment) {
        this.comment = comment;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }
}
