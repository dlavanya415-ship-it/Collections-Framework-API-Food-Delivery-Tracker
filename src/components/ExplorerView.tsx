import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Search, X } from 'lucide-react';
import {
  DeliveryRecord,
  DeliveryStatus,
  MirrorTrackerService,
  OperationResult,
  PageResult,
  SORT_LABELS,
  STATUS_LABELS,
  SortOption,
  ZONES,
  formatCents,
  formatDurationMs,
} from '../lib/trackerMirror';

interface ExplorerViewProps {
  service: MirrorTrackerService;
  datasetVersion: number;
  onDatasetChanged: () => void;
}

const STATUS_FILTERS: Array<{ value: DeliveryStatus | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'PREPARING', label: 'Preparing' },
  { value: 'OUT_FOR_DELIVERY', label: 'Out for Delivery' },
  { value: 'DELIVERED', label: 'Delivered' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

const STATUS_TEXT_COLOR: Record<DeliveryStatus, string> = {
  PENDING: 'text-slate-700',
  PREPARING: 'text-amber-700',
  OUT_FOR_DELIVERY: 'text-sky-700',
  DELIVERED: 'text-emerald-700',
  CANCELLED: 'text-rose-700',
};

export function ExplorerView({ service, datasetVersion, onDatasetChanged }: ExplorerViewProps) {
  const cfg = service.config;
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<DeliveryStatus | 'ALL'>('ALL');
  const [zoneFilter, setZoneFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<SortOption>('CREATED_DESC');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(cfg.defaultPageSize);
  const [jumpInput, setJumpInput] = useState('');

  // O(1) ID lookup state
  const [lookupId, setLookupId] = useState('ORD-015000');
  const [lookupResult, setLookupResult] = useState<OperationResult<DeliveryRecord | null> | null>(null);

  // Add order modal state
  const [showCreate, setShowCreate] = useState(false);
  const [newId, setNewId] = useState('ORD-030001');
  const [newTracking, setNewTracking] = useState('TRK-030001-A');
  const [newRestaurant, setNewRestaurant] = useState('Harbor Noodle Bar');
  const [newCuisine, setNewCuisine] = useState('Japanese');
  const [newCustomer, setNewCustomer] = useState('Elena Patel');
  const [newZone, setNewZone] = useState<string>('Downtown');
  const [newAmountDollars, setNewAmountDollars] = useState('28.50');
  const [newStatus, setNewStatus] = useState<DeliveryStatus>('PREPARING');
  const [createResult, setCreateResult] = useState<OperationResult<DeliveryRecord> | null>(null);

  const stats = useMemo(() => service.getStats(), [service, datasetVersion]);

  const queryResult: OperationResult<PageResult<DeliveryRecord>> = useMemo(() => {
    void datasetVersion;
    return service.search({
      searchTerm,
      status: statusFilter,
      zone: zoneFilter,
      sortBy,
      page,
      pageSize,
    });
  }, [service, datasetVersion, searchTerm, statusFilter, zoneFilter, sortBy, page, pageSize]);

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    setLookupResult(service.findByRawId(lookupId));
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedDollars = Number(newAmountDollars);
    const amountCents = Number.isFinite(parsedDollars) ? Math.round(parsedDollars * 100) : -1;
    const result = service.createOrder({
      id: newId,
      trackingCode: newTracking,
      restaurantName: newRestaurant,
      cuisine: newCuisine,
      customerName: newCustomer,
      zone: newZone,
      status: newStatus,
      amountCents: Math.max(0, amountCents),
      etaMinutes: newStatus === 'DELIVERED' || newStatus === 'CANCELLED' ? 0 : 24,
      rating: 4.8,
      createdAtMs: Date.now(),
      createdAtIso: new Date().toISOString(),
    });
    setCreateResult(result);
    if (result.ok) {
      onDatasetChanged();
      setPage(1);
    }
  };

  const handleJump = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(jumpInput.trim());
    if (Number.isInteger(parsed)) {
      setPage(parsed);
    }
  };

  const resetFilters = () => {
    setSearchTerm('');
    setStatusFilter('ALL');
    setZoneFilter('ALL');
    setSortBy('CREATED_DESC');
    setPageSize(cfg.defaultPageSize);
    setPage(1);
    setJumpInput('');
  };

  const pageData = queryResult.ok ? queryResult.value : null;

  return (
    <div className="space-y-6">
      {/* Intro line & single action */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Delivery Records Explorer
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Live browser mirror of <span className="font-mono text-slate-800">GenericCollectionRepository&lt;String, DeliveryRecord&gt;</span> synchronized across Map, Set, and Comparator-sorted List.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setCreateResult(null);
            setShowCreate(true);
          }}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Record
        </button>
      </div>

      {/* 4-column flat stat strip (single elevation, hairline dividers) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 border border-slate-200 bg-white rounded-lg">
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Seeded records</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {stats.mapSize.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            Config cap {cfg.datasetSize.toLocaleString()} · seed {formatDurationMs(service.lastSeedDurationMs)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Index parity</div>
          <div className={`mt-1 font-mono text-xl font-semibold tabular-nums ${stats.isConsistent ? 'text-emerald-700' : 'text-rose-700'}`}>
            {stats.isConsistent ? 'Synchronized' : 'Mismatch'}
          </div>
          <div className="mt-1 text-xs font-mono text-slate-500 tabular-nums">
            Map {stats.mapSize} · Set {stats.setSize} · List {stats.listSize}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Last query time</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {formatDurationMs(queryResult.durationMs)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {pageData
              ? `${pageData.usedFastPath ? 'Pre-sorted fast path' : 'Filter + sort'} · budget ${pageData.budgetMs} ms`
              : 'Validation rejected safely'}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Validation limits</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {cfg.maxQueryLength} / {cfg.maxPageSize}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            Max query chars · Max page size
          </div>
        </div>
      </div>

      {/* O(1) ID lookup bar */}
      <form
        onSubmit={handleLookup}
        className="flex flex-col gap-3 border border-slate-200 bg-white rounded-lg p-4 lg:flex-row lg:items-center lg:justify-between"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:flex-1">
          <label htmlFor="lookup-id" className="text-xs font-medium text-slate-700 whitespace-nowrap shrink-0">
            Map O(1) ID lookup
          </label>
          <input
            id="lookup-id"
            type="text"
            value={lookupId}
            onChange={(e) => setLookupId(e.target.value)}
            placeholder="ORD-015000"
            className="w-full sm:w-56 rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-900 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Look up
          </button>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-600 lg:text-right min-w-0">
          {lookupResult === null && (
            <span className="text-slate-500">Enter an order ID (e.g. ORD-000042 or ORD-015000).</span>
          )}
          {lookupResult?.ok && lookupResult.value && (
            <span className="text-emerald-700">
              Hit in {formatDurationMs(lookupResult.durationMs)} · {lookupResult.value.trackingCode} · {lookupResult.value.restaurantName} · {formatCents(lookupResult.value.amountCents)}
            </span>
          )}
          {lookupResult?.ok && !lookupResult.value && (
            <span className="text-slate-700">
              Miss in {formatDurationMs(lookupResult.durationMs)} · No record for &ldquo;{lookupId}&rdquo;
            </span>
          )}
          {lookupResult && !lookupResult.ok && (
            <span className="text-rose-700">
              Rejected [{lookupResult.error.code}]: {lookupResult.error.message}
            </span>
          )}
        </div>
      </form>

      {/* Main data container: Filter bar + High-density table + Pagination */}
      <div className="border border-slate-200 bg-white rounded-lg overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 border-b border-slate-200 space-y-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative flex-1 min-w-0">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setPage(1);
                }}
                aria-label="Search orders"
                placeholder={`Search restaurant, cuisine, customer, zone, ID, tracking code (max ${cfg.maxQueryLength} chars)`}
                className="w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={zoneFilter}
                aria-label="Filter by zone"
                onChange={(e) => {
                  setZoneFilter(e.target.value);
                  setPage(1);
                }}
                className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                <option value="ALL">All zones</option>
                {ZONES.map((z) => (
                  <option key={z} value={z}>{z}</option>
                ))}
              </select>
              <select
                value={sortBy}
                aria-label="Sort order"
                onChange={(e) => {
                  setSortBy(e.target.value as SortOption);
                  setPage(1);
                }}
                className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                {(Object.keys(SORT_LABELS) as SortOption[]).map((key) => (
                  <option key={key} value={key}>{SORT_LABELS[key]}</option>
                ))}
              </select>
              <select
                value={pageSize}
                aria-label="Rows per page"
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none tabular-nums"
              >
                {[10, 25, 50, 100, cfg.maxPageSize].map((n) => (
                  <option key={n} value={n}>{n} / page</option>
                ))}
              </select>
              {(searchTerm || statusFilter !== 'ALL' || zoneFilter !== 'ALL' || sortBy !== 'CREATED_DESC') && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-3 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* Interactive segmented status filter bar */}
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            <div className="inline-flex items-center gap-1 rounded-md bg-slate-100 p-1">
              {STATUS_FILTERS.map((opt) => {
                const active = statusFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setStatusFilter(opt.value);
                      setPage(1);
                    }}
                    className={`rounded px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Non-crashing validation error banner */}
        {!queryResult.ok && (
          <div className="px-4 py-6 bg-rose-50/60 border-b border-rose-200 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-sm font-semibold text-rose-800 font-mono">
                {queryResult.error.code}
              </div>
              <p className="mt-0.5 text-sm text-rose-700">
                {queryResult.error.message}
              </p>
            </div>
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-md border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-50 whitespace-nowrap shrink-0"
            >
              Clear invalid input
            </button>
          </div>
        )}

        {/* Data table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-4 whitespace-nowrap">Order ID</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Tracking Code</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Restaurant</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Customer</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Zone</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">Amount</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">ETA</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">Rating</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {pageData && pageData.items.length > 0 && pageData.items.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50 transition-colors h-10">
                  <td className="py-2 px-4 font-mono text-xs text-slate-900 whitespace-nowrap tabular-nums">
                    {row.id}
                  </td>
                  <td className="py-2 px-4 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                    {row.trackingCode}
                  </td>
                  <td className="py-2 px-4 text-slate-900 whitespace-nowrap">
                    <span>{row.restaurantName}</span>
                    <span className="ml-2 text-xs text-slate-400">· {row.cuisine}</span>
                  </td>
                  <td className="py-2 px-4 text-slate-700 whitespace-nowrap">{row.customerName}</td>
                  <td className="py-2 px-4 text-slate-600 whitespace-nowrap">{row.zone}</td>
                  <td className={`py-2 px-4 text-xs font-medium whitespace-nowrap ${STATUS_TEXT_COLOR[row.status]}`}>
                    {STATUS_LABELS[row.status]}
                  </td>
                  <td className="py-2 px-4 font-mono text-xs text-slate-900 text-right whitespace-nowrap tabular-nums">
                    {formatCents(row.amountCents)}
                  </td>
                  <td className="py-2 px-4 font-mono text-xs text-slate-600 text-right whitespace-nowrap tabular-nums">
                    {row.etaMinutes > 0 ? `${row.etaMinutes} min` : '—'}
                  </td>
                  <td className="py-2 px-4 font-mono text-xs text-slate-700 text-right whitespace-nowrap tabular-nums">
                    {row.rating.toFixed(1)}
                  </td>
                </tr>
              ))}

              {pageData && pageData.items.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-12 px-4 text-center">
                    <div className="text-sm font-medium text-slate-900">
                      {stats.mapSize === 0
                        ? 'Repository is currently empty'
                        : page > Math.max(1, pageData.totalPages)
                        ? `Page ${page} is beyond the last available page (${pageData.totalPages})`
                        : 'No delivery records match your filters'}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {pageData.totalItems === 0
                        ? 'Broaden your search criteria or add a new record.'
                        : 'Safe pagination returned an empty slice without throwing IndexOutOfBoundsException.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => (pageData.totalItems > 0 ? setPage(1) : resetFilters())}
                      className="mt-4 inline-flex items-center rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-900 hover:bg-slate-50"
                    >
                      {pageData.totalItems > 0 ? 'Jump to page 1' : 'Reset filters'}
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination footer */}
        {pageData && (
          <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/50 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs text-slate-600">
            <div className="font-mono tabular-nums">
              {pageData.totalItems.toLocaleString()} matches · Page {pageData.page} of {Math.max(1, pageData.totalPages)} · {formatDurationMs(pageData.durationMs)}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <form onSubmit={handleJump} className="flex items-center gap-1.5 mr-2">
                <label htmlFor="jump-page" className="text-slate-500 whitespace-nowrap">Go to</label>
                <input
                  id="jump-page"
                  type="text"
                  value={jumpInput}
                  onChange={(e) => setJumpInput(e.target.value)}
                  placeholder="Page"
                  className="w-16 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Go
                </button>
              </form>
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Prev
              </button>
              <button
                type="button"
                disabled={pageData.totalPages === 0 || page >= pageData.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add Record Drawer / Modal (tests Set uniqueness & Map ID uniqueness live) */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-order-title"
        >
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white shadow-lg">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div>
                <h2 id="create-order-title" className="text-base font-semibold text-slate-900">
                  Insert Delivery Record
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Try an existing ID (ORD-000001) or tracking code (TRK-000001-B) to observe atomic duplicate rejection.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                aria-label="Close modal"
                className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="new-id" className="block text-xs font-medium text-slate-700 mb-1">Order ID (Map key)</label>
                  <input
                    id="new-id"
                    type="text"
                    value={newId}
                    onChange={(e) => setNewId(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="new-tracking" className="block text-xs font-medium text-slate-700 mb-1">Tracking Code (Set key)</label>
                  <input
                    id="new-tracking"
                    type="text"
                    value={newTracking}
                    onChange={(e) => setNewTracking(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="new-restaurant" className="block text-xs font-medium text-slate-700 mb-1">Restaurant</label>
                  <input
                    id="new-restaurant"
                    type="text"
                    value={newRestaurant}
                    onChange={(e) => setNewRestaurant(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="new-cuisine" className="block text-xs font-medium text-slate-700 mb-1">Cuisine</label>
                  <input
                    id="new-cuisine"
                    type="text"
                    value={newCuisine}
                    onChange={(e) => setNewCuisine(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="new-customer" className="block text-xs font-medium text-slate-700 mb-1">Customer</label>
                  <input
                    id="new-customer"
                    type="text"
                    value={newCustomer}
                    onChange={(e) => setNewCustomer(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="new-zone" className="block text-xs font-medium text-slate-700 mb-1">Zone</label>
                  <select
                    id="new-zone"
                    value={newZone}
                    onChange={(e) => setNewZone(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  >
                    {ZONES.map((z) => (
                      <option key={z} value={z}>{z}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="new-amount" className="block text-xs font-medium text-slate-700 mb-1">Amount (USD)</label>
                  <input
                    id="new-amount"
                    type="text"
                    value={newAmountDollars}
                    onChange={(e) => setNewAmountDollars(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="new-status" className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                  <select
                    id="new-status"
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as DeliveryStatus)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  >
                    {(Object.keys(STATUS_LABELS) as DeliveryStatus[]).map((st) => (
                      <option key={st} value={st}>{STATUS_LABELS[st]}</option>
                    ))}
                  </select>
                </div>
              </div>

              {createResult && (
                <div
                  className={`rounded-md border px-3 py-2 text-xs font-mono ${
                    createResult.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-rose-200 bg-rose-50 text-rose-800'
                  }`}
                >
                  {createResult.ok
                    ? `Inserted ${createResult.value.id} (${createResult.value.trackingCode}) in ${formatDurationMs(createResult.durationMs)}`
                    : `Rejected [${createResult.error.code}] in ${formatDurationMs(createResult.durationMs)}: ${createResult.error.message}`}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
                >
                  Insert Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
