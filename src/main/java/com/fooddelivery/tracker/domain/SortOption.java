package com.fooddelivery.tracker.domain;

import com.fooddelivery.tracker.exception.ValidationException;

import java.util.Arrays;
import java.util.Comparator;
import java.util.Locale;
import java.util.stream.Collectors;

/**
 * Allow-listed sort keys mapped to deterministic Comparators.
 */
public enum SortOption {
    CREATED_DESC("Newest first", DeliveryRecord.BY_CREATED_DESC_THEN_ID),
    AMOUNT_DESC("Highest amount", DeliveryRecord.BY_AMOUNT_DESC_THEN_ID),
    ETA_ASC("Fastest ETA", DeliveryRecord.BY_ETA_ASC_THEN_ID),
    RATING_DESC("Highest rating", DeliveryRecord.BY_RATING_DESC_THEN_ID);

    private final String label;
    private final Comparator<DeliveryRecord> comparator;

    SortOption(String label, Comparator<DeliveryRecord> comparator) {
        this.label = label;
        this.comparator = comparator;
    }

    public String getLabel() {
        return label;
    }

    public Comparator<DeliveryRecord> getComparator() {
        return comparator;
    }

    public static SortOption parseStrict(String raw) {
        if (raw == null || raw.isBlank()) {
            return CREATED_DESC;
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT).replace('-', '_').replace(' ', '_');
        for (SortOption option : values()) {
            if (option.name().equals(normalized)) {
                return option;
            }
        }
        String allowed = Arrays.stream(values())
                .map(Enum::name)
                .collect(Collectors.joining(", "));
        throw new ValidationException(
                "INVALID_SORT",
                "Unknown sort option '" + raw + "'. Allowed values: " + allowed,
                "sortBy"
        );
    }
}
