package com.fooddelivery.tracker;

import com.fooddelivery.tracker.domain.DeliveryRecord;
import com.fooddelivery.tracker.domain.DeliveryStatus;
import com.fooddelivery.tracker.domain.PageResult;
import com.fooddelivery.tracker.exception.DuplicateRecordException;
import com.fooddelivery.tracker.exception.ValidationException;
import com.fooddelivery.tracker.repository.GenericCollectionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class GenericCollectionRepositoryTest {

    private GenericCollectionRepository<String, DeliveryRecord> repo;

    @BeforeEach
    void setUp() {
        repo = new GenericCollectionRepository<>(
                String.class,
                DeliveryRecord.class,
                DeliveryRecord::id,
                DeliveryRecord::normalizedTrackingKey,
                DeliveryRecord.BY_CREATED_DESC_THEN_ID,
                32
        );
    }

    private DeliveryRecord sample(String id, String tracking, Instant createdAt, int amountCents) {
        return new DeliveryRecord(
                id,
                tracking,
                "Harbor Noodle Bar",
                "Japanese",
                "Elena Patel",
                "Downtown",
                DeliveryStatus.DELIVERED,
                amountCents,
                0,
                4.8,
                createdAt
        );
    }

    @Test
    void emptyDatasetBehavesSafely() {
        assertTrue(repo.isEmpty());
        assertEquals(0, repo.count());
        assertTrue(repo.getStats().isConsistent());
        assertTrue(repo.findById("ORD-000001").isEmpty());
        assertFalse(repo.containsUniqueKey("TRK-000001-A"));

        PageResult<DeliveryRecord> page = repo.paginateSorted(1, 25, 10_000_000L);
        assertTrue(page.items().isEmpty());
        assertEquals(0L, page.totalItems());
        assertEquals(0, page.totalPages());
        assertTrue(repo.deleteById("ORD-000001").isEmpty());
    }

    @Test
    void enforcesIdAndUniqueTrackingKeyAcrossMapSetAndList() {
        Instant now = Instant.parse("2026-12-19T12:00:00Z");
        DeliveryRecord first = sample("ORD-1", "TRK-AAA", now, 2500);
        repo.save(first);

        DeliveryRecord sameId = sample("ORD-1", "TRK-BBB", now.plusSeconds(10), 2600);
        assertThrows(DuplicateRecordException.class, () -> repo.save(sameId));

        DeliveryRecord sameKeyDiffCase = sample("ORD-2", "trk-aaa", now.plusSeconds(20), 2700);
        assertThrows(DuplicateRecordException.class, () -> repo.save(sameKeyDiffCase));

        assertEquals(1, repo.count());
        assertTrue(repo.getStats().isConsistent());
    }

    @Test
    void saveAllRollsBackEntireBatchOnDuplicateConflict() {
        Instant now = Instant.parse("2026-12-19T12:00:00Z");
        DeliveryRecord a = sample("ORD-1", "TRK-1", now, 1800);
        DeliveryRecord b = sample("ORD-2", "TRK-2", now.plusSeconds(5), 2200);
        DeliveryRecord dupKey = sample("ORD-3", "TRK-1", now.plusSeconds(10), 3000);

        assertThrows(DuplicateRecordException.class, () -> repo.saveAll(List.of(a, b, dupKey)));
        assertTrue(repo.isEmpty());
        assertTrue(repo.getStats().isConsistent());
    }

    @Test
    void maintainsDeterministicComparatorOrderingAndSafePagination() {
        Instant base = Instant.parse("2026-12-19T12:00:00Z");
        DeliveryRecord older = sample("ORD-1", "TRK-1", base, 1500);
        DeliveryRecord newestA = sample("ORD-2", "TRK-2", base.plusSeconds(60), 2500);
        DeliveryRecord newestB = sample("ORD-3", "TRK-3", base.plusSeconds(60), 3500);

        repo.saveAll(List.of(older, newestB, newestA));

        List<DeliveryRecord> all = repo.findAllSorted();
        assertEquals(List.of("ORD-2", "ORD-3", "ORD-1"), all.stream().map(DeliveryRecord::id).toList());
        assertThrows(UnsupportedOperationException.class, () -> all.add(older));

        PageResult<DeliveryRecord> outOfBounds = repo.paginateSorted(5, 2, 10_000_000L);
        assertTrue(outOfBounds.items().isEmpty());
        assertEquals(3L, outOfBounds.totalItems());
        assertEquals(2, outOfBounds.totalPages());

        assertThrows(ValidationException.class, () -> repo.paginateSorted(0, 10, 10_000_000L));
        assertThrows(ValidationException.class, () -> repo.paginateSorted(1, 0, 10_000_000L));
    }

    @Test
    void rejectsNullAndWrongTypeInputsWithoutClassCastException() {
        assertThrows(ValidationException.class, () -> repo.findById(null));
        assertThrows(ValidationException.class, () -> repo.findByRawId(12345));
        assertThrows(ValidationException.class, () -> repo.save(null));
        assertThrows(ValidationException.class, () -> repo.saveRaw("not-a-delivery-record"));
        assertThrows(ValidationException.class, () -> repo.containsUniqueKey(null));
        assertThrows(ValidationException.class, () -> repo.saveAll(null));
    }

    @Test
    void updateAndDeleteKeepAllThreeStructuresSynchronized() {
        Instant now = Instant.parse("2026-12-19T12:00:00Z");
        DeliveryRecord initial = sample("ORD-10", "TRK-OLD", now, 2000);
        repo.save(initial);

        DeliveryRecord updated = sample("ORD-10", "TRK-NEW", now.plusSeconds(120), 4200);
        repo.update("ORD-10", updated);

        assertFalse(repo.containsUniqueKey("TRK-OLD"));
        assertTrue(repo.containsUniqueKey("TRK-NEW"));
        assertEquals(4200, repo.findById("ORD-10").orElseThrow().amountCents());
        assertTrue(repo.getStats().isConsistent());

        Optional<DeliveryRecord> deleted = repo.deleteById("ORD-10");
        assertTrue(deleted.isPresent());
        assertTrue(repo.isEmpty());
        assertTrue(repo.getStats().isConsistent());
    }
}
