package com.fooddelivery.tracker.seed;

import com.fooddelivery.tracker.domain.DeliveryRecord;
import com.fooddelivery.tracker.domain.DeliveryStatus;
import com.fooddelivery.tracker.exception.ValidationException;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.SplittableRandom;

/**
 * Deterministic generator for realistic food delivery datasets (default 30,000 records).
 */
public final class DeliveryDatasetSeeder {

    private static final String[] RESTAURANTS = {
            "Harbor Noodle Bar", "Cedar Oven Pizza", "Saffron Table", "Maple Street Tacos",
            "Copper Kettle Curry", "Pinehurst Sushi", "Market Square Bistro", "Canal Side Ramen",
            "Redwood Smokehouse", "Northgate Dumplings", "Olive Grove Kitchen", "Union Burger Co.",
            "Linden Bakery Cafe", "Westside Pho House", "Alder Grill & Greens", "Dockyard Seafood"
    };

    private static final String[] CUISINES = {
            "Japanese", "Italian", "Indian", "Mexican",
            "Indian", "Japanese", "American", "Japanese",
            "BBQ", "Chinese", "Mediterranean", "American",
            "Bakery", "Vietnamese", "Healthy", "Seafood"
    };

    private static final String[] ZONES = {
            "Downtown", "Midtown", "Riverside", "Harborfront",
            "Eastside", "West End", "University", "North Hills"
    };

    private static final String[] FIRST_NAMES = {
            "Elena", "Marcus", "Priya", "Daniel", "Mei", "Noah", "Sofia", "Liam",
            "Hannah", "Omar", "Claire", "Devon", "Aria", "Julian", "Nadia", "Ethan"
    };

    private static final String[] LAST_NAMES = {
            "Patel", "Brooks", "Chen", "Rivera", "Kim", "Okafor", "Bennett", "Singh",
            "Torres", "Hayes", "Nakamura", "Foster", "Alvarez", "Grant", "Cho", "Morgan"
    };

    private static final DeliveryStatus[] WEIGHTED_STATUSES = {
            DeliveryStatus.DELIVERED, DeliveryStatus.DELIVERED, DeliveryStatus.DELIVERED,
            DeliveryStatus.DELIVERED, DeliveryStatus.DELIVERED,
            DeliveryStatus.OUT_FOR_DELIVERY, DeliveryStatus.OUT_FOR_DELIVERY,
            DeliveryStatus.PREPARING, DeliveryStatus.PREPARING,
            DeliveryStatus.PENDING,
            DeliveryStatus.CANCELLED
    };

    private static final Instant ANCHOR_EPOCH = Instant.parse("2026-12-19T20:00:00Z");

    private DeliveryDatasetSeeder() {
    }

    public static List<DeliveryRecord> generate(int count, long seed) {
        if (count < 0 || count > 500_000) {
            throw new ValidationException("INVALID_SEED_COUNT", "Seed count must be in [0, 500000].", "count");
        }
        SplittableRandom rng = new SplittableRandom(seed);
        List<DeliveryRecord> records = new ArrayList<>(count);

        for (int i = 1; i <= count; i++) {
            int restaurantIdx = rng.nextInt(RESTAURANTS.length);
            String id = String.format(Locale.ROOT, "ORD-%06d", i);
            String trackingCode = String.format(Locale.ROOT, "TRK-%06d-%c", i, (char) ('A' + (i % 26)));
            String restaurant = RESTAURANTS[restaurantIdx];
            String cuisine = CUISINES[restaurantIdx];
            String customer = FIRST_NAMES[rng.nextInt(FIRST_NAMES.length)] + " "
                    + LAST_NAMES[rng.nextInt(LAST_NAMES.length)];
            String zone = ZONES[rng.nextInt(ZONES.length)];
            DeliveryStatus status = WEIGHTED_STATUSES[rng.nextInt(WEIGHTED_STATUSES.length)];
            int amountCents = 850 + rng.nextInt(8_400);
            int etaMinutes = status == DeliveryStatus.DELIVERED ? 0
                    : status == DeliveryStatus.CANCELLED ? 0
                    : 8 + rng.nextInt(52);
            double rating = Math.round((3.4 + rng.nextDouble() * 1.6) * 10.0) / 10.0;
            long secondsBack = rng.nextLong(60L * 60L * 24L * 30L);
            Instant createdAt = ANCHOR_EPOCH.minusSeconds(secondsBack);

            records.add(new DeliveryRecord(
                    id,
                    trackingCode,
                    restaurant,
                    cuisine,
                    customer,
                    zone,
                    status,
                    amountCents,
                    etaMinutes,
                    rating,
                    createdAt
            ));
        }
        return records;
    }
}
