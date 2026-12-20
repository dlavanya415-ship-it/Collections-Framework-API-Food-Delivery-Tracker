package com.fooddelivery.tracker.domain;

import com.fooddelivery.tracker.exception.ValidationException;

import java.time.Instant;
import java.util.Comparator;
import java.util.Locale;

/**
 * Immutable food delivery domain record with compact-constructor validation
 * and reusable deterministic Comparators for sorting and pagination.
 */
public record DeliveryRecord(
        String id,
        String trackingCode,
        String restaurantName,
        String cuisine,
        String customerName,
        String zone,
        DeliveryStatus status,
        int amountCents,
        int etaMinutes,
        double rating,
        Instant createdAt
) {

    public static final Comparator<DeliveryRecord> BY_CREATED_DESC_THEN_ID =
            Comparator.comparing(DeliveryRecord::createdAt, Comparator.reverseOrder())
                    .thenComparing(DeliveryRecord::id);

    public static final Comparator<DeliveryRecord> BY_AMOUNT_DESC_THEN_ID =
            Comparator.comparingInt(DeliveryRecord::amountCents).reversed()
                    .thenComparing(DeliveryRecord::id);

    public static final Comparator<DeliveryRecord> BY_ETA_ASC_THEN_ID =
            Comparator.comparingInt(DeliveryRecord::etaMinutes)
                    .thenComparing(DeliveryRecord::id);

    public static final Comparator<DeliveryRecord> BY_RATING_DESC_THEN_ID =
            Comparator.comparingDouble(DeliveryRecord::rating).reversed()
                    .thenComparing(DeliveryRecord::id);

    public DeliveryRecord {
        id = requireText(id, "id", 64);
        trackingCode = requireText(trackingCode, "trackingCode", 64).toUpperCase(Locale.ROOT);
        restaurantName = requireText(restaurantName, "restaurantName", 120);
        cuisine = requireText(cuisine, "cuisine", 60);
        customerName = requireText(customerName, "customerName", 100);
        zone = requireText(zone, "zone", 60);
        if (status == null) {
            throw new ValidationException("NULL_STATUS", "Delivery status must not be null.", "status");
        }
        if (amountCents < 0 || amountCents > 50_000_00) {
            throw new ValidationException("INVALID_AMOUNT", "amountCents must be in [0, 5000000].", "amountCents");
        }
        if (etaMinutes < 0 || etaMinutes > 360) {
            throw new ValidationException("INVALID_ETA", "etaMinutes must be in [0, 360].", "etaMinutes");
        }
        if (Double.isNaN(rating) || Double.isInfinite(rating) || rating < 0.0 || rating > 5.0) {
            throw new ValidationException("INVALID_RATING", "rating must be in [0.0, 5.0].", "rating");
        }
        if (createdAt == null) {
            throw new ValidationException("NULL_TIMESTAMP", "createdAt must not be null.", "createdAt");
        }
    }

    /**
     * Normalized uniqueness key enforced by the repository's Set index.
     */
    public String normalizedTrackingKey() {
        return trackingCode.toUpperCase(Locale.ROOT);
    }

    /**
     * Case-insensitive substring check across primary searchable fields.
     */
    public boolean matchesTerm(String normalizedLowerTerm) {
        if (normalizedLowerTerm == null || normalizedLowerTerm.isEmpty()) {
            return true;
        }
        return containsIgnoreCase(id, normalizedLowerTerm)
                || containsIgnoreCase(trackingCode, normalizedLowerTerm)
                || containsIgnoreCase(restaurantName, normalizedLowerTerm)
                || containsIgnoreCase(cuisine, normalizedLowerTerm)
                || containsIgnoreCase(customerName, normalizedLowerTerm)
                || containsIgnoreCase(zone, normalizedLowerTerm);
    }

    private static boolean containsIgnoreCase(String source, String lowerNeedle) {
        return source.toLowerCase(Locale.ROOT).contains(lowerNeedle);
    }

    private static String requireText(String value, String field, int maxLength) {
        if (value == null) {
            throw new ValidationException("NULL_FIELD", field + " must not be null.", field);
        }
        String trimmed = value.trim();
        if (trimmed.isEmpty()) {
            throw new ValidationException("BLANK_FIELD", field + " must not be blank.", field);
        }
        if (trimmed.length() > maxLength) {
            throw new ValidationException(
                    "FIELD_TOO_LONG",
                    field + " exceeds max length of " + maxLength + " characters.",
                    field
            );
        }
        return trimmed;
    }

    public String formattedAmount() {
        int dollars = amountCents / 100;
        int cents = amountCents % 100;
        return String.format(Locale.ROOT, "$%d.%02d", dollars, cents);
    }
}
