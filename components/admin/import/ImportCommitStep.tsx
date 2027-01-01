'use client';

import React, { useMemo } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { exportFailedRowsCsv } from '@/lib/import/spreadsheet';
import type { BatchCommitRowFailure } from '@/lib/import/types';

const MAX_DISPLAYED_FAILURES = 50;

export interface ImportCommitSummary {
  inserted: number;
  updated: number;
  skipped: number;
  failedRows: BatchCommitRowFailure[];
}

export interface ImportCommitStepProps {
  moduleId: string;
  moduleTitle: string;
  isCommitting: boolean;
  isDone: boolean;
  currentChunk: number;
  totalChunks: number;
  summary: ImportCommitSummary;
  commitError: string | null;
  onComplete?: () => void;
  onReset: () => void;
}

export default function ImportCommitStep({
  moduleId,
  moduleTitle,
  isCommitting,
  isDone,
  currentChunk,
  totalChunks,
  summary,
  commitError,
  onComplete,
  onReset,
}: ImportCommitStepProps) {
  const progressPercent =
    totalChunks > 0
      ? Math.min(100, Math.round((currentChunk / totalChunks) * 100))
      : isDone && !commitError
        ? 100
        : 0;

  const isAborted =
    !isCommitting && isDone && (Boolean(commitError) || currentChunk < totalChunks);
  const isCompletedWithFailures =
    !isCommitting && isDone && !isAborted && summary.failedRows.length > 0;

  const visibleFailures = useMemo(
    () => summary.failedRows.slice(0, MAX_DISPLAYED_FAILURES),
    [summary.failedRows]
  );
  const hiddenFailureCount = Math.max(
    0,
    summary.failedRows.length - MAX_DISPLAYED_FAILURES
  );

  const handleExportFailures = () => {
    const extraKeys: string[] = [];
    const seenKeys = new Set<string>();

    for (const failure of summary.failedRows) {
      if (!failure.rawSnapshot) continue;
      for (const key of Object.keys(failure.rawSnapshot)) {
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          extraKeys.push(key);
        }
      }
    }

    const headers = ['No. Baris', 'Identitas', 'Alasan Gagal', ...extraKeys];
    const rows: Array<Array<string | number>> = summary.failedRows.map((failure) => [
      failure.rowNumber,
      failure.identifier,
      failure.reason,
      ...extraKeys.map((key) => failure.rawSnapshot?.[key] ?? ''),
    ]);

    const dateStamp = new Date().toISOString().slice(0, 10);
    exportFailedRowsCsv(headers, rows, `laporan-gagal-${moduleId}-${dateStamp}.csv`);
  };

  return (
    <div className="space-y-6">
      <Card className="border-border bg-card">
        <CardHeader className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-base text-foreground">
            {isCommitting ? (
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
            ) : isAborted ? (
              <AlertCircle className="h-4 w-4 text-destructive" />
            ) : isCompletedWithFailures ? (
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            )}
            {isCommitting
              ? `Memproses ${moduleTitle}...`
              : isAborted
                ? `Import Terhenti (${moduleTitle})`
                : `Ringkasan ${moduleTitle}`}
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            {isCommitting
              ? 'Jangan tutup halaman ini sampai seluruh batch selesai dikirim.'
              : isAborted
                ? `Import terhenti pada chunk ${currentChunk} dari ${totalChunks}. Periksa daftar baris gagal atau unduh laporan CSV untuk melanjutkan perbaikan data.`
                : isCompletedWithFailures
                  ? `Import selesai dengan ${summary.failedRows.length} baris gagal.`
                  : isDone
                    ? 'Seluruh batch import telah selesai diproses.'
                    : 'Menunggu proses import dimulai.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between text-xs font-medium text-foreground">
            <span>
              Chunk {currentChunk} / {totalChunks}
            </span>
            <span>{progressPercent}%</span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-muted">
            <div
              role="progressbar"
              aria-label="Progres import"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progressPercent}
              className="h-full rounded-full bg-primary transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </CardContent>
      </Card>

      {commitError ? (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <p className="mb-1 text-sm font-medium leading-none tracking-tight">
            Terjadi Kesalahan Saat Memproses Batch
          </p>
          <AlertDescription>{commitError}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="border-border bg-card" data-testid="summary-inserted">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Masuk Baru</p>
            <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {summary.inserted}
            </p>
          </CardContent>
        </Card>
        <Card className="border-border bg-card" data-testid="summary-updated">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Diperbarui</p>
            <p className="mt-1 text-2xl font-bold text-primary">{summary.updated}</p>
          </CardContent>
        </Card>
        <Card className="border-border bg-card" data-testid="summary-skipped">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Dilewati</p>
            <p className="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400">
              {summary.skipped}
            </p>
          </CardContent>
        </Card>
        <Card className="border-border bg-card" data-testid="summary-failed">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Gagal</p>
            <p className="mt-1 text-2xl font-bold text-destructive">
              {summary.failedRows.length}
            </p>
          </CardContent>
        </Card>
      </div>

      {summary.failedRows.length > 0 ? (
        <Card className="border-border bg-card">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-base text-foreground">
                <AlertCircle className="h-4 w-4 text-destructive" />
                Baris Gagal ({summary.failedRows.length})
              </CardTitle>
              <CardDescription className="text-muted-foreground">
                Periksa alasan kegagalan atau unduh laporan CSV untuk perbaikan data.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={handleExportFailures}
              className="h-10 shrink-0 text-sm sm:h-9 sm:text-xs"
            >
              <Download className="mr-2 h-4 w-4" />
              Unduh Laporan Baris Gagal (.csv)
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="overflow-x-auto rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-24 whitespace-nowrap">No. Baris</TableHead>
                    <TableHead className="whitespace-nowrap">Identitas</TableHead>
                    <TableHead className="min-w-[220px] whitespace-nowrap">
                      Alasan Gagal
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleFailures.map((failure, index) => (
                    <TableRow key={`${failure.rowNumber}-${failure.identifier}-${index}`}>
                      <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                        {failure.rowNumber}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs font-medium text-foreground">
                        {failure.identifier || '-'}
                      </TableCell>
                      <TableCell className="text-xs text-destructive">
                        {failure.reason}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {hiddenFailureCount > 0 ? (
              <p className="text-xs text-muted-foreground">
                Menampilkan {MAX_DISPLAYED_FAILURES} baris gagal pertama. Terdapat{' '}
                {hiddenFailureCount} baris gagal lainnya — unduh laporan CSV untuk daftar
                lengkap.
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          disabled={isCommitting}
          onClick={onReset}
          className="h-10 text-sm sm:h-9 sm:text-xs"
        >
          <RotateCcw className="mr-2 h-4 w-4" />
          Import File Lain
        </Button>
        {onComplete ? (
          <Button
            type="button"
            disabled={isCommitting}
            onClick={onComplete}
            className="h-10 text-sm sm:h-9 sm:text-xs"
          >
            Selesai &amp; Lihat Data
          </Button>
        ) : null}
      </div>
    </div>
  );
}
