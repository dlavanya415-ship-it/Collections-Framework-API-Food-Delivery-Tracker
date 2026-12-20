# Food Delivery Tracker — Level 18 Collections Framework API

A production-ready **Java 21 + Maven** implementation of a Food Delivery Tracker built on the core Java Collections Framework (`Map`, `Set`, and `Comparator`-sorted `List`), with zero third-party runtime dependencies, JUnit 5 automated tests, GitHub Actions CI (`on: push`), and a one-command `./run.sh` workflow.

An interactive browser-based companion explorer is also included in this repository so you can inspect the 30,000-record dataset semantics, run client-side mirror benchmarks, browse/copy files, and download the complete Java/Maven project as a `.zip`.

---

## Architecture Overview

`GenericCollectionRepository<ID, T>` synchronizes three core collections behind a `ReentrantReadWriteLock`:

| Structure | Implementation | Responsibility | Complexity (Avg) |
| --- | --- | --- | --- |
| `Map<ID, T>` | Pre-sized `HashMap` | Primary ID lookup & ID uniqueness | `O(1)` get / put / remove |
| `Set<Object>` | Pre-sized `HashSet` | Secondary uniqueness enforcement (normalized `trackingCode`) | `O(1)` contains / add / remove |
| `List<T>` | Pre-sized `ArrayList` | Deterministic `Comparator` order for safe fast-path pagination | `O(1)` slice, `O(log n)` position search, `O(n log n)` bulk `saveAll` |

Runtime type tokens (`Class<ID>`, `Class<T>`) guard `findByRawId(Object)` and `saveRaw(Object)` so wrong-type calls return typed `ValidationException` / `ApiError` responses instead of crashing with `ClassCastException`.

---

## Configuration (`src/main/resources/application.properties`)

All operational limits and performance budgets are loaded and validated at startup by `TrackerConfig`:

```properties
tracker.dataset.size=30000
tracker.dataset.randomSeed=20261219
tracker.query.maxLength=80
tracker.pagination.defaultPageSize=25
tracker.pagination.maxPageSize=200
tracker.benchmark.warmupIterations=3
tracker.benchmark.measuredIterations=25
tracker.budget.seedMs=2000
tracker.budget.lookupByIdMicros=250
tracker.budget.duplicateCheckMicros=250
tracker.budget.paginateSortedMs=15
tracker.budget.filterAndSortMs=120
```

---

## Quickstart

### One-command build, test, and run

```bash
chmod +x run.sh
./run.sh
```

`run.sh` verifies Java 21+ and Maven, executes `mvn -B clean test package`, and runs the packaged JAR with `--demo --benchmark`.

### CLI flags

```bash
java -jar target/food-delivery-tracker-1.0.0.jar --demo
java -jar target/food-delivery-tracker-1.0.0.jar --benchmark
java -jar target/food-delivery-tracker-1.0.0.jar --lookup ORD-015000
java -jar target/food-delivery-tracker-1.0.0.jar --query ramen --status OUT_FOR_DELIVERY --sort AMOUNT_DESC --page 1 --size 10
```

---

## Measured Timings & Performance Budgets

> **Environment Disclosure**: The automated generation sandbox does not have a JDK or Maven installed, so the JVM `System.nanoTime()` column below is intentionally left unfabricated until `./run.sh` or the GitHub Actions workflow (`on: push`) executes on a Java 21 host.

| Operation | Collection Structure | Budget (`application.properties`) | Measured Avg (ms) | Measured P95 (ms) |
| --- | --- | ---: | ---: | ---: |
| Seed 30,000 records | `HashMap` + `HashSet` + bulk-sorted `ArrayList` | `2000.0000` | Run `./run.sh` | Run `./run.sh` |
| Lookup by ID (`O(1)`) | `HashMap<String, DeliveryRecord>` | `0.2500` | Run `./run.sh` | Run `./run.sh` |
| Duplicate key check | `HashSet<Object>` | `0.2500` | Run `./run.sh` | Run `./run.sh` |
| Paginate pre-sorted | `Comparator`-sorted `ArrayList` | `15.0000` | Run `./run.sh` | Run `./run.sh` |
| Filter + re-sort + page | Scan + TimSort + slice | `120.0000` | Run `./run.sh` | Run `./run.sh` |

When executed on Java 21, `BenchmarkRunner` prints exact `System.nanoTime()` min/avg/p95/max results and `DeliveryBenchmarkTest` fails the build if any P95 exceeds its configured budget.

