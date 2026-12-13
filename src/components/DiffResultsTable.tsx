import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronRight,
  Fingerprint,
  MinusCircle,
  PencilLine,
  PlusCircle,
} from 'lucide-react';
import { DiffStatus, FIELD_LABELS, TaskDiffRow } from '../types/schedule';
import { formatDeltaDays, parseBooleanFlag, parseNumericValue } from '../utils/scheduleDiff';

export type SortColumn =
  | 'status'
  | 'wbs'
  | 'name'
  | 'start'
  | 'finish'
  | 'duration'
  | 'percent'
  | 'critical'
  | 'slack'
  | 'changes';

export type SortDirection = 'asc' | 'desc';
type PageSizeOption = 'ALL' | 100 | 250 | 500;

interface DiffResultsTableProps {
  rows: TaskDiffRow[];
  selectedRowKey: string | null;
  sortColumn: SortColumn;
  sortDirection: SortDirection;
  forceAllRows?: boolean;
  onSort: (col: SortColumn) => void;
  onSelectRow: (row: TaskDiffRow) => void;
}

const STATUS_META: Record<
  DiffStatus,
  { label: string; className: string; Icon: React.FC<{ className?: string }> }
> = {
  CHANGED: {
    label: 'ZMIENIONE',
    className:
      'text-amber-700 bg-amber-50 border-amber-200 dark:text-amber-300 dark:bg-amber-950/40 dark:border-amber-900/70 print:text-amber-800 print:bg-amber-50 print:border-amber-300',
    Icon: PencilLine,
  },
  GUID_ONLY: {
    label: 'ZMIANA GUID',
    className:
      'text-indigo-700 bg-indigo-50 border-indigo-200 dark:text-indigo-300 dark:bg-indigo-950/40 dark:border-indigo-900/70 print:text-indigo-800 print:bg-indigo-50 print:border-indigo-300',
    Icon: Fingerprint,
  },
  ADDED: {
    label: 'DODANE',
    className:
      'text-emerald-700 bg-emerald-50 border-emerald-200 dark:text-emerald-300 dark:bg-emerald-950/40 dark:border-emerald-900/70 print:text-emerald-800 print:bg-emerald-50 print:border-emerald-300',
    Icon: PlusCircle,
  },
  REMOVED: {
    label: 'USUNIĘTE',
    className:
      'text-red-700 bg-red-50 border-red-200 dark:text-red-300 dark:bg-red-950/40 dark:border-red-900/70 print:text-red-800 print:bg-red-50 print:border-red-300',
    Icon: MinusCircle,
  },
  UNCHANGED: {
    label: 'BEZ ZMIAN',
    className:
      'text-slate-600 bg-slate-100 border-slate-200 dark:text-slate-400 dark:bg-slate-800 dark:border-slate-700 print:text-slate-700 print:bg-slate-100 print:border-slate-300',
    Icon: CheckCircle2,
  },
};

function renderBooleanLabel(val: string | undefined): string {
  if (!val) return '—';
  const parsed = parseBooleanFlag(val);
  if (parsed === true) return 'Tak';
  if (parsed === false) return 'Nie';
  return val;
}

