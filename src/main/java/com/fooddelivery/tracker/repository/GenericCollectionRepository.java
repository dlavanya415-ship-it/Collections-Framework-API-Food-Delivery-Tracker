package com.fooddelivery.tracker.repository;

import com.fooddelivery.tracker.domain.PageResult;
import com.fooddelivery.tracker.exception.DuplicateRecordException;
import com.fooddelivery.tracker.exception.RecordNotFoundException;
import com.fooddelivery.tracker.exception.ValidationException;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.locks.ReentrantReadWriteLock;
import java.util.function.Function;
import java.util.function.Predicate;

/**
 * Thread-safe generic repository synchronizing three Java Collections structures:
 * <ul>
 *   <li>{@link Map} ({@link HashMap}) for O(1) average-time primary ID lookups.</li>
 *   <li>{@link Set} ({@link HashSet}) for O(1) average-time secondary uniqueness enforcement.</li>
 *   <li>{@link List} ({@link ArrayList}) maintained in deterministic {@link Comparator} order for safe pagination.</li>
 * </ul>
 *
 * @param <ID> primary identifier type
 * @param <T>  immutable domain entity type
 */
public final class GenericCollectionRepository<ID, T> {

    private final Class<ID> idType;
    private final Class<T> entityType;
    private final Function<T, ID> idExtractor;
    private final Function<T, ?> uniqueKeyExtractor;
    private final Comparator<T> defaultComparator;

    private final Map<ID, T> byId;
    private final Set<Object> uniqueKeys;
    private final List<T> sortedEntries;
    private final ReentrantReadWriteLock lock = new ReentrantReadWriteLock();

    public record RepositoryStats(int mapSize, int setSize, int listSize) {
        public boolean isConsistent() {
            return mapSize == setSize && setSize == listSize;
        }
    }

    public GenericCollectionRepository(
            Class<ID> idType,
            Class<T> entityType,
            Function<T, ID> idExtractor,
            Function<T, ?> uniqueKeyExtractor,
            Comparator<T> defaultComparator,
            int expectedCapacity
    ) {
        this.idType = Objects.requireNonNull(idType, "idType must not be null");
        this.entityType = Objects.requireNonNull(entityType, "entityType must not be null");
        this.idExtractor = Objects.requireNonNull(idExtractor, "idExtractor must not be null");
        this.uniqueKeyExtractor = Objects.requireNonNull(uniqueKeyExtractor, "uniqueKeyExtractor must not be null");
        this.defaultComparator = Objects.requireNonNull(defaultComparator, "defaultComparator must not be null");
        if (expectedCapacity < 0) {
            throw new ValidationException("INVALID_CAPACITY", "expectedCapacity must be >= 0.", "expectedCapacity");
        }
        int hashCapacity = computeHashCapacity(expectedCapacity);
        this.byId = new HashMap<>(hashCapacity);
        this.uniqueKeys = new HashSet<>(hashCapacity);
        this.sortedEntries = new ArrayList<>(Math.max(16, expectedCapacity));
    }

    /**
     * O(1) average lookup by typed ID.
     */
    public Optional<T> findById(ID id) {
        if (id == null) {
            throw new ValidationException("NULL_ID", "Lookup ID must not be null.", "id");
        }
        if (!idType.isInstance(id)) {
            throw new ValidationException(
                    "INVALID_ID_TYPE",
                    "Expected ID of type " + idType.getSimpleName() + " but received " + id.getClass().getSimpleName() + ".",
                    "id"
            );
        }
        lock.readLock().lock();
        try {
            return Optional.ofNullable(byId.get(id));
        } finally {
            lock.readLock().unlock();
        }
    }

    /**
     * Runtime-checked lookup accepting an untyped object to prevent ClassCastException
     * when callers pass wrong-type IDs.
     */
    public Optional<T> findByRawId(Object rawId) {
        if (rawId == null) {
            throw new ValidationException("NULL_ID", "Lookup ID must not be null.", "id");
        }
        if (!idType.isInstance(rawId)) {
            throw new ValidationException(
                    "INVALID_ID_TYPE",
                    "Expected ID of type " + idType.getSimpleName() + " but received " + rawId.getClass().getSimpleName() + ".",
                    "id"
            );
        }
        return findById(idType.cast(rawId));
    }

