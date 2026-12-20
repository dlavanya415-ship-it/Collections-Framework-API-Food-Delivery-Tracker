/**
 * TypeScript mirror of the Java 21 GenericCollectionRepository<ID, T>,
 * TrackerConfig, InputValidator, DeliveryDatasetSeeder, and BenchmarkRunner
 * so the web explorer executes real 30,000-record Map / Set / Comparator-sorted
 * List operations directly in the browser.
 */

export type DeliveryStatus =
  | 'PENDING'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export type SortOption =
  | 'CREATED_DESC'
  | 'AMOUNT_DESC'
  | 'ETA_ASC'
  | 'RATING_DESC';

export interface TrackerConfig {
  datasetSize: number;
  randomSeed: number;
  maxQueryLength: number;
  defaultPageSize: number;
  maxPageSize: number;
  warmupIterations: number;
  measuredIterations: number;
  seedBudgetMs: number;
  lookupByIdBudgetMs: number;
  duplicateCheckBudgetMs: number;
  paginateSortedBudgetMs: number;
  filterAndSortBudgetMs: number;
}

export interface DeliveryRecord {
  id: string;
  trackingCode: string;
  restaurantName: string;
  cuisine: string;
  customerName: string;
  zone: string;
  status: DeliveryStatus;
  amountCents: number;
  etaMinutes: number;
  rating: number;
  createdAtMs: number;
  createdAtIso: string;
}

export interface DeliveryQuery {
  searchTerm?: string;
  status?: DeliveryStatus | 'ALL';
  zone?: string;
  cuisine?: string;
  minAmountCents?: number | null;
  maxAmountCents?: number | null;
  sortBy: SortOption;
  page: number;
  pageSize: number;
}

export interface ApiError {
  code: string;
  message: string;
  field: string | null;
  timestamp: string;
}

export interface PageResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  durationMs: number;
  budgetMs: number;
  withinBudget: boolean;
  usedFastPath: boolean;
}

export type OperationResult<T> =
  | {
      ok: true;
      value: T;
      durationMs: number;
      budgetMs: number;
      withinBudget: boolean;
    }
  | {
      ok: false;
      error: ApiError;
      durationMs: number;
    };

export interface RepositoryStats {
  mapSize: number;
  setSize: number;
  listSize: number;
  isConsistent: boolean;
}

export interface BenchmarkMetric {
  operation: string;
  structure: string;
  iterations: number;
  minMs: number;
  avgMs: number;
  p95Ms: number;
  maxMs: number;
  budgetMs: number;
  withinBudget: boolean;
}

