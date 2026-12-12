import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Download, Loader2, Moon, Sun } from 'lucide-react';
import { FileDropZone } from './components/FileDropZone';
import {
  FilterState,
  SummaryAndFilters,
} from './components/SummaryAndFilters';
import {
  DiffResultsTable,
  SortColumn,
  SortDirection,
} from './components/DiffResultsTable';
import { TaskDetailDrawer } from './components/TaskDetailDrawer';
import { GuidHistoryView, UploadProgressState } from './components/GuidHistoryView';
import { PlanDiffLogo } from './components/PlanDiffLogo';
import {
  ComparisonSummary,
  DiffStatus,
  ParsedScheduleFile,
  TaskDiffRow,
} from './types/schedule';
import {
  exportDiffsToCsv,
  naturalCompareWbs,
  parseNumericValue,
  parseScheduleDate,
} from './utils/scheduleDiff';
import {
  compareSchedulesInWorker,
  parseFilesInWorker,
  resetScheduleWorker,
} from './utils/workerClient';
import { downloadBasMacroFile } from './utils/vbaExportBas';

type WorkspaceMode = 'compare' | 'history';

const STATUS_SORT_ORDER: Record<DiffStatus, number> = {
  CHANGED: 1,
  ADDED: 2,
  REMOVED: 3,
  GUID_ONLY: 4,
  UNCHANGED: 5,
};

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('plandiff_theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('plandiff_theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [darkMode]);

  const [mode, setMode] = useState<WorkspaceMode>('compare');

  // Compare mode state
  const [fileA, setFileA] = useState<ParsedScheduleFile | null>(null);
  const [fileB, setFileB] = useState<ParsedScheduleFile | null>(null);
  const [errorA, setErrorA] = useState<string | null>(null);
  const [errorB, setErrorB] = useState<string | null>(null);
  const [loadingA, setLoadingA] = useState(false);
  const [loadingB, setLoadingB] = useState(false);

  const [comparison, setComparison] = useState<{
    rows: TaskDiffRow[];
    summary: ComparisonSummary;
  } | null>(null);
  const [isComparing, setIsComparing] = useState(false);
  const compareSeqRef = useRef(0);

  const [filters, setFilters] = useState<FilterState>({
    status: 'ALL',
    search: '',
    onlyWorkingTasks: false,
    onlyMilestones: false,
    onlyCritical: false,
    onlyDateChanges: false,
  });

  const [sortColumn, setSortColumn] = useState<SortColumn>('wbs');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [selectedRowKey, setSelectedRowKey] = useState<string | null>(null);

  // History mode state
  const [historySnapshots, setHistorySnapshots] = useState<ParsedScheduleFile[]>([]);
  const [historySelectedGuid, setHistorySelectedGuid] = useState<string>('');
  const [uploadProgress, setUploadProgress] = useState<UploadProgressState | null>(null);

  // Run comparison in Web Worker whenever fileA or fileB changes
  useEffect(() => {
    const seq = ++compareSeqRef.current;
    if (!fileA || !fileB) {
      setComparison(null);
      setIsComparing(false);
      return;
    }

    setIsComparing(true);
    compareSchedulesInWorker(fileA, fileB)
      .then((res) => {
        if (compareSeqRef.current !== seq) return;
        setComparison(res);
      })
      .catch((err) => {
        if (compareSeqRef.current !== seq) return;
        setErrorB(
          err instanceof Error
            ? err.message
            : 'Błąd podczas porównywania harmonogramów.'
        );
      })
      .finally(() => {
        if (compareSeqRef.current === seq) {
          setIsComparing(false);
        }
      });
  }, [fileA, fileB]);

  const handleLoadFileA = async (file: File) => {
    setLoadingA(true);
    setErrorA(null);
    try {
      const { parsed, errors } = await parseFilesInWorker([file]);
      if (errors.length > 0 || parsed.length === 0) {
        setErrorA(errors[0] || 'Nie udało się wczytać pliku A.');
      } else {
        setFileA(parsed[0]);
        setSelectedRowKey(null);
      }
    } catch (err) {
      setErrorA(err instanceof Error ? err.message : 'Nie udało się wczytać pliku A.');
    } finally {
      setLoadingA(false);
    }
  };

  const handleLoadFileB = async (file: File) => {
    setLoadingB(true);
    setErrorB(null);
    try {
      const { parsed, errors } = await parseFilesInWorker([file]);
      if (errors.length > 0 || parsed.length === 0) {
        setErrorB(errors[0] || 'Nie udało się wczytać pliku B.');
      } else {
        setFileB(parsed[0]);
        setSelectedRowKey(null);
      }
    } catch (err) {
      setErrorB(err instanceof Error ? err.message : 'Nie udało się wczytać pliku B.');
    } finally {
      setLoadingB(false);
    }
  };

  const handleSwapFiles = () => {
    setFileA(fileB);
    setFileB(fileA);
    setErrorA(errorB);
    setErrorB(errorA);
    setSelectedRowKey(null);
  };

  const filteredAndSortedRows = useMemo<TaskDiffRow[]>(() => {
    if (!comparison) return [];

    const q = filters.search.trim().toLowerCase();

    const filtered = comparison.rows.filter((row) => {
      if (filters.status === 'REAL_CHANGES') {
        if (row.status === 'UNCHANGED' || row.status === 'GUID_ONLY') return false;
      } else if (filters.status !== 'ALL') {
        if (row.status !== filters.status) return false;
      }

      if (filters.onlyWorkingTasks && row.isSummary) return false;
      if (filters.onlyMilestones && !row.isMilestone) return false;
      if (filters.onlyCritical && !row.isCriticalEffective) return false;
      if (filters.onlyDateChanges && !row.hasDateShift) return false;

      if (q) {
        const haystacks = [
          row.displayName,
          row.displayWbs,
          row.guid,
          row.guidA ?? '',
          row.guidB ?? '',
          row.displayUniqueId,
          row.taskA?.name ?? '',
          row.taskA?.wbs ?? '',
        ];
        if (!haystacks.some((h) => h.toLowerCase().includes(q))) {
          return false;
        }
      }

      return true;
    });

    const dir = sortDirection === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      let cmp = 0;
      switch (sortColumn) {
        case 'status':
          cmp = STATUS_SORT_ORDER[a.status] - STATUS_SORT_ORDER[b.status];
          break;
        case 'wbs':
          cmp = naturalCompareWbs(a.displayWbs, b.displayWbs);
          break;
        case 'name':
          cmp = a.displayName.localeCompare(b.displayName, 'pl');
          break;
        case 'start': {
          const da = parseScheduleDate(a.taskB?.start || a.taskA?.start || '')?.getTime() ?? 0;
          const db = parseScheduleDate(b.taskB?.start || b.taskA?.start || '')?.getTime() ?? 0;
          cmp = da - db;
          break;
        }
        case 'finish': {
          const da = parseScheduleDate(a.taskB?.finish || a.taskA?.finish || '')?.getTime() ?? 0;
          const db = parseScheduleDate(b.taskB?.finish || b.taskA?.finish || '')?.getTime() ?? 0;
          cmp = da - db;
          break;
        }
        case 'percent': {
          const pa =
            parseNumericValue(a.taskB?.percent_complete || a.taskA?.percent_complete || '') ?? -1;
          const pb =
            parseNumericValue(b.taskB?.percent_complete || b.taskA?.percent_complete || '') ?? -1;
          cmp = pa - pb;
          break;
        }
        case 'critical':
          cmp = Number(a.isCriticalEffective) - Number(b.isCriticalEffective);
          break;
        case 'slack': {
          const sa =
            parseNumericValue(a.taskB?.total_slack || a.taskA?.total_slack || '') ?? 999999;
          const sb =
            parseNumericValue(b.taskB?.total_slack || b.taskA?.total_slack || '') ?? 999999;
          cmp = sa - sb;
          break;
        }
        case 'changes':
          cmp = a.changedFields.length - b.changedFields.length;
          break;
      }

      if (cmp === 0) {
        cmp = naturalCompareWbs(a.displayWbs, b.displayWbs);
      }
      return cmp * dir;
    });
  }, [comparison, filters, sortColumn, sortDirection]);

  const handleSort = (col: SortColumn) => {
    if (sortColumn === col) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColumn(col);
      setSortDirection('asc');
    }
  };

  const selectedIndex = useMemo(() => {
    if (!selectedRowKey) return -1;
    return filteredAndSortedRows.findIndex((r) => r.rowKey === selectedRowKey);
  }, [filteredAndSortedRows, selectedRowKey]);

  const selectedRow =
    selectedIndex >= 0 ? filteredAndSortedRows[selectedIndex] : null;

  const handleOpenGuidHistory = (guid: string) => {
    setHistorySnapshots((prev) => {
      const next = [...prev];
      const existingNames = new Set(
        next.map((s) => `${s.sourceFileName}|${s.sourceFileModified}|${s.tasks.length}`)
      );
      for (const candidate of [fileA, fileB]) {
        if (!candidate) continue;
        const sig = `${candidate.sourceFileName}|${candidate.sourceFileModified}|${candidate.tasks.length}`;
        if (!existingNames.has(sig)) {
          next.push(candidate);
          existingNames.add(sig);
        }
      }
      return next;
    });
    setHistorySelectedGuid(guid);
    setSelectedRowKey(null);
    setMode('history');
  };

  const handleAddHistoryFiles = async (files: FileList | File[]): Promise<string[]> => {
    const fileArr = Array.from(files);
    if (fileArr.length === 0) return [];

    try {
      const { parsed, errors } = await parseFilesInWorker(
        fileArr,
        (current, total, fileName) => {
          setUploadProgress({ current, total, fileName });
        }
      );

      if (parsed.length > 0) {
        setHistorySnapshots((prev) => [...prev, ...parsed]);
      }
      return errors;
    } catch (err) {
      return [
        err instanceof Error
          ? err.message
          : 'Wystąpił błąd podczas wczytywania plików CSV.',
      ];
    } finally {
      setUploadProgress(null);
    }
  };

  const handleImportCompareToHistory = () => {
    setHistorySnapshots((prev) => {
      const next = [...prev];
      const existing = new Set(
        next.map((s) => `${s.sourceFileName}|${s.sourceFileModified}|${s.tasks.length}`)
      );
      for (const f of [fileA, fileB]) {
        if (!f) continue;
        const sig = `${f.sourceFileName}|${f.sourceFileModified}|${f.tasks.length}`;
        if (!existing.has(sig)) {
          next.push(f);
          existing.add(sig);
        }
      }
      return next;
    });
  };

  const handleClearHistorySnapshots = () => {
    resetScheduleWorker();
    setUploadProgress(null);
    setHistorySnapshots([]);
    setHistorySelectedGuid('');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 print:block print:min-h-0 print:bg-white print:text-slate-900">
      {/* Top Bar */}
      <header className="print:hidden sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs dark:border-slate-800 dark:bg-slate-900/95">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <PlanDiffLogo className="w-8 h-8 shrink-0" />
            <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              PlanDiff CSV
            </span>
          </div>

          <nav
            aria-label="Tryb pracy"
            className="flex items-center gap-6 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => setMode('compare')}
              className={`py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'compare'
                  ? 'border-blue-600 text-slate-900 dark:border-blue-400 dark:text-white'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Porównanie A vs B
            </button>
            <button
              type="button"
              onClick={() => setMode('history')}
              className={`py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'history'
                  ? 'border-blue-600 text-slate-900 dark:border-blue-400 dark:text-white'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Historia i trendy
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={downloadBasMacroFile}
              title="Pobierz moduł VBA Eksport_MPP_do_CSV.bas do MS Project"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Pobierz .BAS</span>
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              aria-label={darkMode ? 'Przełącz na jasny motyw' : 'Przełącz na ciemny motyw'}
            >
              {darkMode ? (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Jasny</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Ciemny</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6 print:max-w-none print:px-0 print:py-0">
        {mode === 'compare' ? (
          <>
            {/* File Upload Area */}
            <section aria-label="Wybór plików CSV">
              <div className="flex items-center justify-between gap-4 mb-3">
                <div>
                  <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
                    Porównywarka harmonogramów MS Project
                  </h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Dopasowanie po kluczu logicznym (<code className="font-mono">WPP + nazwa</code>), kontekście i diagnostyce GUID — lokalnie w przeglądarce.
                  </p>
                </div>

                {(fileA || fileB) && (
                  <button
                    type="button"
                    onClick={handleSwapFiles}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>Zamień A ↔ B</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
                <FileDropZone
                  label="Plik A (starszy / baza)"
                  roleDescription="Harmonogram bazowy lub poprzednia rewizja"
                  file={fileA}
                  error={errorA}
                  isLoading={loadingA}
                  onFileSelected={handleLoadFileA}
                  onClear={() => {
                    setFileA(null);
                    setErrorA(null);
                    setSelectedRowKey(null);
                  }}
                />
                <FileDropZone
                  label="Plik B (nowszy / aktualny)"
                  roleDescription="Aktualny harmonogram do porównania względem A"
                  file={fileB}
                  error={errorB}
                  isLoading={loadingB}
                  onFileSelected={handleLoadFileB}
                  onClear={() => {
                    setFileB(null);
                    setErrorB(null);
                    setSelectedRowKey(null);
                  }}
                />
              </div>
            </section>

            {/* Results, Progress, or Empty Guidance */}
            {isComparing ? (
              <section className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900 space-y-2">
                <Loader2 className="w-6 h-6 animate-spin text-blue-600 dark:text-blue-400 mx-auto" />
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Porównywanie harmonogramów w tle…
                </p>
              </section>
            ) : comparison && fileA && fileB ? (
              <>
                <SummaryAndFilters
                  fileA={fileA}
                  fileB={fileB}
                  summary={comparison.summary}
                  filteredCount={filteredAndSortedRows.length}
                  totalCount={comparison.rows.length}
                  filters={filters}
                  onFiltersChange={setFilters}
                  onExportCsv={() => exportDiffsToCsv(filteredAndSortedRows)}
                />

                <DiffResultsTable
                  rows={filteredAndSortedRows}
                  selectedRowKey={selectedRowKey}
                  sortColumn={sortColumn}
                  sortDirection={sortDirection}
                  onSort={handleSort}
                  onSelectRow={(row) => setSelectedRowKey(row.rowKey)}
                />
              </>
            ) : (
              <section className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Wczytaj oba pliki CSV, aby rozpocząć porównanie
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xl mx-auto mt-1.5 leading-relaxed">
                  Obsługiwane są eksporty z MS Project rozdzielane średnikiem (<code className="font-mono">;</code>) w kodowaniach{' '}
                  <span className="font-medium text-slate-700 dark:text-slate-300">UTF-16 LE</span>,{' '}
                  <span className="font-medium text-slate-700 dark:text-slate-300">UTF-8</span> oraz{' '}
                  <span className="font-medium text-slate-700 dark:text-slate-300">Windows-1250</span>.
                  Aby szybko wyeksportować pliki <code className="font-mono">.mpp</code> bezpośrednio z MS Project, pobierz gotowe makro VBA:
                </p>
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={downloadBasMacroFile}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Pobierz Eksport_MPP_do_CSV.bas</span>
                  </button>
                </div>
              </section>
            )}
          </>
        ) : (
          <GuidHistoryView
            snapshots={historySnapshots}
            selectedGuid={historySelectedGuid}
            fileA={fileA}
            fileB={fileB}
            uploadProgress={uploadProgress}
            onAddFiles={handleAddHistoryFiles}
            onImportFromCompare={handleImportCompareToHistory}
            onRemoveSnapshot={(id) =>
              setHistorySnapshots((prev) => prev.filter((s) => s.id !== id))
            }
            onClearSnapshots={handleClearHistorySnapshots}
            onSelectGuid={setHistorySelectedGuid}
          />
        )}
      </main>

      {/* Clean Footer with Author Signature (visible on screen and in PDF/print) */}
      <footer className="print-footer border-t border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/40">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 print:px-0 print:py-0 print:text-slate-700">
          <span>PlanDiff CSV · Lokalna porównywarka i analiza trendów MS Project</span>
          <span className="font-medium text-slate-700 dark:text-slate-300 print:text-slate-900">
            Wykonał Artur Wierzbicki
          </span>
        </div>
      </footer>

      {/* Detail Slide-over Drawer */}
      <TaskDetailDrawer
        row={selectedRow}
        hasPrev={selectedIndex > 0}
        hasNext={selectedIndex >= 0 && selectedIndex < filteredAndSortedRows.length - 1}
        onPrev={() => {
          if (selectedIndex > 0) {
            setSelectedRowKey(filteredAndSortedRows[selectedIndex - 1].rowKey);
          }
        }}
        onNext={() => {
          if (selectedIndex >= 0 && selectedIndex < filteredAndSortedRows.length - 1) {
            setSelectedRowKey(filteredAndSortedRows[selectedIndex + 1].rowKey);
          }
        }}
        onClose={() => setSelectedRowKey(null)}
        onOpenGuidHistory={handleOpenGuidHistory}
      />
    </div>
  );
}
