import { useState } from 'react';
import { Play } from 'lucide-react';
import { MirrorTrackerService, OperationResult, formatDurationMs } from '../lib/trackerMirror';

interface ValidationViewProps {
  service: MirrorTrackerService;
}

interface ProbeCase {
  id: string;
  label: string;
  category: string;
  expectedOutcome: string;
  run: (svc: MirrorTrackerService) => OperationResult<unknown>;
}

const PROBE_CASES: ProbeCase[] = [
  {
    id: 'query-too-long',
    label: 'Query exceeding maxQueryLength (81 chars)',
    category: 'Bounds',
    expectedOutcome: 'Rejected safely (QUERY_TOO_LONG)',
    run: (svc) =>
      svc.search({
        searchTerm: 'a'.repeat(svc.config.maxQueryLength + 1),
        sortBy: 'CREATED_DESC',
        page: 1,
        pageSize: 25,
      }),
  },
  {
    id: 'page-size-overflow',
    label: 'Page size above maxPageSize (201)',
    category: 'Bounds',
    expectedOutcome: 'Rejected safely (INVALID_PAGE_SIZE)',
    run: (svc) =>
      svc.search({
        sortBy: 'CREATED_DESC',
        page: 1,
        pageSize: svc.config.maxPageSize + 1,
      }),
  },
  {
    id: 'negative-page',
    label: 'Negative page index (-3)',
    category: 'Bounds',
    expectedOutcome: 'Rejected safely (INVALID_PAGE)',
    run: (svc) =>
      svc.search({
        sortBy: 'CREATED_DESC',
        page: -3,
        pageSize: 25,
      }),
  },
  {
    id: 'control-char',
    label: 'Control character injection ("ramen\\u0000")',
    category: 'Security',
    expectedOutcome: 'Rejected safely (CONTROL_CHARACTER_REJECTED)',
    run: (svc) =>
      svc.search({
        searchTerm: 'ramen\u0000drop',
        sortBy: 'CREATED_DESC',
        page: 1,
        pageSize: 25,
      }),
  },
  {
    id: 'wrong-type-id',
    label: 'Wrong-type ID lookup (integer 4242 instead of string)',
    category: 'Type safety',
    expectedOutcome: 'Rejected safely (INVALID_ID_TYPE)',
    run: (svc) => svc.findByRawId(4242),
  },
  {
    id: 'null-id',
    label: 'Null ID lookup',
    category: 'Null safety',
    expectedOutcome: 'Rejected safely (NULL_ID)',
    run: (svc) => svc.findByRawId(null),
  },
  {
    id: 'duplicate-id',
    label: 'Duplicate primary ID insert (ORD-000001)',
    category: 'Uniqueness',
    expectedOutcome: 'Rejected safely (DUPLICATE_ID)',
    run: (svc) =>
      svc.createOrder({
        id: 'ORD-000001',
        trackingCode: 'TRK-NEW-999-Z',
        restaurantName: 'Cedar Oven Pizza',
        cuisine: 'Italian',
        customerName: 'Noah Bennett',
        zone: 'Midtown',
        status: 'PENDING',
        amountCents: 2200,
        etaMinutes: 20,
        rating: 4.5,
        createdAtMs: Date.now(),
        createdAtIso: new Date().toISOString(),
      }),
  },
  {
    id: 'duplicate-key',
    label: 'Case-insensitive duplicate tracking code (trk-000001-b)',
    category: 'Uniqueness',
    expectedOutcome: 'Rejected safely (DUPLICATE_UNIQUE_KEY)',
    run: (svc) =>
      svc.createOrder({
        id: 'ORD-999999',
        trackingCode: 'trk-000001-b',
        restaurantName: 'Pinehurst Sushi',
        cuisine: 'Japanese',
        customerName: 'Mei Chen',
        zone: 'Downtown',
        status: 'PREPARING',
        amountCents: 3100,
        etaMinutes: 18,
        rating: 4.9,
        createdAtMs: Date.now(),
        createdAtIso: new Date().toISOString(),
      }),
  },
  {
    id: 'inverted-amount',
    label: 'Inverted amount range (min $50 > max $10)',
    category: 'Bounds',
    expectedOutcome: 'Rejected safely (INVALID_AMOUNT_RANGE)',
    run: (svc) =>
      svc.search({
        minAmountCents: 5000,
        maxAmountCents: 1000,
        sortBy: 'CREATED_DESC',
        page: 1,
        pageSize: 25,
      }),
  },
  {
    id: 'out-of-range-page',
    label: 'Out-of-range page request (page 999,999)',
    category: 'Pagination',
    expectedOutcome: 'Succeeds with empty slice (no exception)',
    run: (svc) =>
      svc.search({
        sortBy: 'CREATED_DESC',
        page: 999999,
        pageSize: 25,
      }),
  },
];

