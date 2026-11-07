package com.triply.triplybackend.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/** A notification an admin sent to many users at once, kept as history for the admin console. */
@Entity
@Table(name = "announcements")
@Getter
@Setter
public class Announcement {

    public static final String ALL = "ALL";
    public static final String DRIVERS = "DRIVERS";
    public static final String PASSENGERS = "PASSENGERS";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 80)
    private String title;

    @Column(nullable = false, length = 500)
    private String message;

    @Column(nullable = false, length = 16)
    private String audience;

    private int recipients;

    /** Display name of the admin who sent it. */
    private String sentBy;

    private LocalDateTime createdAt = LocalDateTime.now();
}
