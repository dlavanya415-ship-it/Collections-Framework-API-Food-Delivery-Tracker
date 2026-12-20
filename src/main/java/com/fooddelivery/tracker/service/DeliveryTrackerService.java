package com.fooddelivery.tracker.service;

import com.fooddelivery.tracker.config.TrackerConfig;
import com.fooddelivery.tracker.domain.ApiError;
import com.fooddelivery.tracker.domain.DeliveryQuery;
import com.fooddelivery.tracker.domain.DeliveryRecord;
import com.fooddelivery.tracker.domain.OperationResult;
import com.fooddelivery.tracker.domain.PageResult;
import com.fooddelivery.tracker.domain.SortOption;
import com.fooddelivery.tracker.exception.TrackerException;
import com.fooddelivery.tracker.repository.GenericCollectionRepository;
import com.fooddelivery.tracker.seed.DeliveryDatasetSeeder;
import com.fooddelivery.tracker.validation.InputValidator;

import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.function.Predicate;

/**
 * Application service coordinating validation, repository operations,
 * System.nanoTime() budget checks, and non-crashing error handling.
 */
public final class DeliveryTrackerService {

    private final TrackerConfig config;
    private final InputValidator validator;
    private final GenericCollectionRepository<String, DeliveryRecord> repository;

    public DeliveryTrackerService(TrackerConfig config) {
        this.config = config;
        this.validator = new InputValidator(config);
        this.repository = new GenericCollectionRepository<>(
                String.class,
                DeliveryRecord.class,
                DeliveryRecord::id,
                DeliveryRecord::normalizedTrackingKey,
                DeliveryRecord.BY_CREATED_DESC_THEN_ID,
                config.datasetSize()
        );
    }

    public TrackerConfig getConfig() {
        return config;
    }

    public GenericCollectionRepository<String, DeliveryRecord> getRepository() {
        return repository;
    }

    public OperationResult<Integer> seedDefaultDataset() {
        return seedDataset(config.datasetSize(), config.randomSeed());
    }

    public OperationResult<Integer> seedDataset(int count, long seed) {
        long start = System.nanoTime();
        try {
            List<DeliveryRecord> records = DeliveryDatasetSeeder.generate(count, seed);
            repository.clear();
            int inserted = repository.saveAll(records);
            return OperationResult.success(inserted, System.nanoTime() - start, config.seedBudgetNanos());
        } catch (TrackerException ex) {
            return failure(ex, start);
        } catch (RuntimeException ex) {
            return unexpectedFailure(ex, start);
        }
    }

    public OperationResult<DeliveryRecord> createOrder(DeliveryRecord record) {
        long start = System.nanoTime();
        try {
            DeliveryRecord saved = repository.save(record);
            return OperationResult.success(saved, System.nanoTime() - start, config.duplicateCheckBudgetNanos());
        } catch (TrackerException ex) {
            return failure(ex, start);
        } catch (RuntimeException ex) {
            return unexpectedFailure(ex, start);
        }
    }

    public OperationResult<DeliveryRecord> createRawOrder(Object rawRecord) {
        long start = System.nanoTime();
        try {
            DeliveryRecord saved = repository.saveRaw(rawRecord);
            return OperationResult.success(saved, System.nanoTime() - start, config.duplicateCheckBudgetNanos());
        } catch (TrackerException ex) {
            return failure(ex, start);
        } catch (RuntimeException ex) {
            return unexpectedFailure(ex, start);
        }
    }

    public OperationResult<Optional<DeliveryRecord>> findById(String rawId) {
        long start = System.nanoTime();
        try {
            String validatedId = validator.validateId(rawId);
            Optional<DeliveryRecord> found = repository.findById(validatedId);
            return OperationResult.success(found, System.nanoTime() - start, config.lookupByIdBudgetNanos());
        } catch (TrackerException ex) {
            return failure(ex, start);
        } catch (RuntimeException ex) {
            return unexpectedFailure(ex, start);
        }
    }

    public OperationResult<Optional<DeliveryRecord>> findByRawId(Object rawId) {
        long start = System.nanoTime();
        try {
            Optional<DeliveryRecord> found = repository.findByRawId(rawId);
            return OperationResult.success(found, System.nanoTime() - start, config.lookupByIdBudgetNanos());
        } catch (TrackerException ex) {
            return failure(ex, start);
        } catch (RuntimeException ex) {
            return unexpectedFailure(ex, start);
        }
    }

