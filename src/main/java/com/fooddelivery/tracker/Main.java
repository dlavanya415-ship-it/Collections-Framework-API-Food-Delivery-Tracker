package com.fooddelivery.tracker;

import com.fooddelivery.tracker.benchmark.BenchmarkRunner;
import com.fooddelivery.tracker.config.TrackerConfig;
import com.fooddelivery.tracker.domain.DeliveryQuery;
import com.fooddelivery.tracker.domain.DeliveryRecord;
import com.fooddelivery.tracker.domain.DeliveryStatus;
import com.fooddelivery.tracker.domain.OperationResult;
import com.fooddelivery.tracker.domain.PageResult;
import com.fooddelivery.tracker.domain.SortOption;
import com.fooddelivery.tracker.exception.TrackerException;
import com.fooddelivery.tracker.service.DeliveryTrackerService;
import com.fooddelivery.tracker.validation.InputValidator;

import java.util.List;
import java.util.Optional;

/**
 * CLI entrypoint for the Level 18 Food Delivery Tracker Collections API.
 * Supports --demo, --benchmark, --lookup <id>, --query <term>, --status <status>,
 * --sort <sort>, --page <n>, and --size <n> with non-crashing error handling.
 */
public final class Main {

    private Main() {
    }

    public static void main(String[] args) {
        try {
            TrackerConfig config = TrackerConfig.loadDefault();
            boolean runDemo = args.length == 0;
            boolean runBenchmark = false;
            String lookupId = null;
            String searchTerm = null;
            String zone = null;
            DeliveryStatus status = null;
            SortOption sort = SortOption.CREATED_DESC;
            int page = 1;
            int pageSize = config.defaultPageSize();
            InputValidator validator = new InputValidator(config);

            for (int i = 0; i < args.length; i++) {
                String flag = args[i];
                switch (flag) {
                    case "--demo" -> runDemo = true;
                    case "--benchmark" -> runBenchmark = true;
                    case "--lookup" -> lookupId = nextValue(args, ++i, flag);
                    case "--query" -> searchTerm = nextValue(args, ++i, flag);
                    case "--zone" -> zone = nextValue(args, ++i, flag);
                    case "--status" -> status = DeliveryStatus.parseStrict(nextValue(args, ++i, flag));
                    case "--sort" -> sort = SortOption.parseStrict(nextValue(args, ++i, flag));
                    case "--page" -> page = validator.parsePositiveIntArg(nextValue(args, ++i, flag), "page");
                    case "--size" -> pageSize = validator.parsePositiveIntArg(nextValue(args, ++i, flag), "pageSize");
                    case "--help", "-h" -> {
                        printUsage();
                        return;
                    }
                    default -> {
                        System.err.println("Unknown option: " + flag);
                        printUsage();
                        System.exit(2);
                    }
                }
            }

            DeliveryTrackerService service = new DeliveryTrackerService(config);
            OperationResult<Integer> seeded = service.seedDefaultDataset();
            switch (seeded) {
                case OperationResult.Failure<Integer> fail -> {
                    System.err.printf("Seed failed [%s]: %s%n", fail.error().code(), fail.error().message());
                    System.exit(1);
                }
                case OperationResult.Success<Integer> seedSuccess ->
                        System.out.printf("Loaded %d records in %.2f ms (budget %.2f ms) | Index parity: %s%n",
                                seedSuccess.value(),
                                seedSuccess.durationNanos() / 1_000_000.0,
                                seedSuccess.budgetNanos() / 1_000_000.0,
                                service.getRepository().getStats().isConsistent() ? "OK" : "MISMATCH");
            }

            if (runDemo) {
                printDemo(service, config);
            }
            if (lookupId != null) {
                printLookup(service, lookupId);
            }
            if (searchTerm != null || zone != null || status != null) {
                printQuery(service, new DeliveryQuery(searchTerm, status, zone, null, null, null, sort, page, pageSize));
            }
            if (runBenchmark) {
                List<BenchmarkRunner.BenchmarkMetric> metrics = BenchmarkRunner.runAll(config);
                System.out.println();
                System.out.print(BenchmarkRunner.formatTable(metrics, config));
            }
        } catch (TrackerException ex) {
            System.err.printf("Input error [%s] (%s): %s%n", ex.getErrorCode(), ex.getField(), ex.getMessage());
            System.exit(2);
        } catch (RuntimeException ex) {
            System.err.println("Unexpected error handled safely. Run with --help for usage.");
            System.exit(1);
        }
    }

