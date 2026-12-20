package com.fooddelivery.tracker.domain;

import java.util.List;

/**
 * Immutable paginated result envelope carrying measured execution time and budget check.
 */
public record PageResult<T>(
        List<T> items,
        int page,
        int pageSize,
        long totalItems,
        int totalPages,
        long durationNanos,
        long budgetNanos,
        boolean withinBudget
) {
    public PageResult {
        items = List.copyOf(items);
    }

    public double durationMillis() {
        return durationNanos / 1_000_000.0;
    }

    public double budgetMillis() {
        return budgetNanos / 1_000_000.0;
    }
}
