import { CompareMatchMode, ComparisonSummary, ParsedScheduleFile, TaskDiffRow } from '../types/schedule';
import { parseScheduleCsvBuffer } from './csvParser';
import { buildHistoryTracks, HistoryMatchMode, TaskHistoryTrack } from './historyTracks';
import { compareSchedules } from './scheduleDiff';
import type { WorkerResponse } from '../workers/scheduleWorker';

let workerInstance: Worker | null = null;
let nextRequestId = 1;

interface PendingJob {
  resolve: (value: any) => void;
  reject: (err: Error) => void;
  onProgress?: (current: number, total: number, fileName: string) => void;
}

const pendingJobs = new Map<number, PendingJob>();

function getWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  if (!workerInstance) {
    workerInstance = new Worker(
      new URL('../workers/scheduleWorker.ts', import.meta.url),
      { type: 'module' }
    );
    workerInstance.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const data = event.data;
      const job = pendingJobs.get(data.requestId);
      if (!job) return;

      if (data.type === 'PARSE_PROGRESS') {
        job.onProgress?.(data.current, data.total, data.fileName);
        return;
      }

      pendingJobs.delete(data.requestId);
      if (data.type === 'ERROR') {
        job.reject(new Error(data.message));
      } else {
        job.resolve(data);
      }
    };
    workerInstance.onerror = (err) => {
      for (const job of pendingJobs.values()) {
        job.reject(new Error(err.message || 'Błąd wątku roboczego (Web Worker).'));
      }
      pendingJobs.clear();
      workerInstance?.terminate();
      workerInstance = null;
    };
  }
  return workerInstance;
}

export function resetScheduleWorker(): void {
  for (const job of pendingJobs.values()) {
    job.reject(new Error('Przetwarzanie zostało anulowane.'));
  }
  pendingJobs.clear();
  if (workerInstance) {
    workerInstance.terminate();
    workerInstance = null;
  }
}

export async function parseFilesInWorker(
  files: File[],
  onProgress?: (current: number, total: number, fileName: string) => void
): Promise<{ parsed: ParsedScheduleFile[]; errors: string[] }> {
  const payloads = await Promise.all(
    files.map(async (file) => ({
      name: file.name,
      lastModified: file.lastModified,
      buffer: await file.arrayBuffer(),
    }))
  );

  const worker = getWorker();
  if (!worker) {
    // Chunked fallback if Worker unavailable
    const parsed: ParsedScheduleFile[] = [];
    const errors: string[] = [];
    for (let i = 0; i < payloads.length; i++) {
      onProgress?.(i + 1, payloads.length, payloads[i].name);
      await new Promise((r) => setTimeout(r, 0));
      try {
        parsed.push(
          parseScheduleCsvBuffer(
            payloads[i].buffer,
            payloads[i].name,
            payloads[i].lastModified
          )
        );
      } catch (err) {
        errors.push(
          err instanceof Error
            ? err.message
            : `Nie udało się wczytać pliku "${payloads[i].name}".`
        );
      }
    }
    return { parsed, errors };
  }

  const requestId = nextRequestId++;
  const transferables = payloads.map((p) => p.buffer);

  return new Promise((resolve, reject) => {
    pendingJobs.set(requestId, {
      resolve: (data: Extract<WorkerResponse, { type: 'PARSE_BATCH_RESULT' }>) =>
        resolve({ parsed: data.parsed, errors: data.errors }),
      reject,
      onProgress,
    });
    worker.postMessage(
      {
        type: 'PARSE_BATCH',
        requestId,
        files: payloads,
      },
      transferables
    );
  });
}

export async function compareSchedulesInWorker(
  fileA: ParsedScheduleFile,
  fileB: ParsedScheduleFile,
  matchMode: CompareMatchMode = 'smart'
): Promise<{ rows: TaskDiffRow[]; summary: ComparisonSummary }> {
  const worker = getWorker();
  if (!worker) {
    return compareSchedules(fileA, fileB, matchMode);
  }

  const requestId = nextRequestId++;
  return new Promise((resolve, reject) => {
    pendingJobs.set(requestId, {
      resolve: (data: Extract<WorkerResponse, { type: 'COMPARE_RESULT' }>) =>
        resolve({ rows: data.rows, summary: data.summary }),
      reject,
    });
    worker.postMessage({
      type: 'COMPARE',
      requestId,
      fileA,
      fileB,
      matchMode,
    });
  });
}

export async function buildHistoryTracksInWorker(
  snapshots: ParsedScheduleFile[],
  matchMode: HistoryMatchMode
): Promise<TaskHistoryTrack[]> {
  if (snapshots.length === 0) return [];
  const worker = getWorker();
  if (!worker) {
    return buildHistoryTracks(snapshots, matchMode);
  }

  const requestId = nextRequestId++;
  return new Promise((resolve, reject) => {
    pendingJobs.set(requestId, {
      resolve: (data: Extract<WorkerResponse, { type: 'BUILD_HISTORY_RESULT' }>) =>
        resolve(data.tracks),
      reject,
    });
    worker.postMessage({
      type: 'BUILD_HISTORY',
      requestId,
      snapshots,
      matchMode,
    });
  });
}
