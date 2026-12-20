import { useState } from 'react';
import { Play } from 'lucide-react';
import {
  BenchmarkMetric,
  MirrorTrackerService,
  formatDurationMs,
} from '../lib/trackerMirror';

interface BenchmarksViewProps {
  service: MirrorTrackerService;
  onDatasetChanged: () => void;
}

export function BenchmarksView({ service, onDatasetChanged }: BenchmarksViewProps) {
  const cfg = service.config;
  const [metrics, setMetrics] = useState<BenchmarkMetric[] | null>(null);
  const [running, setRunning] = useState(false);

  const handleRun = () => {
    setRunning(true);
    // Defer one frame so button updates before synchronous benchmark loop runs.
    window.setTimeout(() => {
      const results = service.runBenchmarks();
      setMetrics(results);
      onDatasetChanged();
      setRunning(false);
    }, 20);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Performance Benchmarks
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Measures the live TypeScript mirror across {cfg.datasetSize.toLocaleString()} records using <span className="font-mono text-slate-800">performance.now()</span> and compares P95 latency against budgets from <span className="font-mono text-slate-800">application.properties</span>.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRun}
          disabled={running}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Play className="h-4 w-4" aria-hidden="true" />
          {running ? 'Running suite…' : 'Run Browser Benchmark'}
        </button>
      </div>

      {/* Honest runtime note */}
      <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
        <span className="font-medium text-slate-900">Measurement scope:</span>{' '}
        These timings measure your browser&rsquo;s JavaScript engine, not the JVM. To capture official Java 21 <span className="font-mono text-slate-800">System.nanoTime()</span> results and run <span className="font-mono text-slate-800">DeliveryBenchmarkTest</span>, download the project ZIP and execute <span className="font-mono text-slate-800">./run.sh</span> or push to GitHub Actions.
      </div>

      {/* Results table */}
      <div className="border border-slate-200 bg-white rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span className="font-medium text-slate-700">
            {metrics ? `Live results (${cfg.measuredIterations} iterations per read op, 3 seed passes)` : 'Configured budgets from application.properties'}
          </span>
          <span className="font-mono tabular-nums">
            seed={cfg.randomSeed} · dataset={cfg.datasetSize.toLocaleString()}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-4 whitespace-nowrap">Operation</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Collection Structure</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">Avg</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">P95</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">Budget</th>
                <th className="py-2.5 px-4 whitespace-nowrap w-44">P95 vs Budget</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {metrics ? (
                metrics.map((m) => {
                  const pct = Math.min(100, (m.p95Ms / Math.max(m.budgetMs, 0.001)) * 100);
                  return (
                    <tr key={m.operation} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">{m.operation}</td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">{m.structure}</td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-800 text-right tabular-nums whitespace-nowrap">
                        {formatDurationMs(m.avgMs)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-900 text-right tabular-nums whitespace-nowrap">
                        {formatDurationMs(m.p95Ms)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-500 text-right tabular-nums whitespace-nowrap">
                        {formatDurationMs(m.budgetMs)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-2 w-full rounded bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded ${m.withinBudget ? 'bg-emerald-600' : 'bg-rose-600'}`}
                            style={{ width: `${Math.max(2, pct)}%` }}
                          />
                        </div>
                      </td>
                      <td className={`py-3 px-4 font-mono text-xs font-medium text-right whitespace-nowrap ${m.withinBudget ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {m.withinBudget ? 'PASS' : 'OVER'}
                      </td>
                    </tr>
                  );
                })
              ) : (
                [
                  [`Seed ${cfg.datasetSize.toLocaleString()} records`, 'HashMap + HashSet + bulk-sorted ArrayList', cfg.seedBudgetMs],
                  ['Lookup by ID (O(1))', 'HashMap<String, DeliveryRecord>', cfg.lookupByIdBudgetMs],
                  ['Duplicate key check', 'HashSet<Object>', cfg.duplicateCheckBudgetMs],
                  ['Paginate pre-sorted', 'Comparator-sorted ArrayList', cfg.paginateSortedBudgetMs],
                  ['Filter + re-sort + page', 'Scan + TimSort + slice', cfg.filterAndSortBudgetMs],
                ].map(([op, struct, budget]) => (
                  <tr key={String(op)} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">{op}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">{struct}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-400 text-right whitespace-nowrap">—</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-400 text-right whitespace-nowrap">—</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 text-right tabular-nums whitespace-nowrap">
                      {formatDurationMs(Number(budget))}
                    </td>
                    <td className="py-3 px-4">
                      <div className="h-2 w-full rounded bg-slate-100" />
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-400 text-right whitespace-nowrap">
                      PENDING
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Min / Max breakdown when measured */}
      {metrics && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {metrics.map((m) => (
            <div key={m.operation} className="border border-slate-200 bg-white rounded-lg p-4">
              <div className="text-sm font-medium text-slate-900">{m.operation}</div>
              <div className="mt-1 text-xs font-mono text-slate-500">{m.structure}</div>
              <div className="mt-4 grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 font-mono text-xs tabular-nums">
                <div>
                  <div className="text-slate-500 font-sans">Min</div>
                  <div className="text-slate-900 mt-0.5">{formatDurationMs(m.minMs)}</div>
                </div>
                <div>
                  <div className="text-slate-500 font-sans">Avg</div>
                  <div className="text-slate-900 mt-0.5">{formatDurationMs(m.avgMs)}</div>
                </div>
                <div>
                  <div className="text-slate-500 font-sans">Max</div>
                  <div className="text-slate-900 mt-0.5">{formatDurationMs(m.maxMs)}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
