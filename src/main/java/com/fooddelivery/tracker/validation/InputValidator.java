package com.fooddelivery.tracker.validation;

import com.fooddelivery.tracker.config.TrackerConfig;
import com.fooddelivery.tracker.domain.DeliveryQuery;
import com.fooddelivery.tracker.domain.SortOption;
import com.fooddelivery.tracker.exception.ValidationException;

import java.util.Locale;

/**
 * Upfront input validator enforcing configuration bounds, null/type safety,
 * and rejection of control characters before repository execution.
 */
public final class InputValidator {

    private static final int MAX_FILTER_TEXT_LENGTH = 60;
    private static final int MAX_AMOUNT_CENTS = 50_000_00;

    private final TrackerConfig config;

    public InputValidator(TrackerConfig config) {
        if (config == null) {
            throw new ValidationException("NULL_CONFIG", "TrackerConfig must not be null.", "config");
        }
        this.config = config;
    }

    public String validateId(String rawId) {
        if (rawId == null) {
            throw new ValidationException("NULL_ID", "Order ID must not be null.", "id");
        }
        rejectControlCharacters(rawId, "id");
        String trimmed = rawId.trim();
        if (trimmed.isEmpty()) {
            throw new ValidationException("BLANK_ID", "Order ID must not be blank.", "id");
        }
        if (trimmed.length() > config.maxQueryLength()) {
            throw new ValidationException(
                    "ID_TOO_LONG",
                    "Order ID length exceeds max allowed length of " + config.maxQueryLength() + ".",
                    "id"
            );
        }
        return trimmed;
    }

    public String validateTrackingKey(String rawKey) {
        if (rawKey == null) {
            throw new ValidationException("NULL_TRACKING_CODE", "Tracking code must not be null.", "trackingCode");
        }
        rejectControlCharacters(rawKey, "trackingCode");
        String trimmed = rawKey.trim().toUpperCase(Locale.ROOT);
        if (trimmed.isEmpty()) {
            throw new ValidationException("BLANK_TRACKING_CODE", "Tracking code must not be blank.", "trackingCode");
        }
        if (trimmed.length() > config.maxQueryLength()) {
            throw new ValidationException(
                    "TRACKING_CODE_TOO_LONG",
                    "Tracking code exceeds max allowed length of " + config.maxQueryLength() + ".",
                    "trackingCode"
            );
        }
        return trimmed;
    }

    public DeliveryQuery validateQuery(DeliveryQuery raw) {
        if (raw == null) {
            throw new ValidationException("NULL_QUERY", "Query object must not be null.", "query");
        }
        String normalizedSearch = normalizeSearchTerm(raw.searchTerm());
        String normalizedZone = normalizeFilterLabel(raw.zone(), "zone");
        String normalizedCuisine = normalizeFilterLabel(raw.cuisine(), "cuisine");
        validateAmountRange(raw.minAmountCents(), raw.maxAmountCents());
        validatePagination(raw.page(), raw.pageSize());
        SortOption sort = raw.sortBy() == null ? SortOption.CREATED_DESC : raw.sortBy();

        return new DeliveryQuery(
                normalizedSearch,
                raw.status(),
                normalizedZone,
                normalizedCuisine,
                raw.minAmountCents(),
                raw.maxAmountCents(),
                sort,
                raw.page(),
                raw.pageSize()
        );
    }

    public void validatePagination(int page, int pageSize) {
        if (page < 1) {
            throw new ValidationException("INVALID_PAGE", "Page must be >= 1 (received " + page + ").", "page");
        }
        if (pageSize < 1 || pageSize > config.maxPageSize()) {
            throw new ValidationException(
                    "INVALID_PAGE_SIZE",
                    "pageSize must be in [1, " + config.maxPageSize() + "] (received " + pageSize + ").",
                    "pageSize"
            );
        }
        try {
            Math.multiplyExact((long) (page - 1), (long) pageSize);
        } catch (ArithmeticException ex) {
            throw new ValidationException("PAGE_OFFSET_OVERFLOW", "Requested page offset overflows numeric bounds.", "page");
        }
    }

    public int parsePositiveIntArg(String raw, String fieldName) {
        if (raw == null || raw.isBlank()) {
            throw new ValidationException("INVALID_INT", fieldName + " must not be blank.", fieldName);
        }
        rejectControlCharacters(raw, fieldName);
        try {
            int value = Integer.parseInt(raw.trim());
            if (value < 1) {
                throw new ValidationException("OUT_OF_BOUNDS", fieldName + " must be >= 1.", fieldName);
            }
            return value;
        } catch (NumberFormatException ex) {
            throw new ValidationException("INVALID_INT", fieldName + " must be a valid integer: " + raw, fieldName);
        }
    }

    private String normalizeSearchTerm(String raw) {
        if (raw == null) {
            return null;
        }
        rejectControlCharacters(raw, "searchTerm");
        String trimmed = raw.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        if (trimmed.length() > config.maxQueryLength()) {
            throw new ValidationException(
                    "QUERY_TOO_LONG",
                    "Query exceeds maxQueryLength of " + config.maxQueryLength() + " characters.",
                    "searchTerm"
            );
        }
        return trimmed.toLowerCase(Locale.ROOT);
    }

    private String normalizeFilterLabel(String raw, String field) {
        if (raw == null) {
            return null;
        }
        rejectControlCharacters(raw, field);
        String trimmed = raw.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        if (trimmed.length() > MAX_FILTER_TEXT_LENGTH) {
            throw new ValidationException(
                    "FILTER_TOO_LONG",
                    field + " exceeds max length of " + MAX_FILTER_TEXT_LENGTH + " characters.",
                    field
            );
        }
        return trimmed;
    }

    private void validateAmountRange(Integer minCents, Integer maxCents) {
        if (minCents != null && (minCents < 0 || minCents > MAX_AMOUNT_CENTS)) {
            throw new ValidationException(
                    "INVALID_MIN_AMOUNT",
                    "minAmountCents must be in [0, " + MAX_AMOUNT_CENTS + "].",
                    "minAmountCents"
            );
        }
        if (maxCents != null && (maxCents < 0 || maxCents > MAX_AMOUNT_CENTS)) {
            throw new ValidationException(
                    "INVALID_MAX_AMOUNT",
                    "maxAmountCents must be in [0, " + MAX_AMOUNT_CENTS + "].",
                    "maxAmountCents"
            );
        }
        if (minCents != null && maxCents != null && minCents > maxCents) {
            throw new ValidationException(
                    "INVALID_AMOUNT_RANGE",
                    "minAmountCents (" + minCents + ") must not exceed maxAmountCents (" + maxCents + ").",
                    "amountRange"
            );
        }
    }

    private static void rejectControlCharacters(String value, String field) {
        for (int i = 0; i < value.length(); i++) {
            char ch = value.charAt(i);
            if (ch < 0x20 || ch == 0x7F) {
                throw new ValidationException(
                        "CONTROL_CHARACTER_REJECTED",
                        field + " contains forbidden control characters.",
                        field
                );
            }
        }
    }
}
