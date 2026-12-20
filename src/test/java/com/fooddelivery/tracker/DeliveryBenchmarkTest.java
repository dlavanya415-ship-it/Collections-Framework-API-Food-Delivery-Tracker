package com.fooddelivery.tracker;

import com.fooddelivery.tracker.benchmark.BenchmarkRunner;
import com.fooddelivery.tracker.config.TrackerConfig;
import com.fooddelivery.tracker.domain.OperationResult;
import com.fooddelivery.tracker.service.DeliveryTrackerService;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DeliveryBenchmarkTest {

    @Test
    void seeds30000RecordsWithFullIndexParityAndMeetsBudgets() {
        TrackerConfig config = TrackerConfig.loadDefault();
        DeliveryTrackerService service = new DeliveryTrackerService(config);

        OperationResult<Integer> seeded = service.seedDefaultDataset();
        assertTrue(seeded.isSuccess());
        assertEquals(30_000, service.getRepository().count());
        assertTrue(service.getRepository().getStats().isConsistent());

        List<BenchmarkRunner.BenchmarkMetric> metrics = BenchmarkRunner.runAll(config);
        System.out.println(BenchmarkRunner.formatTable(metrics, config));

        assertEquals(5, metrics.size());
        for (BenchmarkRunner.BenchmarkMetric metric : metrics) {
            assertTrue(
                    metric.withinBudget(),
                    () -> "Benchmark exceeded budget for '%s': p95=%.4f ms, budget=%.4f ms"
                            .formatted(metric.operation(), metric.p95Millis(), metric.budgetMillis())
            );
        }
    }
}
