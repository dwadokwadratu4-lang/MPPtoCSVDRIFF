import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Fingerprint } from 'lucide-react';
import { TaskHistoryTrack } from '../utils/historyTracks';
import { formatDeltaDays } from '../utils/scheduleDiff';

interface TaskTrendGanttCardProps {
  track: TaskHistoryTrack;
  totalSnapshots: number;
  globalMinMs?: number | null;
  globalMaxMs?: number | null;
  defaultExpandedDetails?: boolean;
}

function formatAxisDate(ms: number): string {
  const d = new Date(ms);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export const TaskTrendGanttCard: React.FC<TaskTrendGanttCardProps> = ({
  track,
  totalSnapshots,
  globalMinMs = null,
  globalMaxMs = null,
  defaultExpandedDetails = false,
}) => {
  const [showDetails, setShowDetails] = useState(defaultExpandedDetails);

  // Determine timeline bounds (use global bounds when provided for multi-task alignment, else task bounds)
  const bounds = useMemo(() => {
    const minMs = globalMinMs ?? track.minMs;
    const maxMs = globalMaxMs ?? track.maxMs;
    if (minMs === null || maxMs === null) return null;

    // Add tiny padding if single instant (e.g., milestone across all snapshots with no movement)
    if (maxMs <= minMs) {
      const pad = 86400000 * 3; // ±3 days
      return {
        minMs: minMs - pad,
        maxMs: maxMs + pad,
        spanMs: pad * 2,
      };
    }

    const rawSpan = maxMs - minMs;
    const pad = Math.max(86400000, Math.round(rawSpan * 0.04));
    const paddedMin = minMs - pad;
    const paddedMax = maxMs + pad;
    return {
      minMs: paddedMin,
      maxMs: paddedMax,
      spanMs: paddedMax - paddedMin,
    };
  }, [globalMinMs, globalMaxMs, track.minMs, track.maxMs]);

  const axisTicks = useMemo(() => {
    if (!bounds) return [];
    const steps = 4;
    const ticks: { pct: number; label: string }[] = [];
    for (let i = 0; i <= steps; i++) {
      const frac = i / steps;
      const ms = bounds.minMs + frac * bounds.spanMs;
      ticks.push({ pct: frac * 100, label: formatAxisDate(ms) });
    }
    return ticks;
  }, [bounds]);

  return (
    <article className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 print:border-slate-300 print:bg-white print:text-slate-900 overflow-hidden print-break-avoid">
      {/* Task Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 print:border-slate-200 bg-slate-50/70 dark:bg-slate-800/40 print:bg-slate-50 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 print:text-slate-600">
            <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 print:text-slate-900">
              WBS {track.latestWbs || '—'}
            </span>
            {track.latestId && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">ID {track.latestId}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="font-mono">GUID: {track.latestGuid || 'brak'}</span>
            <span aria-hidden="true">|</span>
            <span className="font-mono">Unique ID: {track.latestUniqueId || 'brak'}</span>
            {track.isSummary && (
              <>
                <span aria-hidden="true">·</span>
                <span>Zadanie sumaryczne</span>
              </>
            )}
            {track.isMilestone && (
              <>
                <span aria-hidden="true">·</span>
                <span>Kamień milowy</span>
              </>
            )}
          </div>
          <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 print:text-slate-900 leading-snug">
            {track.latestName || '(bez nazwy)'}
          </h3>
        </div>

        {/* Overall Trend Summary */}
        <div className="flex flex-wrap items-center gap-3 text-xs shrink-0 tabular-nums">
          <div className="text-slate-600 dark:text-slate-300 print:text-slate-700">
            Rewizje:{' '}
            <strong className="font-mono text-slate-900 dark:text-slate-100 print:text-slate-900">
              {track.appearances}/{totalSnapshots}
            </strong>
          </div>

          {track.overallStartDeltaDays !== null && (
            <div className="text-slate-600 dark:text-slate-300 print:text-slate-700">
              Trend Start:{' '}
              <strong
                className={`font-mono ${
                  track.overallStartDeltaDays > 0
                    ? 'text-red-600 dark:text-red-400'
                    : track.overallStartDeltaDays < 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {formatDeltaDays(track.overallStartDeltaDays)}
              </strong>
            </div>
          )}

          {track.overallFinishDeltaDays !== null && (
            <div className="text-slate-600 dark:text-slate-300 print:text-slate-700">
              Trend Koniec:{' '}
              <strong
                className={`font-mono ${
                  track.overallFinishDeltaDays > 0
                    ? 'text-red-600 dark:text-red-400'
                    : track.overallFinishDeltaDays < 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {formatDeltaDays(track.overallFinishDeltaDays)}
              </strong>
            </div>
          )}

          {track.overallPercentDelta !== null && track.overallPercentDelta !== 0 && (
            <div className="text-slate-600 dark:text-slate-300 print:text-slate-700">
              Postęp:{' '}
              <strong className="font-mono text-blue-600 dark:text-blue-400">
                {track.overallPercentDelta > 0 ? '+' : ''}
                {track.overallPercentDelta} pp
              </strong>
            </div>
          )}

          {track.guidChangesCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900/70 dark:bg-indigo-950/40 dark:text-indigo-300 text-[11px] font-medium">
              <Fingerprint className="w-3 h-3" />
              <span>Zmiany GUID: {track.guidChangesCount}</span>
            </span>
          )}

          {track.uniqueIdChangesCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900/70 dark:bg-indigo-950/40 dark:text-indigo-300 text-[11px] font-medium">
              <span>Zmiany Unique ID: {track.uniqueIdChangesCount}</span>
            </span>
          )}

          <button
            type="button"
            onClick={() => setShowDetails((v) => !v)}
            className="no-print inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 cursor-pointer"
          >
            {showDetails ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Mniej pól</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Zapas i relacje</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Gantt Trend Table / Rows */}
      <div className="overflow-x-auto print:overflow-visible">
        <div className="min-w-[920px] print:min-w-0 print:w-full">
          {/* Column Headers + Time Axis */}
          <div className="grid grid-cols-12 border-b border-slate-200 dark:border-slate-800 print:border-slate-200 bg-slate-50/40 dark:bg-slate-800/20 text-[11px] font-semibold text-slate-500 dark:text-slate-400 print:text-slate-600">
            <div className="col-span-3 px-3 py-2">Rewizja, GUID i Unique ID</div>
            <div className="col-span-5 px-3 py-2 border-l border-slate-100 dark:border-slate-800 print:border-slate-200">
              {bounds ? (
                <div className="flex items-center justify-between font-mono tabular-nums text-[10px]">
                  {axisTicks.map((tick, idx) => (
                    <span key={idx}>{tick.label}</span>
                  ))}
                </div>
              ) : (
                <span>Oś czasu (Start → Koniec)</span>
              )}
            </div>
            <div className="col-span-1 px-2 py-2 border-l border-slate-100 dark:border-slate-800 print:border-slate-200">
              Start
            </div>
            <div className="col-span-1 px-2 py-2 border-l border-slate-100 dark:border-slate-800 print:border-slate-200">
              Koniec
            </div>
            <div className="col-span-1 px-2 py-2 border-l border-slate-100 dark:border-slate-800 print:border-slate-200 text-right">
              Czas trw.
            </div>
            <div className="col-span-1 px-2 py-2 border-l border-slate-100 dark:border-slate-800 print:border-slate-200 text-right">
              % wyk.
            </div>
          </div>

          {/* Revision Rows */}
          <div className="divide-y divide-slate-100 dark:divide-slate-800 print:divide-slate-200">
            {track.entries.map((entry) => {
              const { snapshot, task } = entry;

              if (!task) {
                return (
                  <div
                    key={snapshot.id}
                    className="grid grid-cols-12 items-center text-xs bg-slate-50/40 dark:bg-slate-900/60 print:bg-slate-50/60 text-slate-400 dark:text-slate-500 print:text-slate-500 print-break-avoid"
                  >
                    <div className="col-span-3 px-3 py-2.5">
                      <div className="flex items-center gap-1.5 font-mono text-[11px]">
                        <span className="tabular-nums font-semibold">#{entry.order}</span>
                        <span className="tabular-nums">{snapshot.sourceFileModified}</span>
                      </div>
                      <div className="truncate font-mono text-[11px] opacity-80">
                        {snapshot.sourceFileName}
                      </div>
                    </div>
                    <div className="col-span-9 px-3 py-2.5 border-l border-slate-100 dark:border-slate-800 print:border-slate-200 italic">
                      Zadanie nieobecne w tej rewizji
                    </div>
                  </div>
                );
              }

              // Compute Gantt bar coordinates
              let leftPct = 0;
              let widthPct = 0;
              let hasValidBar = false;
              let isPointMilestone = track.isMilestone;

              if (bounds && entry.startMs !== null && entry.finishMs !== null) {
                hasValidBar = true;
                const sMs = entry.startMs;
                const fMs = Math.max(entry.finishMs, sMs);
                if (fMs === sMs) isPointMilestone = true;
                leftPct = Math.max(
                  0,
                  Math.min(100, ((sMs - bounds.minMs) / bounds.spanMs) * 100)
                );
                const rawWidth = ((fMs - sMs) / bounds.spanMs) * 100;
                widthPct = isPointMilestone
                  ? 0
                  : Math.max(1.8, Math.min(100 - leftPct, rawWidth));
              }

              const pctComplete = Math.max(0, Math.min(100, entry.percentNum ?? 0));
              const hasScheduleChange =
                entry.startDeltaDays !== null && entry.startDeltaDays !== 0 ||
                entry.finishDeltaDays !== null && entry.finishDeltaDays !== 0;

              return (
                <div
                  key={snapshot.id}
                  className={`print-break-avoid ${
                    hasScheduleChange
                      ? 'bg-amber-50/25 dark:bg-amber-950/10 print:bg-amber-50/40'
                      : ''
                  }`}
                >
                  <div className="grid grid-cols-12 items-center text-xs">
                    {/* Revision & GUID */}
                    <div className="col-span-3 px-3 py-2.5 space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                        <span className="font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                          #{entry.order}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100 print:text-slate-900 tabular-nums">
                          {snapshot.sourceFileModified}
                        </span>
                      </div>
                      <div
                        className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400 print:text-slate-600"
                        title={snapshot.sourceFileName}
                      >
                        {snapshot.sourceFileName}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5">
                        <span
                          className="font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[115px]"
                          title={task.guid}
                        >
                          GUID: {task.guid ? `${task.guid.slice(0, 8)}…` : '—'}
                        </span>
                        <span className="text-[10px] text-slate-300 dark:text-slate-600">|</span>
                        <span
                          className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums"
                          title={`Unique ID: ${task.unique_id}`}
                        >
                          UID: {task.unique_id || '—'}
                        </span>
                        {entry.guidChangedFromPrev && (
                          <span
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 print:border-indigo-400 print:bg-indigo-50 print:text-indigo-800 text-[10px] font-semibold"
                            title={`Poprzedni GUID: ${entry.prevGuid} → Nowy GUID: ${task.guid}`}
                          >
                            Zmiana GUID
                          </span>
                        )}
                        {entry.uniqueIdChangedFromPrev && (
                          <span
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 print:border-indigo-400 print:bg-indigo-50 print:text-indigo-800 text-[10px] font-semibold"
                            title={`Poprzedni Unique ID: ${entry.prevUniqueId} → Nowy Unique ID: ${task.unique_id}`}
                          >
                            Zmiana UID
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Gantt Bar Column */}
                    <div className="col-span-5 px-3 py-2.5 border-l border-slate-100 dark:border-slate-800 print:border-slate-200 self-stretch flex items-center">
                      {hasValidBar ? (
                        <div className="w-full relative h-7 flex items-center">
                          {/* Subtle vertical grid guides */}
                          <div className="absolute inset-0 flex justify-between pointer-events-none">
                            {[0, 1, 2, 3, 4].map((g) => (
                              <div
                                key={g}
                                className="h-full border-l border-slate-100 dark:border-slate-800/80 print:border-slate-200"
                              />
                            ))}
                          </div>

                          {/* Milestone diamond or Gantt duration bar */}
                          {isPointMilestone ? (
                            <div
                              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 flex items-center gap-1.5"
                              style={{ left: `${Math.min(96, Math.max(4, leftPct))}%` }}
                            >
                              <div
                                className={`w-3.5 h-3.5 rotate-45 border ${
                                  entry.isCritical
                                    ? 'bg-red-600 border-red-700'
                                    : 'bg-blue-600 border-blue-700'
                                }`}
                              />
                              <span className="font-mono text-[10px] font-semibold text-slate-700 dark:text-slate-300 print:text-slate-800 whitespace-nowrap">
                                {Math.round(pctComplete)}%
                              </span>
                            </div>
                          ) : (
                            <div
                              className={`relative h-5 rounded-sm overflow-hidden border ${
                                entry.isCritical
                                  ? 'bg-red-100 border-red-300 dark:bg-red-950/60 dark:border-red-800 print:bg-red-100 print:border-red-400'
                                  : 'bg-blue-100 border-blue-300 dark:bg-blue-950/60 dark:border-blue-800 print:bg-blue-100 print:border-blue-400'
                              }`}
                              style={{
                                marginLeft: `${leftPct}%`,
                                width: `${widthPct}%`,
                              }}
                              title={`${task.start} → ${task.finish} (${Math.round(pctComplete)}%)`}
                            >
                              {/* Progress fill inside bar */}
                              <div
                                className={`h-full transition-all ${
                                  entry.isCritical
                                    ? 'bg-red-600 dark:bg-red-500 print:bg-red-600'
                                    : 'bg-blue-600 dark:bg-blue-500 print:bg-blue-600'
                                }`}
                                style={{ width: `${pctComplete}%` }}
                              />
                              {/* Percentage label inside bar if wide enough */}
                              {widthPct >= 14 && (
                                <span
                                  className={`absolute inset-y-0 left-1.5 flex items-center font-mono text-[10px] font-semibold ${
                                    pctComplete >= 45
                                      ? 'text-white'
                                      : 'text-slate-900 dark:text-slate-100 print:text-slate-900'
                                  }`}
                                >
                                  {task.percent_complete || `${Math.round(pctComplete)}%`}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400 italic">
                          Brak poprawnego zakresu dat na osi
                        </span>
                      )}
                    </div>

                    {/* Start */}
                    <div className="col-span-1 px-2 py-2.5 border-l border-slate-100 dark:border-slate-800 print:border-slate-200 font-mono text-[11px] tabular-nums">
                      <div className="text-slate-800 dark:text-slate-200 print:text-slate-900">
                        {task.start ? task.start.slice(0, 10) : '—'}
                      </div>
                      {entry.startDeltaDays !== null && entry.startDeltaDays !== 0 && (
                        <div
                          className={`text-[10px] font-semibold ${
                            entry.startDeltaDays > 0
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {formatDeltaDays(entry.startDeltaDays)}
                        </div>
                      )}
                    </div>

                    {/* Finish */}
                    <div className="col-span-1 px-2 py-2.5 border-l border-slate-100 dark:border-slate-800 print:border-slate-200 font-mono text-[11px] tabular-nums">
                      <div className="text-slate-800 dark:text-slate-200 print:text-slate-900">
                        {task.finish ? task.finish.slice(0, 10) : '—'}
                      </div>
                      {entry.finishDeltaDays !== null && entry.finishDeltaDays !== 0 && (
                        <div
                          className={`text-[10px] font-semibold ${
                            entry.finishDeltaDays > 0
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {formatDeltaDays(entry.finishDeltaDays)}
                        </div>
                      )}
                    </div>

                    {/* Duration */}
                    <div className="col-span-1 px-2 py-2.5 border-l border-slate-100 dark:border-slate-800 print:border-slate-200 text-right font-mono text-[11px] tabular-nums">
                      <div className="text-slate-800 dark:text-slate-200 print:text-slate-900">
                        {entry.durationLabel}
                      </div>
                      {entry.durationDeltaDays !== null && entry.durationDeltaDays !== 0 && (
                        <div
                          className={`text-[10px] font-semibold ${
                            entry.durationDeltaDays > 0
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {entry.durationDeltaDays > 0 ? '+' : ''}
                          {entry.durationDeltaDays} d
                        </div>
                      )}
                    </div>

                    {/* % Complete */}
                    <div className="col-span-1 px-2 py-2.5 border-l border-slate-100 dark:border-slate-800 print:border-slate-200 text-right font-mono text-[11px] tabular-nums">
                      <div className="font-semibold text-slate-900 dark:text-slate-100 print:text-slate-900">
                        {task.percent_complete || '—'}
                      </div>
                      {entry.percentDelta !== null && entry.percentDelta !== 0 && (
                        <div className="text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                          {entry.percentDelta > 0 ? '+' : ''}
                          {entry.percentDelta} pp
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Optional extra technical details row */}
                  {showDetails && (
                    <div className="px-3 pb-2.5 pt-1 text-[11px] text-slate-600 dark:text-slate-400 print:text-slate-700 flex flex-wrap items-center gap-x-4 gap-y-1 bg-slate-50/40 dark:bg-slate-800/20">
                      <span>
                        WBS: <strong className="font-mono">{task.wbs || '—'}</strong>
                        {entry.wbsChanged && entry.previousTask && (
                          <span className="ml-1 text-amber-600 dark:text-amber-400">
                            (było {entry.previousTask.wbs})
                          </span>
                        )}
                      </span>
                      <span>
                        Nazwa: <strong>{task.name}</strong>
                      </span>
                      <span>
                        Krytyczne:{' '}
                        <strong
                          className={
                            entry.isCritical
                              ? 'text-red-600 dark:text-red-400'
                              : ''
                          }
                        >
                          {entry.isCritical ? 'Tak' : 'Nie'}
                        </strong>
                      </span>
                      <span className="font-mono">
                        Zapas: {task.total_slack || '—'}
                      </span>
                      <span className="font-mono">
                        Poprz.: {task.predecessors || '—'}
                      </span>
                      <span className="font-mono">
                        Nast.: {task.successors || '—'}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </article>
  );
};
