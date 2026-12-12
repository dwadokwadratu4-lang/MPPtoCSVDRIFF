import {
  ALL_SCHEDULE_COLUMNS,
  ParsedScheduleFile,
  ScheduleColumnKey,
  ScheduleTask,
} from '../types/schedule';
import { parseScheduleDate } from './scheduleDiff';

export interface DecodedTextResult {
  text: string;
  encoding: string;
}

function hasLikelyUtf16LePattern(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  const sampleLen = Math.min(bytes.length, 400);
  let evenNulls = 0;
  let oddNulls = 0;
  let pairs = 0;
  for (let i = 0; i + 1 < sampleLen; i += 2) {
    pairs++;
    if (bytes[i] === 0) evenNulls++;
    if (bytes[i + 1] === 0) oddNulls++;
  }
  return pairs > 4 && oddNulls / pairs > 0.3 && evenNulls / pairs < 0.1;
}

function hasLikelyUtf16BePattern(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  const sampleLen = Math.min(bytes.length, 400);
  let evenNulls = 0;
  let oddNulls = 0;
  let pairs = 0;
  for (let i = 0; i + 1 < sampleLen; i += 2) {
    pairs++;
    if (bytes[i] === 0) evenNulls++;
    if (bytes[i + 1] === 0) oddNulls++;
  }
  return pairs > 4 && evenNulls / pairs > 0.3 && oddNulls / pairs < 0.1;
}

export function decodeCsvBuffer(buffer: ArrayBuffer): DecodedTextResult {
  const bytes = new Uint8Array(buffer);

  if (bytes.length === 0) {
    return { text: '', encoding: 'UTF-8' };
  }

  // UTF-16 LE BOM: FF FE
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    const decoder = new TextDecoder('utf-16le');
    return {
      text: decoder.decode(bytes.subarray(2)),
      encoding: 'UTF-16 LE (BOM)',
    };
  }

  // UTF-16 BE BOM: FE FF
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    const decoder = new TextDecoder('utf-16be');
    return {
      text: decoder.decode(bytes.subarray(2)),
      encoding: 'UTF-16 BE (BOM)',
    };
  }

  // UTF-8 BOM: EF BB BF
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    const decoder = new TextDecoder('utf-8');
    return {
      text: decoder.decode(bytes.subarray(3)),
      encoding: 'UTF-8 (BOM)',
    };
  }

  // Heuristic for UTF-16 without BOM
  if (hasLikelyUtf16LePattern(bytes)) {
    const decoder = new TextDecoder('utf-16le');
    return {
      text: decoder.decode(bytes),
      encoding: 'UTF-16 LE',
    };
  }

  if (hasLikelyUtf16BePattern(bytes)) {
    const decoder = new TextDecoder('utf-16be');
    return {
      text: decoder.decode(bytes),
      encoding: 'UTF-16 BE',
    };
  }

  // Try strict UTF-8 first
  try {
    const utf8Decoder = new TextDecoder('utf-8', { fatal: true });
    return {
      text: utf8Decoder.decode(bytes),
      encoding: 'UTF-8',
    };
  } catch {
    // Fallback to Windows-1250 (Polish / Central European ANSI)
    try {
      const win1250Decoder = new TextDecoder('windows-1250');
      return {
        text: win1250Decoder.decode(bytes),
        encoding: 'Windows-1250 / ANSI',
      };
    } catch {
      const latinDecoder = new TextDecoder('iso-8859-2');
      return {
        text: latinDecoder.decode(bytes),
        encoding: 'ISO-8859-2',
      };
    }
  }
}

export function parseSemicolonCsv(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < text.length && text[i + 1] === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"' && currentField.length === 0) {
        inQuotes = true;
      } else if (ch === ';') {
        currentRow.push(currentField);
        currentField = '';
      } else if (ch === '\r') {
        if (i + 1 < text.length && text[i + 1] === '\n') {
          i++;
        }
        currentRow.push(currentField);
        rows.push(currentRow);
        currentRow = [];
        currentField = '';
      } else if (ch === '\n') {
        currentRow.push(currentField);
        rows.push(currentRow);
        currentRow = [];
        currentField = '';
      } else {
        currentField += ch;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  return rows.filter((row) => row.some((cell) => cell.trim() !== ''));
}

function createEmptyTask(): ScheduleTask {
  return {
    id: '',
    wbs: '',
    name: '',
    percent_complete: '',
    start: '',
    finish: '',
    baseline_start: '',
    baseline_finish: '',
    is_milestone: '',
    is_summary: '',
    critical: '',
    total_slack: '',
    free_slack: '',
    constraint_type: '',
    constraint_date: '',
    predecessors: '',
    successors: '',
    guid: '',
    unique_id: '',
    source_file: '',
    source_file_name: '',
    source_file_modified: '',
  };
}

