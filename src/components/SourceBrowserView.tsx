import { useMemo, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { PROJECT_FILES, ProjectFile } from '../data/projectFiles';

interface SourceBrowserViewProps {
  onDownloadZip: () => void;
}

const CATEGORIES: Array<ProjectFile['category'] | 'All'> = [
  'All',
  'Build & CI',
  'Configuration',
  'Java Source',
  'JUnit 5 Tests',
  'Documentation',
];

export function SourceBrowserView({ onDownloadZip }: SourceBrowserViewProps) {
  const [category, setCategory] = useState<ProjectFile['category'] | 'All'>('All');
  const [selectedPath, setSelectedPath] = useState<string>(
    PROJECT_FILES.find((f) => f.path.endsWith('GenericCollectionRepository.java'))?.path ??
      PROJECT_FILES[0]?.path ??
      ''
  );
  const [copied, setCopied] = useState(false);

  const visibleFiles = useMemo(() => {
    if (category === 'All') return PROJECT_FILES;
    return PROJECT_FILES.filter((f) => f.category === category);
  }, [category]);

  const activeFile =
    PROJECT_FILES.find((f) => f.path === selectedPath) ?? visibleFiles[0] ?? PROJECT_FILES[0];

  const handleCopy = async () => {
    if (!activeFile) return;
    await navigator.clipboard.writeText(activeFile.content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadSingle = () => {
    if (!activeFile) return;
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.path.split('/').pop() ?? 'file.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const lineCount = activeFile ? activeFile.content.split('\n').length : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Project Source Files
          </h1>
          <p className="text-sm text-slate-600">
            {PROJECT_FILES.length} files included in the Java 21 + Maven project. Copy any file or download the complete repository as a ready-to-run archive.
          </p>
        </div>
        <button
          type="button"
          onClick={onDownloadZip}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Download All (.zip)
        </button>
      </div>

      {/* Category segmented bar */}
      <div className="overflow-x-auto pb-0.5">
        <div className="inline-flex items-center gap-1 rounded-md bg-slate-100 p-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                category === cat
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Split pane */}
      <div className="grid grid-cols-1 lg:grid-cols-12 border border-slate-200 bg-white rounded-lg overflow-hidden min-h-[560px]">
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50/60 overflow-y-auto max-h-[640px]">
          <div className="divide-y divide-slate-100">
            {visibleFiles.map((file) => {
              const active = activeFile?.path === file.path;
              const shortName = file.path.split('/').pop() ?? file.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => {
                    setSelectedPath(file.path);
                    setCopied(false);
                  }}
                  className={`w-full text-left px-4 py-2.5 transition-colors ${
                    active ? 'bg-slate-900 text-white' : 'hover:bg-slate-100 text-slate-800'
                  }`}
                >
                  <div className="font-mono text-xs font-medium truncate">{shortName}</div>
                  <div className={`text-[11px] truncate mt-0.5 ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                    {file.path}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-8 flex flex-col min-w-0">
          {activeFile && (
            <>
              <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-white">
                <div className="min-w-0">
                  <div className="font-mono text-xs font-medium text-slate-900 truncate">
                    {activeFile.path}
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    {activeFile.category} · {activeFile.language} · {lineCount} lines
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadSingle}
                    className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Save file
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-auto bg-slate-950 p-4 max-h-[580px]">
                <pre className="font-mono text-xs leading-relaxed text-slate-100 whitespace-pre">
                  {activeFile.content}
                </pre>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