    public OperationResult<Boolean> isTrackingCodeTaken(String rawTrackingCode) {
        long start = System.nanoTime();
        try {
            String normalized = validator.validateTrackingKey(rawTrackingCode);
            boolean exists = repository.containsUniqueKey(normalized);
            return OperationResult.success(exists, System.nanoTime() - start, config.duplicateCheckBudgetNanos());
        } catch (TrackerException ex) {
            return failure(ex, start);
        } catch (RuntimeException ex) {
            return unexpectedFailure(ex, start);
        }
    }

    public OperationResult<PageResult<DeliveryRecord>> search(DeliveryQuery rawQuery) {
        long start = System.nanoTime();
        try {
            DeliveryQuery query = validator.validateQuery(rawQuery);
            SortOption sortOption = query.sortBy();
            boolean useFastPath = !query.hasFilters() && sortOption == SortOption.CREATED_DESC;

            PageResult<DeliveryRecord> page;
            if (useFastPath) {
                page = repository.paginateSorted(query.page(), query.pageSize(), config.paginateSortedBudgetNanos());
                return OperationResult.success(page, System.nanoTime() - start, config.paginateSortedBudgetNanos());
            }

            Predicate<DeliveryRecord> predicate = buildPredicate(query);
            Comparator<DeliveryRecord> comparatorOverride =
                    sortOption == SortOption.CREATED_DESC ? null : sortOption.getComparator();

            page = repository.query(
                    predicate,
                    comparatorOverride,
                    query.page(),
                    query.pageSize(),
                    config.filterAndSortBudgetNanos()
            );
            return OperationResult.success(page, System.nanoTime() - start, config.filterAndSortBudgetNanos());
        } catch (TrackerException ex) {
            return failure(ex, start);
        } catch (RuntimeException ex) {
            return unexpectedFailure(ex, start);
        }
    }

    public OperationResult<Optional<DeliveryRecord>> deleteById(String rawId) {
        long start = System.nanoTime();
        try {
            String validatedId = validator.validateId(rawId);
            Optional<DeliveryRecord> removed = repository.deleteById(validatedId);
            return OperationResult.success(removed, System.nanoTime() - start, config.lookupByIdBudgetNanos());
        } catch (TrackerException ex) {
            return failure(ex, start);
        } catch (RuntimeException ex) {
            return unexpectedFailure(ex, start);
        }
    }

    private static Predicate<DeliveryRecord> buildPredicate(DeliveryQuery query) {
        String lowerTerm = query.searchTerm();
        String lowerZone = query.zone() == null ? null : query.zone().toLowerCase(Locale.ROOT);
        String lowerCuisine = query.cuisine() == null ? null : query.cuisine().toLowerCase(Locale.ROOT);

        return record -> {
            if (query.status() != null && record.status() != query.status()) {
                return false;
            }
            if (lowerZone != null && !record.zone().toLowerCase(Locale.ROOT).equals(lowerZone)) {
                return false;
            }
            if (lowerCuisine != null && !record.cuisine().toLowerCase(Locale.ROOT).equals(lowerCuisine)) {
                return false;
            }
            if (query.minAmountCents() != null && record.amountCents() < query.minAmountCents()) {
                return false;
            }
            if (query.maxAmountCents() != null && record.amountCents() > query.maxAmountCents()) {
                return false;
            }
            return lowerTerm == null || record.matchesTerm(lowerTerm);
        };
    }

    private static <T> OperationResult<T> failure(TrackerException ex, long startNanos) {
        ApiError error = ApiError.of(ex.getErrorCode(), ex.getMessage(), ex.getField());
        return OperationResult.failure(error, System.nanoTime() - startNanos);
    }

    private static <T> OperationResult<T> unexpectedFailure(RuntimeException ex, long startNanos) {
        ApiError error = ApiError.of("INTERNAL_ERROR", "Operation could not be completed safely.", null);
        return OperationResult.failure(error, System.nanoTime() - startNanos);
    }
}
