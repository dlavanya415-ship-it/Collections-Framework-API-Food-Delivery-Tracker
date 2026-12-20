package com.fooddelivery.tracker.exception;

/**
 * Thrown when caller-supplied input violates validation, bounds, or type contracts.
 */
public final class ValidationException extends TrackerException {

    public ValidationException(String errorCode, String message, String field) {
        super(errorCode, message, field);
    }

    public ValidationException(String message, String field) {
        super("VALIDATION_ERROR", message, field);
    }
}