export function ValidationView({ service }: ValidationViewProps) {
  const [results, setResults] = useState<Record<string, OperationResult<unknown>>>({});
  const [selectedId, setSelectedId] = useState<string>(PROBE_CASES[0].id);

  const runSingle = (probe: ProbeCase) => {
    const res = probe.run(service);
    setResults((prev) => ({ ...prev, [probe.id]: res }));
    setSelectedId(probe.id);
  };

  const runAll = () => {
    const next: Record<string, OperationResult<unknown>> = {};
    for (const probe of PROBE_CASES) {
      next[probe.id] = probe.run(service);
    }
    setResults(next);
  };

  const selectedProbe = PROBE_CASES.find((p) => p.id === selectedId) ?? PROBE_CASES[0];
  const selectedResult = results[selectedProbe.id];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Validation & Error Handling Lab
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Run upfront validation, uniqueness, null/wrong-type, control-character, and pagination bounds probes. Every failure returns a structured <span className="font-mono text-slate-800">ApiError</span> without crashing.
          </p>
        </div>
        <button
          type="button"
          onClick={runAll}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Play className="h-4 w-4" aria-hidden="true" />
          Run All Probes
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 border border-slate-200 bg-white rounded-lg overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-4">Test Case</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Category</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">Outcome</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {PROBE_CASES.map((probe) => {
                const res = results[probe.id];
                const isSelected = probe.id === selectedId;
                return (
                  <tr
                    key={probe.id}
                    onClick={() => setSelectedId(probe.id)}
                    className={`cursor-pointer transition-colors ${isSelected ? 'bg-slate-50' : 'hover:bg-slate-50/60'}`}
                  >
                    <td className="py-3 px-4">
                      <div className="text-slate-900 font-medium text-xs sm:text-sm">{probe.label}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{probe.expectedOutcome}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">{probe.category}</td>
                    <td className="py-3 px-4 font-mono text-xs text-right whitespace-nowrap tabular-nums">
                      {!res && <span className="text-slate-400">Not run</span>}
                      {res && res.ok && <span className="text-emerald-700">SAFE OK · {formatDurationMs(res.durationMs)}</span>}
                      {res && !res.ok && <span className="text-amber-700">{res.error.code}</span>}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          runSingle(probe);
                        }}
                        className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100"
                      >
                        Run
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Selected envelope inspector */}
        <div className="lg:col-span-5 border border-slate-200 bg-white rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/80">
            <div className="text-xs font-medium text-slate-500">OperationResult envelope</div>
            <div className="text-sm font-semibold text-slate-900 mt-0.5">{selectedProbe.label}</div>
          </div>
          <div className="p-4">
            {selectedResult ? (
              <pre className="rounded-md bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100 overflow-x-auto max-h-96">
                {JSON.stringify(selectedResult, null, 2)}
              </pre>
            ) : (
              <div className="py-10 text-center text-sm text-slate-500">
                Select <span className="font-medium text-slate-700">Run</span> on this probe to inspect its returned envelope and duration.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
