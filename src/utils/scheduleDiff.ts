import {
  CompareMatchMode,
  ComparisonSummary,
  DiffStatus,
  FIELD_LABELS,
  MatchMethod,
  MONITORED_FIELDS,
  MonitoredFieldKey,
  ParsedScheduleFile,
  ScheduleTask,
  TaskDiffRow,
} from '../types/schedule';

const POLISH_MONTHS: Record<string, number> = {
  sty: 0,
  stycznia: 0,
  styczeń: 0,
  lut: 1,
  lutego: 1,
  luty: 1,
  mar: 2,
  marca: 2,
  marzec: 2,
  kwi: 3,
  kwietnia: 3,
  kwiecień: 3,
  maj: 4,
  maja: 4,
  cze: 5,
  czerwca: 5,
  czerwiec: 5,
  lip: 6,
  lipca: 6,
  lipiec: 6,
  sie: 7,
  sierpnia: 7,
  sierpień: 7,
  wrz: 8,
  września: 8,
  wrzesień: 8,
  paź: 9,
  paz: 9,
  października: 9,
  październik: 9,
  lis: 10,
  listopada: 10,
  listopad: 10,
  gru: 11,
  grudnia: 11,
  grudzień: 11,
  jan: 0,
  feb: 1,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

interface ParsedDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export function parseScheduleDateParts(raw: string): ParsedDateParts | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(
      /^(pn|wt|śr|sr|cz|pt|so|sb|nd|ndz|pon|wto|śro|czw|pią|sob|nie|mon|tue|wed|thu|fri|sat|sun)\.?\s+/i,
      ''
    );

  let match = cleaned.match(
    /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    const hour = match[4] ? Number(match[4]) : 0;
    const minute = match[5] ? Number(match[5]) : 0;
    const second = match[6] ? Number(match[6]) : 0;
    if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      return { year, month, day, hour, minute, second };
    }
  }

  match = cleaned.match(
    /^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (match) {
    const first = Number(match[1]);
    const second = Number(match[2]);
    let year = Number(match[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    const hour = match[4] ? Number(match[4]) : 0;
    const minute = match[5] ? Number(match[5]) : 0;
    const secondTime = match[6] ? Number(match[6]) : 0;

    let day = first;
    let month = second - 1;
    if (cleaned.includes('/') && second > 12 && first <= 12) {
      month = first - 1;
      day = second;
    }

    if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      return { year, month, day, hour, minute, second: secondTime };
    }
  }

  match = cleaned.match(
    /^(\d{1,2})\s+([a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻ]+)\s+(\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (match) {
    const day = Number(match[1]);
    const monthKey = match[2].toLowerCase();
    const month = POLISH_MONTHS[monthKey];
    let year = Number(match[3]);
    if (year < 100) year += 2000;
    const hour = match[4] ? Number(match[4]) : 0;
    const minute = match[5] ? Number(match[5]) : 0;
    const second = match[6] ? Number(match[6]) : 0;
    if (month !== undefined && day >= 1 && day <= 31) {
      return { year, month, day, hour, minute, second };
    }
  }

  const native = Date.parse(cleaned);
  if (!Number.isNaN(native)) {
    const d = new Date(native);
    return {
      year: d.getFullYear(),
      month: d.getMonth(),
      day: d.getDate(),
      hour: d.getHours(),
      minute: d.getMinutes(),
      second: d.getSeconds(),
    };
  }

  return null;
}

export function parseScheduleDate(raw: string): Date | null {
  const parts = parseScheduleDateParts(raw);
  if (!parts) return null;
  return new Date(
    parts.year,
    parts.month,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second
  );
}

export function diffCalendarDays(dateStrA: string, dateStrB: string): number | null {
  const a = parseScheduleDateParts(dateStrA);
  const b = parseScheduleDateParts(dateStrB);
  if (!a || !b) return null;

  const utcA = Date.UTC(a.year, a.month, a.day);
  const utcB = Date.UTC(b.year, b.month, b.day);
  return Math.round((utcB - utcA) / 86400000);
}

export function computeDurationInfoFromParsed(
  startMs: number | null,
  startCalDay: number | null,
  finishMs: number | null,
  finishCalDay: number | null,
  isMilestone: boolean
): { durationHours: number | null; durationDaysApprox: number | null; label: string } {
  if (startMs === null || finishMs === null) {
    return {
      durationHours: null,
      durationDaysApprox: null,
      label: isMilestone ? '0 d (kamień milowy)' : '—',
    };
  }

  const diffMs = Math.max(0, finishMs - startMs);
  if (diffMs === 0 || isMilestone) {
    return {
      durationHours: 0,
      durationDaysApprox: 0,
      label: isMilestone ? '0 d (kamień milowy)' : '0 h',
    };
  }

  const totalHours = Math.round((diffMs / 3600000) * 10) / 10;
  const calDays =
    startCalDay !== null && finishCalDay !== null ? finishCalDay - startCalDay : null;
  const inclusiveDays =
    calDays !== null && calDays >= 0 ? calDays + 1 : Math.max(1, Math.ceil(totalHours / 24));

  if (totalHours < 24) {
    return {
      durationHours: totalHours,
      durationDaysApprox: inclusiveDays,
      label: `${totalHours} godz.`,
    };
  }

  return {
    durationHours: totalHours,
    durationDaysApprox: inclusiveDays,
    label: `${inclusiveDays} d kal.`,
  };
}

export function computeTaskDurationInfo(
  startStr: string,
  finishStr: string,
  isMilestone: boolean
): { durationHours: number | null; durationDaysApprox: number | null; label: string } {
  const s = parseScheduleDateParts(startStr);
  const f = parseScheduleDateParts(finishStr);
  const sMs = s ? new Date(s.year, s.month, s.day, s.hour, s.minute, s.second).getTime() : null;
  const fMs = f ? new Date(f.year, f.month, f.day, f.hour, f.minute, f.second).getTime() : null;
  const sDay = s ? Math.round(Date.UTC(s.year, s.month, s.day) / 86400000) : null;
  const fDay = f ? Math.round(Date.UTC(f.year, f.month, f.day) / 86400000) : null;
  return computeDurationInfoFromParsed(sMs, sDay, fMs, fDay, isMilestone);
}

export function parseBooleanFlag(raw: string): boolean | null {
  const v = raw.trim().toLowerCase();
  if (!v) return null;
  if (['true', 'tak', 'yes', '1', 'prawda', 't', 'y'].includes(v)) return true;
  if (['false', 'nie', 'no', '0', 'fałsz', 'falsz', 'f', 'n'].includes(v)) return false;
  return null;
}

export function parseNumericValue(raw: string): number | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/\s+/g, '').replace(',', '.');
  const match = cleaned.match(/^([+-]?\d+(?:\.\d+)?)/);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) ? num : null;
}

