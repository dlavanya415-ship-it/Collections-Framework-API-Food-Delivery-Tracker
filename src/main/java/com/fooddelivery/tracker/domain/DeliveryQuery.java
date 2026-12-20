package com.fooddelivery.tracker.domain;

/**
 * Immutable query criteria and pagination parameters for delivery searches.
 */
public record DeliveryQuery(
        String searchTerm,
        DeliveryStatus status,
        String zone,
        String cuisine,
        Integer minAmountCents,
        Integer maxAmountCents,
        SortOption sortBy,
        int page,
        int pageSize
) {

    public static DeliveryQuery defaultPage(int page, int pageSize) {
        return new DeliveryQuery(null, null, null, null, null, null, SortOption.CREATED_DESC, page, pageSize);
    }

    public boolean hasFilters() {
        return (searchTerm != null && !searchTerm.isBlank())
                || status != null
                || (zone != null && !zone.isBlank())
                || (cuisine != null && !cuisine.isBlank())
                || minAmountCents != null
                || maxAmountCents != null;
    }
}
