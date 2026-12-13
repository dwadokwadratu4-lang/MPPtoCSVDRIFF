import React, { useEffect, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Copy, History, X } from 'lucide-react';
import {
  ALL_SCHEDULE_COLUMNS,
  FIELD_LABELS,
  MONITORED_FIELDS,
  MonitoredFieldKey,
  TaskDiffRow,
} from '../types/schedule';
import { compareDependencyLists, formatDeltaDays } from '../utils/scheduleDiff';

interface TaskDetailDrawerProps {
  row: TaskDiffRow | null;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  onOpenGuidHistory: (guid: string) => void;
}

const MONITORED_SET = new Set<string>(MONITORED_FIELDS);

export const TaskDetailDrawer: React.FC<TaskDetailDrawerProps> = ({
  row,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  onClose,
  onOpenGuidHistory,
}) => {
  const [copiedKey, setCopiedKey] = useState<'A' | 'B' | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!row) return;
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [row, onClose]);

  if (!row) return null;

  const predDiff = compareDependencyLists(
    row.taskA?.predecessors ?? '',
    row.taskB?.predecessors ?? ''
  );
  const succDiff = compareDependencyLists(
    row.taskA?.successors ?? '',
    row.taskB?.successors ?? ''
  );

  const handleCopyGuid = async (guidValue: string, which: 'A' | 'B') => {
    try {
      await navigator.clipboard.writeText(guidValue);
      setCopiedKey(which);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const renderDependencySection = (
    title: string,
    rawA: string,
    rawB: string,
    diff: ReturnType<typeof compareDependencyLists>
  ) => {
    const hasAny = Boolean(rawA || rawB);
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            {title}
          </h4>
          {diff.added.length === 0 && diff.removed.length === 0 ? (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Bez zmian
            </span>
          ) : (
            <span className="text-xs font-medium text-amber-700 dark:text-amber-400 tabular-nums">
              +{diff.added.length} / -{diff.removed.length}
            </span>
          )}
        </div>

        {!hasAny ? (
          <p className="text-xs text-slate-400 dark:text-slate-500">Brak powiązań</p>
        ) : (
          <div className="space-y-2 text-xs font-mono">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-2">
                <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400 mb-1">
                  Plik A
                </div>
                <div className="text-slate-800 dark:text-slate-200 break-all">
                  {rawA || '—'}
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-2">
                <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400 mb-1">
                  Plik B
                </div>
                <div className="text-slate-800 dark:text-slate-200 break-all">
                  {rawB || '—'}
                </div>
              </div>
            </div>

            {(diff.added.length > 0 || diff.removed.length > 0) && (
              <div className="flex flex-wrap gap-1.5 pt-1 font-mono text-[11px]">
                {diff.added.map((item) => (
                  <span
                    key={`add-${item}`}
                    className="px-2 py-0.5 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-300"
                  >
                    + {item}
                  </span>
                ))}
                {diff.removed.map((item) => (
                  <span
                    key={`rem-${item}`}
                    className="px-2 py-0.5 rounded border border-red-200 bg-red-50 text-red-700 line-through dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300"
                  >
                    - {item}
                  </span>
                ))}
                {diff.unchanged.map((item) => (
                  <span
                    key={`same-${item}`}
                    className="px-2 py-0.5 rounded border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
                  >
                    {item}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const statusLabel =
    row.status === 'GUID_ONLY'
      ? 'Zmiana GUID (ten sam element)'
      : row.status;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Szczegóły porównania zadania"
    >
      <aside
        className="w-full max-w-2xl bg-white dark:bg-slate-900 h-full border-l border-slate-200 dark:border-slate-800 flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                {statusLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">WPP {row.displayWbs || '—'}</span>
              {row.displayUniqueId && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">UID {row.displayUniqueId}</span>
                </>
              )}
            </div>
            <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug">
              {row.displayName || '(bez nazwy)'}
            </h3>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {row.matchNote}
            </div>

            {/* GUID & Unique ID side-by-side display */}
            <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {/* GUID box */}
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40 px-2.5 py-2 space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <span>GUID</span>
                  {row.guidChanged && (
                    <span className="text-indigo-700 dark:text-indigo-300">Zmieniony</span>
                  )}
                </div>
                {row.guidChanged && row.guidA && row.guidB ? (
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-slate-500 w-4">A:</span>
                      <code className="text-[11px] font-mono text-slate-500 line-through break-all">
                        {row.guidA}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopyGuid(row.guidA!, 'A')}
                        className="text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer shrink-0"
                        title="Kopiuj GUID A"
                      >
                        {copiedKey === 'A' ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-indigo-600 dark:text-indigo-300 w-4">B:</span>
                      <code className="text-[11px] font-mono text-indigo-800 dark:text-indigo-200 font-semibold break-all">
                        {row.guidB}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopyGuid(row.guidB!, 'B')}
                        className="text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer shrink-0"
                        title="Kopiuj GUID B"
                      >
                        {copiedKey === 'B' ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <code className="text-[11px] font-mono text-slate-700 dark:text-slate-200 break-all">
                      {row.guid}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopyGuid(row.guid, 'B')}
                      className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer shrink-0"
                      title="Kopiuj GUID"
                    >
                      {copiedKey === 'B' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                )}
              </div>

              {/* Unique ID box */}
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40 px-2.5 py-2 space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <span>Unique ID</span>
                  {row.uniqueIdChanged && (
                    <span className="text-indigo-700 dark:text-indigo-300">Zmieniony</span>
                  )}
                </div>
                {row.uniqueIdChanged ? (
                  <div className="space-y-1 font-mono text-[11px]">
                    <div className="flex items-center gap-1.5">
                      <span className="font-sans text-[10px] text-slate-500 w-4">A:</span>
                      <span className="text-slate-500 line-through">{row.uniqueIdA || '—'}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-sans text-[10px] text-indigo-600 dark:text-indigo-300 w-4">B:</span>
                      <span className="text-indigo-800 dark:text-indigo-200 font-semibold">
                        {row.uniqueIdB || '—'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="font-mono text-xs text-slate-700 dark:text-slate-200">
                    {row.displayUniqueId || '—'}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onPrev}
              disabled={!hasPrev}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-35 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer disabled:cursor-not-allowed"
              title="Poprzednie zadanie"
              aria-label="Poprzednie zadanie"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onNext}
              disabled={!hasNext}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-35 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer disabled:cursor-not-allowed"
              title="Następne zadanie"
              aria-label="Następne zadanie"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer ml-1"
              title="Zamknij (Esc)"
              aria-label="Zamknij szczegóły"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Quick Date Shift & History Action */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-4 py-3">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div>
                <span className="text-slate-500 dark:text-slate-400">
                  Przesunięcie Start:{' '}
                </span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {row.startDeltaDays !== null ? formatDeltaDays(row.startDeltaDays) : '—'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">
                  Przesunięcie Koniec:{' '}
                </span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {row.finishDeltaDays !== null ? formatDeltaDays(row.finishDeltaDays) : '—'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Czas trwania: </span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {row.durationA && row.durationB && row.durationA !== row.durationB
                    ? `${row.durationA} → ${row.durationB}`
                    : row.durationB || row.durationA || '—'}
                  {row.durationDeltaDays !== null && row.durationDeltaDays !== 0
                    ? ` (${formatDeltaDays(row.durationDeltaDays)})`
                    : ''}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenGuidHistory(row.guid)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              <span>Historia tego zadania</span>
            </button>
          </div>

          {/* Predecessors & Successors Comparison */}
          <div className="space-y-3">
            {renderDependencySection(
              'Poprzedniki (predecessors)',
              row.taskA?.predecessors ?? '',
              row.taskB?.predecessors ?? '',
              predDiff
            )}
            {renderDependencySection(
              'Następniki (successors)',
              row.taskA?.successors ?? '',
              row.taskB?.successors ?? '',
              succDiff
            )}
          </div>

          {/* Full 22-Column Comparison Table */}
          <div>
            <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">
              Wszystkie kolumny (Plik A vs Plik B)
            </h4>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/60">
                    <th className="px-3 py-2 font-semibold text-slate-600 dark:text-slate-300">
                      Kolumna
                    </th>
                    <th className="px-3 py-2 font-semibold text-slate-600 dark:text-slate-300">
                      Plik A
                    </th>
                    <th className="px-3 py-2 font-semibold text-slate-600 dark:text-slate-300">
                      Plik B
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {ALL_SCHEDULE_COLUMNS.map((col) => {
                    const valA = row.taskA?.[col] ?? '';
                    const valB = row.taskB?.[col] ?? '';
                    const isMonitoredChanged =
                      MONITORED_SET.has(col) &&
                      row.changedFields.includes(col as MonitoredFieldKey);
                    const isGuidRowChanged = col === 'guid' && row.guidChanged;
                    const isUniqueIdRowChanged = col === 'unique_id' && row.uniqueIdChanged;
                    const isAnyDiff =
                      row.status === 'CHANGED' || row.status === 'GUID_ONLY'
                        ? isMonitoredChanged ||
                          isGuidRowChanged ||
                          isUniqueIdRowChanged ||
                          (!MONITORED_SET.has(col) && valA !== valB)
                        : false;

                    return (
                      <tr
                        key={col}
                        className={
                          isMonitoredChanged
                            ? 'bg-amber-50/70 dark:bg-amber-950/25'
                            : isGuidRowChanged || isUniqueIdRowChanged
                              ? 'bg-indigo-50/70 dark:bg-indigo-950/30'
                              : isAnyDiff
                                ? 'bg-slate-50/60 dark:bg-slate-800/30'
                                : ''
                        }
                      >
                        <td className="px-3 py-2 align-top whitespace-nowrap">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {FIELD_LABELS[col]}
                          </div>
                          <div className="font-mono text-[11px] text-slate-400">
                            {col}
                          </div>
                        </td>
                        <td className="px-3 py-2 align-top font-mono text-slate-700 dark:text-slate-300 break-all">
                          {row.taskA ? (
                            valA || '—'
                          ) : (
                            <span className="text-slate-400 italic">brak</span>
                          )}
                        </td>
                        <td
                          className={`px-3 py-2 align-top font-mono break-all ${
                            isMonitoredChanged
                              ? 'font-semibold text-amber-800 dark:text-amber-300'
                              : isGuidRowChanged || isUniqueIdRowChanged
                                ? 'font-semibold text-indigo-800 dark:text-indigo-300'
                                : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {row.taskB ? (
                            valB || '—'
                          ) : (
                            <span className="text-slate-400 italic">brak</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};
