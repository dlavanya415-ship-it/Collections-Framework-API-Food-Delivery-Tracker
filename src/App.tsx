import { useCallback, useMemo, useState } from 'react';
import JSZip from 'jszip';
import { Download } from 'lucide-react';
import { APPLICATION_PROPERTIES_TEXT, PROJECT_FILES } from './data/projectFiles';
import { MirrorTrackerService, parsePropertiesConfig } from './lib/trackerMirror';
import { ExplorerView } from './components/ExplorerView';
import { BenchmarksView } from './components/BenchmarksView';
import { ValidationView } from './components/ValidationView';
import { SourceBrowserView } from './components/SourceBrowserView';
import { DocumentationView } from './components/DocumentationView';

type TabKey = 'explorer' | 'benchmarks' | 'validation' | 'source' | 'docs';

const NAV_ITEMS: Array<{ key: TabKey; label: string }> = [
  { key: 'explorer', label: 'Explorer' },
  { key: 'benchmarks', label: 'Benchmarks' },
  { key: 'validation', label: 'Validation' },
  { key: 'source', label: 'Source Files' },
  { key: 'docs', label: 'Documentation' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('explorer');
  const [datasetVersion, setDatasetVersion] = useState(0);
  const [zipBusy, setZipBusy] = useState(false);

  const service = useMemo(() => {
    const config = parsePropertiesConfig(APPLICATION_PROPERTIES_TEXT);
    const svc = new MirrorTrackerService(config);
    svc.seedDefault();
    return svc;
  }, []);

  const handleDatasetChanged = useCallback(() => {
    setDatasetVersion((v) => v + 1);
  }, []);

  const handleDownloadZip = useCallback(async () => {
    setZipBusy(true);
    try {
      const zip = new JSZip();
      const root = zip.folder('food-delivery-tracker');
      if (!root) return;
      for (const file of PROJECT_FILES) {
        if (file.path === 'run.sh') {
          root.file(file.path, file.content, { unixPermissions: '755' });
        } else {
          root.file(file.path, file.content);
        }
      }
      const blob = await zip.generateAsync({ type: 'blob', platform: 'UNIX' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'food-delivery-tracker-java21.zip';
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setZipBusy(false);
    }
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto max-w-[1320px] flex items-center justify-between gap-8 px-6 h-16">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('explorer')}
            className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Food Delivery Tracker
          </button>

          {/* Zone 2: 5 concise single-line navigation links */}
          <nav aria-label="Primary" className="hidden md:flex items-center gap-6">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer ${
                    active
                      ? 'border-slate-900 text-slate-900'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleDownloadZip}
              disabled={zipBusy}
              className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {zipBusy ? 'Packing…' : 'Download Zip'}
            </button>
          </div>
        </div>

        {/* Mobile navigation row (visible below md only) */}
        <nav aria-label="Mobile" className="flex md:hidden items-center gap-4 overflow-x-auto px-6 pb-2.5">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`py-1 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 ${
                  active
                    ? 'border-slate-900 text-slate-900'
                    : 'border-transparent text-slate-600'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-[1320px] flex-1 px-6 py-8">
        {activeTab === 'explorer' && (
          <ExplorerView
            service={service}
            datasetVersion={datasetVersion}
            onDatasetChanged={handleDatasetChanged}
          />
        )}
        {activeTab === 'benchmarks' && (
          <BenchmarksView
            service={service}
            onDatasetChanged={handleDatasetChanged}
          />
        )}
        {activeTab === 'validation' && (
          <ValidationView service={service} />
        )}
        {activeTab === 'source' && (
          <SourceBrowserView onDownloadZip={handleDownloadZip} />
        )}
        {activeTab === 'docs' && (
          <DocumentationView />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-[1320px] px-6 py-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between text-xs text-slate-500">
          <span>Food Delivery Tracker · Java 21 &amp; Maven Collections Framework API</span>
          <span>{PROJECT_FILES.length} source files bundled · JUnit 5 · GitHub Actions CI</span>
        </div>
      </footer>
    </div>
  );
}