export function normalizeLogicalText(raw: string): string {
  return raw
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('pl');
}

export function matchesWbsSubtree(taskWbs: string, prefix: string): boolean {
  const cleanPrefix = prefix.trim().toLocaleLowerCase('pl');
  if (!cleanPrefix) return true;
  const cleanWbs = taskWbs.trim().toLocaleLowerCase('pl');
  if (!cleanWbs) return false;
  return cleanWbs === cleanPrefix || cleanWbs.startsWith(`${cleanPrefix}.`);
}

export interface WbsBranchOption {
  wbs: string;
  name: string;
}

export function extractWbsBranchOptions(
  files: (ParsedScheduleFile | null | undefined)[]
): WbsBranchOption[] {
  const nodeMap = new Map<string, { wbs: string; name: string; isSummary: boolean }>();
  const parentSet = new Set<string>();

  for (const file of files) {
    if (!file) continue;
    for (const task of file.tasks) {
      const wbs = task.wbs.trim();
      if (!wbs) continue;

      const isSummary = parseBooleanFlag(task.is_summary) === true;
      const existing = nodeMap.get(wbs);
      if (!existing) {
        nodeMap.set(wbs, { wbs, name: task.name.trim(), isSummary });
      } else {
        if (!existing.isSummary && isSummary) {
          existing.isSummary = true;
          if (task.name.trim()) existing.name = task.name.trim();
        } else if (existing.isSummary === isSummary && task.name.trim()) {
          existing.name = task.name.trim();
        }
      }

      // Register all ancestor prefixes (e.g. 1.5.3.1 -> 1.5.3, 1.5, 1)
      let dotIdx = wbs.lastIndexOf('.');
      while (dotIdx > 0) {
        const prefix = wbs.slice(0, dotIdx).trim();
        if (prefix) {
          parentSet.add(prefix);
        }
        dotIdx = prefix.lastIndexOf('.');
      }
    }
  }

  const branchMap = new Map<string, WbsBranchOption>();
  for (const [wbs, info] of nodeMap.entries()) {
    if (info.isSummary || parentSet.has(wbs) || !wbs.includes('.')) {
      branchMap.set(wbs, { wbs, name: info.name });
    }
  }

  for (const prefix of parentSet) {
    if (!branchMap.has(prefix)) {
      const info = nodeMap.get(prefix);
      branchMap.set(prefix, { wbs: prefix, name: info?.name ?? '' });
    }
  }

  // Fallback for flat schedules without dots or is_summary flags
  if (branchMap.size === 0) {
    for (const [wbs, info] of nodeMap.entries()) {
      branchMap.set(wbs, { wbs, name: info.name });
    }
  }

  return Array.from(branchMap.values()).sort((a, b) => naturalCompareWbs(a.wbs, b.wbs));
}

export function normalizeFieldValue(field: MonitoredFieldKey, raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  if (field === 'is_milestone' || field === 'is_summary' || field === 'critical') {
    const boolVal = parseBooleanFlag(trimmed);
    if (boolVal !== null) return boolVal ? 'true' : 'false';
  }

  if (field === 'percent_complete') {
    const num = parseNumericValue(trimmed);
    if (num !== null) return String(num);
  }

  return trimmed;
}