    /**
     * O(1) average uniqueness check against the secondary Set index.
     */
    public boolean containsUniqueKey(Object key) {
        if (key == null) {
            throw new ValidationException("NULL_UNIQUE_KEY", "Unique key must not be null.", "uniqueKey");
        }
        lock.readLock().lock();
        try {
            return uniqueKeys.contains(key);
        } finally {
            lock.readLock().unlock();
        }
    }

    /**
     * Inserts a single record atomically across Map, Set, and Comparator-sorted List.
     */
    public T save(T entity) {
        validateEntity(entity);
        ID id = requireId(entity);
        Object uniqueKey = requireUniqueKey(entity);

        lock.writeLock().lock();
        try {
            ensureNotDuplicate(id, uniqueKey);
            byId.put(id, entity);
            uniqueKeys.add(uniqueKey);
            insertSorted(entity);
            return entity;
        } finally {
            lock.writeLock().unlock();
        }
    }

    /**
     * Runtime-checked insert accepting an untyped object to prevent ClassCastException.
     */
    public T saveRaw(Object rawEntity) {
        if (rawEntity == null) {
            throw new ValidationException("NULL_ENTITY", "Entity must not be null.", "entity");
        }
        if (!entityType.isInstance(rawEntity)) {
            throw new ValidationException(
                    "INVALID_ENTITY_TYPE",
                    "Expected entity of type " + entityType.getSimpleName()
                            + " but received " + rawEntity.getClass().getSimpleName() + ".",
                    "entity"
            );
        }
        return save(entityType.cast(rawEntity));
    }

    /**
     * Atomic batch insert using bulk sort (O(n log n)) rather than repeated ArrayList shifts.
     * If any item fails validation or violates uniqueness, zero items from the batch are committed.
     */
    public int saveAll(Collection<T> entities) {
        if (entities == null) {
            throw new ValidationException("NULL_BATCH", "Batch collection must not be null.", "entities");
        }
        if (entities.isEmpty()) {
            return 0;
        }

        List<T> staged = new ArrayList<>(entities.size());
        Set<ID> batchIds = new HashSet<>(computeHashCapacity(entities.size()));
        Set<Object> batchKeys = new HashSet<>(computeHashCapacity(entities.size()));

        for (T entity : entities) {
            validateEntity(entity);
            ID id = requireId(entity);
            Object key = requireUniqueKey(entity);
            if (!batchIds.add(id)) {
                throw new DuplicateRecordException(
                        "DUPLICATE_ID_IN_BATCH",
                        "Batch contains duplicate ID: " + id,
                        "id"
                );
            }
            if (!batchKeys.add(key)) {
                throw new DuplicateRecordException(
                        "DUPLICATE_KEY_IN_BATCH",
                        "Batch contains duplicate unique key: " + key,
                        "uniqueKey"
                );
            }
            staged.add(entity);
        }

        lock.writeLock().lock();
        try {
            for (T entity : staged) {
                ensureNotDuplicate(requireId(entity), requireUniqueKey(entity));
            }
            for (T entity : staged) {
                byId.put(requireId(entity), entity);
                uniqueKeys.add(requireUniqueKey(entity));
            }
            sortedEntries.addAll(staged);
            sortedEntries.sort(defaultComparator);
            return staged.size();
        } finally {
            lock.writeLock().unlock();
        }
    }

    /**
     * Atomically replaces an existing record while keeping all three indexes consistent.
     */
    public T update(ID id, T replacement) {
        if (id == null) {
            throw new ValidationException("NULL_ID", "ID must not be null.", "id");
        }
        validateEntity(replacement);
        ID replacementId = requireId(replacement);
        if (!id.equals(replacementId)) {
            throw new ValidationException("ID_MISMATCH", "Replacement entity ID must match target ID.", "id");
        }
        Object newKey = requireUniqueKey(replacement);

        lock.writeLock().lock();
        try {
            T existing = byId.get(id);
            if (existing == null) {
                throw new RecordNotFoundException("No record found with ID: " + id, "id");
            }
            Object oldKey = requireUniqueKey(existing);
            if (!oldKey.equals(newKey) && uniqueKeys.contains(newKey)) {
                throw new DuplicateRecordException(
                        "DUPLICATE_UNIQUE_KEY",
                        "Another record already uses unique key: " + newKey,
                        "uniqueKey"
                );
            }
            removeFromSorted(existing);
            byId.put(id, replacement);
            if (!oldKey.equals(newKey)) {
                uniqueKeys.remove(oldKey);
                uniqueKeys.add(newKey);
            }
            insertSorted(replacement);
            return replacement;
        } finally {
            lock.writeLock().unlock();
        }
    }