const KNOWN_COLUMN_SET = new Set<string>(ALL_SCHEDULE_COLUMNS);

export function parseScheduleCsvBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  fileLastModified?: number
): ParsedScheduleFile {
  if (buffer.byteLength === 0) {
    throw new Error(`Plik "${fileName}" jest pusty (0 bajtów).`);
  }

  const { text, encoding } = decodeCsvBuffer(buffer);
  const rows = parseSemicolonCsv(text);

  if (rows.length === 0) {
    throw new Error(`Plik "${fileName}" nie zawiera żadnych danych CSV.`);
  }

  const rawHeaders = rows[0].map((h) => h.trim());
  const normalizedHeaders = rawHeaders.map((h) => h.toLowerCase());

  if (normalizedHeaders.every((h) => h === '')) {
    throw new Error(`Plik "${fileName}" nie posiada poprawnego wiersza nagłówków.`);
  }

  const guidIndex = normalizedHeaders.indexOf('guid');
  if (guidIndex === -1) {
    throw new Error(
      `Plik "${fileName}" nie zawiera wymaganej kolumny "guid". Sprawdź, czy separator kolumn to średnik (;) oraz czy plik pochodzi z eksportu MS Project.`
    );
  }

  if (rows.length < 2) {
    throw new Error(
      `Plik "${fileName}" zawiera tylko nagłówki i nie posiada żadnych wierszy zadań.`
    );
  }

  const tasks: ScheduleTask[] = [];
  const tasksByGuid: Record<string, ScheduleTask> = {};
  const duplicateGuids: string[] = [];
  const seenDuplicates = new Set<string>();
  const warnings: string[] = [];
  let emptyGuidRows = 0;

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const task = createEmptyTask();
    let extraColumns: Record<string, string> | undefined;

    for (let c = 0; c < normalizedHeaders.length; c++) {
      const header = normalizedHeaders[c];
      if (!header) continue;
      const value = (row[c] ?? '').trim();

      if (header === 'wpp' && !task.wbs) {
        task.wbs = value;
      } else if (KNOWN_COLUMN_SET.has(header)) {
        task[header as ScheduleColumnKey] = value;
      } else {
        if (!extraColumns) extraColumns = {};
        extraColumns[rawHeaders[c]] = value;
      }
    }

    if (extraColumns) {
      task.extraColumns = extraColumns;
    }

    if (!task.guid) {
      emptyGuidRows++;
      if (!task.name && !task.wbs) {
        continue;
      }
    }

    const normalizedGuid = task.guid.trim();
    task.guid = normalizedGuid;

    if (normalizedGuid) {
      if (tasksByGuid[normalizedGuid]) {
        if (!seenDuplicates.has(normalizedGuid)) {
          duplicateGuids.push(normalizedGuid);
          seenDuplicates.add(normalizedGuid);
        }
      }
      tasksByGuid[normalizedGuid] = task;
    }

    tasks.push(task);
  }

  if (tasks.length === 0) {
    throw new Error(
      `Plik "${fileName}" nie zawiera żadnych poprawnych wierszy zadań.`
    );
  }

  if (emptyGuidRows > 0) {
    warnings.push(`Wykryto ${emptyGuidRows} wiersz(y) bez wartości GUID (dopasowanie po WPP i nazwie).`);
  }

  if (duplicateGuids.length > 0) {
    warnings.push(
      `Wykryto zduplikowane GUID (${duplicateGuids.length}) — użyto ostatniego wystąpienia dla każdego duplikatu.`
    );
  }

  const firstWithSourceName = tasks.find((t) => t.source_file_name)?.source_file_name;
  const firstWithModified = tasks.find((t) => t.source_file_modified)?.source_file_modified;

  const sourceFileName = firstWithSourceName || fileName;
  const fallbackModified = fileLastModified
    ? new Date(fileLastModified).toISOString().slice(0, 16).replace('T', ' ')
    : 'Brak daty';
  const sourceFileModified = firstWithModified || fallbackModified;

  const parsedModDate = parseScheduleDate(sourceFileModified);
  const sourceFileModifiedMs = parsedModDate
    ? parsedModDate.getTime()
    : fileLastModified ?? 0;

  return {
    id: `${fileName}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    fileName,
    detectedEncoding: encoding,
    sourceFileName,
    sourceFileModified,
    sourceFileModifiedMs,
    headers: rawHeaders.filter(Boolean),
    tasks,
    tasksByGuid,
    duplicateGuids,
    warnings,
  };
}

export async function parseScheduleCsvFile(file: File): Promise<ParsedScheduleFile> {
  const buffer = await file.arrayBuffer();
  return parseScheduleCsvBuffer(buffer, file.name, file.lastModified);
}
