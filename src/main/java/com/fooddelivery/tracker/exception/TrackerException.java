package com.fooddelivery.tracker.exception;

/**
 * Base runtime exception for all domain and validation failures in the tracker.
 */
public abstract class TrackerException extends RuntimeException {

    private final String errorCode;
    private final String field;

    protected TrackerException(String errorCode, String message, String field) {
        super(message);
        this.errorCode = errorCode;
        this.field = field;
    }

    protected TrackerException(String errorCode, String message, String field, Throwable cause) {
        super(message, cause);
        this.errorCode = errorCode;
        this.field = field;
    }

    public String getErrorCode() {
        return errorCode;
    }

    public String getField() {
        return field;
    }
}