    /**
     * Deletes a record by ID across Map, Set, and sorted List.
     */
    public Optional<T> deleteById(ID id) {
        if (id == null) {
            throw new ValidationException("NULL_ID", "ID must not be null.", "id");
        }
        lock.writeLock().lock();
        try {
            T removed = byId.remove(id);
            if (removed == null) {
                return Optional.empty();
            }
            uniqueKeys.remove(requireUniqueKey(removed));
            removeFromSorted(removed);
            return Optional.of(removed);
        } finally {
            lock.writeLock().unlock();
        }
    }

    /**
     * Fast path pagination directly over the pre-sorted List view (no re-sort required).
     */
    public PageResult<T> paginateSorted(int page, int pageSize, long budgetNanos) {
        validatePaginationArgs(page, pageSize);
        long start = System.nanoTime();
        lock.readLock().lock();
        try {
            List<T> slice = sliceSafe(sortedEntries, page, pageSize);
            long total = sortedEntries.size();
            int totalPages = computeTotalPages(total, pageSize);
            long elapsed = System.nanoTime() - start;
            return new PageResult<>(slice, page, pageSize, total, totalPages, elapsed, budgetNanos, elapsed <= budgetNanos);
        } finally {
            lock.readLock().unlock();
        }
    }

    /**
     * Filters, optionally re-sorts, and safely paginates matching records.
     * Passing null for {@code sortOverride} reuses the pre-sorted order without re-sorting.
     */
    public PageResult<T> query(
            Predicate<T> filter,
            Comparator<T> sortOverride,
            int page,
            int pageSize,
            long budgetNanos
    ) {
        validatePaginationArgs(page, pageSize);
        long start = System.nanoTime();
        lock.readLock().lock();
        try {
            List<T> matches;
            if (filter == null) {
                matches = sortOverride == null ? sortedEntries : new ArrayList<>(sortedEntries);
            } else {
                matches = new ArrayList<>();
                for (T item : sortedEntries) {
                    if (filter.test(item)) {
                        matches.add(item);
                    }
                }
            }

            if (sortOverride != null && matches.size() > 1) {
                matches.sort(sortOverride);
            }

            List<T> slice = sliceSafe(matches, page, pageSize);
            long total = matches.size();
            int totalPages = computeTotalPages(total, pageSize);
            long elapsed = System.nanoTime() - start;
            return new PageResult<>(slice, page, pageSize, total, totalPages, elapsed, budgetNanos, elapsed <= budgetNanos);
        } finally {
            lock.readLock().unlock();
        }
    }

    /**
     * Returns an unmodifiable snapshot of the sorted list.
     */
    public List<T> findAllSorted() {
        lock.readLock().lock();
        try {
            return List.copyOf(sortedEntries);
        } finally {
            lock.readLock().unlock();
        }
    }

    public int count() {
        lock.readLock().lock();
        try {
            return byId.size();
        } finally {
            lock.readLock().unlock();
        }
    }

    public boolean isEmpty() {
        lock.readLock().lock();
        try {
            return byId.isEmpty();
        } finally {
            lock.readLock().unlock();
        }
    }

    public void clear() {
        lock.writeLock().lock();
        try {
            byId.clear();
            uniqueKeys.clear();
            sortedEntries.clear();
        } finally {
            lock.writeLock().unlock();
        }
    }

    public RepositoryStats getStats() {
        lock.readLock().lock();
        try {
            return new RepositoryStats(byId.size(), uniqueKeys.size(), sortedEntries.size());
        } finally {
            lock.readLock().unlock();
        }
    }

