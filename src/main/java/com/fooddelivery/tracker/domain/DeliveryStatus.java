package com.fooddelivery.tracker.domain;

import com.fooddelivery.tracker.exception.ValidationException;

import java.util.Arrays;
import java.util.Locale;
import java.util.stream.Collectors;

/**
 * Lifecycle status of a food delivery order.
 */
public enum DeliveryStatus {
    PENDING("Pending"),
    PREPARING("Preparing"),
    OUT_FOR_DELIVERY("Out for Delivery"),
    DELIVERED("Delivered"),
    CANCELLED("Cancelled");

    private final String label;

    DeliveryStatus(String label) {
        this.label = label;
    }

    public String getLabel() {
        return label;
    }

    public static DeliveryStatus parseStrict(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new ValidationException("INVALID_STATUS", "Status must not be blank.", "status");
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT).replace('-', '_').replace(' ', '_');
        for (DeliveryStatus candidate : values()) {
            if (candidate.name().equals(normalized)) {
                return candidate;
            }
        }
        String allowed = Arrays.stream(values())
                .map(Enum::name)
                .collect(Collectors.joining(", "));
        throw new ValidationException(
                "INVALID_STATUS",
                "Unknown status '" + raw + "'. Allowed values: " + allowed,
                "status"
        );
    }
}
