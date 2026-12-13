import { ParsedScheduleFile, ScheduleTask } from '../types/schedule';
import {
  areFieldValuesEqual,
  computeDurationInfoFromParsed,
  computeNameSimilarity,
  naturalCompareWbs,
  normalizeLogicalText,
  parseBooleanFlag,
  parseNumericValue,
  parseScheduleDateParts,
} from './scheduleDiff';

export type HistoryMatchMode = 'smart' | 'logical' | 'guid';

export const HISTORY_TRACKED_FIELDS = [
  'start',
  'finish',
  'percent_complete',
  'critical',
  'total_slack',
  'predecessors',
  'successors',
] as const;

export type HistoryTrackedField = (typeof HISTORY_TRACKED_FIELDS)[number];

export interface HistoryRevisionEntry {
  snapshot: ParsedScheduleFile;
  order: number;
  task: ScheduleTask | null;
  previousTask: ScheduleTask | null;
  guidChangedFromPrev: boolean;
  prevGuid: string | null;
  uniqueIdChangedFromPrev: boolean;
  prevUniqueId: string | null;
  isFirstAppearance: boolean;
  changedFields: HistoryTrackedField[];
  nameChanged: boolean;
  wbsChanged: boolean;
  startDeltaDays: number | null;
  finishDeltaDays: number | null;
  startMs: number | null;
  finishMs: number | null;
  durationDaysApprox: number | null;
  durationHours: number | null;
  durationLabel: string;
  durationDeltaDays: number | null;
  percentNum: number | null;
  percentDelta: number | null;
  isCritical: boolean;
}

export interface TaskHistoryTrack {
  trackKey: string;
  latestWbs: string;
  latestName: string;
  latestId: string;
  latestUniqueId: string;
  latestGuid: string;
  isSummary: boolean;
  isMilestone: boolean;
  appearances: number;
  guidChangesCount: number;
  uniqueIdChangesCount: number;
  entries: HistoryRevisionEntry[];
  overallStartDeltaDays: number | null;
  overallFinishDeltaDays: number | null;
  overallPercentDelta: number | null;
  minMs: number | null;
  maxMs: number | null;
  searchBlob: string;
}

export function matchesWbsSubtree(taskWbs: string, prefix: string): boolean {
  const cleanPrefix = prefix.trim().toLocaleLowerCase('pl');
  if (!cleanPrefix) return true;
  const cleanWbs = taskWbs.trim().toLocaleLowerCase('pl');
  if (!cleanWbs) return false;
  return cleanWbs === cleanPrefix || cleanWbs.startsWith(`${cleanPrefix}.`);
}

interface CachedParsedDate {
  ms: number | null;
  calDay: number | null;
}

function createDateCache() {
  const cache = new Map<string, CachedParsedDate>();
  return (raw: string): CachedParsedDate => {
    if (!raw) return { ms: null, calDay: null };
    const hit = cache.get(raw);
    if (hit) return hit;
    const parts = parseScheduleDateParts(raw);
    if (!parts) {
      const empty = { ms: null, calDay: null };
      cache.set(raw, empty);
      return empty;
    }
    const ms = new Date(
      parts.year,
      parts.month,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second
    ).getTime();
    const calDay = Math.round(Date.UTC(parts.year, parts.month, parts.day) / 86400000);
    const val = { ms, calDay };
    cache.set(raw, val);
    return val;
  };
}

export function computeDurationInfo(
  startStr: string,
  finishStr: string,
  isMilestone: boolean
): { durationHours: number | null; durationDaysApprox: number | null; label: string } {
  const getDate = createDateCache();
  const s = getDate(startStr);
  const f = getDate(finishStr);
  return computeDurationInfoFromParsed(s.ms, s.calDay, f.ms, f.calDay, isMilestone);
}

interface RawTrack {
  trackKey: string;
  knownGuids: Set<string>;
  lastGuid: string;
  knownUniqueIds: Set<string>;
  lastUniqueId: string;
  lastLogicalKey: string;
  lastNormWbs: string;
  lastNormName: string;
  lastStartCalDay: number | null;
  lastFinishCalDay: number | null;
  lastIsSummary: boolean | null;
  tasks: (ScheduleTask | null)[];
}

