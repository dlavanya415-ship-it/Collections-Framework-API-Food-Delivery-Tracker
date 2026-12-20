package com.fooddelivery.tracker;

import com.fooddelivery.tracker.config.TrackerConfig;
import com.fooddelivery.tracker.domain.DeliveryQuery;
import com.fooddelivery.tracker.domain.DeliveryRecord;
import com.fooddelivery.tracker.domain.DeliveryStatus;
import com.fooddelivery.tracker.domain.OperationResult;
import com.fooddelivery.tracker.domain.PageResult;
import com.fooddelivery.tracker.domain.SortOption;
import com.fooddelivery.tracker.exception.ValidationException;
import com.fooddelivery.tracker.service.DeliveryTrackerService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DeliveryTrackerServiceTest {

    private TrackerConfig config;
    private DeliveryTrackerService service;

    @BeforeEach
    void setUp() {
        config = TrackerConfig.loadDefault();
        service = new DeliveryTrackerService(config);
    }

    @Test
    void loadsConfiguredLimitsFromApplicationProperties() {
        assertEquals(30_000, config.datasetSize());
        assertEquals(80, config.maxQueryLength());
        assertEquals(200, config.maxPageSize());
        assertTrue(config.seedBudgetNanos() > 0L);
    }

    @Test
    void returnsFailureResultsWithoutCrashingOnInvalidInputs() {
        String tooLong = "x".repeat(config.maxQueryLength() + 1);

        var longQuery = service.search(new DeliveryQuery(tooLong, null, null, null, null, null, SortOption.CREATED_DESC, 1, 25));
        var longFail = assertInstanceOf(OperationResult.Failure.class, longQuery);
        assertEquals("QUERY_TOO_LONG", longFail.error().code());

        var badPageSize = service.search(DeliveryQuery.defaultPage(1, config.maxPageSize() + 1));
        var sizeFail = assertInstanceOf(OperationResult.Failure.class, badPageSize);
        assertEquals("INVALID_PAGE_SIZE", sizeFail.error().code());

        var negativePage = service.search(DeliveryQuery.defaultPage(-1, 25));
        assertInstanceOf(OperationResult.Failure.class, negativePage);

        var controlChar = service.search(new DeliveryQuery("pizza\u0000", null, null, null, null, null, SortOption.CREATED_DESC, 1, 25));
        var ctrlFail = assertInstanceOf(OperationResult.Failure.class, controlChar);
        assertEquals("CONTROL_CHARACTER_REJECTED", ctrlFail.error().code());

        var wrongTypeId = service.findByRawId(99999);
        var typeFail = assertInstanceOf(OperationResult.Failure.class, wrongTypeId);
        assertEquals("INVALID_ID_TYPE", typeFail.error().code());

        var nullLookup = service.findById(null);
        assertInstanceOf(OperationResult.Failure.class, nullLookup);

        var wrongTypeCreate = service.createRawOrder(new Object());
        var createFail = assertInstanceOf(OperationResult.Failure.class, wrongTypeCreate);
        assertEquals("INVALID_ENTITY_TYPE", createFail.error().code());

        assertThrows(ValidationException.class, () -> DeliveryStatus.parseStrict("FLYING"));
        assertThrows(ValidationException.class, () -> SortOption.parseStrict("RANDOM"));
    }

    @Test
    void enforcesMinMaxAmountRangeAndOverflowProtection() {
        var invertedRange = service.search(new DeliveryQuery(null, null, null, null, 5000, 1000, SortOption.CREATED_DESC, 1, 10));
        var rangeFail = assertInstanceOf(OperationResult.Failure.class, invertedRange);
        assertEquals("INVALID_AMOUNT_RANGE", rangeFail.error().code());

        var hugePage = service.search(DeliveryQuery.defaultPage(Integer.MAX_VALUE, config.maxPageSize()));
        assertTrue(hugePage.isSuccess());
        if (hugePage instanceof OperationResult.Success<PageResult<DeliveryRecord>> ok) {
            assertTrue(ok.value().items().isEmpty());
        } else {
            throw new AssertionError("Expected Success result for out-of-range page");
        }
    }

    @Test
    void handlesDuplicateTrackingCodeAndCaseInsensitiveLookup() {
        DeliveryRecord rec = new DeliveryRecord(
                "ORD-900001", "TRK-900001-Z", "Pinehurst Sushi", "Japanese",
                "Marcus Brooks", "Midtown", DeliveryStatus.PREPARING, 3450, 22, 4.9,
                Instant.parse("2026-12-19T18:00:00Z")
        );
        assertTrue(service.createOrder(rec).isSuccess());

        DeliveryRecord dup = new DeliveryRecord(
                "ORD-900002", "trk-900001-z", "Cedar Oven Pizza", "Italian",
                "Mei Chen", "Downtown", DeliveryStatus.PENDING, 2100, 18, 4.5,
                Instant.parse("2026-12-19T18:01:00Z")
        );
        var dupRes = service.createOrder(dup);
        var fail = assertInstanceOf(OperationResult.Failure.class, dupRes);
        assertEquals("DUPLICATE_UNIQUE_KEY", fail.error().code());

        var found = service.findById("ORD-900001");
        if (found instanceof OperationResult.Success<Optional<DeliveryRecord>> ok) {
            assertTrue(ok.value().isPresent());
        } else {
            throw new AssertionError("Expected Success lookup for ORD-900001");
        }

        var unknown = service.isTrackingCodeTaken("TRK-UNKNOWN");
        if (unknown instanceof OperationResult.Success<Boolean> ok) {
            assertFalse(ok.value());
        } else {
            throw new AssertionError("Expected Success uniqueness check for TRK-UNKNOWN");
        }
    }
}
