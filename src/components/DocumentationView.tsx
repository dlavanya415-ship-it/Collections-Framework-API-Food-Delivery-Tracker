import { APPLICATION_PROPERTIES_TEXT } from '../data/projectFiles';

const SECURITY_ROWS = [
  ['Upfront input validation', 'InputValidator checks null/blank fields, maxQueryLength (80), maxPageSize (200), and amount bounds before touching collections.'],
  ['Control-character rejection', 'Blocks ASCII < 0x20 and 0x7F (null bytes, newlines) across IDs, tracking codes, search terms, and filter labels.'],
  ['Integer overflow protection', 'Math.multiplyExact guards page offset arithmetic; sliceSafe performs long bounds checks before subList.'],
  ['Runtime type safety', 'Class<ID> and Class<T> tokens validate untyped inputs and return INVALID_ID_TYPE / INVALID_ENTITY_TYPE instead of ClassCastException.'],
  ['Allow-listed sort & status', 'SortOption.parseStrict and DeliveryStatus.parseStrict reject unknown strings; zero reflection or dynamic query parsing.'],
  ['Safe error handling', 'Sealed OperationResult<T> returns structured ApiError objects without exposing stack traces or internal file paths.'],
  ['Minimal supply chain', 'Zero third-party runtime dependencies in pom.xml (JUnit Jupiter is test scope only).'],
  ['CI least privilege', 'GitHub Actions workflow (.github/workflows/ci.yml) runs on every push with permissions: contents: read.'],
];

const TRADEOFF_ROWS = [
  ['3 synchronized collections (Map, Set, List)', 'O(1) ID lookup & uniqueness plus zero-sort default pagination', '~3x reference footprint for 30k records and extra write bookkeeping', 'Exceeding ~1M records or requiring durable storage'],
  ['ArrayList for sorted entries', 'Cache-friendly memory and O(1) random-access slicing', 'Single-record insert/delete shifts elements in O(n)', 'Write-heavy workloads outpacing read workloads'],
  ['Scan + TimSort for ad-hoc queries', 'Zero secondary index maintenance overhead', 'O(n) CPU scan across 30k records per filtered query', 'Adding secondary Map<Status, List> or inverted index'],
  ['ReentrantReadWriteLock', 'Parallel non-blocking reads with strict multi-index parity', 'Writers briefly block readers during batch/single mutations', 'Lock striping or copy-on-write snapshots under extreme contention'],
  ['In-memory deterministic seeding', 'Repeatable CI benchmarks with zero external database setup', 'State resets on JVM process restart', 'Backing repository interface with PostgreSQL/Redis'],
];

export function DocumentationView() {
  return (
    <div className="space-y-8 max-w-4xl">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Architecture, Security & Trade-offs
        </h1>
        <p className="text-sm text-slate-600">
          Summary of the Level 18 Collections Framework API documented in <span className="font-mono text-slate-800">README.md</span>.
        </p>
      </div>

      {/* Quickstart */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">01. Build, Test, and Run</h2>
        <p className="text-sm text-slate-600">
          Download the project archive, ensure Java 21+ and Maven are installed, and run the single-command script:
        </p>
        <pre className="rounded-lg border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100 overflow-x-auto">
{`chmod +x run.sh
./run.sh

# Individual CLI options after packaging:
java -jar target/food-delivery-tracker-1.0.0.jar --demo
java -jar target/food-delivery-tracker-1.0.0.jar --benchmark
java -jar target/food-delivery-tracker-1.0.0.jar --lookup ORD-015000
java -jar target/food-delivery-tracker-1.0.0.jar --query ramen --status OUT_FOR_DELIVERY --sort AMOUNT_DESC --page 1 --size 10`}
        </pre>
      </section>

      {/* Design notes */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">02. Repository Design Notes</h2>
        <div className="border border-slate-200 bg-white rounded-lg overflow-hidden">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-4 whitespace-nowrap">Collection</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Backing Type</th>
                <th className="py-2.5 px-4">Purpose</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">Avg Complexity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-3 px-4 font-mono text-xs text-slate-900">Map&lt;ID, T&gt;</td>
                <td className="py-3 px-4 font-mono text-xs text-slate-600">HashMap (pre-sized)</td>
                <td className="py-3 px-4 text-slate-700">Primary ID lookup and ID uniqueness enforcement</td>
                <td className="py-3 px-4 font-mono text-xs text-right text-slate-800 whitespace-nowrap">O(1)</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-mono text-xs text-slate-900">Set&lt;Object&gt;</td>
                <td className="py-3 px-4 font-mono text-xs text-slate-600">HashSet (pre-sized)</td>
                <td className="py-3 px-4 text-slate-700">Secondary uniqueness enforcement (normalized trackingCode)</td>
                <td className="py-3 px-4 font-mono text-xs text-right text-slate-800 whitespace-nowrap">O(1)</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-mono text-xs text-slate-900">List&lt;T&gt;</td>
                <td className="py-3 px-4 font-mono text-xs text-slate-600">ArrayList (sorted)</td>
                <td className="py-3 px-4 text-slate-700">Deterministic tie-breaking Comparator order & safe pagination</td>
                <td className="py-3 px-4 font-mono text-xs text-right text-slate-800 whitespace-nowrap">O(1) slice / O(n log n) bulk</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* application.properties */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">03. Externalized Configuration</h2>
        <pre className="rounded-lg border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100 overflow-x-auto">
          {APPLICATION_PROPERTIES_TEXT}
        </pre>
      </section>

      {/* Security Check */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">04. Security Check</h2>
        <div className="border border-slate-200 bg-white rounded-lg overflow-hidden">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-4 whitespace-nowrap">Control</th>
                <th className="py-2.5 px-4">Implementation Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {SECURITY_ROWS.map(([control, detail]) => (
                <tr key={control}>
                  <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap align-top">{control}</td>
                  <td className="py-3 px-4 text-slate-700">{detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Trade-offs Report */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">05. Trade-offs Report</h2>
        <div className="border border-slate-200 bg-white rounded-lg overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-4 whitespace-nowrap">Decision</th>
                <th className="py-2.5 px-4">Benefit</th>
                <th className="py-2.5 px-4">Cost</th>
                <th className="py-2.5 px-4">Upgrade Trigger</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {TRADEOFF_ROWS.map(([decision, benefit, cost, upgrade]) => (
                <tr key={decision}>
                  <td className="py-3 px-4 font-medium text-slate-900 align-top">{decision}</td>
                  <td className="py-3 px-4 text-slate-700 align-top">{benefit}</td>
                  <td className="py-3 px-4 text-slate-700 align-top">{cost}</td>
                  <td className="py-3 px-4 text-slate-600 align-top">{upgrade}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
