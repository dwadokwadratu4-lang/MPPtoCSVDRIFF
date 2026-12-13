import React, { useRef, useState } from 'react';
import { Upload, FileSpreadsheet, X, AlertCircle, RefreshCw } from 'lucide-react';
import { ParsedScheduleFile } from '../types/schedule';

interface FileDropZoneProps {
  label: string;
  roleDescription: string;
  file: ParsedScheduleFile | null;
  error: string | null;
  isLoading?: boolean;
  onFileSelected: (file: File) => void;
  onClear: () => void;
}

export const FileDropZone: React.FC<FileDropZoneProps> = ({
  label,
  roleDescription,
  file,
  error,
  isLoading = false,
  onFileSelected,
  onClear,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) {
      onFileSelected(dropped);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) {
      onFileSelected(selected);
    }
    e.target.value = '';
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`rounded-xl border transition-colors p-4 ${
        isDragging
          ? 'border-blue-500 bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/30'
          : error
            ? 'border-red-300 bg-red-50/50 dark:border-red-900/70 dark:bg-red-950/20'
            : file
              ? 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
              : 'border-dashed border-slate-300 bg-white/70 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-slate-600'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".csv,.txt"
        onChange={handleInputChange}
        className="hidden"
        aria-label={label}
      />

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-bold uppercase tracking-wide text-slate-900 dark:text-slate-100">
            {label}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {roleDescription}
          </div>
        </div>

        {file && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Wczytaj inny plik"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Zmień</span>
            </button>
            <button
              type="button"
              onClick={onClear}
              className="inline-flex items-center justify-center p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-red-600 hover:border-red-200 hover:bg-red-50 dark:border-slate-700 dark:text-slate-400 dark:hover:text-red-400 dark:hover:border-red-900/60 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
              title="Usuń plik"
              aria-label={`Usuń ${label}`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="leading-relaxed">{error}</span>
        </div>
      )}

      {file ? (
        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-slate-100">
            <FileSpreadsheet className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="truncate font-mono text-xs">{file.sourceFileName}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">
              {file.sourceFileModified}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{file.tasks.length} zadań</span>
            <span aria-hidden="true">·</span>
            <span>{file.detectedEncoding}</span>
          </div>
          {file.warnings.length > 0 && (
            <div className="text-xs text-amber-700 dark:text-amber-400">
              {file.warnings.join(' ')}
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={isLoading}
          className="mt-3 w-full flex flex-col items-center justify-center py-5 px-4 rounded-lg text-center hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
        >
          <Upload className="w-5 h-5 text-slate-400 dark:text-slate-500 mb-2" />
          <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
            {isLoading ? 'Wczytywanie pliku...' : 'Upuść plik CSV tutaj lub kliknij'}
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Separator średnik (;) · UTF-16 LE, UTF-8 lub Windows-1250
          </span>
        </button>
      )}
    </div>
  );
};
