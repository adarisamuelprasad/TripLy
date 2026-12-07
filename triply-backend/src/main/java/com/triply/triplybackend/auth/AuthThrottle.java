package com.triply.triplybackend.auth;

import com.triply.triplybackend.core.exception.ApiException;
import com.triply.triplybackend.demo.DemoAccounts;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Slows down password guessing. After {@code maxFailedLogins} wrong passwords inside the lockout window, that
 * account and that IP are refused until the window passes. The public demo logins are only limited per IP:
 * their password is printed on the site, so locking the account would just let anyone break the demo.
 * In-memory and per instance, which is enough for a single free-tier instance.
 */
@Component
public class AuthThrottle {

    private static final Duration HOUR = Duration.ofHours(1);

    private final AuthLimitsProperties limits;
    private final Map<String, Deque<Long>> failures = new ConcurrentHashMap<>();
    private final Map<String, Deque<Long>> registrations = new ConcurrentHashMap<>();

    public AuthThrottle(AuthLimitsProperties limits) {
        this.limits = limits;
    }

    public void checkLogin(String email, String ip) {
        if (count(failures, "ip:" + ip, limits.lockout()) >= limits.maxFailedLogins() * 4L
                || (!DemoAccounts.LOGINS.contains(email)
                        && count(failures, "email:" + email, limits.lockout()) >= limits.maxFailedLogins())) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
                    "Too many failed sign-ins. Try again in " + limits.lockout().toMinutes() + " minutes.");
        }
    }

    public void loginFailed(String email, String ip) {
        add(failures, "ip:" + ip);
        add(failures, "email:" + email);
    }

    public void loginSucceeded(String email) {
        failures.remove("email:" + email);
    }

    public void checkRegistration(String ip) {
        if (count(registrations, ip, HOUR) >= limits.maxRegistrationsPerHour()) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Too many sign-ups from this network. Try again later.");
        }
        add(registrations, ip);
    }

    private static long count(Map<String, Deque<Long>> map, String key, Duration window) {
        Deque<Long> times = map.get(key);
        if (times == null) {
            return 0;
        }
        long cutoff = System.currentTimeMillis() - window.toMillis();
        synchronized (times) {
            while (!times.isEmpty() && times.peekFirst() < cutoff) {
                times.pollFirst();
            }
            return times.size();
        }
    }

    private static void add(Map<String, Deque<Long>> map, String key) {
        Deque<Long> times = map.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (times) {
            times.addLast(System.currentTimeMillis());
        }
    }
}