---

## Design Notes

1. **Atomic multi-index consistency**: Every write (`save`, `saveAll`, `update`, `deleteById`) holds the write lock so `byId.size() == uniqueKeys.size() == sortedEntries.size()` is always preserved. `saveAll` stages and validates the entire batch before mutating any collection, eliminating partial-write corruption.
2. **Bulk sort vs. incremental shift**: Single inserts use `Collections.binarySearch` for insertion positioning. Batch seeding uses `sortedEntries.addAll(staged)` followed by a single TimSort pass (`O(n log n)`) to avoid `O(n^2)` array shifts across 30,000 records.
3. **Deterministic tie-breaking Comparators**: Every `Comparator<DeliveryRecord>` (`BY_CREATED_DESC_THEN_ID`, `BY_AMOUNT_DESC_THEN_ID`, `BY_ETA_ASC_THEN_ID`, `BY_RATING_DESC_THEN_ID`) appends `thenComparing(DeliveryRecord::id)` so page boundaries never jitter when timestamps or amounts collide.
4. **Defensive immutability**: Domain records use Java 21 `record` types; `PageResult.items()` and `findAllSorted()` return `List.copyOf(...)` snapshots so callers cannot corrupt internal ordering.
5. **Non-crashing API envelope**: `DeliveryTrackerService` wraps execution in the sealed `OperationResult<T>` (`Success` / `Failure`) carrying structured `ApiError` records and `System.nanoTime()` durations.

---

## Security Check

| Control | Status | Implementation |
| --- | --- | --- |
| Upfront input validation | Implemented | `InputValidator` checks null/blank values, max query length (`80`), max page size (`200`), and amount range `[0, 5000000]` before touching the repository. |
| Control character rejection | Implemented | Rejects ASCII `< 0x20` and `0x7F` (including null bytes and log-injection newlines) across IDs, tracking codes, search terms, and filter labels. |
| Integer overflow protection | Implemented | `Math.multiplyExact` guards `(page - 1) * pageSize` offset arithmetic; `sliceSafe` uses `long` bounds checks. |
| Runtime type safety | Implemented | `Class<ID>` and `Class<T>` tokens catch wrong-type objects and return `INVALID_ID_TYPE` / `INVALID_ENTITY_TYPE` without throwing `ClassCastException`. |
| Allow-listed sort & status keys | Implemented | `SortOption.parseStrict` and `DeliveryStatus.parseStrict` reject arbitrary strings; no reflection or dynamic expressions. |
| Safe error responses | Implemented | `DeliveryTrackerService` catches unexpected runtime exceptions and returns generic `INTERNAL_ERROR` payloads without stack traces or internal paths. |
| Supply-chain surface | Minimal | Zero third-party runtime dependencies in `pom.xml`; only JUnit Jupiter (`test` scope). |
| CI least privilege | Implemented | `.github/workflows/ci.yml` sets `permissions: contents: read` and runs `mvn -B clean verify` on every push. |

---

## Trade-offs Report

| Decision | Benefit | Trade-off / Cost | When to Upgrade |
| --- | --- | --- | --- |
| Three synchronized collections (`Map`, `Set`, `List`) | Instant `O(1)` lookup & uniqueness check plus zero-sort default pagination | ~3x reference overhead (~1.2–2 MB extra references for 30k records) and extra bookkeeping on writes | Move to an embedded index or relational DB when exceeding ~1M records or requiring durability |
| `ArrayList` for sorted entries | Cache-friendly contiguous memory and `O(1)` random-access pagination slicing | Single-record insert/delete shifts elements in `O(n)` (~15k refs avg) | Switch to `TreeSet`/`SkipList` or batched write buffer if write throughput dominates reads |
| Full scan + TimSort for ad-hoc filtered queries | Zero extra index maintenance and simple, predictable code | `O(n)` CPU scan on every filtered query across 30k rows | Add secondary `Map<DeliveryStatus, List<...>>` or inverted index if p95 exceeds budget |
| `ReentrantReadWriteLock` | Concurrent readers without blocking; simple deadlock-free locking | Write-heavy contention blocks readers during updates | Partition locks or use persistent copy-on-write snapshots under extreme concurrency |
| In-memory deterministic seed | Zero external infra; repeatable CI benchmarks | Data resets on process exit | Back the repository interface with PostgreSQL/Redis for multi-instance production persistence |