    private void ensureNotDuplicate(ID id, Object uniqueKey) {
        if (byId.containsKey(id)) {
            throw new DuplicateRecordException("DUPLICATE_ID", "Record already exists with ID: " + id, "id");
        }
        if (uniqueKeys.contains(uniqueKey)) {
            throw new DuplicateRecordException(
                    "DUPLICATE_UNIQUE_KEY",
                    "Record already exists with unique key: " + uniqueKey,
                    "uniqueKey"
            );
        }
    }

    private void insertSorted(T entity) {
        int index = Collections.binarySearch(sortedEntries, entity, defaultComparator);
        int insertionPoint = index >= 0 ? index : -(index + 1);
        sortedEntries.add(insertionPoint, entity);
    }

    private void removeFromSorted(T target) {
        int index = Collections.binarySearch(sortedEntries, target, defaultComparator);
        if (index >= 0) {
            if (Objects.equals(sortedEntries.get(index), target)) {
                sortedEntries.remove(index);
                return;
            }
            // Handle rare ties where Comparator returns 0 for distinct records.
            for (int i = index - 1; i >= 0 && defaultComparator.compare(sortedEntries.get(i), target) == 0; i--) {
                if (Objects.equals(sortedEntries.get(i), target)) {
                    sortedEntries.remove(i);
                    return;
                }
            }
            for (int i = index + 1; i < sortedEntries.size() && defaultComparator.compare(sortedEntries.get(i), target) == 0; i++) {
                if (Objects.equals(sortedEntries.get(i), target)) {
                    sortedEntries.remove(i);
                    return;
                }
            }
        }
        // Defensive fallback (should not be reached when Comparator is consistent).
        sortedEntries.remove(target);
    }

    private void validateEntity(T entity) {
        if (entity == null) {
            throw new ValidationException("NULL_ENTITY", "Entity must not be null.", "entity");
        }
        if (!entityType.isInstance(entity)) {
            throw new ValidationException(
                    "INVALID_ENTITY_TYPE",
                    "Expected entity of type " + entityType.getSimpleName()
                            + " but received " + entity.getClass().getSimpleName() + ".",
                    "entity"
            );
        }
    }

    private ID requireId(T entity) {
        ID id = idExtractor.apply(entity);
        if (id == null) {
            throw new ValidationException("NULL_ID", "Extracted entity ID must not be null.", "id");
        }
        if (!idType.isInstance(id)) {
            throw new ValidationException(
                    "INVALID_ID_TYPE",
                    "Extracted ID must be of type " + idType.getSimpleName() + ".",
                    "id"
            );
        }
        return id;
    }

    private Object requireUniqueKey(T entity) {
        Object key = uniqueKeyExtractor.apply(entity);
        if (key == null) {
            throw new ValidationException("NULL_UNIQUE_KEY", "Extracted unique key must not be null.", "uniqueKey");
        }
        return key;
    }

    private static void validatePaginationArgs(int page, int pageSize) {
        if (page < 1) {
            throw new ValidationException("INVALID_PAGE", "page must be >= 1.", "page");
        }
        if (pageSize < 1) {
            throw new ValidationException("INVALID_PAGE_SIZE", "pageSize must be >= 1.", "pageSize");
        }
    }

    private static <E> List<E> sliceSafe(List<E> source, int page, int pageSize) {
        int total = source.size();
        if (total == 0) {
            return List.of();
        }
        long startLong = (long) (page - 1) * pageSize;
        if (startLong >= total) {
            return List.of();
        }
        int start = (int) startLong;
        int end = (int) Math.min((long) start + pageSize, total);
        return List.copyOf(source.subList(start, end));
    }

    private static int computeTotalPages(long totalItems, int pageSize) {
        if (totalItems == 0L) {
            return 0;
        }
        return (int) ((totalItems + pageSize - 1L) / pageSize);
    }

    private static int computeHashCapacity(int expectedElements) {
        if (expectedElements <= 0) {
            return 16;
        }
        long scaled = (long) Math.ceil(expectedElements / 0.75) + 1L;
        return (int) Math.min(scaled, Integer.MAX_VALUE / 2);
    }
}
