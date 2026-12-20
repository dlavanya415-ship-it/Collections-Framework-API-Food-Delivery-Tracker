package com.fooddelivery.tracker.exception;

/**
 * Thrown when an update or delete targets an ID absent from the repository.
 */
public final class RecordNotFoundException extends TrackerException {

    public RecordNotFoundException(String message, String field) {
        super("NOT_FOUND", message, field);
    }
}
