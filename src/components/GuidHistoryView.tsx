import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FolderTree,
  Loader2,
  Printer,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ParsedScheduleFile } from '../types/schedule';
import {
  HistoryMatchMode,
  matchesWbsSubtree,
  TaskHistoryTrack,
} from '../utils/historyTracks';
import { buildReportBaseFilename, extractWbsBranchOptions } from '../utils/scheduleDiff';
import { buildHistoryTracksInWorker } from '../utils/workerClient';
import { downloadBasMacroFile } from '../utils/vbaExportBas';
import { TaskTrendGanttCard } from './TaskTrendGanttCard';

export interface UploadProgressState {
  current: number;
  total: number;
  fileName: string;
}

interface GuidHistoryViewProps {
  snapshots: ParsedScheduleFile[];
  selectedGuid: string;
  fileA: ParsedScheduleFile | null;
  fileB: ParsedScheduleFile | null;
  uploadProgress: UploadProgressState | null;
  onAddFiles: (files: FileList | File[]) => Promise<string[]>;
  onImportFromCompare: () => void;
  onRemoveSnapshot: (id: string) => void;
  onClearSnapshots: () => void;
  onSelectGuid: (guid: string) => void;
}

type DisplayScope = 'single' | 'filtered_all';

const MAX_REVISIONS = 12;
const CATALOG_PAGE_SIZE = 50;

