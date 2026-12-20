package com.fooddelivery.tracker.domain;

import java.time.Instant;

/**
 * Structured, non-sensitive error payload returned for handled failures.
 */
public record ApiError(
        String code,
        String message,
        String field,
        Instant timestamp
) {
    public static ApiError of(String code, String message, String field) {
        return new ApiError(code, message, field, Instant.now());
    }
}
