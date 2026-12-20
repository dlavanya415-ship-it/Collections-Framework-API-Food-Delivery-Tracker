package com.fooddelivery.tracker.config;

import com.fooddelivery.tracker.exception.ValidationException;

import java.io.IOException;
import java.io.InputStream;
import java.util.Properties;

/**
 * Immutable configuration loaded and strictly validated from application.properties.
 */
public record TrackerConfig(
        int datasetSize,
        long randomSeed,
        int maxQueryLength,
        int defaultPageSize,
        int maxPageSize,
        int warmupIterations,
        int measuredIterations,
        long seedBudgetNanos,
        long lookupByIdBudgetNanos,
        long duplicateCheckBudgetNanos,
        long paginateSortedBudgetNanos,
        long filterAndSortBudgetNanos
) {

    public static final String DEFAULT_RESOURCE = "/application.properties";

    public TrackerConfig {
        requireRange("tracker.dataset.size", datasetSize, 1, 500_000);
        requireRange("tracker.query.maxLength", maxQueryLength, 1, 500);
        requireRange("tracker.pagination.defaultPageSize", defaultPageSize, 1, 1_000);
        requireRange("tracker.pagination.maxPageSize", maxPageSize, defaultPageSize, 5_000);
        requireRange("tracker.benchmark.warmupIterations", warmupIterations, 0, 100);
        requireRange("tracker.benchmark.measuredIterations", measuredIterations, 1, 1_000);
        requirePositive("tracker.budget.seedMs", seedBudgetNanos);
        requirePositive("tracker.budget.lookupByIdMicros", lookupByIdBudgetNanos);
        requirePositive("tracker.budget.duplicateCheckMicros", duplicateCheckBudgetNanos);
        requirePositive("tracker.budget.paginateSortedMs", paginateSortedBudgetNanos);
        requirePositive("tracker.budget.filterAndSortMs", filterAndSortBudgetNanos);
    }

    public static TrackerConfig loadDefault() {
        return loadFromResource(DEFAULT_RESOURCE);
    }

    public static TrackerConfig loadFromResource(String resourcePath) {
        if (resourcePath == null || resourcePath.isBlank()) {
            throw new ValidationException("CONFIG_PATH_BLANK", "Resource path must not be blank.", "resourcePath");
        }
        String normalized = resourcePath.startsWith("/") ? resourcePath : "/" + resourcePath;
        Properties props = new Properties();
        try (InputStream stream = TrackerConfig.class.getResourceAsStream(normalized)) {
            if (stream == null) {
                throw new ValidationException(
                        "CONFIG_NOT_FOUND",
                        "Configuration resource not found: " + normalized,
                        "resourcePath"
                );
            }
            props.load(stream);
        } catch (IOException ex) {
            throw new ValidationException(
                    "CONFIG_READ_ERROR",
                    "Failed to read configuration resource: " + normalized,
                    "resourcePath"
            );
        }
        return fromProperties(props);
    }

    public static TrackerConfig fromProperties(Properties props) {
        if (props == null) {
            throw new ValidationException("CONFIG_NULL", "Properties instance must not be null.", "properties");
        }
        return new TrackerConfig(
                parseInt(props, "tracker.dataset.size"),
                parseLong(props, "tracker.dataset.randomSeed"),
                parseInt(props, "tracker.query.maxLength"),
                parseInt(props, "tracker.pagination.defaultPageSize"),
                parseInt(props, "tracker.pagination.maxPageSize"),
                parseInt(props, "tracker.benchmark.warmupIterations"),
                parseInt(props, "tracker.benchmark.measuredIterations"),
                Math.multiplyExact(parseLong(props, "tracker.budget.seedMs"), 1_000_000L),
                Math.multiplyExact(parseLong(props, "tracker.budget.lookupByIdMicros"), 1_000L),
                Math.multiplyExact(parseLong(props, "tracker.budget.duplicateCheckMicros"), 1_000L),
                Math.multiplyExact(parseLong(props, "tracker.budget.paginateSortedMs"), 1_000_000L),
                Math.multiplyExact(parseLong(props, "tracker.budget.filterAndSortMs"), 1_000_000L)
        );
    }

    private static int parseInt(Properties props, String key) {
        String raw = requireProperty(props, key);
        try {
            return Integer.parseInt(raw);
        } catch (NumberFormatException ex) {
            throw new ValidationException("CONFIG_INVALID_INT", "Invalid integer for " + key + ": " + raw, key);
        }
    }

    private static long parseLong(Properties props, String key) {
        String raw = requireProperty(props, key);
        try {
            return Long.parseLong(raw);
        } catch (NumberFormatException ex) {
            throw new ValidationException("CONFIG_INVALID_LONG", "Invalid long for " + key + ": " + raw, key);
        }
    }

    private static String requireProperty(Properties props, String key) {
        String value = props.getProperty(key);
        if (value == null || value.isBlank()) {
            throw new ValidationException("CONFIG_MISSING_KEY", "Missing required property: " + key, key);
        }
        return value.trim();
    }

    private static void requireRange(String key, int value, int min, int max) {
        if (value < min || value > max) {
            throw new ValidationException(
                    "CONFIG_OUT_OF_RANGE",
                    key + " must be in [" + min + ", " + max + "] but was " + value,
                    key
            );
        }
    }

    private static void requirePositive(String key, long value) {
        if (value <= 0L) {
            throw new ValidationException(
                    "CONFIG_OUT_OF_RANGE",
                    key + " must be strictly positive but was " + value,
                    key
            );
        }
    }
}