export const GuidHistoryView: React.FC<GuidHistoryViewProps> = ({
  snapshots,
  selectedGuid,
  fileA,
  fileB,
  uploadProgress,
  onAddFiles,
  onImportFromCompare,
  onRemoveSnapshot,
  onClearSnapshots,
  onSelectGuid,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const buildSeqRef = useRef(0);

  const [isDragging, setIsDragging] = useState(false);
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);
  const [limitWarning, setLimitWarning] = useState<string | null>(null);

  const [matchMode, setMatchMode] = useState<HistoryMatchMode>('smart');
  const [tracks, setTracks] = useState<TaskHistoryTrack[]>([]);
  const [isBuildingTracks, setIsBuildingTracks] = useState(false);

  const [taskSearch, setTaskSearch] = useState('');
  const [wbsSubtreePrefix, setWbsSubtreePrefix] = useState('');
  const [selectedTrackKey, setSelectedTrackKey] = useState<string>('');
  const [displayScope, setDisplayScope] = useState<DisplayScope>('single');
  const [sharedTimeAxis, setSharedTimeAxis] = useState<boolean>(true);

  const [catalogPage, setCatalogPage] = useState<number>(1);
  const [multiPage, setMultiPage] = useState<number>(1);
  const [multiPageSize, setMultiPageSize] = useState<number>(15);

  // Sort snapshots chronologically by source_file_modified (oldest -> newest), capped at 12
  const sortedSnapshots = useMemo(() => {
    return [...snapshots]
      .sort((a, b) => a.sourceFileModifiedMs - b.sourceFileModifiedMs)
      .slice(0, MAX_REVISIONS);
  }, [snapshots]);

  // Build resilient multi-revision tracks off the main UI thread
  useEffect(() => {
    const seq = ++buildSeqRef.current;

    if (sortedSnapshots.length === 0) {
      setTracks([]);
      setIsBuildingTracks(false);
      return;
    }

    setIsBuildingTracks(true);
    buildHistoryTracksInWorker(sortedSnapshots, matchMode)
      .then((built) => {
        if (buildSeqRef.current !== seq) return;
        setTracks(built);
      })
      .catch((err) => {
        if (buildSeqRef.current !== seq) return;
        setUploadErrors((prev) => [
          ...prev,
          err instanceof Error
            ? err.message
            : 'Wystąpił błąd podczas budowania historii zadań.',
        ]);
      })
      .finally(() => {
        if (buildSeqRef.current === seq) {
          setIsBuildingTracks(false);
        }
      });
  }, [sortedSnapshots, matchMode]);

  // All WBS branches across all loaded CSV revisions, sorted numerically without truncation
  const summaryWbsOptions = useMemo(() => {
    return extractWbsBranchOptions(sortedSnapshots);
  }, [sortedSnapshots]);

  // Sync incoming selectedGuid prop (e.g. from DetailDrawer) to matching track
  useEffect(() => {
    const clean = selectedGuid.trim();
    if (!clean || tracks.length === 0) return;
    const found = tracks.find(
      (t) =>
        t.latestGuid === clean ||
        t.entries.some((e) => e.task?.guid === clean)
    );
    if (found) {
      setSelectedTrackKey(found.trackKey);
    }
  }, [selectedGuid, tracks]);

  // Fast O(N) filtering using precomputed searchBlob
  const filteredTracks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    const wbsPrefix = wbsSubtreePrefix.trim();

    if (!q && !wbsPrefix) return tracks;

    return tracks.filter((t) => {
      if (wbsPrefix) {
        const anyWbsMatches =
          matchesWbsSubtree(t.latestWbs, wbsPrefix) ||
          t.entries.some((e) => e.task && matchesWbsSubtree(e.task.wbs, wbsPrefix));
        if (!anyWbsMatches) return false;
      }

      if (q && !t.searchBlob.includes(q)) {
        return false;
      }

      return true;
    });
  }, [tracks, taskSearch, wbsSubtreePrefix]);

  // Reset pagination when filter changes
  useEffect(() => {
    setCatalogPage(1);
    setMultiPage(1);
  }, [taskSearch, wbsSubtreePrefix, matchMode, sortedSnapshots.length]);

  const activeTrack = useMemo(() => {
    if (selectedTrackKey) {
      const byKey = tracks.find((t) => t.trackKey === selectedTrackKey);
      if (byKey) return byKey;
    }
    if (selectedGuid.trim()) {
      const clean = selectedGuid.trim();
      const byGuid = tracks.find(
        (t) =>
          t.latestGuid === clean ||
          t.entries.some((e) => e.task?.guid === clean)
      );
      if (byGuid) return byGuid;
    }
    return filteredTracks[0] ?? null;
  }, [tracks, selectedTrackKey, selectedGuid, filteredTracks]);

  const catalogTotalPages = Math.max(
    1,
    Math.ceil(filteredTracks.length / CATALOG_PAGE_SIZE)
  );
  const safeCatalogPage = Math.min(catalogPage, catalogTotalPages);
  const visibleCatalogTracks = useMemo(() => {
    const start = (safeCatalogPage - 1) * CATALOG_PAGE_SIZE;
    return filteredTracks.slice(start, start + CATALOG_PAGE_SIZE);
  }, [filteredTracks, safeCatalogPage]);

  const multiTotalPages = Math.max(
    1,
    Math.ceil(filteredTracks.length / multiPageSize)
  );
  const safeMultiPage = Math.min(multiPage, multiTotalPages);
  const displayedMultiTracks = useMemo(() => {
    const start = (safeMultiPage - 1) * multiPageSize;
    return filteredTracks.slice(start, start + multiPageSize);
  }, [filteredTracks, safeMultiPage, multiPageSize]);

  // Global time bounds across currently displayed tracks
  const globalBounds = useMemo(() => {
    const scopeTracks =
      displayScope === 'filtered_all'
        ? displayedMultiTracks
        : activeTrack
          ? [activeTrack]
          : [];
    let minMs = Infinity;
    let maxMs = -Infinity;
    for (const tr of scopeTracks) {
      if (tr.minMs !== null && tr.minMs < minMs) minMs = tr.minMs;
      if (tr.maxMs !== null && tr.maxMs > maxMs) maxMs = tr.maxMs;
    }
    if (!Number.isFinite(minMs) || !Number.isFinite(maxMs)) {
      return { minMs: null, maxMs: null };
    }
    return { minMs, maxMs };
  }, [displayScope, displayedMultiTracks, activeTrack]);

  const handleFilesProcess = async (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    const remainingSlots = MAX_REVISIONS - snapshots.length;

    if (remainingSlots <= 0) {
      setLimitWarning(
        `Osiągnięto limit ${MAX_REVISIONS} rewizji. Usuń wybrany plik lub wyczyść listę, aby dodać kolejne.`
      );
      return;
    }

    const toProcess = fileArray.slice(0, remainingSlots);
    if (fileArray.length > remainingSlots) {
      setLimitWarning(
        `Wczytano maksymalnie ${MAX_REVISIONS} rewizji — pominięto ${
          fileArray.length - remainingSlots
        } nadmiarowych plików.`
      );
    } else {
      setLimitWarning(null);
    }

    const errors = await onAddFiles(toProcess);
    setUploadErrors(errors);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      await handleFilesProcess(e.dataTransfer.files);
    }
  };

  const handleClearAll = () => {
    buildSeqRef.current++;
    setTracks([]);
    setIsBuildingTracks(false);
    setUploadErrors([]);
    setLimitWarning(null);
    setSelectedTrackKey('');
    setTaskSearch('');
    setWbsSubtreePrefix('');
    setCatalogPage(1);
    setMultiPage(1);
    if (inputRef.current) inputRef.current.value = '';
    onClearSnapshots();
  };

  const handlePrint = () => {
    const firstSnap = sortedSnapshots[0];
    const lastSnap = sortedSnapshots[sortedSnapshots.length - 1] ?? firstSnap;
    const prevTitle = document.title;
    document.title = buildReportBaseFilename(firstSnap, lastSnap);

    let timer: ReturnType<typeof setTimeout> | null = null;
    const restore = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      document.title = prevTitle;
      window.removeEventListener('afterprint', restore);
    };
    window.addEventListener('afterprint', restore);
    timer = setTimeout(restore, 30000);
    window.print();
  };

  const canImportFromCompare = Boolean(fileA || fileB);

  return (
    <div className="space-y-5">
      {/* Print-Only Formal Header */}
      <div className="hidden print-only border-b border-slate-300 pb-3 mb-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              PlanDiff CSV — Raport historii i trendów harmonogramu
            </h1>
            <div className="text-xs text-slate-600 mt-0.5 space-x-3">
              <span>
                Tryb łączenia:{' '}
                <strong>
                  {matchMode === 'smart'
                    ? 'GUID + Klucz logiczny (WBS + nazwa)'
                    : matchMode === 'logical'
                      ? 'Klucz logiczny (WBS + nazwa)'
                      : 'Tylko GUID'}
                </strong>
              </span>
              {wbsSubtreePrefix && (
                <span>
                  · Poddrzewo WBS: <strong className="font-mono">{wbsSubtreePrefix}</strong>
                </span>
              )}
              <span>
                · Liczba rewizji: <strong>{sortedSnapshots.length}</strong>
              </span>
            </div>
          </div>
          <div className="text-right text-[11px] text-slate-500 font-mono">
            <div>Wygenerowano: {new Date().toISOString().slice(0, 16).replace('T', ' ')}</div>
            <div>Wykonał Artur Wierzbicki</div>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-slate-600 font-mono">
          {sortedSnapshots.map((s, i) => (
            <span key={s.id}>
              #{i + 1}: {s.sourceFileName} ({s.sourceFileModified})
            </span>
          ))}
        </div>
      </div>

      {/* Multi-file Upload & Snapshots List (hidden on print) */}
      <section className="no-print rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Historia i trendy zadań (2–12 rewizji CSV)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Wczytaj od 2 do 12 plików CSV posortowanych chronologicznie po{' '}
              <code className="font-mono">source_file_modified</code>. Parsowanie i łączenie działa w tle (Web Worker) bez blokowania interfejsu.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canImportFromCompare && (
              <button
                type="button"
                onClick={onImportFromCompare}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                Dodaj pliki A/B z porównywarki
              </button>
            )}
            <button
              type="button"
              onClick={downloadBasMacroFile}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Eksport_MPP_do_CSV.bas</span>
            </button>
            {snapshots.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-600 hover:text-red-600 hover:border-red-200 dark:border-slate-700 dark:text-slate-300 dark:hover:text-red-400 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Wyczyść wszystkie</span>
              </button>
            )}
          </div>
        </div>

        {/* Multi-File Drop Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setIsDragging(false);
          }}
          onDrop={handleDrop}
          className={`rounded-xl border border-dashed p-4 text-center transition-colors ${
            isDragging
              ? 'border-blue-500 bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/30'
              : 'border-slate-300 bg-slate-50/60 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-800/30 dark:hover:border-slate-600'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".csv,.txt"
            multiple
            disabled={Boolean(uploadProgress)}
            onChange={async (e) => {
              if (e.target.files?.length) {
                await handleFilesProcess(e.target.files);
              }
              e.target.value = '';
            }}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={Boolean(uploadProgress)}
            className="inline-flex flex-col items-center cursor-pointer disabled:opacity-60"
          >
            <Upload className="w-5 h-5 text-slate-400 mb-1" />
            <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Upuść pliki CSV (2–12 rewizji) lub kliknij, aby wybrać
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Obsługa UTF-16 LE, UTF-8 oraz Windows-1250 · Aktualnie wczytano:{' '}
              {sortedSnapshots.length}/{MAX_REVISIONS}
            </span>
          </button>
        </div>

        {/* File Parsing Progress Bar */}
        {uploadProgress && (
          <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3 text-xs text-blue-900 dark:border-blue-900/70 dark:bg-blue-950/30 dark:text-blue-200 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Loader2 className="w-4 h-4 animate-spin shrink-0 text-blue-600 dark:text-blue-400" />
                <span className="truncate font-medium">
                  Przetwarzanie pliku {uploadProgress.current} z {uploadProgress.total}:{' '}
                  <span className="font-mono">{uploadProgress.fileName}</span>
                </span>
              </div>
              <span className="font-mono tabular-nums shrink-0">
                {Math.round((uploadProgress.current / uploadProgress.total) * 100)}%
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-blue-200/70 dark:bg-blue-900/60 overflow-hidden">
              <div
                className="h-full bg-blue-600 dark:bg-blue-400 transition-all"
                style={{
                  width: `${Math.round((uploadProgress.current / uploadProgress.total) * 100)}%`,
                }}
              />
            </div>
          </div>
        )}

        {limitWarning && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200">
            {limitWarning}
          </div>
        )}

        {uploadErrors.length > 0 && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300 space-y-1">
            {uploadErrors.map((err, i) => (
              <div key={i} className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{err}</span>
              </div>
            ))}
          </div>
        )}

        {/* Chronological Snapshot List */}
        {sortedSnapshots.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                Wczytane rewizje ({sortedSnapshots.length}, od najstarszej do najmłodszej):
              </span>
              {sortedSnapshots.length === 1 && (
                <span className="text-amber-700 dark:text-amber-400">
                  Dodaj co najmniej 2. plik CSV, aby zobaczyć trendy zmian między rewizjami.
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2.5">
              {sortedSnapshots.map((snap, idx) => (
                <div
                  key={snap.id}
                  className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/50"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-slate-900 dark:text-slate-100">
                      <span className="font-mono text-slate-400 tabular-nums">
                        #{idx + 1}
                      </span>
                      <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                      <span className="truncate font-mono">{snap.sourceFileName}</span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      <span className="font-mono">{snap.sourceFileModified}</span>
                      <span aria-hidden="true">·</span>
                      <span>{snap.tasks.length} zadań</span>
                      <span aria-hidden="true">·</span>
                      <span>{snap.detectedEncoding}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveSnapshot(snap.id)}
                    className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer shrink-0"
                    aria-label={`Usuń ${snap.sourceFileName}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Filter & Matching Toolbar (hidden on print) */}
      {sortedSnapshots.length > 0 && (
        <section className="no-print rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
            {/* Matching Mode */}
            <div className="lg:col-span-4">
              <label
                htmlFor="history-match-mode"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Metoda łączenia zadań między rewizjami
              </label>
              <select
                id="history-match-mode"
                value={matchMode}
                onChange={(e) => setMatchMode(e.target.value as HistoryMatchMode)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="smart">
                  GUID + Klucz logiczny (WBS + nazwa) — zalecane
                </option>
                <option value="logical">
                  Tylko klucz logiczny (znormalizowany WBS + nazwa)
                </option>
                <option value="guid">Tylko identyfikator GUID</option>
              </select>
            </div>

            {/* WBS Subtree Filter */}
            <div className="lg:col-span-4">
              <label
                htmlFor="wbs-subtree-input"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Stos poniżej sumarycznego WBS (poddrzewo)
              </label>
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <FolderTree className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="wbs-subtree-input"
                    type="text"
                    value={wbsSubtreePrefix}
                    onChange={(e) => setWbsSubtreePrefix(e.target.value)}
                    placeholder="np. 1.2 lub 1.5.8"
                    className="w-full pl-8 pr-7 py-2 text-xs font-mono rounded-lg border border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                  {wbsSubtreePrefix && (
                    <button
                      type="button"
                      onClick={() => setWbsSubtreePrefix('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      aria-label="Wyczyść filtr WBS"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {summaryWbsOptions.length > 0 && (
                  <select
                    aria-label="Wybierz zadanie sumaryczne WBS"
                    value={
                      summaryWbsOptions.some((o) => o.wbs === wbsSubtreePrefix)
                        ? wbsSubtreePrefix
                        : ''
                    }
                    onChange={(e) => setWbsSubtreePrefix(e.target.value)}
                    className="max-w-[200px] px-2.5 py-2 text-xs rounded-lg border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <option value="">Gałąź WBS ({summaryWbsOptions.length})…</option>
                    {summaryWbsOptions.map((opt) => (
                      <option key={opt.wbs} value={opt.wbs}>
                        {opt.wbs}
                        {opt.name ? ` · ${opt.name.slice(0, 40)}` : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {/* Search by Name, WBS, ID or GUID */}
            <div className="lg:col-span-4">
              <label
                htmlFor="history-task-search"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Szukaj zadania (nazwa, WBS, ID lub GUID)
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="history-task-search"
                  type="text"
                  value={taskSearch}
                  onChange={(e) => setTaskSearch(e.target.value)}
                  placeholder="Wpisz nazwę, WBS, ID lub GUID..."
                  className="w-full pl-8 pr-7 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                {taskSearch && (
                  <button
                    type="button"
                    onClick={() => setTaskSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    aria-label="Wyczyść wyszukiwanie"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Display Scope & Print Action */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
                <button
                  type="button"
                  onClick={() => setDisplayScope('single')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    displayScope === 'single'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  Wybrane zadanie
                </button>
                <button
                  type="button"
                  onClick={() => setDisplayScope('filtered_all')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    displayScope === 'filtered_all'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  Wszystkie z filtra ({filteredTracks.length})
                </button>
              </div>

              {displayScope === 'filtered_all' && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={sharedTimeAxis}
                  onClick={() => setSharedTimeAxis((v) => !v)}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                    sharedTimeAxis
                      ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-500/80 dark:bg-blue-950/40 dark:text-blue-300'
                      : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  <span
                    className={`w-3.5 h-3.5 rounded-sm border flex items-center justify-center text-[10px] ${
                      sharedTimeAxis
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                  >
                    {sharedTimeAxis ? '✓' : ''}
                  </span>
                  <span>Wspólna skala osi czasu</span>
                </button>
              )}

              {isBuildingTracks && (
                <span className="inline-flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Łączenie historii zadań w tle…</span>
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handlePrint}
              disabled={filteredTracks.length === 0 || isBuildingTracks}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Drukuj / Zapisz jako PDF</span>
            </button>
          </div>
        </section>
      )}

      {/* Main Content */}
      {sortedSnapshots.length > 0 && (
        <>
          {isBuildingTracks && tracks.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 py-16 text-center space-y-2">
              <Loader2 className="w-7 h-7 animate-spin text-blue-600 dark:text-blue-400 mx-auto" />
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Analizowanie i łączenie zadań z {sortedSnapshots.length} plików CSV…
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Przetwarzanie odbywa się w tle, interfejs pozostaje responsywny.
              </p>
            </div>
          ) : displayScope === 'single' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left Panel: Paginated Task List (hidden on print) */}
              <div className="no-print lg:col-span-4 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                    Lista zadań ({filteredTracks.length})
                  </span>
                  {wbsSubtreePrefix && (
                    <span className="font-mono text-blue-600 dark:text-blue-400">
                      WBS {wbsSubtreePrefix}.*
                    </span>
                  )}
                </div>

                <div className="max-h-[540px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  {visibleCatalogTracks.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      Brak zadań spełniających wybrane filtry.
                    </div>
                  ) : (
                    visibleCatalogTracks.map((item) => {
                      const active = activeTrack?.trackKey === item.trackKey;
                      return (
                        <button
                          key={item.trackKey}
                          type="button"
                          onClick={() => {
                            setSelectedTrackKey(item.trackKey);
                            onSelectGuid(item.latestGuid);
                          }}
                          className={`w-full text-left px-4 py-2.5 transition-colors cursor-pointer ${
                            active
                              ? 'bg-blue-50 dark:bg-blue-950/40'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-mono font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                              {item.latestWbs || '—'}
                              {item.latestId ? ` · ID ${item.latestId}` : ''}
                            </span>
                            <div className="flex items-center gap-2 text-[11px] tabular-nums">
                              {item.guidChangesCount > 0 && (
                                <span className="text-indigo-600 dark:text-indigo-400 font-medium">
                                  {item.guidChangesCount}× GUID
                                </span>
                              )}
                              <span className="text-slate-400">
                                {item.appearances}/{sortedSnapshots.length}
                              </span>
                            </div>
                          </div>
                          <div
                            className={`text-sm text-slate-900 dark:text-slate-100 truncate mt-0.5 ${
                              item.isSummary ? 'font-semibold' : 'font-medium'
                            }`}
                          >
                            {item.latestName || '(bez nazwy)'}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                            {item.latestGuid || 'brak GUID'}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Catalog Pagination */}
                {catalogTotalPages > 1 && (
                  <div className="px-3 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    <button
                      type="button"
                      disabled={safeCatalogPage <= 1}
                      onClick={() => setCatalogPage(safeCatalogPage - 1)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Poprz.</span>
                    </button>
                    <span>
                      {safeCatalogPage} / {catalogTotalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safeCatalogPage >= catalogTotalPages}
                      onClick={() => setCatalogPage(safeCatalogPage + 1)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      <span>Nast.</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Right Panel: Selected Task Gantt Trend Card */}
              <div className="lg:col-span-8 print:col-span-12">
                {activeTrack ? (
                  <TaskTrendGanttCard
                    track={activeTrack}
                    totalSnapshots={sortedSnapshots.length}
                    defaultExpandedDetails={true}
                  />
                ) : (
                  <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 py-16 text-center">
                    <CalendarClock className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      Wybierz zadanie z listy po lewej stronie
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Wyświetlisz wykres trendu Gantta, przesunięcia dat, czas trwania oraz zmiany GUID między rewizjami.
                    </p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Multi-Task Paginated Filtered Gantt Trend Stack */
            <div className="space-y-4">
              {filteredTracks.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Brak zadań spełniających aktywne filtry
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Zmień prefiks WBS lub frazę wyszukiwania.
                  </p>
                </div>
              ) : (
                <>
                  {filteredTracks.length > multiPageSize && (
                    <div className="no-print rounded-xl border border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
                      <div className="flex items-center gap-2 tabular-nums">
                        <span>
                          Wyświetlono <strong>{displayedMultiTracks.length}</strong> z{' '}
                          <strong>{filteredTracks.length}</strong> zadań (strona{' '}
                          {safeMultiPage}/{multiTotalPages})
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Na stronie:</span>
                        {[15, 30, 50].map((size) => (
                          <button
                            key={size}
                            type="button"
                            onClick={() => {
                              setMultiPageSize(size);
                              setMultiPage(1);
                            }}
                            className={`px-2 py-0.5 rounded border cursor-pointer ${
                              multiPageSize === size
                                ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                                : 'border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {size}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-2 tabular-nums">
                        <button
                          type="button"
                          disabled={safeMultiPage <= 1}
                          onClick={() => setMultiPage(safeMultiPage - 1)}
                          className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                        >
                          Poprzednia
                        </button>
                        <button
                          type="button"
                          disabled={safeMultiPage >= multiTotalPages}
                          onClick={() => setMultiPage(safeMultiPage + 1)}
                          className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                        >
                          Następna
                        </button>
                      </div>
                    </div>
                  )}

                  {displayedMultiTracks.map((track) => (
                    <TaskTrendGanttCard
                      key={track.trackKey}
                      track={track}
                      totalSnapshots={sortedSnapshots.length}
                      globalMinMs={sharedTimeAxis ? globalBounds.minMs : null}
                      globalMaxMs={sharedTimeAxis ? globalBounds.maxMs : null}
                    />
                  ))}
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