export const STATUS_LABELS: Record<DeliveryStatus, string> = {
  PENDING: 'Pending',
  PREPARING: 'Preparing',
  OUT_FOR_DELIVERY: 'Out for Delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};

export const SORT_LABELS: Record<SortOption, string> = {
  CREATED_DESC: 'Newest first',
  AMOUNT_DESC: 'Highest amount',
  ETA_ASC: 'Fastest ETA',
  RATING_DESC: 'Highest rating',
};

export const ZONES = [
  'Downtown',
  'Midtown',
  'Riverside',
  'Harborfront',
  'Eastside',
  'West End',
  'University',
  'North Hills',
] as const;

const RESTAURANTS = [
  'Harbor Noodle Bar',
  'Cedar Oven Pizza',
  'Saffron Table',
  'Maple Street Tacos',
  'Copper Kettle Curry',
  'Pinehurst Sushi',
  'Market Square Bistro',
  'Canal Side Ramen',
  'Redwood Smokehouse',
  'Northgate Dumplings',
  'Olive Grove Kitchen',
  'Union Burger Co.',
  'Linden Bakery Cafe',
  'Westside Pho House',
  'Alder Grill & Greens',
  'Dockyard Seafood',
] as const;

const CUISINES = [
  'Japanese',
  'Italian',
  'Indian',
  'Mexican',
  'Indian',
  'Japanese',
  'American',
  'Japanese',
  'BBQ',
  'Chinese',
  'Mediterranean',
  'American',
  'Bakery',
  'Vietnamese',
  'Healthy',
  'Seafood',
] as const;

const FIRST_NAMES = [
  'Elena', 'Marcus', 'Priya', 'Daniel', 'Mei', 'Noah', 'Sofia', 'Liam',
  'Hannah', 'Omar', 'Claire', 'Devon', 'Aria', 'Julian', 'Nadia', 'Ethan',
] as const;

const LAST_NAMES = [
  'Patel', 'Brooks', 'Chen', 'Rivera', 'Kim', 'Okafor', 'Bennett', 'Singh',
  'Torres', 'Hayes', 'Nakamura', 'Foster', 'Alvarez', 'Grant', 'Cho', 'Morgan',
] as const;

const WEIGHTED_STATUSES: DeliveryStatus[] = [
  'DELIVERED', 'DELIVERED', 'DELIVERED', 'DELIVERED', 'DELIVERED',
  'OUT_FOR_DELIVERY', 'OUT_FOR_DELIVERY',
  'PREPARING', 'PREPARING',
  'PENDING',
  'CANCELLED',
];

const ANCHOR_EPOCH_MS = Date.parse('2026-12-19T20:00:00Z');

export const DEFAULT_CONFIG: TrackerConfig = {
  datasetSize: 30000,
  randomSeed: 20261219,
  maxQueryLength: 80,
  defaultPageSize: 25,
  maxPageSize: 200,
  warmupIterations: 3,
  measuredIterations: 25,
  seedBudgetMs: 2000,
  lookupByIdBudgetMs: 0.25,
  duplicateCheckBudgetMs: 0.25,
  paginateSortedBudgetMs: 15,
  filterAndSortBudgetMs: 120,
};

export function parsePropertiesConfig(raw: string): TrackerConfig {
  const map = new Map<string, string>();
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx > 0) {
      map.set(trimmed.slice(0, idx).trim(), trimmed.slice(idx + 1).trim());
    }
  }
  const intOf = (k: string, fallback: number) => {
    const v = Number(map.get(k));
    return Number.isFinite(v) && v > 0 ? v : fallback;
  };
  return {
    datasetSize: intOf('tracker.dataset.size', DEFAULT_CONFIG.datasetSize),
    randomSeed: intOf('tracker.dataset.randomSeed', DEFAULT_CONFIG.randomSeed),
    maxQueryLength: intOf('tracker.query.maxLength', DEFAULT_CONFIG.maxQueryLength),
    defaultPageSize: intOf('tracker.pagination.defaultPageSize', DEFAULT_CONFIG.defaultPageSize),
    maxPageSize: intOf('tracker.pagination.maxPageSize', DEFAULT_CONFIG.maxPageSize),
    warmupIterations: intOf('tracker.benchmark.warmupIterations', DEFAULT_CONFIG.warmupIterations),
    measuredIterations: intOf('tracker.benchmark.measuredIterations', DEFAULT_CONFIG.measuredIterations),
    seedBudgetMs: intOf('tracker.budget.seedMs', DEFAULT_CONFIG.seedBudgetMs),
    lookupByIdBudgetMs: intOf('tracker.budget.lookupByIdMicros', 250) / 1000,
    duplicateCheckBudgetMs: intOf('tracker.budget.duplicateCheckMicros', 250) / 1000,
    paginateSortedBudgetMs: intOf('tracker.budget.paginateSortedMs', DEFAULT_CONFIG.paginateSortedBudgetMs),
    filterAndSortBudgetMs: intOf('tracker.budget.filterAndSortMs', DEFAULT_CONFIG.filterAndSortBudgetMs),
  };
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function compareByCreatedDescThenId(a: DeliveryRecord, b: DeliveryRecord): number {
  if (a.createdAtMs !== b.createdAtMs) return b.createdAtMs - a.createdAtMs;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

const COMPARATORS: Record<SortOption, (a: DeliveryRecord, b: DeliveryRecord) => number> = {
  CREATED_DESC: compareByCreatedDescThenId,
  AMOUNT_DESC: (a, b) =>
    a.amountCents !== b.amountCents ? b.amountCents - a.amountCents : a.id.localeCompare(b.id),
  ETA_ASC: (a, b) =>
    a.etaMinutes !== b.etaMinutes ? a.etaMinutes - b.etaMinutes : a.id.localeCompare(b.id),
  RATING_DESC: (a, b) =>
    a.rating !== b.rating ? b.rating - a.rating : a.id.localeCompare(b.id),
};

export function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function formatDurationMs(ms: number): string {
  if (ms < 0.01) return `${(ms * 1000).toFixed(1)} µs`;
  if (ms < 1) return `${ms.toFixed(3)} ms`;
  return `${ms.toFixed(2)} ms`;
}

export function generateDeliveryRecords(count: number, seed: number): DeliveryRecord[] {
  const rand = mulberry32(seed);
  const out = new Array<DeliveryRecord>(count);
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

  for (let i = 1; i <= count; i++) {
    const restIdx = Math.floor(rand() * RESTAURANTS.length);
    const id = `ORD-${String(i).padStart(6, '0')}`;
    const letter = String.fromCharCode(65 + (i % 26));
    const trackingCode = `TRK-${String(i).padStart(6, '0')}-${letter}`;
    const status = WEIGHTED_STATUSES[Math.floor(rand() * WEIGHTED_STATUSES.length)];
    const amountCents = 850 + Math.floor(rand() * 8400);
    const etaMinutes =
      status === 'DELIVERED' || status === 'CANCELLED' ? 0 : 8 + Math.floor(rand() * 52);
    const rating = Math.round((3.4 + rand() * 1.6) * 10) / 10;
    const createdAtMs = ANCHOR_EPOCH_MS - Math.floor(rand() * thirtyDaysMs);
    const customerName = `${FIRST_NAMES[Math.floor(rand() * FIRST_NAMES.length)]} ${LAST_NAMES[Math.floor(rand() * LAST_NAMES.length)]}`;
    const zone = ZONES[Math.floor(rand() * ZONES.length)];

    out[i - 1] = {
      id,
      trackingCode,
      restaurantName: RESTAURANTS[restIdx],
      cuisine: CUISINES[restIdx],
      customerName,
      zone,
      status,
      amountCents,
      etaMinutes,
      rating,
      createdAtMs,
      createdAtIso: new Date(createdAtMs).toISOString(),
    };
  }
  return out;
}

class ValidationFailure extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly field: string | null
  ) {
    super(message);
  }
}

