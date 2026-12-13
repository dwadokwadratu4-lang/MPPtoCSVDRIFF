import React from 'react';
import {
  AlertTriangle,
  Download,
  FolderTree,
  Info,
  Printer,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  CompareMatchMode,
  ComparisonSummary,
  DiffStatus,
  ParsedScheduleFile,
} from '../types/schedule';
import { WbsBranchOption } from '../utils/scheduleDiff';

export type StatusFilterValue = 'ALL' | 'REAL_CHANGES' | DiffStatus;

export interface FilterState {
  status: StatusFilterValue;
  search: string;
  wbsSubtree: string;
  onlyWorkingTasks: boolean;
  onlyMilestones: boolean;
  onlyCritical: boolean;
  onlyDateChanges: boolean;
}

interface SummaryAndFiltersProps {
  fileA: ParsedScheduleFile;
  fileB: ParsedScheduleFile;
  summary: ComparisonSummary;
  wbsBranchOptions: WbsBranchOption[];
  matchMode: CompareMatchMode;
  onMatchModeChange: (next: CompareMatchMode) => void;
  filteredCount: number;
  totalCount: number;
  filters: FilterState;
  onFiltersChange: (next: FilterState) => void;
  onExportCsv: () => void;
  onExportPdf: () => void;
}

export const SummaryAndFilters: React.FC<SummaryAndFiltersProps> = ({
  fileA,
  fileB,
  summary,
  wbsBranchOptions,
  matchMode,
  onMatchModeChange,
  filteredCount,
  totalCount,
  filters,
  onFiltersChange,
  onExportCsv,
  onExportPdf,
}) => {
  const hasActiveFilters =
    filters.status !== 'ALL' ||
    filters.search.trim() !== '' ||
    filters.wbsSubtree.trim() !== '' ||
    filters.onlyWorkingTasks ||
    filters.onlyMilestones ||
    filters.onlyCritical ||
    filters.onlyDateChanges;

  const toggleStatusCard = (target: StatusFilterValue) => {
    onFiltersChange({
      ...filters,
      status: filters.status === target ? 'ALL' : target,
    });
  };

  const resetFilters = () => {
    onFiltersChange({
      status: 'ALL',
      search: '',
      wbsSubtree: '',
      onlyWorkingTasks: false,
      onlyMilestones: false,
      onlyCritical: false,
      onlyDateChanges: false,
    });
  };

  return (
    <section className="no-print space-y-4">
      {/* File Comparison Context Bar */}
      <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-900 dark:text-slate-100">Plik A:</span>
            <span className="font-mono">{fileA.sourceFileName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {fileA.sourceFileModified}
            </span>
          </div>
          <span className="text-slate-400 hidden sm:inline" aria-hidden="true">
            →
          </span>
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-900 dark:text-slate-100">Plik B:</span>
            <span className="font-mono">{fileB.sourceFileName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {fileB.sourceFileModified}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
          <span>Zadania w A: {summary.totalInA}</span>
          <span aria-hidden="true">·</span>
          <span>Zadania w B: {summary.totalInB}</span>
          <span aria-hidden="true">·</span>
          <span>Dopasowane: {summary.matchedCount}</span>
          {summary.uniqueIdChanges > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-indigo-700 dark:text-indigo-300 font-medium">
                Zmiany Unique ID: {summary.uniqueIdChanges}
              </span>
            </>
          )}
          <div className="flex items-center gap-1.5 pl-1">
            <label
              htmlFor="compare-match-mode"
              className="text-slate-600 dark:text-slate-300 font-medium whitespace-nowrap"
            >
              Dopasowanie:
            </label>
            <select
              id="compare-match-mode"
              value={matchMode}
              onChange={(e) => onMatchModeChange(e.target.value as CompareMatchMode)}
              className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="smart">
                GUID + Klucz logiczny (WBS + nazwa) — zalecane
              </option>
              <option value="guid">Tylko GUID (tryb ścisły)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Diagnostic Banner for GUID Changes */}
      {summary.isMassGuidChange ? (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50/80 px-4 py-3 text-xs text-amber-950 dark:border-amber-800/80 dark:bg-amber-950/35 dark:text-amber-200 flex items-start gap-3"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1 leading-relaxed">
            <div className="font-semibold">
              Wykryto masową zmianę identyfikatorów GUID ({summary.guidChangePercent}% dopasowanych zadań ·{' '}
              {summary.totalGuidChanges} z {summary.matchedCount})
            </div>
            <p className="text-amber-900/90 dark:text-amber-200/90">
              Pomiędzy plikami A i B doszło do regeneracji GUID w ponad 10% zadań (np. ponowny zapis lub odtworzenie pliku MS Project). Zastosowano dopasowanie po kluczu logicznym (<span className="font-medium">WPP + nazwa</span>) oraz kontekście, aby nie zgłaszać tych pozycji jako fałszywie usuniętych i dodanych. Elementy o zmienionym wyłącznie GUID oznaczono osobno jako <span className="font-medium">Zmiana samego GUID</span>.
            </p>
          </div>
        </div>
      ) : summary.totalGuidChanges > 0 ? (
        <div className="rounded-xl border border-blue-200 bg-blue-50/60 px-4 py-2.5 text-xs text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200 flex items-start gap-2.5">
          <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
          <span>
            Wykryto zmianę GUID w{' '}
            <strong className="tabular-nums">{summary.totalGuidChanges}</strong>{' '}
            dopasowanych zadaniach ({summary.guidChangePercent}%). Zostały one powiązane po kluczu WPP + nazwa lub kontekście, bez oznaczania jako dodane/usunięte.
          </span>
        </div>
      ) : null}

      {/* 7-Column Numerical Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <button
          type="button"
          onClick={() => toggleStatusCard('UNCHANGED')}
          className={`text-left rounded-xl border px-3.5 py-3 transition-colors cursor-pointer ${
            filters.status === 'UNCHANGED'
              ? 'border-slate-500 bg-slate-100/80 dark:border-slate-500 dark:bg-slate-800/80'
              : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
          }`}
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Bez zmian
          </div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-700 dark:text-slate-200">
            {summary.unchanged}
          </div>
        </button>

        <button
          type="button"
          onClick={() => toggleStatusCard('CHANGED')}
          className={`text-left rounded-xl border px-3.5 py-3 transition-colors cursor-pointer ${
            filters.status === 'CHANGED'
              ? 'border-amber-500 bg-amber-50/70 dark:border-amber-500/80 dark:bg-amber-950/30'
              : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
          }`}
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Zmienione
          </div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-amber-600 dark:text-amber-400">
            {summary.changed}
          </div>
        </button>

        <button
          type="button"
          onClick={() => toggleStatusCard('GUID_ONLY')}
          className={`text-left rounded-xl border px-3.5 py-3 transition-colors cursor-pointer ${
            filters.status === 'GUID_ONLY'
              ? 'border-indigo-500 bg-indigo-50/70 dark:border-indigo-500/80 dark:bg-indigo-950/30'
              : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
          }`}
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Zmiana samego GUID
          </div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
            {summary.guidOnly}
          </div>
        </button>

        <button
          type="button"
          onClick={() => toggleStatusCard('ADDED')}
          className={`text-left rounded-xl border px-3.5 py-3 transition-colors cursor-pointer ${
            filters.status === 'ADDED'
              ? 'border-emerald-500 bg-emerald-50/70 dark:border-emerald-500/80 dark:bg-emerald-950/30'
              : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
          }`}
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Dodane
          </div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
            {summary.added}
          </div>
        </button>

        <button
          type="button"
          onClick={() => toggleStatusCard('REMOVED')}
          className={`text-left rounded-xl border px-3.5 py-3 transition-colors cursor-pointer ${
            filters.status === 'REMOVED'
              ? 'border-red-500 bg-red-50/70 dark:border-red-500/80 dark:bg-red-950/30'
              : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
          }`}
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Usunięte
          </div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-red-600 dark:text-red-400">
            {summary.removed}
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            onFiltersChange({ ...filters, onlyCritical: !filters.onlyCritical })
          }
          className={`text-left rounded-xl border px-3.5 py-3 transition-colors cursor-pointer ${
            filters.onlyCritical
              ? 'border-blue-500 bg-blue-50/70 dark:border-blue-500/80 dark:bg-blue-950/30'
              : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
          }`}
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Krytyczne (w B)
          </div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {summary.criticalInB}
          </div>
        </button>

        <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-3 dark:border-slate-800 dark:bg-slate-900 col-span-2 sm:col-span-2 lg:col-span-1">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Ujemny zapas (w B)
          </div>
          <div
            className={`mt-1 text-2xl font-semibold font-mono tabular-nums ${
              summary.negativeSlackInB > 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {summary.negativeSlackInB}
          </div>
        </div>
      </div>

      {/* Filters & Export Toolbar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Status Segmented Control */}
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
            {(
              [
                { value: 'ALL', label: 'Wszystkie' },
                { value: 'REAL_CHANGES', label: 'Realne zmiany' },
                { value: 'CHANGED', label: 'Zmienione' },
                { value: 'GUID_ONLY', label: 'Zmiana GUID' },
                { value: 'ADDED', label: 'Dodane' },
                { value: 'REMOVED', label: 'Usunięte' },
                { value: 'UNCHANGED', label: 'Bez zmian' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onFiltersChange({ ...filters, status: opt.value })}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filters.status === opt.value
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Search, WBS Subtree & Compact Report Buttons */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5">
            <div className="flex items-center gap-1.5">
              <div className="relative w-36 sm:w-40">
                <FolderTree className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={filters.wbsSubtree}
                  onChange={(e) =>
                    onFiltersChange({ ...filters, wbsSubtree: e.target.value })
                  }
                  placeholder="Poddrzewo WBS"
                  aria-label="Filtr poddrzewa WBS"
                  className="w-full pl-8 pr-6 py-2 text-xs font-mono rounded-lg border border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
                {filters.wbsSubtree && (
                  <button
                    type="button"
                    onClick={() => onFiltersChange({ ...filters, wbsSubtree: '' })}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    aria-label="Wyczyść filtr WBS"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {wbsBranchOptions.length > 0 && (
                <select
                  aria-label="Gałąź WBS"
                  value={
                    wbsBranchOptions.some((o) => o.wbs === filters.wbsSubtree)
                      ? filters.wbsSubtree
                      : ''
                  }
                  onChange={(e) =>
                    onFiltersChange({ ...filters, wbsSubtree: e.target.value })
                  }
                  className="max-w-[175px] px-2.5 py-2 text-xs rounded-lg border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <option value="">Gałąź WBS ({wbsBranchOptions.length})…</option>
                  {wbsBranchOptions.map((opt) => (
                    <option key={opt.wbs} value={opt.wbs}>
                      {opt.wbs}
                      {opt.name ? ` · ${opt.name.slice(0, 36)}` : ''}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="relative flex-1 sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) =>
                  onFiltersChange({ ...filters, search: e.target.value })
                }
                placeholder="Szukaj: nazwa, WPP, GUID, UID..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onExportCsv}
                disabled={filteredCount === 0}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Raport CSV</span>
              </button>

              <button
                type="button"
                onClick={onExportPdf}
                disabled={filteredCount === 0}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Raport PDF</span>
              </button>
            </div>
          </div>
        </div>

        {/* Toggle Switches + Count */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                {
                  key: 'onlyWorkingTasks',
                  label: 'Tylko zadania robocze (bez sumarycznych)',
                },
                {
                  key: 'onlyMilestones',
                  label: 'Tylko kamienie milowe',
                },
                {
                  key: 'onlyCritical',
                  label: 'Tylko ścieżka krytyczna',
                },
                {
                  key: 'onlyDateChanges',
                  label: 'Tylko zmiany dat start/finish',
                },
              ] as const
            ).map((toggle) => {
              const active = filters[toggle.key];
              return (
                <button
                  key={toggle.key}
                  type="button"
                  role="switch"
                  aria-checked={active}
                  onClick={() =>
                    onFiltersChange({
                      ...filters,
                      [toggle.key]: !active,
                    })
                  }
                  className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-500/80 dark:bg-blue-950/40 dark:text-blue-300'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <span
                    className={`w-3.5 h-3.5 rounded-sm border flex items-center justify-center text-[10px] ${
                      active
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                  >
                    {active ? '✓' : ''}
                  </span>
                  <span>{toggle.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>
              Wyświetlono <strong className="text-slate-900 dark:text-slate-100">{filteredCount}</strong> z {totalCount} wierszy
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 font-medium whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Wyczyść filtry</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