export function areFieldValuesEqual(
  field: MonitoredFieldKey,
  valA: string,
  valB: string
): boolean {
  return normalizeFieldValue(field, valA) === normalizeFieldValue(field, valB);
}

export function naturalCompareWbs(a: string, b: string): number {
  const partsA = a.trim().split('.');
  const partsB = b.trim().split('.');
  const len = Math.max(partsA.length, partsB.length);

  for (let i = 0; i < len; i++) {
    const segA = partsA[i];
    const segB = partsB[i];
    if (segA === undefined) return -1;
    if (segB === undefined) return 1;

    const numA = Number(segA);
    const numB = Number(segB);
    if (!Number.isNaN(numA) && !Number.isNaN(numB) && segA !== '' && segB !== '') {
      if (numA !== numB) return numA - numB;
    } else {
      const cmp = segA.localeCompare(segB, 'pl');
      if (cmp !== 0) return cmp;
    }
  }
  return 0;
}

export function splitDependencyList(raw: string): string[] {
  if (!raw.trim()) return [];
  return raw
    .split(/[;,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export interface DependencyDiff {
  added: string[];
  removed: string[];
  unchanged: string[];
}

export function compareDependencyLists(rawA: string, rawB: string): DependencyDiff {
  const listA = splitDependencyList(rawA);
  const listB = splitDependencyList(rawB);
  const setA = new Set(listA);
  const setB = new Set(listB);

  const unchanged = listB.filter((item) => setA.has(item));
  const added = listB.filter((item) => !setA.has(item));
  const removed = listA.filter((item) => !setB.has(item));

  return { added, removed, unchanged };
}

function diceBigramSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) {
    return a === b ? 1 : 0;
  }
  const bigramsA = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) {
    const bg = a.slice(i, i + 2);
    bigramsA.set(bg, (bigramsA.get(bg) ?? 0) + 1);
  }
  let intersections = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const bg = b.slice(i, i + 2);
    const count = bigramsA.get(bg) ?? 0;
    if (count > 0) {
      bigramsA.set(bg, count - 1);
      intersections++;
    }
  }
  return (2 * intersections) / (a.length - 1 + (b.length - 1));
}

function tokenJaccardSimilarity(a: string, b: string): number {
  const tokensA = new Set(a.split(' ').filter(Boolean));
  const tokensB = new Set(b.split(' ').filter(Boolean));
  if (tokensA.size === 0 && tokensB.size === 0) return 1;
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let inter = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) inter++;
  }
  return inter / (tokensA.size + tokensB.size - inter);
}

export function computeNameSimilarity(normA: string, normB: string): number {
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;
  const dice = diceBigramSimilarity(normA, normB);
  const jaccard = tokenJaccardSimilarity(normA, normB);
  let score = 0.6 * dice + 0.4 * jaccard;
  if (normA.includes(normB) || normB.includes(normA)) {
    const ratio = Math.min(normA.length, normB.length) / Math.max(normA.length, normB.length);
    score = Math.max(score, 0.55 + 0.45 * ratio);
  }
  return Math.min(1, score);
}

function getWbsParent(normWbs: string): string {
  const idx = normWbs.lastIndexOf('.');
  return idx > 0 ? normWbs.slice(0, idx) : '';
}

function computeDateProximityScore(a: ScheduleTask, b: ScheduleTask): number {
  const sDiff = diffCalendarDays(a.start, b.start);
  const fDiff = diffCalendarDays(a.finish, b.finish);
  const diffs: number[] = [];
  if (sDiff !== null) diffs.push(Math.abs(sDiff));
  if (fDiff !== null) diffs.push(Math.abs(fDiff));

  if (diffs.length === 0) return 0.25;
  const avgDiff = diffs.reduce((acc, v) => acc + v, 0) / diffs.length;
  if (avgDiff <= 2) return 1.0;
  if (avgDiff <= 7) return 0.85;
  if (avgDiff <= 14) return 0.65;
  if (avgDiff <= 30) return 0.4;
  if (avgDiff <= 60) return 0.15;
  return 0;
}

interface MatchedPair {
  idxA: number;
  idxB: number;
  method: MatchMethod;
  note: string;
}