export const DiffResultsTable: React.FC<DiffResultsTableProps> = ({
  rows,
  selectedRowKey,
  sortColumn,
  sortDirection,
  forceAllRows = false,
  onSort,
  onSelectRow,
}) => {
  const [pageSize, setPageSize] = useState<PageSizeOption>('ALL');
  const [page, setPage] = useState<number>(1);

  const effectiveAll = forceAllRows || pageSize === 'ALL';
  const totalPages = effectiveAll
    ? 1
    : Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleRows = effectiveAll
    ? rows
    : rows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const renderSortHeader = (
    col: SortColumn,
    label: string,
    alignRight = false,
    extraClass = ''
  ) => {
    const active = sortColumn === col;
    return (
      <th
        className={`px-2.5 py-2.5 print:px-1.5 print:py-1.5 text-xs print:text-[9px] font-semibold text-slate-600 dark:text-slate-300 print:text-slate-900 select-none ${
          alignRight ? 'text-right' : 'text-left'
        } ${extraClass}`}
      >
        <button
          type="button"
          onClick={() => onSort(col)}
          className={`inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap cursor-pointer ${
            alignRight ? 'flex-row-reverse' : ''
          }`}
        >
          <span>{label}</span>
          <span className="no-print inline-flex items-center">
            {active ? (
              sortDirection === 'asc' ? (
                <ArrowUp className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              ) : (
                <ArrowDown className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              )
            ) : (
              <ArrowUpDown className="w-3 h-3 opacity-40" />
            )}
          </span>
        </button>
      </th>
    );
  };

  const renderDateCell = (
    valA: string | undefined,
    valB: string | undefined,
    deltaDays: number | null,
    isChanged: boolean
  ) => {
    const hasBoth = Boolean(valA && valB);
    return (
      <div className="font-mono text-xs print:text-[8.5px] tabular-nums space-y-0.5 leading-tight">
        {hasBoth && isChanged ? (
          <>
            <div className="text-slate-400 dark:text-slate-500 print:text-slate-500 line-through">
              {valA}
            </div>
            <div className="flex flex-wrap items-center gap-1 text-slate-900 dark:text-slate-100 print:text-slate-900 font-medium">
              <span>{valB}</span>
              {deltaDays !== null && deltaDays !== 0 && (
                <span
                  className={
                    deltaDays > 0
                      ? 'text-red-600 dark:text-red-400 print:text-red-700'
                      : 'text-emerald-600 dark:text-emerald-400 print:text-emerald-700'
                  }
                >
                  ({formatDeltaDays(deltaDays)})
                </span>
              )}
            </div>
          </>
        ) : (
          <div className="text-slate-700 dark:text-slate-300 print:text-slate-900">
            {valB || valA || '—'}
          </div>
        )}
      </div>
    );
  };

  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
          Brak zadań spełniających wybrane kryteria filtrowania
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Zmień status, filtr poddrzewa WBS lub wyczyść aktywne filtry, aby zobaczyć pozostałe pozycje harmonogramu.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900 print:rounded-none print:border-slate-300 print:bg-white print:overflow-visible">
      <div className="overflow-x-auto print:overflow-visible">
        <table className="w-full border-collapse text-left min-w-[1240px] print:min-w-0 print:w-full">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-800/50 print:border-slate-300 print:bg-slate-100">
              {renderSortHeader('status', 'Status')}
              {renderSortHeader('wbs', 'WBS (A → B)')}
              {renderSortHeader('name', 'Nazwa zadania')}
              <th className="px-2.5 py-2.5 print:px-1.5 print:py-1.5 text-xs print:text-[9px] font-semibold text-slate-600 dark:text-slate-300 print:text-slate-900 text-left whitespace-nowrap">
                GUID
              </th>
              <th className="px-2.5 py-2.5 print:px-1.5 print:py-1.5 text-xs print:text-[9px] font-semibold text-slate-600 dark:text-slate-300 print:text-slate-900 text-left whitespace-nowrap">
                Unique ID
              </th>
              {renderSortHeader('start', 'Start (A → B)')}
              {renderSortHeader('finish', 'Koniec (A → B)')}
              {renderSortHeader('duration', 'Czas trw.', true)}
              {renderSortHeader('percent', '% wyk.', true)}
              {renderSortHeader('slack', 'Zapas / Krytyczne')}
              {renderSortHeader('changes', 'Zakres zmian', false, 'no-print')}
              <th className="no-print w-8 px-2" aria-label="Szczegóły" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 print:divide-slate-200">
            {visibleRows.map((row) => {
              const meta = STATUS_META[row.status];
              const StatusIcon = meta.Icon;
              const isSelected = selectedRowKey === row.rowKey;
              const startChanged = row.changedFields.includes('start');
              const finishChanged = row.changedFields.includes('finish');
              const percentChanged = row.changedFields.includes('percent_complete');
              const criticalChanged = row.changedFields.includes('critical');
              const slackChanged = row.changedFields.includes('total_slack');
              const nameChanged = row.changedFields.includes('name');

              const slackB = row.taskB?.total_slack;
              const slackA = row.taskA?.total_slack;
              const slackNum = parseNumericValue(slackB || slackA || '');

              return (
                <tr
                  key={row.rowKey}
                  onClick={() => onSelectRow(row)}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectRow(row);
                    }
                  }}
                  className={`transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${
                    isSelected
                      ? 'bg-blue-50/70 dark:bg-blue-950/30'
                      : 'hover:bg-slate-50/90 dark:hover:bg-slate-800/40'
                  }`}
                >
                  {/* Status */}
                  <td className="px-2.5 py-2 print:px-1.5 print:py-1 align-top whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 print:px-1.5 print:py-0 rounded-md border text-[11px] print:text-[8px] font-semibold font-mono ${meta.className}`}
                    >
                      <StatusIcon className="w-3 h-3 print:w-2.5 print:h-2.5 shrink-0" />
                      <span>{meta.label}</span>
                    </span>
                  </td>

                  {/* WBS A -> B */}
                  <td className="px-2.5 py-2 print:px-1.5 print:py-1 align-top font-mono text-xs print:text-[8.5px] tabular-nums text-slate-700 dark:text-slate-300 print:text-slate-900 whitespace-nowrap">
                    {row.changedFields.includes('wbs') && row.taskA && row.taskB ? (
                      <div className="leading-tight">
                        <div className="text-slate-400 line-through">{row.taskA.wbs}</div>
                        <div className="font-semibold text-slate-900 dark:text-slate-100 print:text-slate-900">
                          {row.taskB.wbs}
                        </div>
                      </div>
                    ) : (
                      row.displayWbs || '—'
                    )}
                  </td>

                  {/* Nazwa */}
                  <td className="px-2.5 py-2 print:px-1.5 print:py-1 align-top max-w-xs print:max-w-[180px]">
                    <div className="space-y-0.5 leading-snug">
                      {nameChanged && row.taskA && row.taskB ? (
                        <>
                          <div className="text-xs print:text-[8.5px] text-slate-400 line-through">
                            {row.taskA.name}
                          </div>
                          <div
                            className={`text-sm print:text-[9px] text-slate-900 dark:text-slate-100 print:text-slate-900 ${
                              row.isSummary ? 'font-semibold' : 'font-medium'
                            }`}
                          >
                            {row.taskB.name}
                          </div>
                        </>
                      ) : (
                        <div
                          className={`text-sm print:text-[9px] text-slate-900 dark:text-slate-100 print:text-slate-900 ${
                            row.isSummary ? 'font-semibold' : 'font-medium'
                          }`}
                        >
                          {row.displayName || '(bez nazwy)'}
                        </div>
                      )}

                      {(row.isSummary || row.isMilestone) && (
                        <div className="text-[11px] print:text-[8px] text-slate-500 dark:text-slate-400 print:text-slate-600">
                          {row.isSummary ? 'Sumaryczne' : ''}
                          {row.isSummary && row.isMilestone ? ' · ' : ''}
                          {row.isMilestone ? 'Kamień milowy' : ''}
                        </div>
                      )}
                    </div>
                  </td>

                  {/* GUID */}
                  <td className="px-2.5 py-2 print:px-1.5 print:py-1 align-top font-mono text-[11px] print:text-[7.5px] text-slate-600 dark:text-slate-300 print:text-slate-800 max-w-[130px] print:max-w-[95px] break-all leading-tight">
                    {row.guidChanged ? (
                      <div className="space-y-0.5 text-indigo-700 dark:text-indigo-300 print:text-indigo-800">
                        <div className="line-through opacity-75" title={row.guidA ?? ''}>
                          <span className="print:hidden">
                            {row.guidA ? `${row.guidA.slice(0, 8)}…` : '—'}
                          </span>
                          <span className="hidden print:inline">{row.guidA || '—'}</span>
                        </div>
                        <div className="font-semibold" title={row.guidB ?? ''}>
                          <span className="print:hidden">
                            {row.guidB ? `${row.guidB.slice(0, 8)}…` : '—'}
                          </span>
                          <span className="hidden print:inline">{row.guidB || '—'}</span>
                        </div>
                      </div>
                    ) : (
                      <span title={row.guid}>
                        <span className="print:hidden">
                          {row.guid ? `${row.guid.slice(0, 8)}…` : '—'}
                        </span>
                        <span className="hidden print:inline">{row.guid || '—'}</span>
                      </span>
                    )}
                  </td>

                  {/* Unique ID */}
                  <td className="px-2.5 py-2 print:px-1.5 print:py-1 align-top font-mono text-[11px] print:text-[8.5px] tabular-nums text-slate-600 dark:text-slate-300 print:text-slate-800 whitespace-nowrap leading-tight">
                    {row.uniqueIdChanged ? (
                      <div className="space-y-0.5 text-indigo-700 dark:text-indigo-300 print:text-indigo-800">
                        <div className="line-through opacity-75">{row.uniqueIdA || '—'}</div>
                        <div className="font-semibold">{row.uniqueIdB || '—'}</div>
                      </div>
                    ) : (
                      <span>{row.displayUniqueId || '—'}</span>
                    )}
                  </td>

                  {/* Start A -> B */}
                  <td className="px-2.5 py-2 print:px-1.5 print:py-1 align-top whitespace-nowrap">
                    {renderDateCell(
                      row.taskA?.start,
                      row.taskB?.start,
                      row.startDeltaDays,
                      startChanged
                    )}
                  </td>

                  {/* Koniec A -> B */}
                  <td className="px-2.5 py-2 print:px-1.5 print:py-1 align-top whitespace-nowrap">
                    {renderDateCell(
                      row.taskA?.finish,
                      row.taskB?.finish,
                      row.finishDeltaDays,
                      finishChanged
                    )}
                  </td>

                  {/* Czas trwania */}
                  <td className="px-2.5 py-2 print:px-1.5 print:py-1 align-top text-right font-mono text-xs print:text-[8.5px] tabular-nums whitespace-nowrap leading-tight">
                    {row.durationA && row.durationB && row.durationA !== row.durationB ? (
                      <div className="space-y-0.5">
                        <div className="text-slate-400 dark:text-slate-500 print:text-slate-500 line-through">
                          {row.durationA}
                        </div>
                        <div className="font-medium text-slate-900 dark:text-slate-100 print:text-slate-900">
                          {row.durationB}
                          {row.durationDeltaDays !== null && row.durationDeltaDays !== 0 && (
                            <span
                              className={`ml-1 ${
                                row.durationDeltaDays > 0
                                  ? 'text-amber-600 dark:text-amber-400 print:text-amber-700'
                                  : 'text-emerald-600 dark:text-emerald-400 print:text-emerald-700'
                              }`}
                            >
                              ({formatDeltaDays(row.durationDeltaDays)})
                            </span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-700 dark:text-slate-300 print:text-slate-900">
                        {row.durationB || row.durationA || '—'}
                      </span>
                    )}
                  </td>

                  {/* % wykonania */}
                  <td className="px-2.5 py-2 print:px-1.5 print:py-1 align-top text-right font-mono text-xs print:text-[8.5px] tabular-nums whitespace-nowrap leading-tight">
                    {percentChanged && row.taskA && row.taskB ? (
                      <div>
                        <span className="text-slate-400 line-through mr-1">
                          {row.taskA.percent_complete}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100 print:text-slate-900">
                          {row.taskB.percent_complete}
                        </span>
                      </div>
                    ) : (
                      <span className="text-slate-700 dark:text-slate-300 print:text-slate-900">
                        {row.taskB?.percent_complete || row.taskA?.percent_complete || '—'}
                      </span>
                    )}
                  </td>

                  {/* Zapas / Krytyczne */}
                  <td className="px-2.5 py-2 print:px-1.5 print:py-1 align-top text-xs print:text-[8.5px] tabular-nums whitespace-nowrap leading-tight">
                    <div className="font-mono">
                      {slackChanged && row.taskA && row.taskB ? (
                        <div>
                          <span className="text-slate-400 line-through mr-1">
                            {row.taskA.total_slack || '—'}
                          </span>
                          <span
                            className={`font-semibold ${
                              slackNum !== null && slackNum < 0
                                ? 'text-red-600 dark:text-red-400 print:text-red-700'
                                : 'text-slate-900 dark:text-slate-100 print:text-slate-900'
                            }`}
                          >
                            {row.taskB.total_slack || '—'}
                          </span>
                        </div>
                      ) : (
                        <span
                          className={
                            slackNum !== null && slackNum < 0
                              ? 'font-semibold text-red-600 dark:text-red-400 print:text-red-700'
                              : 'text-slate-700 dark:text-slate-300 print:text-slate-900'
                          }
                        >
                          {slackB || slackA || '—'}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] print:text-[8px] mt-0.5">
                      {criticalChanged && row.taskA && row.taskB ? (
                        <span className="inline-flex items-center gap-1">
                          <span className="text-slate-400 line-through">
                            Kryt: {renderBooleanLabel(row.taskA.critical)}
                          </span>
                          <span aria-hidden="true">→</span>
                          <span
                            className={`font-semibold ${
                              row.isCriticalInB
                                ? 'text-red-600 dark:text-red-400 print:text-red-700'
                                : 'text-emerald-600 dark:text-emerald-400 print:text-emerald-700'
                            }`}
                          >
                            {renderBooleanLabel(row.taskB.critical)}
                          </span>
                        </span>
                      ) : (
                        <span
                          className={
                            row.isCriticalEffective
                              ? 'font-semibold text-red-600 dark:text-red-400 print:text-red-700'
                              : 'text-slate-500 dark:text-slate-400 print:text-slate-600'
                          }
                        >
                          Kryt: {renderBooleanLabel(row.taskB?.critical || row.taskA?.critical)}
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Zakres zmian (screen-only) */}
                  <td className="no-print px-2.5 py-2 align-top text-xs text-slate-600 dark:text-slate-300 max-w-[210px]">
                    {row.status === 'CHANGED' ? (
                      <div className="space-y-0.5">
                        <span className="line-clamp-2">
                          {row.changedFields.map((f) => FIELD_LABELS[f]).join(', ')}
                        </span>
                        {(row.guidChanged || row.uniqueIdChanged) && (
                          <div className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                            {row.guidChanged && '+ zmiana GUID '}
                            {row.uniqueIdChanged && '+ zmiana Unique ID'}
                          </div>
                        )}
                      </div>
                    ) : row.status === 'GUID_ONLY' ? (
                      <div className="space-y-0.5 text-indigo-700 dark:text-indigo-300">
                        <span>Zmiana GUID (ten sam element)</span>
                        {row.uniqueIdChanged && (
                          <div className="text-[11px] font-medium">+ zmiana Unique ID</div>
                        )}
                      </div>
                    ) : row.status === 'ADDED' ? (
                      <span className="text-emerald-700 dark:text-emerald-400">
                        Nowe zadanie w B
                      </span>
                    ) : row.status === 'REMOVED' ? (
                      <span className="text-red-700 dark:text-red-400">
                        Brak w pliku B
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>

                  <td className="no-print px-2 py-2 align-middle text-slate-400">
                    <ChevronRight className="w-4 h-4" />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Optional View-Narrowing Bar (Default: ALL rows without 1000 cap, hidden in print) */}
      {rows.length > 100 && (
        <div className="no-print px-4 py-3 border-t border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/30 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <span>Widok listy:</span>
            {(['ALL', 100, 250, 500] as const).map((opt) => (
              <button
                key={String(opt)}
                type="button"
                onClick={() => {
                  setPageSize(opt);
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded border tabular-nums cursor-pointer ${
                  pageSize === opt
                    ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300 font-medium'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {opt === 'ALL' ? `Wszystkie (${rows.length})` : `${opt} / str.`}
              </button>
            ))}
          </div>

          {!effectiveAll && totalPages > 1 && (
            <div className="flex items-center gap-2 tabular-nums">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage(safePage - 1)}
                className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
              >
                Poprzednia
              </button>
              <span>
                Strona {safePage} z {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage(safePage + 1)}
                className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
              >
                Następna
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
