package com.fooddelivery.tracker.benchmark;

import com.fooddelivery.tracker.config.TrackerConfig;
import com.fooddelivery.tracker.domain.DeliveryQuery;
import com.fooddelivery.tracker.domain.DeliveryRecord;
import com.fooddelivery.tracker.domain.DeliveryStatus;
import com.fooddelivery.tracker.domain.OperationResult;
import com.fooddelivery.tracker.domain.PageResult;
import com.fooddelivery.tracker.domain.SortOption;
import com.fooddelivery.tracker.service.DeliveryTrackerService;

import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

/**
 * Measures real System.nanoTime() timings for the 30,000-record dataset against
 * the performance budgets declared in application.properties.
 */
public final class BenchmarkRunner {

    public record BenchmarkMetric(
            String operation,
            String structure,
            int iterations,
            long minNanos,
            long avgNanos,
            long p95Nanos,
            long maxNanos,
            long budgetNanos,
            boolean withinBudget
    ) {
        public double avgMillis() {
            return avgNanos / 1_000_000.0;
        }

        public double p95Millis() {
            return p95Nanos / 1_000_000.0;
        }

        public double budgetMillis() {
            return budgetNanos / 1_000_000.0;
        }
    }

    private BenchmarkRunner() {
    }

    public static List<BenchmarkMetric> runAll(TrackerConfig config) {
        DeliveryTrackerService service = new DeliveryTrackerService(config);

        // Warmup + measure batch seeding (30,000 records)
        for (int i = 0; i < config.warmupIterations(); i++) {
            service.seedDefaultDataset();
        }
        long[] seedSamples = new long[3];
        for (int i = 0; i < seedSamples.length; i++) {
            OperationResult<Integer> seeded = service.seedDefaultDataset();
            seedSamples[i] = seeded.durationNanos();
        }

        int measured = config.measuredIterations();

        // Warmup read paths
        for (int i = 0; i < config.warmupIterations(); i++) {
            service.findById("ORD-015000");
            service.isTrackingCodeTaken("TRK-015000-Y");
            service.search(DeliveryQuery.defaultPage(600, 25));
            service.search(new DeliveryQuery("ramen", DeliveryStatus.OUT_FOR_DELIVERY, "Downtown",
                    null, null, null, SortOption.AMOUNT_DESC, 1, 25));
        }

        long[] lookupSamples = new long[measured];
        long[] dupSamples = new long[measured];
        long[] pageSamples = new long[measured];
        long[] filterSamples = new long[measured];

        for (int i = 0; i < measured; i++) {
            String probeId = String.format(Locale.ROOT, "ORD-%06d", 1 + (i * 1193) % config.datasetSize());
            OperationResult<Optional<DeliveryRecord>> lookup = service.findById(probeId);
            lookupSamples[i] = lookup.durationNanos();

            int keyNum = 1 + (i * 1013) % config.datasetSize();
            String probeKey = String.format(Locale.ROOT, "TRK-%06d-%c", keyNum, (char) ('A' + (keyNum % 26)));
            OperationResult<Boolean> dup = service.isTrackingCodeTaken(probeKey);
            dupSamples[i] = dup.durationNanos();

            int targetPage = 1 + (i * 47) % Math.max(1, config.datasetSize() / 25);
            OperationResult<PageResult<DeliveryRecord>> page = service.search(DeliveryQuery.defaultPage(targetPage, 25));
            pageSamples[i] = page.durationNanos();

            DeliveryQuery query = new DeliveryQuery(
                    i % 2 == 0 ? "sushi" : "noodle",
                    null,
                    i % 3 == 0 ? "Downtown" : null,
                    null,
                    1500,
                    7000,
                    SortOption.AMOUNT_DESC,
                    1,
                    25
            );
            OperationResult<PageResult<DeliveryRecord>> filtered = service.search(query);
            filterSamples[i] = filtered.durationNanos();
        }

        return List.of(
                summarize("Seed " + config.datasetSize() + " records", "Map + Set + bulk-sorted List", seedSamples, config.seedBudgetNanos()),
                summarize("Lookup by ID (O(1))", "HashMap<String, DeliveryRecord>", lookupSamples, config.lookupByIdBudgetNanos()),
                summarize("Duplicate key check", "HashSet<Object>", dupSamples, config.duplicateCheckBudgetNanos()),
                summarize("Paginate pre-sorted", "Comparator-sorted ArrayList", pageSamples, config.paginateSortedBudgetNanos()),
                summarize("Filter + re-sort + page", "Scan + TimSort + slice", filterSamples, config.filterAndSortBudgetNanos())
        );
    }

    public static String formatTable(List<BenchmarkMetric> metrics, TrackerConfig config) {
        StringBuilder out = new StringBuilder();
        out.append(String.format(Locale.ROOT, "Food Delivery Tracker Benchmark (dataset=%d, warmup=%d, iterations=%d)%n",
                config.datasetSize(), config.warmupIterations(), config.measuredIterations()));
        out.append("+---------------------------+------------------------------+------------+------------+------------+---------+%n"
                .formatted());
        out.append(String.format(Locale.ROOT, "| %-25s | %-28s | %10s | %10s | %10s | %-7s |%n",
                "Operation", "Collection Structure", "Avg (ms)", "P95 (ms)", "Budget(ms)", "Status"));
        out.append("+---------------------------+------------------------------+------------+------------+------------+---------+%n"
                .formatted());
        for (BenchmarkMetric m : metrics) {
            out.append(String.format(Locale.ROOT, "| %-25s | %-28s | %10.4f | %10.4f | %10.4f | %-7s |%n",
                    m.operation(),
                    m.structure(),
                    m.avgMillis(),
                    m.p95Millis(),
                    m.budgetMillis(),
                    m.withinBudget() ? "PASS" : "OVER"));
        }
        out.append("+---------------------------+------------------------------+------------+------------+------------+---------+%n"
                .formatted());
        return out.toString();
    }

    private static BenchmarkMetric summarize(String op, String structure, long[] rawSamples, long budgetNanos) {
        long[] sorted = Arrays.copyOf(rawSamples, rawSamples.length);
        Arrays.sort(sorted);
        long sum = 0L;
        for (long sample : sorted) {
            sum += sample;
        }
        long min = sorted[0];
        long max = sorted[sorted.length - 1];
        long avg = sum / sorted.length;
        int p95Idx = Math.min(sorted.length - 1, (int) Math.ceil(sorted.length * 0.95) - 1);
        long p95 = sorted[Math.max(0, p95Idx)];
        return new BenchmarkMetric(op, structure, sorted.length, min, avg, p95, max, budgetNanos, p95 <= budgetNanos);
    }
}