function makeLogicalKey(normWbs: string, normName: string): string {
  if (!normName) return '';
  return `${normWbs}||${normName}`;
}

function addToIndex(map: Map<string, number[]>, key: string, idx: number) {
  if (!key) return;
  const arr = map.get(key);
  if (arr) {
    if (arr[arr.length - 1] !== idx) arr.push(idx);
  } else {
    map.set(key, [idx]);
  }
}

export function buildHistoryTracks(
  sortedSnapshots: ParsedScheduleFile[],
  matchMode: HistoryMatchMode
): TaskHistoryTrack[] {
  const n = sortedSnapshots.length;
  if (n === 0) return [];

  const getDate = createDateCache();
  const tracks: RawTrack[] = [];

  // O(1) lookup indexes updated incrementally
  const idxByLogicalKey = new Map<string, number[]>();
  const idxByGuid = new Map<string, number[]>();
  const idxByUniqueId = new Map<string, number[]>();
  const idxByNormName = new Map<string, number[]>();
  const idxByNormWbs = new Map<string, number[]>();

  for (let snapIdx = 0; snapIdx < n; snapIdx++) {
    const snap = sortedSnapshots[snapIdx];
    const tasks = snap.tasks;
    const matchedTracks = new Set<number>();
    const matchedTasks = new Set<number>();

    const normWbsArr = new Array<string>(tasks.length);
    const normNameArr = new Array<string>(tasks.length);
    const logicalKeyArr = new Array<string>(tasks.length);

    for (let i = 0; i < tasks.length; i++) {
      const nw = normalizeLogicalText(tasks[i].wbs);
      const nn = normalizeLogicalText(tasks[i].name);
      normWbsArr[i] = nw;
      normNameArr[i] = nn;
      logicalKeyArr[i] = makeLogicalKey(nw, nn);
    }

    const assignTaskToTrack = (trackIdx: number, taskIdx: number) => {
      matchedTracks.add(trackIdx);
      matchedTasks.add(taskIdx);
      const track = tracks[trackIdx];
      const task = tasks[taskIdx];
      track.tasks[snapIdx] = task;

      if (task.guid && !track.knownGuids.has(task.guid)) {
        track.knownGuids.add(task.guid);
        addToIndex(idxByGuid, task.guid, trackIdx);
      }
      if (task.guid) track.lastGuid = task.guid;

      const uid = task.unique_id.trim();
      if (uid && !track.knownUniqueIds.has(uid)) {
        track.knownUniqueIds.add(uid);
        addToIndex(idxByUniqueId, uid, trackIdx);
      }
      if (uid) track.lastUniqueId = uid;

      const lk = logicalKeyArr[taskIdx];
      if (lk && lk !== track.lastLogicalKey) {
        track.lastLogicalKey = lk;
        addToIndex(idxByLogicalKey, lk, trackIdx);
      }

      const nw = normWbsArr[taskIdx];
      if (nw && nw !== track.lastNormWbs) {
        track.lastNormWbs = nw;
        addToIndex(idxByNormWbs, nw, trackIdx);
      }

      const nn = normNameArr[taskIdx];
      if (nn && nn !== track.lastNormName) {
        track.lastNormName = nn;
        addToIndex(idxByNormName, nn, trackIdx);
      }

      track.lastStartCalDay = getDate(task.start).calDay;
      track.lastFinishCalDay = getDate(task.finish).calDay;
      track.lastIsSummary = parseBooleanFlag(task.is_summary);
    };

    if (matchMode === 'guid') {
      for (let taskIdx = 0; taskIdx < tasks.length; taskIdx++) {
        const g = tasks[taskIdx].guid;
        if (!g) continue;
        const cands = idxByGuid.get(g);
        if (!cands) continue;
        for (const tIdx of cands) {
          if (!matchedTracks.has(tIdx)) {
            assignTaskToTrack(tIdx, taskIdx);
            break;
          }
        }
      }
    } else if (matchMode === 'logical') {
      for (let taskIdx = 0; taskIdx < tasks.length; taskIdx++) {
        const lk = logicalKeyArr[taskIdx];
        if (!lk) continue;
        const cands = idxByLogicalKey.get(lk);
        if (!cands) continue;
        const g = tasks[taskIdx].guid;
        const uid = tasks[taskIdx].unique_id.trim();
        let chosen = -1;
        // Prefer matching GUID, then matching Unique ID if duplicates exist
        if (g) {
          for (const tIdx of cands) {
            if (
              !matchedTracks.has(tIdx) &&
              tracks[tIdx].lastLogicalKey === lk &&
              tracks[tIdx].lastGuid === g
            ) {
              chosen = tIdx;
              break;
            }
          }
        }
        if (chosen === -1 && uid) {
          for (const tIdx of cands) {
            if (
              !matchedTracks.has(tIdx) &&
              tracks[tIdx].lastLogicalKey === lk &&
              tracks[tIdx].lastUniqueId === uid
            ) {
              chosen = tIdx;
              break;
            }
          }
        }
        if (chosen === -1) {
          for (const tIdx of cands) {
            if (!matchedTracks.has(tIdx) && tracks[tIdx].lastLogicalKey === lk) {
              chosen = tIdx;
              break;
            }
          }
        }
        if (chosen !== -1) {
          assignTaskToTrack(chosen, taskIdx);
        }
      }
    } else {
      // SMART MODE (O(N) hash-indexed)
      // Pass 1: Exact logical key (WBS + Name), preferring GUID then Unique ID on ties
      for (let taskIdx = 0; taskIdx < tasks.length; taskIdx++) {
        const lk = logicalKeyArr[taskIdx];
        if (!lk) continue;
        const cands = idxByLogicalKey.get(lk);
        if (!cands) continue;
        const g = tasks[taskIdx].guid;
        const uid = tasks[taskIdx].unique_id.trim();
        let chosen = -1;
        if (g) {
          for (const tIdx of cands) {
            if (
              !matchedTracks.has(tIdx) &&
              tracks[tIdx].lastLogicalKey === lk &&
              tracks[tIdx].lastGuid === g
            ) {
              chosen = tIdx;
              break;
            }
          }
        }
        if (chosen === -1 && uid) {
          for (const tIdx of cands) {
            if (
              !matchedTracks.has(tIdx) &&
              tracks[tIdx].lastLogicalKey === lk &&
              tracks[tIdx].lastUniqueId === uid
            ) {
              chosen = tIdx;
              break;
            }
          }
        }
        if (chosen === -1) {
          for (const tIdx of cands) {
            if (!matchedTracks.has(tIdx) && tracks[tIdx].lastLogicalKey === lk) {
              chosen = tIdx;
              break;
            }
          }
        }
        if (chosen !== -1) {
          assignTaskToTrack(chosen, taskIdx);
        }
      }

      // Pass 2: Match remaining by known GUID
      for (let taskIdx = 0; taskIdx < tasks.length; taskIdx++) {
        if (matchedTasks.has(taskIdx)) continue;
        const g = tasks[taskIdx].guid;
        if (!g) continue;
        const cands = idxByGuid.get(g);
        if (!cands) continue;
        for (const tIdx of cands) {
          if (!matchedTracks.has(tIdx)) {
            assignTaskToTrack(tIdx, taskIdx);
            break;
          }
        }
      }

      // Pass 3: O(1)-indexed contextual match (same normName + close dates OR same normWbs + similar name, with Unique ID as supporting context)
      const candPairs: { trackIdx: number; taskIdx: number; score: number }[] = [];
      for (let taskIdx = 0; taskIdx < tasks.length; taskIdx++) {
        if (matchedTasks.has(taskIdx)) continue;
        const task = tasks[taskIdx];
        const normWbs = normWbsArr[taskIdx];
        const normName = normNameArr[taskIdx];
        const uid = task.unique_id.trim();
        if (!normName) continue;
        const summaryFlag = parseBooleanFlag(task.is_summary);
        const startCal = getDate(task.start).calDay;
        const finishCal = getDate(task.finish).calDay;

        const candidateTrackIds = new Set<number>();
        const sameNameTracks = idxByNormName.get(normName);
        if (sameNameTracks) {
          for (const tIdx of sameNameTracks) {
            if (!matchedTracks.has(tIdx)) candidateTrackIds.add(tIdx);
          }
        }
        if (normWbs) {
          const sameWbsTracks = idxByNormWbs.get(normWbs);
          if (sameWbsTracks) {
            for (const tIdx of sameWbsTracks) {
              if (!matchedTracks.has(tIdx)) candidateTrackIds.add(tIdx);
            }
          }
        }
        if (uid) {
          const sameUidTracks = idxByUniqueId.get(uid);
          if (sameUidTracks) {
            for (const tIdx of sameUidTracks) {
              if (!matchedTracks.has(tIdx)) candidateTrackIds.add(tIdx);
            }
          }
        }

        for (const trackIdx of candidateTrackIds) {
          const tr = tracks[trackIdx];
          if (!tr.lastNormName) continue;
          if (
            summaryFlag !== null &&
            tr.lastIsSummary !== null &&
            summaryFlag !== tr.lastIsSummary
          ) {
            continue;
          }

          const sameWbs = normWbs !== '' && normWbs === tr.lastNormWbs;
          const sameUniqueId = uid !== '' && tr.lastUniqueId === uid;
          const sDiff =
            startCal !== null && tr.lastStartCalDay !== null
              ? Math.abs(startCal - tr.lastStartCalDay)
              : null;
          const fDiff =
            finishCal !== null && tr.lastFinishCalDay !== null
              ? Math.abs(finishCal - tr.lastFinishCalDay)
              : null;
          const closeDates =
            (sDiff !== null && sDiff <= 14) || (fDiff !== null && fDiff <= 14);

          if (normName === tr.lastNormName && (closeDates || sameUniqueId)) {
            candPairs.push({
              trackIdx,
              taskIdx,
              score: 0.9 + (sameUniqueId ? 0.1 : 0) + (closeDates ? 0.05 : 0),
            });
          } else if (sameWbs) {
            const nameSim = computeNameSimilarity(tr.lastNormName, normName);
            if (nameSim >= 0.55 || (sameUniqueId && nameSim >= 0.45)) {
              candPairs.push({
                trackIdx,
                taskIdx,
                score: 0.6 + 0.35 * nameSim + (sameUniqueId ? 0.12 : 0),
              });
            }
          } else if (sameUniqueId) {
            // Unique ID supports matching ONLY when task name also matches well (never standalone)
            const nameSim = computeNameSimilarity(tr.lastNormName, normName);
            if (nameSim >= 0.55) {
              candPairs.push({
                trackIdx,
                taskIdx,
                score: 0.55 + 0.35 * nameSim + (closeDates ? 0.1 : 0),
              });
            }
          }
        }
      }

      if (candPairs.length > 0) {
        candPairs.sort((a, b) => b.score - a.score);
        for (const c of candPairs) {
          if (matchedTracks.has(c.trackIdx) || matchedTasks.has(c.taskIdx)) continue;
          assignTaskToTrack(c.trackIdx, c.taskIdx);
        }
      }
    }

    // Create new tracks for unmatched tasks
    for (let taskIdx = 0; taskIdx < tasks.length; taskIdx++) {
      if (matchedTasks.has(taskIdx)) continue;
      const task = tasks[taskIdx];
      const arr = new Array<ScheduleTask | null>(n).fill(null);
      arr[snapIdx] = task;
      const lk = logicalKeyArr[taskIdx];
      const nw = normWbsArr[taskIdx];
      const nn = normNameArr[taskIdx];
      const uid = task.unique_id.trim();
      const guidSet = new Set<string>();
      if (task.guid) guidSet.add(task.guid);
      const uniqueIdSet = new Set<string>();
      if (uid) uniqueIdSet.add(uid);

      const newIdx = tracks.length;
      tracks.push({
        trackKey: `trk-${snapIdx}-${taskIdx}-${task.guid || lk || 'row'}`,
        knownGuids: guidSet,
        lastGuid: task.guid,
        knownUniqueIds: uniqueIdSet,
        lastUniqueId: uid,
        lastLogicalKey: lk,
        lastNormWbs: nw,
        lastNormName: nn,
        lastStartCalDay: getDate(task.start).calDay,
        lastFinishCalDay: getDate(task.finish).calDay,
        lastIsSummary: parseBooleanFlag(task.is_summary),
        tasks: arr,
      });

      if (task.guid) addToIndex(idxByGuid, task.guid, newIdx);
      if (uid) addToIndex(idxByUniqueId, uid, newIdx);
      if (lk) addToIndex(idxByLogicalKey, lk, newIdx);
      if (nw) addToIndex(idxByNormWbs, nw, newIdx);
      if (nn) addToIndex(idxByNormName, nn, newIdx);
    }
  }

  // Convert raw tracks into rich TaskHistoryTrack objects
  const result: TaskHistoryTrack[] = tracks.map((raw) => {
    let previousTask: ScheduleTask | null = null;
    let previousStartCalDay: number | null = null;
    let previousFinishCalDay: number | null = null;
    let previousDurationDays: number | null = null;
    let previousPercentNum: number | null = null;
    let guidChangesCount = 0;
    let uniqueIdChangesCount = 0;
    let appearances = 0;

    let latestWbs = '';
    let latestName = '';
    let latestId = '';
    let latestUniqueId = '';
    let latestGuid = '';
    let isSummary = false;
    let isMilestone = false;

    let minMs = Infinity;
    let maxMs = -Infinity;
    const searchParts: string[] = [];

    const entries: HistoryRevisionEntry[] = sortedSnapshots.map((snap, idx) => {
      const task = raw.tasks[idx];
      if (!task) {
        return {
          snapshot: snap,
          order: idx + 1,
          task: null,
          previousTask,
          guidChangedFromPrev: false,
          prevGuid: null,
          uniqueIdChangedFromPrev: false,
          prevUniqueId: null,
          isFirstAppearance: false,
          changedFields: [],
          nameChanged: false,
          wbsChanged: false,
          startDeltaDays: null,
          finishDeltaDays: null,
          startMs: null,
          finishMs: null,
          durationDaysApprox: null,
          durationHours: null,
          durationLabel: '—',
          durationDeltaDays: null,
          percentNum: null,
          percentDelta: null,
          isCritical: false,
        };
      }

      appearances++;
      latestWbs = task.wbs || latestWbs;
      latestName = task.name || latestName;
      latestId = task.id || latestId;
      latestUniqueId = task.unique_id || latestUniqueId;
      latestGuid = task.guid || latestGuid;
      isSummary = parseBooleanFlag(task.is_summary) === true;
      isMilestone = parseBooleanFlag(task.is_milestone) === true;

      if (task.name) searchParts.push(task.name);
      if (task.wbs) searchParts.push(task.wbs);
      if (task.id) searchParts.push(task.id);
      if (task.unique_id) searchParts.push(task.unique_id);
      if (task.guid) searchParts.push(task.guid);

      const isFirstAppearance = previousTask === null;
      const guidChangedFromPrev = Boolean(
        previousTask &&
          previousTask.guid &&
          task.guid &&
          previousTask.guid !== task.guid
      );
      if (guidChangedFromPrev) {
        guidChangesCount++;
      }

      const uniqueIdChangedFromPrev = Boolean(
        previousTask &&
          previousTask.unique_id &&
          task.unique_id &&
          previousTask.unique_id.trim() !== task.unique_id.trim()
      );
      if (uniqueIdChangedFromPrev) {
        uniqueIdChangesCount++;
      }

      const changedFields: HistoryTrackedField[] = [];
      let nameChanged = false;
      let wbsChanged = false;

      if (previousTask) {
        for (const f of HISTORY_TRACKED_FIELDS) {
          if (!areFieldValuesEqual(f, previousTask[f], task[f])) {
            changedFields.push(f);
          }
        }
        nameChanged = previousTask.name.trim() !== task.name.trim();
        wbsChanged = previousTask.wbs.trim() !== task.wbs.trim();
      }

      const parsedStart = getDate(task.start);
      const parsedFinish = getDate(task.finish);
      const startMs = parsedStart.ms;
      const finishMs = parsedFinish.ms;

      const startDeltaDays =
        previousStartCalDay !== null && parsedStart.calDay !== null
          ? parsedStart.calDay - previousStartCalDay
          : null;
      const finishDeltaDays =
        previousFinishCalDay !== null && parsedFinish.calDay !== null
          ? parsedFinish.calDay - previousFinishCalDay
          : null;

      if (startMs !== null && Number.isFinite(startMs)) {
        if (startMs < minMs) minMs = startMs;
        if (startMs > maxMs) maxMs = startMs;
      }
      if (finishMs !== null && Number.isFinite(finishMs)) {
        if (finishMs < minMs) minMs = finishMs;
        if (finishMs > maxMs) maxMs = finishMs;
      }

      const durInfo = computeDurationInfoFromParsed(
        startMs,
        parsedStart.calDay,
        finishMs,
        parsedFinish.calDay,
        isMilestone
      );
      const durationDeltaDays =
        previousDurationDays !== null && durInfo.durationDaysApprox !== null
          ? durInfo.durationDaysApprox - previousDurationDays
          : null;

      const percentNum = parseNumericValue(task.percent_complete);
      const percentDelta =
        previousPercentNum !== null && percentNum !== null
          ? Math.round((percentNum - previousPercentNum) * 10) / 10
          : null;

      const entry: HistoryRevisionEntry = {
        snapshot: snap,
        order: idx + 1,
        task,
        previousTask,
        guidChangedFromPrev,
        prevGuid: previousTask?.guid ?? null,
        uniqueIdChangedFromPrev,
        prevUniqueId: previousTask?.unique_id ?? null,
        isFirstAppearance,
        changedFields,
        nameChanged,
        wbsChanged,
        startDeltaDays,
        finishDeltaDays,
        startMs,
        finishMs,
        durationDaysApprox: durInfo.durationDaysApprox,
        durationHours: durInfo.durationHours,
        durationLabel: durInfo.label,
        durationDeltaDays,
        percentNum,
        percentDelta,
        isCritical: parseBooleanFlag(task.critical) === true,
      };

      previousTask = task;
      previousStartCalDay = parsedStart.calDay;
      previousFinishCalDay = parsedFinish.calDay;
      previousDurationDays = durInfo.durationDaysApprox;
      previousPercentNum = percentNum;

      return entry;
    });

    const presentEntries = entries.filter((e) => e.task !== null);
    const firstEntry = presentEntries[0] ?? null;
    const lastEntry = presentEntries[presentEntries.length - 1] ?? null;

    let overallStartDeltaDays: number | null = null;
    let overallFinishDeltaDays: number | null = null;
    if (firstEntry?.task && lastEntry?.task && firstEntry !== lastEntry) {
      const fS = getDate(firstEntry.task.start).calDay;
      const lS = getDate(lastEntry.task.start).calDay;
      if (fS !== null && lS !== null) overallStartDeltaDays = lS - fS;

      const fF = getDate(firstEntry.task.finish).calDay;
      const lF = getDate(lastEntry.task.finish).calDay;
      if (fF !== null && lF !== null) overallFinishDeltaDays = lF - fF;
    }

    const overallPercentDelta =
      firstEntry?.percentNum !== null &&
      firstEntry?.percentNum !== undefined &&
      lastEntry?.percentNum !== null &&
      lastEntry?.percentNum !== undefined &&
      firstEntry !== lastEntry
        ? Math.round((lastEntry.percentNum - firstEntry.percentNum) * 10) / 10
        : null;

    return {
      trackKey: raw.trackKey,
      latestWbs,
      latestName,
      latestId,
      latestUniqueId,
      latestGuid,
      isSummary,
      isMilestone,
      appearances,
      guidChangesCount,
      uniqueIdChangesCount,
      entries,
      overallStartDeltaDays,
      overallFinishDeltaDays,
      overallPercentDelta,
      minMs: Number.isFinite(minMs) ? minMs : null,
      maxMs: Number.isFinite(maxMs) ? maxMs : null,
      searchBlob: searchParts.join('\u0001').toLowerCase(),
    };
  });

  return result.sort((a, b) => naturalCompareWbs(a.latestWbs, b.latestWbs));
}
