package com.triply.triplybackend.demo;

import com.triply.triplybackend.entity.User;
import com.triply.triplybackend.exception.ApiException;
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
