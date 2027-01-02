'use client';

import React, { useCallback, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Check } from 'lucide-react';
import { autoMapHeaders, detectHeaderRow } from '@/lib/import/header-detection';
import {
  MAX_IMPORT_ROWS,
  parseSpreadsheetFile,
  validateImportFile,
  type ParsedSpreadsheetResult,
} from '@/lib/import/spreadsheet';
import type {
  BatchCommitChunkResult,
  BatchCommitRowFailure,
  DryRunResponse,
  DryRunRowResult,
  DuplicateStrategy,
  ImportModuleConfig,
} from '@/lib/import/types';
import ImportColumnMapperStep, {
  countNonEmptyDataRows,
  extractHeaderLabels,
  type MappedImportRow,
} from './ImportColumnMapperStep';
import ImportCommitStep, { type ImportCommitSummary } from './ImportCommitStep';
import ImportPreviewStep from './ImportPreviewStep';
import ImportUploadStep from './ImportUploadStep';

export interface BulkImportWizardProps<TRow, TMeta = Record<string, unknown>> {
  config: ImportModuleConfig;
  renderUploadContext?: () => React.ReactNode;
  renderPreviewMeta?: (
    meta: TMeta,
    ctx: { disabled: boolean; onRevalidate: () => Promise<void> }
  ) => React.ReactNode;
  canProceedUpload?: boolean;
  canStartCommit?: (dryRun: DryRunResponse<TRow, TMeta>) => boolean;
  onDryRun: (
    rows: Array<{ rowNumber: number; raw: Record<string, unknown> }>
  ) => Promise<{
    success: boolean;
    message?: string;
    result?: DryRunResponse<TRow, TMeta>;
  }>;
  onBeforeCommit?: (
    dryRun: DryRunResponse<TRow, TMeta>
  ) => Promise<{ success: boolean; message?: string }>;
  /**
   * Dipanggil berurutan untuk setiap chunk baris valid/duplikat.
   * `chunkIndex` bersifat **1-based (`1..totalChunks`)**.
   */
  onCommitChunk: (payload: {
    duplicateStrategy: DuplicateStrategy;
    importSessionId: string;
    chunkIndex: number;
    totalChunks: number;
    rows: Array<{ rowNumber: number; raw: Record<string, unknown> }>;
  }) => Promise<{
    success: boolean;
    message?: string;
    result?: BatchCommitChunkResult;
  }>;
  renderPreviewRowCells: (row: DryRunRowResult<TRow>) => React.ReactNode;
  previewColumns: string[];
  onComplete?: () => void;
}

type WizardStep = 1 | 2 | 3 | 4;

const STEP_ITEMS: Array<{ step: WizardStep; label: string }> = [
  { step: 1, label: 'Unggah & Template' },
  { step: 2, label: 'Pemetaan Kolom' },
  { step: 3, label: 'Pratinjau & Validasi' },
  { step: 4, label: 'Proses & Ringkasan' },
];

const EMPTY_SUMMARY: ImportCommitSummary = {
  inserted: 0,
  updated: 0,
  skipped: 0,
  failedRows: [],
};

function createImportSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `import-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function buildAutoMappedSet(mapping: Record<string, number | null>): Set<string> {
  const autoSet = new Set<string>();
  for (const [key, value] of Object.entries(mapping)) {
    if (value !== null) {
      autoSet.add(key);
    }
  }
  return autoSet;
}

export default function BulkImportWizard<TRow, TMeta = Record<string, unknown>>({
  config,
  renderUploadContext,
  renderPreviewMeta,
  canProceedUpload,
  canStartCommit,
  onDryRun,
  onBeforeCommit,
  onCommitChunk,
  renderPreviewRowCells,
  previewColumns,
  onComplete,
}: BulkImportWizardProps<TRow, TMeta>) {
  const maxRows = config.maxRows ?? MAX_IMPORT_ROWS;
  const chunkSize = Math.max(1, Math.min(config.chunkSize ?? 50, 100));

  const [step, setStep] = useState<WizardStep>(1);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<ParsedSpreadsheetResult | null>(null);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [headerRowNumber, setHeaderRowNumber] = useState(1);
  const [headers, setHeaders] = useState<string[]>([]);
  const [columnMapping, setColumnMapping] = useState<Record<string, number | null>>({});
  const [autoMappedFields, setAutoMappedFields] = useState<Set<string>>(new Set());
  const [mappedRows, setMappedRows] = useState<MappedImportRow[]>([]);

  const [dryRun, setDryRun] = useState<DryRunResponse<TRow, TMeta> | null>(null);
  const [dryRunError, setDryRunError] = useState<string | null>(null);
  const [isRunningDryRun, setIsRunningDryRun] = useState(false);
  const [duplicateStrategy, setDuplicateStrategy] = useState<DuplicateStrategy>('skip');

  const [isPreparingCommit, setIsPreparingCommit] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [isCommitDone, setIsCommitDone] = useState(false);
  const [currentChunk, setCurrentChunk] = useState(0);
  const [totalChunks, setTotalChunks] = useState(0);
  const [commitSummary, setCommitSummary] = useState<ImportCommitSummary>(EMPTY_SUMMARY);
  const [commitError, setCommitError] = useState<string | null>(null);

  const applyParsedResult = useCallback(
    (result: ParsedSpreadsheetResult) => {
      const detected = detectHeaderRow(result.matrix, config.fields);
      const nextMapping = autoMapHeaders(detected.headers, config.fields);

      setParsed(result);
      setSelectedSheet(result.activeSheetName);
      setHeaderRowNumber(detected.headerRowIndex + 1);
      setHeaders(detected.headers);
      setColumnMapping(nextMapping);
      setAutoMappedFields(buildAutoMappedSet(nextMapping));
      setMappedRows([]);
      setDryRun(null);
      setDryRunError(null);
    },
    [config.fields]
  );

  const uploadDataRowCount = useMemo(() => {
    if (!parsed) return 0;
    return countNonEmptyDataRows(parsed.matrix, Math.max(0, headerRowNumber - 1));
  }, [parsed, headerRowNumber]);

  const handleFileSelect = async (file: File) => {
    setSelectedFile(file);
    setUploadError(null);
    setParsed(null);
    setSelectedSheet('');

    const validation = validateImportFile(file);
    if (!validation.ok) {
      setUploadError(validation.error);
      return;
    }

    setIsParsing(true);
    try {
      const result = await parseSpreadsheetFile(file);
      applyParsedResult(result);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Gagal membaca file spreadsheet. Pastikan file tidak rusak.';
      setUploadError(message);
    } finally {
      setIsParsing(false);
    }
  };

  const handleSheetChange = async (sheetName: string) => {
    if (!selectedFile) return;
    setUploadError(null);
    setIsParsing(true);
    try {
      const result = await parseSpreadsheetFile(selectedFile, { sheetName });
      applyParsedResult(result);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Gagal membaca sheet yang dipilih.';
      setUploadError(message);
      toast.error(message);
    } finally {
      setIsParsing(false);
    }
  };

  const handleHeaderRowChange = (nextRowNumber: number) => {
    if (!parsed) return;
    const clamped = Math.min(
      Math.max(nextRowNumber, 1),
      Math.max(1, Math.min(15, parsed.matrix.length))
    );
    const nextHeaders = extractHeaderLabels(parsed.matrix, clamped - 1);
    const nextMapping = autoMapHeaders(nextHeaders, config.fields);

    setHeaderRowNumber(clamped);
    setHeaders(nextHeaders);
    setColumnMapping(nextMapping);
    setAutoMappedFields(buildAutoMappedSet(nextMapping));
    setDryRun(null);
    setDryRunError(null);
  };

  const handleMappingChange = (fieldKey: string, colIndex: number | null) => {
    setColumnMapping((prev) => ({ ...prev, [fieldKey]: colIndex }));
    setAutoMappedFields((prev) => {
      if (!prev.has(fieldKey)) return prev;
      const next = new Set(prev);
      next.delete(fieldKey);
      return next;
    });
  };

  const handleRunDryRun = async (rows: MappedImportRow[]) => {
    setMappedRows(rows);
    setDryRunError(null);
    setIsRunningDryRun(true);

    try {
      const response = await onDryRun(rows);
      if (!response.success || !response.result) {
        const message =
          response.message ?? 'Gagal menjalankan pratinjau dan validasi data.';
        setDryRunError(message);
        toast.error(message);
        return;
      }
      setDryRun(response.result);
      setStep(3);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Terjadi kesalahan saat memvalidasi data.';
      setDryRunError(message);
      toast.error(message);
    } finally {
      setIsRunningDryRun(false);
    }
  };

  const handleRevalidate = async () => {
    if (mappedRows.length === 0) return;
    setIsRunningDryRun(true);
    try {
      const response = await onDryRun(mappedRows);
      if (!response.success || !response.result) {
        toast.error(response.message ?? 'Gagal memperbarui hasil validasi.');
        return;
      }
      setDryRun(response.result);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Terjadi kesalahan saat memvalidasi ulang data.';
      toast.error(message);
    } finally {
      setIsRunningDryRun(false);
    }
  };

  const handleStartCommit = async () => {
    if (!dryRun) return;
    if (canStartCommit && !canStartCommit(dryRun)) return;

    const mappedRowByNumber = new Map(mappedRows.map((r) => [r.rowNumber, r]));
    const rowsToCommit = dryRun.rows
      .filter((row) => row.status !== 'error')
      .map((row) => mappedRowByNumber.get(row.rowNumber))
      .filter((row): row is MappedImportRow => row !== undefined);

    if (rowsToCommit.length === 0) return;

    if (onBeforeCommit) {
      setIsPreparingCommit(true);
      try {
        const beforeRes = await onBeforeCommit(dryRun);
        if (!beforeRes.success) {
          toast.error(
            beforeRes.message ?? 'Gagal menyiapkan data sebelum import dimulai.'
          );
          return;
        }
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Gagal menyiapkan data sebelum import dimulai.';
        toast.error(message);
        return;
      } finally {
        setIsPreparingCommit(false);
      }
    }

    const chunks: MappedImportRow[][] = [];
    for (let i = 0; i < rowsToCommit.length; i += chunkSize) {
      chunks.push(rowsToCommit.slice(i, i + chunkSize));
    }

    const importSessionId = createImportSessionId();
    const aggregateSummary: ImportCommitSummary = {
      inserted: 0,
      updated: 0,
      skipped: 0,
      failedRows: [],
    };

    setStep(4);
    setIsCommitting(true);
    setIsCommitDone(false);
    setCommitError(null);
    setCurrentChunk(0);
    setTotalChunks(chunks.length);
    setCommitSummary({ ...EMPTY_SUMMARY, failedRows: [] });

    const toRawSnapshot = (raw: Record<string, unknown>): Record<string, string> => {
      const snapshot: Record<string, string> = {};
      for (const [key, value] of Object.entries(raw)) {
        if (value === null || value === undefined) {
          snapshot[key] = '';
        } else if (value instanceof Date) {
          snapshot[key] = Number.isNaN(value.getTime())
            ? ''
            : value.toISOString().slice(0, 10);
        } else {
          snapshot[key] = String(value);
        }
      }
      return snapshot;
    };

    const recordChunkFailure = (failedChunkIndex: number, message: string) => {
      const failedChunkNumber = failedChunkIndex + 1;
      const unsentReason = `Tidak diproses karena proses terhenti pada chunk ${failedChunkNumber} dari ${chunks.length}.`;

      const failedChunkRows: BatchCommitRowFailure[] = chunks[failedChunkIndex].map(
        (row) => ({
          rowNumber: row.rowNumber,
          identifier: `Baris ${row.rowNumber}`,
          reason: message,
          rawSnapshot: toRawSnapshot(row.raw),
        })
      );

      const unsentChunkRows: BatchCommitRowFailure[] = [];
      for (let restIdx = failedChunkIndex + 1; restIdx < chunks.length; restIdx += 1) {
        for (const row of chunks[restIdx]) {
          unsentChunkRows.push({
            rowNumber: row.rowNumber,
            identifier: `Baris ${row.rowNumber}`,
            reason: unsentReason,
            rawSnapshot: toRawSnapshot(row.raw),
          });
        }
      }

      aggregateSummary.failedRows.push(...failedChunkRows, ...unsentChunkRows);
      setCommitError(message);
      toast.error(message);
      setCommitSummary({
        inserted: aggregateSummary.inserted,
        updated: aggregateSummary.updated,
        skipped: aggregateSummary.skipped,
        failedRows: [...aggregateSummary.failedRows],
      });
      setCurrentChunk(failedChunkNumber);
    };

    for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex += 1) {
      const chunkRows = chunks[chunkIndex];
      try {
        const response = await onCommitChunk({
          duplicateStrategy,
          importSessionId,
          chunkIndex: chunkIndex + 1,
          totalChunks: chunks.length,
          rows: chunkRows,
        });

        if (!response.success || !response.result) {
          const message =
            response.message ?? `Batch ${chunkIndex + 1} gagal diproses oleh server.`;
          recordChunkFailure(chunkIndex, message);
          break;
        }

        aggregateSummary.inserted += response.result.inserted;
        aggregateSummary.updated += response.result.updated;
        aggregateSummary.skipped += response.result.skipped;
        aggregateSummary.failedRows.push(...response.result.failedRows);

        setCommitSummary({
          inserted: aggregateSummary.inserted,
          updated: aggregateSummary.updated,
          skipped: aggregateSummary.skipped,
          failedRows: [...aggregateSummary.failedRows],
        });
        setCurrentChunk(chunkIndex + 1);
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : `Batch ${chunkIndex + 1} gagal karena kesalahan jaringan.`;
        recordChunkFailure(chunkIndex, message);
        break;
      }
    }

    setIsCommitting(false);
    setIsCommitDone(true);
  };

  const handleReset = () => {
    setStep(1);
    setSelectedFile(null);
    setParsed(null);
    setSelectedSheet('');
    setUploadError(null);
    setHeaderRowNumber(1);
    setHeaders([]);
    setColumnMapping({});
    setAutoMappedFields(new Set());
    setMappedRows([]);
    setDryRun(null);
    setDryRunError(null);
    setDuplicateStrategy('skip');
    setIsPreparingCommit(false);
    setIsCommitting(false);
    setIsCommitDone(false);
    setCurrentChunk(0);
    setTotalChunks(0);
    setCommitSummary({ ...EMPTY_SUMMARY, failedRows: [] });
    setCommitError(null);
  };

  return (
    <div className="space-y-6">
      <nav
        aria-label="Langkah import data"
        className="overflow-x-auto rounded-xl border border-border bg-card p-3 sm:p-4"
      >
        <ol className="flex items-center gap-2 sm:gap-4">
          {STEP_ITEMS.map((item, idx) => {
            const isActive = step === item.step;
            const isCompleted = step > item.step;
            return (
              <li
                key={item.step}
                aria-current={isActive ? 'step' : undefined}
                className="flex shrink-0 items-center gap-2 sm:flex-1"
              >
                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold transition-colors ${
                      isCompleted
                        ? 'border-primary bg-primary text-primary-foreground'
                        : isActive
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border bg-muted text-muted-foreground'
                    }`}
                  >
                    {isCompleted ? <Check className="h-3.5 w-3.5" /> : item.step}
                  </span>
                  <span
                    className={`whitespace-nowrap text-xs font-medium sm:text-sm ${
                      isActive || isCompleted
                        ? 'text-foreground'
                        : 'text-muted-foreground'
                    }`}
                  >
                    {item.step}. {item.label}
                  </span>
                </div>
                {idx < STEP_ITEMS.length - 1 ? (
                  <div
                    className={`hidden h-px flex-1 sm:block ${
                      isCompleted ? 'bg-primary' : 'bg-border'
                    }`}
                  />
                ) : null}
              </li>
            );
          })}
        </ol>
      </nav>

      {step === 1 ? (
        <ImportUploadStep
          config={config}
          selectedFile={selectedFile}
          parsed={parsed}
          selectedSheet={selectedSheet}
          dataRowCount={uploadDataRowCount}
          maxRows={maxRows}
          isParsing={isParsing}
          uploadError={uploadError}
          canProceedUpload={canProceedUpload}
          renderUploadContext={renderUploadContext}
          onFileSelect={handleFileSelect}
          onSheetChange={handleSheetChange}
          onNext={() => setStep(2)}
        />
      ) : null}

      {step === 2 && parsed ? (
        <ImportColumnMapperStep
          config={config}
          parsed={parsed}
          headerRowNumber={headerRowNumber}
          headers={headers}
          columnMapping={columnMapping}
          autoMappedFields={autoMappedFields}
          maxRows={maxRows}
          isSubmitting={isRunningDryRun}
          submitError={dryRunError}
          onHeaderRowChange={handleHeaderRowChange}
          onMappingChange={handleMappingChange}
          onBack={() => setStep(1)}
          onSubmit={handleRunDryRun}
        />
      ) : null}

      {step === 3 && dryRun ? (
        <ImportPreviewStep<TRow, TMeta>
          dryRun={dryRun}
          previewColumns={previewColumns}
          renderPreviewRowCells={renderPreviewRowCells}
          renderPreviewMeta={renderPreviewMeta}
          duplicateStrategy={duplicateStrategy}
          canStartCommit={canStartCommit}
          isBusy={isRunningDryRun || isPreparingCommit}
          onDuplicateStrategyChange={setDuplicateStrategy}
          onRevalidate={handleRevalidate}
          onBack={() => setStep(2)}
          onStartCommit={handleStartCommit}
        />
      ) : null}

      {step === 4 ? (
        <ImportCommitStep
          moduleId={config.moduleId}
          moduleTitle={config.title}
          isCommitting={isCommitting}
          isDone={isCommitDone}
          currentChunk={currentChunk}
          totalChunks={totalChunks}
          summary={commitSummary}
          commitError={commitError}
          onComplete={onComplete}
          onReset={handleReset}
        />
      ) : null}
    </div>
  );
}
