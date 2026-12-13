import { CompareMatchMode, ComparisonSummary, ParsedScheduleFile, TaskDiffRow } from '../types/schedule';
import { parseScheduleCsvBuffer } from '../utils/csvParser';
import { buildHistoryTracks, HistoryMatchMode, TaskHistoryTrack } from '../utils/historyTracks';
import { compareSchedules } from '../utils/scheduleDiff';

export interface ParseFilePayload {
  name: string;
  lastModified: number;
  buffer: ArrayBuffer;
}

export type WorkerRequest =
  | {
      type: 'PARSE_BATCH';
      requestId: number;
      files: ParseFilePayload[];
    }
  | {
      type: 'COMPARE';
      requestId: number;
      fileA: ParsedScheduleFile;
      fileB: ParsedScheduleFile;
      matchMode: CompareMatchMode;
    }
  | {
      type: 'BUILD_HISTORY';
      requestId: number;
      snapshots: ParsedScheduleFile[];
      matchMode: HistoryMatchMode;
    };

export type WorkerResponse =
  | {
      type: 'PARSE_PROGRESS';
      requestId: number;
      current: number;
      total: number;
      fileName: string;
    }
  | {
      type: 'PARSE_BATCH_RESULT';
      requestId: number;
      parsed: ParsedScheduleFile[];
      errors: string[];
    }
  | {
      type: 'COMPARE_RESULT';
      requestId: number;
      rows: TaskDiffRow[];
      summary: ComparisonSummary;
    }
  | {
      type: 'BUILD_HISTORY_RESULT';
      requestId: number;
      tracks: TaskHistoryTrack[];
    }
  | {
      type: 'ERROR';
      requestId: number;
      message: string;
    };

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;

  try {
    if (msg.type === 'PARSE_BATCH') {
      const parsed: ParsedScheduleFile[] = [];
      const errors: string[] = [];
      const total = msg.files.length;

      for (let i = 0; i < total; i++) {
        const f = msg.files[i];
        self.postMessage({
          type: 'PARSE_PROGRESS',
          requestId: msg.requestId,
          current: i + 1,
          total,
          fileName: f.name,
        } satisfies WorkerResponse);

        try {
          const result = parseScheduleCsvBuffer(f.buffer, f.name, f.lastModified);
          parsed.push(result);
        } catch (err) {
          errors.push(
            err instanceof Error
              ? err.message
              : `Nie udało się wczytać pliku "${f.name}".`
          );
        }
      }

      self.postMessage({
        type: 'PARSE_BATCH_RESULT',
        requestId: msg.requestId,
        parsed,
        errors,
      } satisfies WorkerResponse);
      return;
    }

    if (msg.type === 'COMPARE') {
      const res = compareSchedules(msg.fileA, msg.fileB, msg.matchMode);
      self.postMessage({
        type: 'COMPARE_RESULT',
        requestId: msg.requestId,
        rows: res.rows,
        summary: res.summary,
      } satisfies WorkerResponse);
      return;
    }

    if (msg.type === 'BUILD_HISTORY') {
      const tracks = buildHistoryTracks(msg.snapshots, msg.matchMode);
      self.postMessage({
        type: 'BUILD_HISTORY_RESULT',
        requestId: msg.requestId,
        tracks,
      } satisfies WorkerResponse);
    }
  } catch (err) {
    self.postMessage({
      type: 'ERROR',
      requestId: msg.requestId,
      message: err instanceof Error ? err.message : 'Błąd przetwarzania w tle.',
    } satisfies WorkerResponse);
  }
};