export function compareSchedules(
  fileA: ParsedScheduleFile,
  fileB: ParsedScheduleFile,
  matchMode: CompareMatchMode = 'smart'
): { rows: TaskDiffRow[]; summary: ComparisonSummary } {
  const tasksA = fileA.tasks;
  const tasksB = fileB.tasks;

  const normWbsA = tasksA.map((t) => normalizeLogicalText(t.wbs));
  const normNameA = tasksA.map((t) => normalizeLogicalText(t.name));
  const normWbsB = tasksB.map((t) => normalizeLogicalText(t.wbs));
  const normNameB = tasksB.map((t) => normalizeLogicalText(t.name));

  const matchedA = new Set<number>();
  const matchedB = new Set<number>();
  const pairs: MatchedPair[] = [];

  if (matchMode === 'guid') {
    // STRICT GUID MODE: match strictly by non-empty GUID
    const guidBucketsA = new Map<string, number[]>();
    for (let i = 0; i < tasksA.length; i++) {
      const g = tasksA[i].guid;
      if (!g) continue;
      const list = guidBucketsA.get(g);
      if (list) list.push(i);
      else guidBucketsA.set(g, [i]);
    }

    for (let j = 0; j < tasksB.length; j++) {
      const g = tasksB[j].guid;
      if (!g) continue;
      const cands = guidBucketsA.get(g);
      if (!cands || cands.length === 0) continue;

      let chosenPos = -1;
      // Prefer exact logical key or unique_id if duplicate GUIDs exist
      const uB = tasksB[j].unique_id.trim();
      for (let p = 0; p < cands.length; p++) {
        const idxA = cands[p];
        if (matchedA.has(idxA)) continue;
        if (normWbsA[idxA] === normWbsB[j] && normNameA[idxA] === normNameB[j]) {
          chosenPos = p;
          break;
        }
        if (chosenPos === -1 && uB && tasksA[idxA].unique_id.trim() === uB) {
          chosenPos = p;
        }
      }
      if (chosenPos === -1) {
        chosenPos = cands.findIndex((idxA) => !matchedA.has(idxA));
      }
      if (chosenPos !== -1) {
        const idxA = cands[chosenPos];
        matchedA.add(idxA);
        matchedB.add(j);
        pairs.push({
          idxA,
          idxB: j,
          method: 'EXACT_GUID',
          note: 'Dopasowano ściśle po identyfikatorze GUID',
        });
      }
    }
  } else {
    // SMART MODE: Logical Key + GUID + Contextual matching with Unique ID support
    // PASS 1: Logical Key = normalized(WBS/WPP) + normalized(Name)
    const bucketsA = new Map<string, number[]>();
    for (let i = 0; i < tasksA.length; i++) {
      if (!normNameA[i]) continue;
      const key = `${normWbsA[i]}||${normNameA[i]}`;
      const list = bucketsA.get(key);
      if (list) list.push(i);
      else bucketsA.set(key, [i]);
    }

    const bucketsB = new Map<string, number[]>();
    for (let j = 0; j < tasksB.length; j++) {
      if (!normNameB[j]) continue;
      const key = `${normWbsB[j]}||${normNameB[j]}`;
      const list = bucketsB.get(key);
      if (list) list.push(j);
      else bucketsB.set(key, [j]);
    }

    for (const [key, listB] of bucketsB.entries()) {
      const listA = bucketsA.get(key);
      if (!listA || listA.length === 0) continue;

      if (listA.length === 1 && listB.length === 1) {
        const idxA = listA[0];
        const idxB = listB[0];
        matchedA.add(idxA);
        matchedB.add(idxB);
        const guidSame =
          tasksA[idxA].guid !== '' && tasksA[idxA].guid === tasksB[idxB].guid;
        pairs.push({
          idxA,
          idxB,
          method: guidSame ? 'EXACT_GUID' : 'LOGICAL_KEY',
          note: guidSame
            ? 'Zgodny klucz WPP + nazwa oraz GUID'
            : 'Dopasowano po kluczu logicznym (WPP + nazwa)',
        });
        continue;
      }

      // Multiple tasks with identical WPP + Name:
      // 1) identical GUID, 2) identical Unique ID (supporting tie-breaker), 3) closest dates
      const remainingA = [...listA];
      const remainingB = [...listB];

      for (let bi = remainingB.length - 1; bi >= 0; bi--) {
        const idxB = remainingB[bi];
        const gB = tasksB[idxB].guid;
        if (!gB) continue;
        const ai = remainingA.findIndex((idxA) => tasksA[idxA].guid === gB);
        if (ai !== -1) {
          const idxA = remainingA[ai];
          matchedA.add(idxA);
          matchedB.add(idxB);
          pairs.push({
            idxA,
            idxB,
            method: 'EXACT_GUID',
            note: 'Zgodny klucz WPP + nazwa oraz GUID',
          });
          remainingA.splice(ai, 1);
          remainingB.splice(bi, 1);
        }
      }

      for (let bi = remainingB.length - 1; bi >= 0; bi--) {
        const idxB = remainingB[bi];
        const uB = tasksB[idxB].unique_id.trim();
        if (!uB) continue;
        const ai = remainingA.findIndex((idxA) => tasksA[idxA].unique_id.trim() === uB);
        if (ai !== -1) {
          const idxA = remainingA[ai];
          matchedA.add(idxA);
          matchedB.add(idxB);
          pairs.push({
            idxA,
            idxB,
            method: 'LOGICAL_KEY',
            note: 'Dopasowano po kluczu logicznym (WPP + nazwa) i Unique ID',
          });
          remainingA.splice(ai, 1);
          remainingB.splice(bi, 1);
        }
      }

      for (const idxB of remainingB) {
        if (remainingA.length === 0) break;
        let bestPos = 0;
        let bestScore = -1;
        for (let pos = 0; pos < remainingA.length; pos++) {
          const idxA = remainingA[pos];
          const score = computeDateProximityScore(tasksA[idxA], tasksB[idxB]);
          if (score > bestScore) {
            bestScore = score;
            bestPos = pos;
          }
        }
        const idxA = remainingA[bestPos];
        remainingA.splice(bestPos, 1);
        matchedA.add(idxA);
        matchedB.add(idxB);
        pairs.push({
          idxA,
          idxB,
          method: 'LOGICAL_KEY',
          note: 'Dopasowano po kluczu logicznym (WPP + nazwa)',
        });
      }
    }

    // PASS 1.5: Exact GUID match when WPP or Name changed (while GUID remained intact)
    const guidToIdxA = new Map<string, number>();
    for (let i = 0; i < tasksA.length; i++) {
      if (matchedA.has(i) || !tasksA[i].guid) continue;
      if (!guidToIdxA.has(tasksA[i].guid)) {
        guidToIdxA.set(tasksA[i].guid, i);
      }
    }

    for (let j = 0; j < tasksB.length; j++) {
      if (matchedB.has(j) || !tasksB[j].guid) continue;
      const idxA = guidToIdxA.get(tasksB[j].guid);
      if (idxA !== undefined && !matchedA.has(idxA)) {
        matchedA.add(idxA);
        matchedB.add(j);
        guidToIdxA.delete(tasksB[j].guid);
        pairs.push({
          idxA,
          idxB: j,
          method: 'EXACT_GUID',
          note: 'Zgodny GUID (zmodyfikowany kod WPP lub nazwa)',
        });
      }
    }

    // Precompute UTC calendar day numbers once for O(1) date proximity checks
    const calDayCache = new Map<string, number | null>();
    const getCalDay = (raw: string): number | null => {
      if (!raw) return null;
      if (calDayCache.has(raw)) return calDayCache.get(raw) ?? null;
      const parts = parseScheduleDateParts(raw);
      const val = parts ? Math.round(Date.UTC(parts.year, parts.month, parts.day) / 86400000) : null;
      calDayCache.set(raw, val);
      return val;
    };

    const fastDateScore = (a: ScheduleTask, b: ScheduleTask): number => {
      const sA = getCalDay(a.start);
      const sB = getCalDay(b.start);
      const fA = getCalDay(a.finish);
      const fB = getCalDay(b.finish);
      const diffs: number[] = [];
      if (sA !== null && sB !== null) diffs.push(Math.abs(sB - sA));
      if (fA !== null && fB !== null) diffs.push(Math.abs(fB - fA));
      if (diffs.length === 0) return 0.25;
      const avgDiff = diffs.reduce((acc, v) => acc + v, 0) / diffs.length;
      if (avgDiff <= 2) return 1.0;
      if (avgDiff <= 7) return 0.85;
      if (avgDiff <= 14) return 0.65;
      if (avgDiff <= 30) return 0.4;
      if (avgDiff <= 60) return 0.15;
      return 0;
    };

    // PASS 2: Indexed Contextual Matching (with Unique ID as supporting context signal, never standalone)
    interface CandidateMatch {
      idxA: number;
      idxB: number;
      score: number;
      note: string;
    }

    const unmatchedByNameA = new Map<string, number[]>();
    const unmatchedByWbsA = new Map<string, number[]>();
    const unmatchedByParentA = new Map<string, number[]>();
    const unmatchedByUniqueIdA = new Map<string, number[]>();
    const unmatchedIndicesA: number[] = [];

    for (let i = 0; i < tasksA.length; i++) {
      if (matchedA.has(i) || !normNameA[i]) continue;
      unmatchedIndicesA.push(i);
      const nList = unmatchedByNameA.get(normNameA[i]);
      if (nList) nList.push(i);
      else unmatchedByNameA.set(normNameA[i], [i]);

      if (normWbsA[i]) {
        const wList = unmatchedByWbsA.get(normWbsA[i]);
        if (wList) wList.push(i);
        else unmatchedByWbsA.set(normWbsA[i], [i]);

        const pWbs = getWbsParent(normWbsA[i]);
        if (pWbs) {
          const pList = unmatchedByParentA.get(pWbs);
          if (pList) pList.push(i);
          else unmatchedByParentA.set(pWbs, [i]);
        }
      }

      const uid = tasksA[i].unique_id.trim();
      if (uid) {
        const uList = unmatchedByUniqueIdA.get(uid);
        if (uList) uList.push(i);
        else unmatchedByUniqueIdA.set(uid, [i]);
      }
    }

    const candidates: CandidateMatch[] = [];
    const seenCandPairs = new Set<string>();

    for (let j = 0; j < tasksB.length; j++) {
      if (matchedB.has(j) || !normNameB[j]) continue;
      const taskB = tasksB[j];
      const summaryB = parseBooleanFlag(taskB.is_summary);
      const parentB = getWbsParent(normWbsB[j]);
      const uidB = taskB.unique_id.trim();

      const candAIndices = new Set<number>();
      const sameNameList = unmatchedByNameA.get(normNameB[j]);
      if (sameNameList) {
        for (const idx of sameNameList) candAIndices.add(idx);
      }
      if (normWbsB[j]) {
        const sameWbsList = unmatchedByWbsA.get(normWbsB[j]);
        if (sameWbsList) {
          for (const idx of sameWbsList) candAIndices.add(idx);
        }
      }
      if (uidB) {
        const sameUidList = unmatchedByUniqueIdA.get(uidB);
        if (sameUidList) {
          for (const idx of sameUidList) candAIndices.add(idx);
        }
      }
      if (parentB) {
        const sameParentList = unmatchedByParentA.get(parentB);
        if (sameParentList && sameParentList.length <= 120) {
          for (const idx of sameParentList) candAIndices.add(idx);
        }
      }
      if (unmatchedIndicesA.length <= 120) {
        for (const idx of unmatchedIndicesA) candAIndices.add(idx);
      }

      for (const i of candAIndices) {
        const pairKey = `${i}:${j}`;
        if (seenCandPairs.has(pairKey)) continue;
        seenCandPairs.add(pairKey);

        const taskA = tasksA[i];
        const summaryA = parseBooleanFlag(taskA.is_summary);
        const summaryPenalty =
          summaryA !== null && summaryB !== null && summaryA !== summaryB ? -0.35 : 0.05;

        const sameWbs = normWbsA[i] !== '' && normWbsA[i] === normWbsB[j];
        const parentA = getWbsParent(normWbsA[i]);
        const sameParent = parentA !== '' && parentA === parentB;
        const sameUniqueId = uidB !== '' && taskA.unique_id.trim() === uidB;
        const uniqueBoost = sameUniqueId ? 0.14 : 0;
        const dateScore = fastDateScore(taskA, taskB);

        // Case A: Exact same normalized name, WPP changed
        if (normNameA[i] === normNameB[j]) {
          const score =
            0.55 + 0.3 * dateScore + (sameParent ? 0.15 : 0) + uniqueBoost + summaryPenalty;
          if (score >= 0.62) {
            candidates.push({
              idxA: i,
              idxB: j,
              score,
              note: sameUniqueId
                ? 'Kontekst: ta sama nazwa + zgodny Unique ID'
                : sameParent
                  ? 'Kontekst: ta sama nazwa + wspólna gałąź WPP'
                  : 'Kontekst: ta sama nazwa + zbliżone daty',
            });
          }
          continue;
        }

        const nameSim = computeNameSimilarity(normNameA[i], normNameB[j]);

        // Case B: Exact same WPP code, name slightly modified
        if (sameWbs && nameSim >= 0.45) {
          const score =
            0.35 + 0.45 * nameSim + 0.2 * dateScore + uniqueBoost + summaryPenalty;
          if (score >= 0.65) {
            candidates.push({
              idxA: i,
              idxB: j,
              score,
              note: sameUniqueId
                ? 'Kontekst: ten sam kod WPP + podobna nazwa + Unique ID'
                : 'Kontekst: ten sam kod WPP + podobna nazwa',
            });
          }
          continue;
        }

        // Case C: Both WPP and Name slightly modified (Unique ID only supports when nameSim >= 0.55)
        if (
          (nameSim >= 0.72 && (dateScore >= 0.65 || sameParent)) ||
          (sameUniqueId && nameSim >= 0.55 && (dateScore >= 0.35 || sameParent || nameSim >= 0.65))
        ) {
          const score =
            0.58 * nameSim +
            0.22 * dateScore +
            (sameParent ? 0.14 : 0) +
            uniqueBoost +
            summaryPenalty;
          if (score >= 0.7) {
            candidates.push({
              idxA: i,
              idxB: j,
              score,
              note: sameUniqueId
                ? 'Kontekst: podobna nazwa + zgodny Unique ID'
                : 'Kontekst: podobna nazwa + zbliżone daty / sąsiedztwo WPP',
            });
          }
        }
      }
    }

    candidates.sort((a, b) => b.score - a.score);
    for (const cand of candidates) {
      if (matchedA.has(cand.idxA) || matchedB.has(cand.idxB)) continue;
      matchedA.add(cand.idxA);
      matchedB.add(cand.idxB);
      pairs.push({
        idxA: cand.idxA,
        idxB: cand.idxB,
        method: 'CONTEXTUAL',
        note: cand.note,
      });
    }
  }

  // Build output rows
  const rows: TaskDiffRow[] = [];
  let changed = 0;
  let guidOnly = 0;
  let added = 0;
  let removed = 0;
  let unchanged = 0;
  let totalGuidChanges = 0;
  let uniqueIdChanges = 0;
  let criticalInB = 0;
  let negativeSlackInB = 0;

  const buildRow = (
    taskA: ScheduleTask | null,
    taskB: ScheduleTask | null,
    method: MatchMethod,
    note: string,
    rowKey: string
  ): TaskDiffRow => {
    let status: DiffStatus = 'UNCHANGED';
    const changedFields: MonitoredFieldKey[] = [];
    const guidA = taskA?.guid || null;
    const guidB = taskB?.guid || null;
    const guidChanged = Boolean(taskA && taskB && taskA.guid !== taskB.guid);

    const uniqueIdA = taskA?.unique_id || null;
    const uniqueIdB = taskB?.unique_id || null;
    const uniqueIdChanged = Boolean(
      taskA &&
        taskB &&
        (taskA.unique_id || taskB.unique_id) &&
        taskA.unique_id !== taskB.unique_id
    );

    if (!taskA && taskB) {
      status = 'ADDED';
      added++;
    } else if (taskA && !taskB) {
      status = 'REMOVED';
      removed++;
    } else if (taskA && taskB) {
      if (guidChanged) totalGuidChanges++;
      if (uniqueIdChanged) uniqueIdChanges++;

      for (const field of MONITORED_FIELDS) {
        if (!areFieldValuesEqual(field, taskA[field], taskB[field])) {
          changedFields.push(field);
        }
      }

      if (changedFields.length > 0) {
        status = 'CHANGED';
        changed++;
      } else if (guidChanged) {
        status = 'GUID_ONLY';
        guidOnly++;
      } else {
        status = 'UNCHANGED';
        unchanged++;
      }
    }

    const refTask = taskB ?? taskA!;
    const isSummary = parseBooleanFlag(refTask.is_summary) === true;
    const isMilestone = parseBooleanFlag(refTask.is_milestone) === true;
    const isCriticalInB = taskB ? parseBooleanFlag(taskB.critical) === true : false;
    const isCriticalEffective = parseBooleanFlag(refTask.critical) === true;

    const slackNumB = taskB ? parseNumericValue(taskB.total_slack) : null;
    const hasNegativeSlackInB = slackNumB !== null && slackNumB < 0;

    if (taskB && isCriticalInB) criticalInB++;
    if (taskB && hasNegativeSlackInB) negativeSlackInB++;

    const startDeltaDays =
      taskA && taskB ? diffCalendarDays(taskA.start, taskB.start) : null;
    const finishDeltaDays =
      taskA && taskB ? diffCalendarDays(taskA.finish, taskB.finish) : null;

    const durAInfo = taskA
      ? computeTaskDurationInfo(
          taskA.start,
          taskA.finish,
          parseBooleanFlag(taskA.is_milestone) === true
        )
      : null;
    const durBInfo = taskB
      ? computeTaskDurationInfo(
          taskB.start,
          taskB.finish,
          parseBooleanFlag(taskB.is_milestone) === true
        )
      : null;
    const durationA = durAInfo ? durAInfo.label : '';
    const durationB = durBInfo ? durBInfo.label : '';
    const durationDeltaDays =
      durAInfo?.durationDaysApprox !== null &&
      durAInfo?.durationDaysApprox !== undefined &&
      durBInfo?.durationDaysApprox !== null &&
      durBInfo?.durationDaysApprox !== undefined
        ? durBInfo.durationDaysApprox - durAInfo.durationDaysApprox
        : null;

    const hasDateShift =
      changedFields.includes('start') || changedFields.includes('finish');

    return {
      rowKey,
      guid: taskB?.guid || taskA?.guid || rowKey,
      guidA,
      guidB,
      guidChanged,
      uniqueIdA,
      uniqueIdB,
      uniqueIdChanged,
      matchMethod: method,
      matchNote: note,
      status,
      taskA,
      taskB,
      changedFields,
      displayWbs: taskB?.wbs || taskA?.wbs || '',
      displayName: taskB?.name || taskA?.name || '',
      displayUniqueId: taskB?.unique_id || taskA?.unique_id || '',
      durationA,
      durationB,
      durationDeltaDays,
      startDeltaDays,
      finishDeltaDays,
      isSummary,
      isMilestone,
      isCriticalInB,
      isCriticalEffective,
      hasNegativeSlackInB,
      hasDateShift,
    };
  };

  // Order rows cleanly: matched pairs ordered by B index, then ADDED by B index, then REMOVED by A index
  const pairByIdxB = new Map<number, MatchedPair>();
  for (const p of pairs) {
    pairByIdxB.set(p.idxB, p);
  }

  for (let j = 0; j < tasksB.length; j++) {
    const pair = pairByIdxB.get(j);
    if (pair) {
      rows.push(
        buildRow(
          tasksA[pair.idxA],
          tasksB[pair.idxB],
          pair.method,
          pair.note,
          `match-${pair.idxA}-${pair.idxB}`
        )
      );
    } else {
      rows.push(
        buildRow(
          null,
          tasksB[j],
          'NONE',
          'Brak dopasowania w pliku A',
          `add-${j}-${tasksB[j].guid}`
        )
      );
    }
  }

  for (let i = 0; i < tasksA.length; i++) {
    if (matchedA.has(i)) continue;
    rows.push(
      buildRow(
        tasksA[i],
        null,
        'NONE',
        'Brak dopasowania w pliku B',
        `rem-${i}-${tasksA[i].guid}`
      )
    );
  }

  const matchedCount = changed + guidOnly + unchanged;
  const guidChangePercent =
    matchedCount > 0 ? Math.round((totalGuidChanges / matchedCount) * 1000) / 10 : 0;
  const isMassGuidChange = guidChangePercent > 10;

  return {
    rows,
    summary: {
      changed,
      guidOnly,
      added,
      removed,
      unchanged,
      matchedCount,
      totalGuidChanges,
      uniqueIdChanges,
      guidChangePercent,
      isMassGuidChange,
      criticalInB,
      negativeSlackInB,
      totalInA: tasksA.length,
      totalInB: tasksB.length,
    },
  };
}