    private static void printDemo(DeliveryTrackerService service, TrackerConfig config) {
        System.out.println("\n--- Demo: Top 5 most recent orders (Comparator-sorted List fast path) ---");
        printQuery(service, DeliveryQuery.defaultPage(1, Math.min(5, config.maxPageSize())));

        System.out.println("\n--- Demo: O(1) ID lookup ---");
        printLookup(service, "ORD-015000");

        System.out.println("\n--- Demo: Non-crashing duplicate rejection ---");
        Optional<DeliveryRecord> sample = service.getRepository().findById("ORD-015000");
        sample.ifPresent(existing -> {
            OperationResult<DeliveryRecord> dupResult = service.createOrder(existing);
            if (dupResult instanceof OperationResult.Failure<DeliveryRecord> failure) {
                System.out.printf("Rejected safely [%s] in %.4f ms: %s%n",
                        failure.error().code(),
                        failure.durationNanos() / 1_000_000.0,
                        failure.error().message());
            }
        });
    }

    private static void printLookup(DeliveryTrackerService service, String id) {
        OperationResult<Optional<DeliveryRecord>> result = service.findById(id);
        switch (result) {
            case OperationResult.Success<Optional<DeliveryRecord>> ok -> {
                double ms = ok.durationNanos() / 1_000_000.0;
                if (ok.value().isPresent()) {
                    DeliveryRecord r = ok.value().get();
                    System.out.printf("Found %s | %s | %s | %s | %s | %.4f ms%n",
                            r.id(), r.trackingCode(), r.restaurantName(), r.status().getLabel(), r.formattedAmount(), ms);
                } else {
                    System.out.printf("No record found for ID '%s' (%.4f ms)%n", id, ms);
                }
            }
            case OperationResult.Failure<Optional<DeliveryRecord>> fail ->
                    System.out.printf("Lookup rejected [%s]: %s%n", fail.error().code(), fail.error().message());
        }
    }

    private static void printQuery(DeliveryTrackerService service, DeliveryQuery query) {
        OperationResult<PageResult<DeliveryRecord>> result = service.search(query);
        switch (result) {
            case OperationResult.Success<PageResult<DeliveryRecord>> ok -> {
                PageResult<DeliveryRecord> page = ok.value();
                System.out.printf("Page %d/%d (%d total matches) in %.4f ms (budget %.2f ms, %s)%n",
                        page.page(), page.totalPages(), page.totalItems(),
                        page.durationMillis(), page.budgetMillis(),
                        page.withinBudget() ? "PASS" : "OVER");
                for (DeliveryRecord r : page.items()) {
                    System.out.printf("  %s | %-12s | %-22s | %-16s | %7s | %s%n",
                            r.id(), r.trackingCode(), r.restaurantName(), r.status().getLabel(), r.formattedAmount(), r.zone());
                }
            }
            case OperationResult.Failure<PageResult<DeliveryRecord>> fail ->
                    System.out.printf("Query rejected [%s]: %s%n", fail.error().code(), fail.error().message());
        }
    }

    private static String nextValue(String[] args, int index, String flag) {
        if (index >= args.length) {
            System.err.println("Missing value for flag: " + flag);
            System.exit(2);
        }
        return args[index];
    }

    private static void printUsage() {
        System.out.println("""
                Usage: java -jar target/food-delivery-tracker-1.0.0.jar [options]
                  --demo              Run sample fast-path pagination, lookup, and duplicate check
                  --benchmark         Run 30,000-record System.nanoTime() benchmark table
                  --lookup <id>       Look up a single order by ID in O(1)
                  --query <term>      Filter across restaurant, cuisine, customer, zone, ID, tracking code
                  --zone <name>       Filter by delivery zone
                  --status <status>   Filter by DeliveryStatus (PENDING, PREPARING, OUT_FOR_DELIVERY, DELIVERED, CANCELLED)
                  --sort <sort>       CREATED_DESC, AMOUNT_DESC, ETA_ASC, RATING_DESC
                  --page <n>          Page number (>= 1)
                  --size <n>          Page size (1..maxPageSize from application.properties)
                  --help              Show this help text
                """);
    }
}
