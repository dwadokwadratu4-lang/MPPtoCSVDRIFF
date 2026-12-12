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
  | 'percent'
  | 'critical'
  | 'slack'
  | 'changes';

export type SortDirection = 'asc' | 'desc';

interface DiffResultsTableProps {
  rows: TaskDiffRow[];
  selectedRowKey: string | null;
  sortColumn: SortColumn;
  sortDirection: SortDirection;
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
      'text-amber-700 bg-amber-50 border-amber-200 dark:text-amber-300 dark:bg-amber-950/40 dark:border-amber-900/70',
    Icon: PencilLine,
  },
  GUID_ONLY: {
    label: 'ZMIANA GUID',
    className:
      'text-indigo-700 bg-indigo-50 border-indigo-200 dark:text-indigo-300 dark:bg-indigo-950/40 dark:border-indigo-900/70',
    Icon: Fingerprint,
  },
  ADDED: {
    label: 'DODANE',
    className:
      'text-emerald-700 bg-emerald-50 border-emerald-200 dark:text-emerald-300 dark:bg-emerald-950/40 dark:border-emerald-900/70',
    Icon: PlusCircle,
  },
  REMOVED: {
    label: 'USUNIĘTE',
    className:
      'text-red-700 bg-red-50 border-red-200 dark:text-red-300 dark:bg-red-950/40 dark:border-red-900/70',
    Icon: MinusCircle,
  },
  UNCHANGED: {
    label: 'BEZ ZMIAN',
    className:
      'text-slate-600 bg-slate-100 border-slate-200 dark:text-slate-400 dark:bg-slate-800 dark:border-slate-700',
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
  onSort,
  onSelectRow,
}) => {
  const [pageSize, setPageSize] = useState<number>(100);
  const [page, setPage] = useState<number>(1);

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleRows = rows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const renderSortHeader = (col: SortColumn, label: string, alignRight = false) => {
    const active = sortColumn === col;
    return (
      <th
        className={`px-3 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 select-none ${
          alignRight ? 'text-right' : 'text-left'
        }`}
      >
        <button
          type="button"
          onClick={() => onSort(col)}
          className={`inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap cursor-pointer ${
            alignRight ? 'flex-row-reverse' : ''
          }`}
        >
          <span>{label}</span>
          {active ? (
            sortDirection === 'asc' ? (
              <ArrowUp className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            ) : (
              <ArrowDown className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            )
          ) : (
            <ArrowUpDown className="w-3 h-3 opacity-40" />
          )}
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
      <div className="font-mono text-xs tabular-nums space-y-0.5">
        {hasBoth && isChanged ? (
          <>
            <div className="text-slate-400 dark:text-slate-500 line-through">
              {valA}
            </div>
            <div className="flex items-center gap-1.5 text-slate-900 dark:text-slate-100 font-medium">
              <span>{valB}</span>
              {deltaDays !== null && deltaDays !== 0 && (
                <span
                  className={
                    deltaDays > 0
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }
                >
                  ({formatDeltaDays(deltaDays)})
                </span>
              )}
            </div>
          </>
        ) : (
          <div className="text-slate-700 dark:text-slate-300">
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
          Zmień status lub wyczyść aktywne filtry, aby zobaczyć pozostałe pozycje harmonogramu.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left min-w-[1100px]">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-800/50">
              {renderSortHeader('status', 'Status')}
              {renderSortHeader('wbs', 'WPP / WBS')}
              {renderSortHeader('name', 'Zadanie i GUID')}
              {renderSortHeader('start', 'Start (A → B)')}
              {renderSortHeader('finish', 'Koniec (A → B)')}
              {renderSortHeader('percent', '% wyk.', true)}
              {renderSortHeader('critical', 'Krytyczne')}
              {renderSortHeader('slack', 'Zapas całk.', true)}
              {renderSortHeader('changes', 'Zakres zmian')}
              <th className="w-8 px-2" aria-label="Szczegóły" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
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
                  <td className="px-3 py-2.5 align-top whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-semibold font-mono ${meta.className}`}
                    >
                      <StatusIcon className="w-3 h-3 shrink-0" />
                      <span>{meta.label}</span>
                    </span>
                  </td>

                  <td className="px-3 py-2.5 align-top font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {row.changedFields.includes('wbs') && row.taskA && row.taskB ? (
                      <div>
                        <div className="text-slate-400 line-through">{row.taskA.wbs}</div>
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {row.taskB.wbs}
                        </div>
                      </div>
                    ) : (
                      row.displayWbs || '—'
                    )}
                  </td>

                  <td className="px-3 py-2.5 align-top max-w-sm">
                    <div className="space-y-1">
                      {nameChanged && row.taskA && row.taskB ? (
                        <>
                          <div className="text-xs text-slate-400 line-through">
                            {row.taskA.name}
                          </div>
                          <div
                            className={`text-sm text-slate-900 dark:text-slate-100 ${
                              row.isSummary ? 'font-semibold' : 'font-medium'
                            }`}
                          >
                            {row.taskB.name}
                          </div>
                        </>
                      ) : (
                        <div
                          className={`text-sm text-slate-900 dark:text-slate-100 ${
                            row.isSummary ? 'font-semibold' : 'font-medium'
                          }`}
                        >
                          {row.displayName || '(bez nazwy)'}
                        </div>
                      )}

                      {/* GUID & Metadata line */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {row.guidChanged ? (
                          <span className="font-mono text-indigo-700 dark:text-indigo-300">
                            GUID: <span className="line-through opacity-75">{row.guidA?.slice(0, 8)}…</span> →{' '}
                            <span className="font-semibold">{row.guidB?.slice(0, 8)}…</span>
                          </span>
                        ) : (
                          <span className="font-mono">{row.guid.slice(0, 8)}…</span>
                        )}
                        {row.isSummary && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Sumaryczne</span>
                          </>
                        )}
                        {row.isMilestone && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Kamień milowy</span>
                          </>
                        )}
                      </div>
                    </div>
                  </td>

                  <td className="px-3 py-2.5 align-top whitespace-nowrap">
                    {renderDateCell(
                      row.taskA?.start,
                      row.taskB?.start,
                      row.startDeltaDays,
                      startChanged
                    )}
                  </td>

                  <td className="px-3 py-2.5 align-top whitespace-nowrap">
                    {renderDateCell(
                      row.taskA?.finish,
                      row.taskB?.finish,
                      row.finishDeltaDays,
                      finishChanged
                    )}
                  </td>

                  <td className="px-3 py-2.5 align-top text-right font-mono text-xs tabular-nums whitespace-nowrap">
                    {percentChanged && row.taskA && row.taskB ? (
                      <div>
                        <span className="text-slate-400 line-through mr-1.5">
                          {row.taskA.percent_complete}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {row.taskB.percent_complete}
                        </span>
                      </div>
                    ) : (
                      <span className="text-slate-700 dark:text-slate-300">
                        {row.taskB?.percent_complete || row.taskA?.percent_complete || '—'}
                      </span>
                    )}
                  </td>

                  <td className="px-3 py-2.5 align-top text-xs whitespace-nowrap">
                    {criticalChanged && row.taskA && row.taskB ? (
                      <div className="flex items-center gap-1">
                        <span className="text-slate-400 line-through">
                          {renderBooleanLabel(row.taskA.critical)}
                        </span>
                        <span aria-hidden="true">→</span>
                        <span
                          className={`font-semibold ${
                            row.isCriticalInB
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {renderBooleanLabel(row.taskB.critical)}
                        </span>
                      </div>
                    ) : (
                      <span
                        className={
                          row.isCriticalEffective
                            ? 'font-semibold text-red-600 dark:text-red-400'
                            : 'text-slate-600 dark:text-slate-400'
                        }
                      >
                        {renderBooleanLabel(row.taskB?.critical || row.taskA?.critical)}
                      </span>
                    )}
                  </td>

                  <td className="px-3 py-2.5 align-top text-right font-mono text-xs tabular-nums whitespace-nowrap">
                    {slackChanged && row.taskA && row.taskB ? (
                      <div>
                        <span className="text-slate-400 line-through mr-1.5">
                          {row.taskA.total_slack || '—'}
                        </span>
                        <span
                          className={`font-semibold ${
                            slackNum !== null && slackNum < 0
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {row.taskB.total_slack || '—'}
                        </span>
                      </div>
                    ) : (
                      <span
                        className={
                          slackNum !== null && slackNum < 0
                            ? 'font-semibold text-red-600 dark:text-red-400'
                            : 'text-slate-700 dark:text-slate-300'
                        }
                      >
                        {slackB || slackA || '—'}
                      </span>
                    )}
                  </td>

                  <td className="px-3 py-2.5 align-top text-xs text-slate-600 dark:text-slate-300 max-w-[230px]">
                    {row.status === 'CHANGED' ? (
                      <div className="space-y-0.5">
                        <span className="line-clamp-2">
                          {row.changedFields.map((f) => FIELD_LABELS[f]).join(', ')}
                        </span>
                        {row.guidChanged && (
                          <div className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                            + zmiana GUID
                          </div>
                        )}
                      </div>
                    ) : row.status === 'GUID_ONLY' ? (
                      <span className="text-indigo-700 dark:text-indigo-300">
                        Zmiana GUID (ten sam element)
                      </span>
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

                  <td className="px-2 py-2.5 align-middle text-slate-400">
                    <ChevronRight className="w-4 h-4" />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Pagination Bar if needed */}
      {rows.length > 50 && (
        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/30 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <span>Wiersze na stronę:</span>
            {[100, 250, 1000].map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => {
                  setPageSize(size);
                  setPage(1);
                }}
                className={`px-2 py-1 rounded border tabular-nums cursor-pointer ${
                  pageSize === size
                    ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {size}
              </button>
            ))}
          </div>

          {totalPages > 1 && (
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
