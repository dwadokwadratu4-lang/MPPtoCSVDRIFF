export const ALL_SCHEDULE_COLUMNS = [
  'id',
  'wbs',
  'name',
  'percent_complete',
  'start',
  'finish',
  'baseline_start',
  'baseline_finish',
  'is_milestone',
  'is_summary',
  'critical',
  'total_slack',
  'free_slack',
  'constraint_type',
  'constraint_date',
  'predecessors',
  'successors',
  'guid',
  'unique_id',
  'source_file',
  'source_file_name',
  'source_file_modified',
] as const;

export type ScheduleColumnKey = (typeof ALL_SCHEDULE_COLUMNS)[number];

export const MONITORED_FIELDS = [
  'name',
  'wbs',
  'percent_complete',
  'start',
  'finish',
  'baseline_start',
  'baseline_finish',
  'is_milestone',
  'is_summary',
  'critical',
  'total_slack',
  'free_slack',
  'constraint_type',
  'constraint_date',
  'predecessors',
  'successors',
] as const;

export type MonitoredFieldKey = (typeof MONITORED_FIELDS)[number];

export const FIELD_LABELS: Record<ScheduleColumnKey, string> = {
  id: 'ID',
  wbs: 'WPP / WBS',
  name: 'Nazwa zadania',
  percent_complete: '% wykonania',
  start: 'Rozpoczęcie',
  finish: 'Zakończenie',
  baseline_start: 'Plan bazowy (Start)',
  baseline_finish: 'Plan bazowy (Koniec)',
  is_milestone: 'Kamień milowy',
  is_summary: 'Zadanie sumaryczne',
  critical: 'Ścieżka krytyczna',
  total_slack: 'Zapas całkowity',
  free_slack: 'Zapas wolny',
  constraint_type: 'Typ ograniczenia',
  constraint_date: 'Data ograniczenia',
  predecessors: 'Poprzedniki',
  successors: 'Następniki',
  guid: 'GUID',
  unique_id: 'Unique ID',
  source_file: 'Plik źródłowy (ścieżka)',
  source_file_name: 'Nazwa pliku źródłowego',
  source_file_modified: 'Data modyfikacji pliku',
};

export interface ScheduleTask {
  id: string;
  wbs: string;
  name: string;
  percent_complete: string;
  start: string;
  finish: string;
  baseline_start: string;
  baseline_finish: string;
  is_milestone: string;
  is_summary: string;
  critical: string;
  total_slack: string;
  free_slack: string;
  constraint_type: string;
  constraint_date: string;
  predecessors: string;
  successors: string;
  guid: string;
  unique_id: string;
  source_file: string;
  source_file_name: string;
  source_file_modified: string;
  extraColumns?: Record<string, string>;
}

export interface ParsedScheduleFile {
  id: string;
  fileName: string;
  detectedEncoding: string;
  sourceFileName: string;
  sourceFileModified: string;
  sourceFileModifiedMs: number;
  headers: string[];
  tasks: ScheduleTask[];
  tasksByGuid: Record<string, ScheduleTask>;
  duplicateGuids: string[];
  warnings: string[];
}

export type DiffStatus = 'CHANGED' | 'GUID_ONLY' | 'ADDED' | 'REMOVED' | 'UNCHANGED';

export type CompareMatchMode = 'smart' | 'guid';

export type MatchMethod = 'EXACT_GUID' | 'LOGICAL_KEY' | 'CONTEXTUAL' | 'NONE';

export interface TaskDiffRow {
  rowKey: string;
  guid: string;
  guidA: string | null;
  guidB: string | null;
  guidChanged: boolean;
  uniqueIdA: string | null;
  uniqueIdB: string | null;
  uniqueIdChanged: boolean;
  matchMethod: MatchMethod;
  matchNote: string;
  status: DiffStatus;
  taskA: ScheduleTask | null;
  taskB: ScheduleTask | null;
  changedFields: MonitoredFieldKey[];
  displayWbs: string;
  displayName: string;
  displayUniqueId: string;
  durationA: string;
  durationB: string;
  durationDeltaDays: number | null;
  startDeltaDays: number | null;
  finishDeltaDays: number | null;
  isSummary: boolean;
  isMilestone: boolean;
  isCriticalInB: boolean;
  isCriticalEffective: boolean;
  hasNegativeSlackInB: boolean;
  hasDateShift: boolean;
}

export interface ComparisonSummary {
  changed: number;
  guidOnly: number;
  added: number;
  removed: number;
  unchanged: number;
  matchedCount: number;
  totalGuidChanges: number;
  uniqueIdChanges: number;
  guidChangePercent: number;
  isMassGuidChange: boolean;
  criticalInB: number;
  negativeSlackInB: number;
  totalInA: number;
  totalInB: number;
}
