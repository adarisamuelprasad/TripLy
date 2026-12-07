package com.triply.triplybackend.demo;

import com.triply.triplybackend.user.User;
import com.triply.triplybackend.core.exception.ApiException;
import org.springframework.http.HttpStatus;

import java.util.Set;

/**
 * The three public demo logins shown on the login page. Anyone can sign in
 * with them, so they are protected: their passwords can't be changed, they
 * can't be blocked or deleted, and the demo admin may only manage seeded
 * sample users, never people who registered for real.
 */
public final class DemoAccounts {

    public static final String PASSWORD = "Demo@1234";
    public static final String PASSENGER = "demo.passenger@triply.app";
    public static final String DRIVER = "demo.driver@triply.app";
    public static final String ADMIN = "demo.admin@triply.app";
    public static final Set<String> LOGINS = Set.of(PASSENGER, DRIVER, ADMIN);

    private DemoAccounts() {
    }

    public static boolean isDemoLogin(User user) {
        return user != null && LOGINS.contains(user.getEmail());
    }

    public static void forbidPasswordChange(User user) {
        if (isDemoLogin(user)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Demo accounts can't change their password");
        }
    }

    /** The shared demo logins keep their name, phone and car, so nobody can deface what recruiters see. */
    public static void forbidProfileChange(User user) {
        if (isDemoLogin(user)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Demo accounts can't change their profile or vehicles");
        }
    }

    /** Part of the demo world: one of the three logins, or a seeded sample user. */
    public static boolean isDemoWorld(User user) {
        return user != null && (isDemoLogin(user) || user.isDemoAccount());
    }

    /** A booking is demo data only when both the passenger and the ride's driver are. */
    public static boolean isDemoWorld(com.triply.triplybackend.booking.Booking b) {
        return b != null && isDemoWorld(b.getPassenger())
                && b.getRide() != null && isDemoWorld(b.getRide().getDriver());
    }

    /**
     * Throws unless {@code admin} may act on records involving these people (cancel a ride or booking,
     * end a trip, edit a ride, delete a review). The public demo admin is limited to demo-world data,
     * so anyone trying the demo can't touch what real users booked. A real admin has no such limit.
     */
    public static void checkAdminMayTouch(User admin, java.util.Collection<User> involved) {
        if (!isDemoLogin(admin)) {
            return;
        }
        for (User u : involved) {
            if (u != null && !isDemoWorld(u)) {
                throw new ApiException(HttpStatus.FORBIDDEN, "The demo admin can only manage sample data");
            }
        }
    }

    /** Throws unless {@code admin} may modify {@code target}. */
    public static void checkAdminMayModify(User admin, User target) {
        if (isDemoLogin(target)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "The demo accounts can't be modified");
        }
        if (isDemoLogin(admin) && !target.isDemoAccount()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "The demo admin can only manage sample accounts");
        }
    }
}