function hasControlChar(str: string): boolean {
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

export class MirrorTrackerService {
  private readonly byId = new Map<string, DeliveryRecord>();
  private readonly uniqueKeys = new Set<string>();
  private sortedEntries: DeliveryRecord[] = [];
  public lastSeedDurationMs = 0;

  constructor(public readonly config: TrackerConfig) {}

  getStats(): RepositoryStats {
    const mapSize = this.byId.size;
    const setSize = this.uniqueKeys.size;
    const listSize = this.sortedEntries.length;
    return {
      mapSize,
      setSize,
      listSize,
      isConsistent: mapSize === setSize && setSize === listSize,
    };
  }

  clear(): void {
    this.byId.clear();
    this.uniqueKeys.clear();
    this.sortedEntries = [];
  }

  seedDefault(): OperationResult<number> {
    const start = performance.now();
    const records = generateDeliveryRecords(this.config.datasetSize, this.config.randomSeed);
    this.clear();
    for (const r of records) {
      this.byId.set(r.id, r);
      this.uniqueKeys.add(r.trackingCode.toUpperCase());
    }
    this.sortedEntries = records.slice().sort(compareByCreatedDescThenId);
    const durationMs = performance.now() - start;
    this.lastSeedDurationMs = durationMs;
    return {
      ok: true,
      value: this.byId.size,
      durationMs,
      budgetMs: this.config.seedBudgetMs,
      withinBudget: durationMs <= this.config.seedBudgetMs,
    };
  }

  findByRawId(rawId: unknown): OperationResult<DeliveryRecord | null> {
    const start = performance.now();
    try {
      if (rawId === null || rawId === undefined) {
        throw new ValidationFailure('NULL_ID', 'Lookup ID must not be null.', 'id');
      }
      if (typeof rawId !== 'string') {
        throw new ValidationFailure(
          'INVALID_ID_TYPE',
          `Expected ID of type String but received ${typeof rawId}.`,
          'id'
        );
      }
      if (hasControlChar(rawId)) {
        throw new ValidationFailure('CONTROL_CHARACTER_REJECTED', 'id contains forbidden control characters.', 'id');
      }
      const trimmed = rawId.trim();
      if (!trimmed) {
        throw new ValidationFailure('BLANK_ID', 'Order ID must not be blank.', 'id');
      }
      if (trimmed.length > this.config.maxQueryLength) {
        throw new ValidationFailure(
          'ID_TOO_LONG',
          `Order ID length exceeds max allowed length of ${this.config.maxQueryLength}.`,
          'id'
        );
      }
      const found = this.byId.get(trimmed) ?? null;
      const durationMs = performance.now() - start;
      return {
        ok: true,
        value: found,
        durationMs,
        budgetMs: this.config.lookupByIdBudgetMs,
        withinBudget: durationMs <= this.config.lookupByIdBudgetMs,
      };
    } catch (err) {
      return this.fail(err, start);
    }
  }

  isTrackingCodeTaken(rawKey: unknown): OperationResult<boolean> {
    const start = performance.now();
    try {
      if (typeof rawKey !== 'string') {
        throw new ValidationFailure('INVALID_KEY_TYPE', 'Tracking code must be a string.', 'trackingCode');
      }
      if (hasControlChar(rawKey)) {
        throw new ValidationFailure('CONTROL_CHARACTER_REJECTED', 'trackingCode contains forbidden control characters.', 'trackingCode');
      }
      const normalized = rawKey.trim().toUpperCase();
      if (!normalized) {
        throw new ValidationFailure('BLANK_TRACKING_CODE', 'Tracking code must not be blank.', 'trackingCode');
      }
      const exists = this.uniqueKeys.has(normalized);
      const durationMs = performance.now() - start;
      return {
        ok: true,
        value: exists,
        durationMs,
        budgetMs: this.config.duplicateCheckBudgetMs,
        withinBudget: durationMs <= this.config.duplicateCheckBudgetMs,
      };
    } catch (err) {
      return this.fail(err, start);
    }
  }

  createOrder(record: DeliveryRecord): OperationResult<DeliveryRecord> {
    const start = performance.now();
    try {
      if (!record || typeof record !== 'object') {
        throw new ValidationFailure('INVALID_ENTITY_TYPE', 'Expected DeliveryRecord object.', 'entity');
      }
      if (hasControlChar(record.id) || hasControlChar(record.trackingCode) || hasControlChar(record.restaurantName)) {
        throw new ValidationFailure('CONTROL_CHARACTER_REJECTED', 'Record fields contain control characters.', 'entity');
      }
      if (!record.id.trim() || !record.trackingCode.trim() || !record.restaurantName.trim()) {
        throw new ValidationFailure('BLANK_FIELD', 'ID, tracking code, and restaurant are required.', 'entity');
      }
      const normId = record.id.trim();
      const normKey = record.trackingCode.trim().toUpperCase();
      if (this.byId.has(normId)) {
        throw new ValidationFailure('DUPLICATE_ID', `Record already exists with ID: ${normId}`, 'id');
      }
      if (this.uniqueKeys.has(normKey)) {
        throw new ValidationFailure(
          'DUPLICATE_UNIQUE_KEY',
          `Record already exists with unique key: ${normKey}`,
          'uniqueKey'
        );
      }
      const stored: DeliveryRecord = { ...record, id: normId, trackingCode: normKey };
      this.byId.set(normId, stored);
      this.uniqueKeys.add(normKey);
      // Binary search insertion to mirror Collections.binarySearch in Java
      let lo = 0;
      let hi = this.sortedEntries.length;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (compareByCreatedDescThenId(this.sortedEntries[mid], stored) < 0) {
          lo = mid + 1;
        } else {
          hi = mid;
        }
      }
      this.sortedEntries.splice(lo, 0, stored);
      const durationMs = performance.now() - start;
      return {
        ok: true,
        value: stored,
        durationMs,
        budgetMs: this.config.duplicateCheckBudgetMs,
        withinBudget: durationMs <= this.config.duplicateCheckBudgetMs,
      };
    } catch (err) {
      return this.fail(err, start);
    }
  }

  search(query: DeliveryQuery): OperationResult<PageResult<DeliveryRecord>> {
    const start = performance.now();
    try {
      const term = query.searchTerm ?? '';
      if (hasControlChar(term)) {
        throw new ValidationFailure(
          'CONTROL_CHARACTER_REJECTED',
          'searchTerm contains forbidden control characters.',
          'searchTerm'
        );
      }
      const trimmedTerm = term.trim();
      if (trimmedTerm.length > this.config.maxQueryLength) {
        throw new ValidationFailure(
          'QUERY_TOO_LONG',
          `Query exceeds maxQueryLength of ${this.config.maxQueryLength} characters.`,
          'searchTerm'
        );
      }
      if (!Number.isInteger(query.page) || query.page < 1) {
        throw new ValidationFailure('INVALID_PAGE', `Page must be >= 1 (received ${query.page}).`, 'page');
      }
      if (!Number.isInteger(query.pageSize) || query.pageSize < 1 || query.pageSize > this.config.maxPageSize) {
        throw new ValidationFailure(
          'INVALID_PAGE_SIZE',
          `pageSize must be in [1, ${this.config.maxPageSize}] (received ${query.pageSize}).`,
          'pageSize'
        );
      }
      const minCents = query.minAmountCents ?? null;
      const maxCents = query.maxAmountCents ?? null;
      if (minCents !== null && (minCents < 0 || minCents > 5000000)) {
        throw new ValidationFailure('INVALID_MIN_AMOUNT', 'minAmountCents must be in [0, 5000000].', 'minAmountCents');
      }
      if (maxCents !== null && (maxCents < 0 || maxCents > 5000000)) {
        throw new ValidationFailure('INVALID_MAX_AMOUNT', 'maxAmountCents must be in [0, 5000000].', 'maxAmountCents');
      }
      if (minCents !== null && maxCents !== null && minCents > maxCents) {
        throw new ValidationFailure(
          'INVALID_AMOUNT_RANGE',
          `minAmountCents (${minCents}) must not exceed maxAmountCents (${maxCents}).`,
          'amountRange'
        );
      }

      const lowerTerm = trimmedTerm.toLowerCase();
      const statusFilter = query.status && query.status !== 'ALL' ? query.status : null;
      const zoneFilter = query.zone && query.zone !== 'ALL' ? query.zone : null;
      const hasFilters = Boolean(lowerTerm || statusFilter || zoneFilter || minCents !== null || maxCents !== null);
      const useFastPath = !hasFilters && query.sortBy === 'CREATED_DESC';

      let matches: DeliveryRecord[];
      if (useFastPath) {
        matches = this.sortedEntries;
      } else {
        matches = [];
        for (let i = 0; i < this.sortedEntries.length; i++) {
          const r = this.sortedEntries[i];
          if (statusFilter && r.status !== statusFilter) continue;
          if (zoneFilter && r.zone !== zoneFilter) continue;
          if (minCents !== null && r.amountCents < minCents) continue;
          if (maxCents !== null && r.amountCents > maxCents) continue;
          if (lowerTerm) {
            const hit =
              r.id.toLowerCase().includes(lowerTerm) ||
              r.trackingCode.toLowerCase().includes(lowerTerm) ||
              r.restaurantName.toLowerCase().includes(lowerTerm) ||
              r.cuisine.toLowerCase().includes(lowerTerm) ||
              r.customerName.toLowerCase().includes(lowerTerm) ||
              r.zone.toLowerCase().includes(lowerTerm);
            if (!hit) continue;
          }
          matches.push(r);
        }
        if (query.sortBy !== 'CREATED_DESC' && matches.length > 1) {
          matches.sort(COMPARATORS[query.sortBy]);
        }
      }

      const totalItems = matches.length;
      const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / query.pageSize);
      const startIdx = (query.page - 1) * query.pageSize;
      const items =
        startIdx >= totalItems || startIdx < 0
          ? []
          : matches.slice(startIdx, Math.min(startIdx + query.pageSize, totalItems));

      const durationMs = performance.now() - start;
      const budgetMs = useFastPath ? this.config.paginateSortedBudgetMs : this.config.filterAndSortBudgetMs;
      return {
        ok: true,
        value: {
          items,
          page: query.page,
          pageSize: query.pageSize,
          totalItems,
          totalPages,
          durationMs,
          budgetMs,
          withinBudget: durationMs <= budgetMs,
          usedFastPath: useFastPath,
        },
        durationMs,
        budgetMs,
        withinBudget: durationMs <= budgetMs,
      };
    } catch (err) {
      return this.fail(err, start);
    }
  }

  runBenchmarks(): BenchmarkMetric[] {
    const cfg = this.config;
    const summarize = (
      operation: string,
      structure: string,
      samples: number[],
      budgetMs: number
    ): BenchmarkMetric => {
      const sorted = samples.slice().sort((a, b) => a - b);
      const sum = sorted.reduce((acc, v) => acc + v, 0);
      const p95Idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * 0.95) - 1));
      return {
        operation,
        structure,
        iterations: sorted.length,
        minMs: sorted[0],
        avgMs: sum / sorted.length,
        p95Ms: sorted[p95Idx],
        maxMs: sorted[sorted.length - 1],
        budgetMs,
        withinBudget: sorted[p95Idx] <= budgetMs,
      };
    };

    const seedSamples: number[] = [];
    for (let i = 0; i < 3; i++) {
      seedSamples.push(this.seedDefault().durationMs);
    }

    const measured = cfg.measuredIterations;
    const lookupSamples: number[] = [];
    const dupSamples: number[] = [];
    const pageSamples: number[] = [];
    const filterSamples: number[] = [];

    for (let i = 0; i < measured; i++) {
      const idNum = 1 + ((i * 1193) % cfg.datasetSize);
      lookupSamples.push(this.findByRawId(`ORD-${String(idNum).padStart(6, '0')}`).durationMs);

      const keyNum = 1 + ((i * 1013) % cfg.datasetSize);
      const key = `TRK-${String(keyNum).padStart(6, '0')}-${String.fromCharCode(65 + (keyNum % 26))}`;
      dupSamples.push(this.isTrackingCodeTaken(key).durationMs);

      const targetPage = 1 + ((i * 47) % Math.max(1, Math.floor(cfg.datasetSize / 25)));
      pageSamples.push(
        this.search({ page: targetPage, pageSize: 25, sortBy: 'CREATED_DESC' }).durationMs
      );

      filterSamples.push(
        this.search({
          searchTerm: i % 2 === 0 ? 'sushi' : 'noodle',
          zone: i % 3 === 0 ? 'Downtown' : 'ALL',
          minAmountCents: 1500,
          maxAmountCents: 7000,
          sortBy: 'AMOUNT_DESC',
          page: 1,
          pageSize: 25,
        }).durationMs
      );
    }

    return [
      summarize(`Seed ${cfg.datasetSize.toLocaleString()} records`, 'Map + Set + sorted Array', seedSamples, cfg.seedBudgetMs),
      summarize('Lookup by ID (O(1))', 'Map<string, DeliveryRecord>', lookupSamples, cfg.lookupByIdBudgetMs),
      summarize('Duplicate key check', 'Set<string>', dupSamples, cfg.duplicateCheckBudgetMs),
      summarize('Paginate pre-sorted', 'Comparator-sorted Array', pageSamples, cfg.paginateSortedBudgetMs),
      summarize('Filter + re-sort + page', 'Scan + sort + slice', filterSamples, cfg.filterAndSortBudgetMs),
    ];
  }

  private fail<T>(err: unknown, start: number): OperationResult<T> {
    const durationMs = performance.now() - start;
    if (err instanceof ValidationFailure) {
      return {
        ok: false,
        durationMs,
        error: {
          code: err.code,
          message: err.message,
          field: err.field,
          timestamp: new Date().toISOString(),
        },
      };
    }
    return {
      ok: false,
      durationMs,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Operation could not be completed safely.',
        field: null,
        timestamp: new Date().toISOString(),
      },
    };
  }
}