function escapeCsvField(value: string): string {
  if (
    value.includes(';') ||
    value.includes('"') ||
    value.includes('\n') ||
    value.includes('\r')
  ) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function formatDeltaDays(delta: number | null): string {
  if (delta === null) return '';
  if (delta === 0) return '0 d';
  return `${delta > 0 ? '+' : ''}${delta} d`;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatFileDateYYYYMMDD(
  file: ParsedScheduleFile | null | undefined,
  fallbackNow = new Date()
): string {
  if (file) {
    const parts = parseScheduleDateParts(file.sourceFileModified);
    if (parts) {
      return `${parts.year}${pad2(parts.month + 1)}${pad2(parts.day)}`;
    }
    if (file.sourceFileModifiedMs > 0) {
      const d = new Date(file.sourceFileModifiedMs);
      if (!Number.isNaN(d.getTime())) {
        return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`;
      }
    }
  }
  return `${fallbackNow.getFullYear()}${pad2(fallbackNow.getMonth() + 1)}${pad2(fallbackNow.getDate())}`;
}

export function buildReportBaseFilename(
  fileA: ParsedScheduleFile | null | undefined,
  fileB: ParsedScheduleFile | null | undefined,
  now = new Date()
): string {
  const nowStamp = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}${pad2(
    now.getHours()
  )}${pad2(now.getMinutes())}${pad2(now.getSeconds())}`;
  const dateA = formatFileDateYYYYMMDD(fileA, now);
  const dateB = formatFileDateYYYYMMDD(fileB, now);
  return `${nowStamp}_RAPORT_A${dateA}_B${dateB}`;
}

export function exportDiffsToCsv(
  rows: TaskDiffRow[],
  filename = 'porownanie_harmonogramow.csv'
): void {
  const headers = [
    'status',
    'match_method',
    'guid_changed',
    'guid_a',
    'guid_b',
    'unique_id_changed',
    'unique_id_a',
    'unique_id_b',
    'wbs_a',
    'wbs_b',
    'name_a',
    'name_b',
    'start_a',
    'start_b',
    'start_delta_days',
    'finish_a',
    'finish_b',
    'finish_delta_days',
    'duration_a',
    'duration_b',
    'duration_delta_days',
    'percent_complete_a',
    'percent_complete_b',
    'critical_a',
    'critical_b',
    'total_slack_a',
    'total_slack_b',
    'predecessors_a',
    'predecessors_b',
    'successors_a',
    'successors_b',
    'changed_fields',
  ];

  const lines = [headers.join(';')];

  for (const row of rows) {
    const changedLabels = row.changedFields
      .map((f) => `${f} (${FIELD_LABELS[f]})`)
      .join(', ');

    const record = [
      row.status,
      row.matchMethod,
      row.guidChanged ? 'Tak' : 'Nie',
      row.guidA ?? '',
      row.guidB ?? '',
      row.uniqueIdChanged ? 'Tak' : 'Nie',
      row.uniqueIdA ?? '',
      row.uniqueIdB ?? '',
      row.taskA?.wbs ?? '',
      row.taskB?.wbs ?? '',
      row.taskA?.name ?? '',
      row.taskB?.name ?? '',
      row.taskA?.start ?? '',
      row.taskB?.start ?? '',
      row.startDeltaDays !== null ? String(row.startDeltaDays) : '',
      row.taskA?.finish ?? '',
      row.taskB?.finish ?? '',
      row.finishDeltaDays !== null ? String(row.finishDeltaDays) : '',
      row.durationA,
      row.durationB,
      row.durationDeltaDays !== null ? String(row.durationDeltaDays) : '',
      row.taskA?.percent_complete ?? '',
      row.taskB?.percent_complete ?? '',
      row.taskA?.critical ?? '',
      row.taskB?.critical ?? '',
      row.taskA?.total_slack ?? '',
      row.taskB?.total_slack ?? '',
      row.taskA?.predecessors ?? '',
      row.taskB?.predecessors ?? '',
      row.taskA?.successors ?? '',
      row.taskB?.successors ?? '',
      changedLabels,
    ];

    lines.push(record.map(escapeCsvField).join(';'));
  }

  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
