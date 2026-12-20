package com.fooddelivery.tracker.domain;

/**
 * Sealed result type enabling explicit, non-crashing error handling with nanosecond timings.
 */
public sealed interface OperationResult<T> permits OperationResult.Success, OperationResult.Failure {

    long durationNanos();

    boolean isSuccess();

    record Success<T>(T value, long durationNanos, long budgetNanos, boolean withinBudget) implements OperationResult<T> {
        @Override
        public boolean isSuccess() {
            return true;
        }
    }

    record Failure<T>(ApiError error, long durationNanos) implements OperationResult<T> {
        @Override
        public boolean isSuccess() {
            return false;
        }
    }

    static <T> OperationResult<T> success(T value, long durationNanos, long budgetNanos) {
        boolean ok = budgetNanos <= 0L || durationNanos <= budgetNanos;
        return new Success<>(value, durationNanos, budgetNanos, ok);
    }

    static <T> OperationResult<T> failure(ApiError error, long durationNanos) {
        return new Failure<>(error, durationNanos);
    }
}
