package com.fooddelivery.tracker.exception;

/**
 * Thrown when attempting to persist a record whose ID or uniqueness key already exists.
 */
public final class DuplicateRecordException extends TrackerException {

    public DuplicateRecordException(String errorCode, String message, String field) {
        super(errorCode, message, field);
    }
}
