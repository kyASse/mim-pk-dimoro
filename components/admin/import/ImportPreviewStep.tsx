'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Loader2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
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
import type {
  DryRunResponse,
  DryRunRowResult,
  DuplicateStrategy,
  ImportRowStatus,
} from '@/lib/import/types';

type PreviewFilter = 'all' | ImportRowStatus;

const PAGE_SIZE = 50;

export interface ImportPreviewStepProps<TRow, TMeta = Record<string, unknown>> {
  dryRun: DryRunResponse<TRow, TMeta>;
  previewColumns: string[];
  renderPreviewRowCells: (row: DryRunRowResult<TRow>) => React.ReactNode;
  renderPreviewMeta?: (
    meta: TMeta,
    ctx: { disabled: boolean; onRevalidate: () => Promise<void> }
  ) => React.ReactNode;
  duplicateStrategy: DuplicateStrategy;
  canStartCommit?: (dryRun: DryRunResponse<TRow, TMeta>) => boolean;
  isBusy: boolean;
  onDuplicateStrategyChange: (strategy: DuplicateStrategy) => void;
  onRevalidate: () => Promise<void>;
  onBack: () => void;
  onStartCommit: () => void;
}

function getStatusBadge(status: ImportRowStatus) {
  if (status === 'valid') {
    return (
      <Badge
        variant="outline"
        className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
      >
        Valid
      </Badge>
    );
  }
  if (status === 'duplicate') {
    return (
      <Badge
        variant="outline"
        className="border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
      >
        Duplikat
      </Badge>
    );
  }
  return <Badge variant="destructive">Error</Badge>;
}

export default function ImportPreviewStep<TRow, TMeta = Record<string, unknown>>({
  dryRun,
  previewColumns,
  renderPreviewRowCells,
  renderPreviewMeta,
  duplicateStrategy,
  canStartCommit,
  isBusy,
  onDuplicateStrategyChange,
  onRevalidate,
  onBack,
  onStartCommit,
}: ImportPreviewStepProps<TRow, TMeta>) {
  const [filter, setFilter] = useState<PreviewFilter>('all');
  const [page, setPage] = useState(1);

  const filteredRows = useMemo(() => {
    if (filter === 'all') return dryRun.rows;
    return dryRun.rows.filter((row) => row.status === filter);
  }, [dryRun.rows, filter]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const pagedRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredRows.slice(start, start + PAGE_SIZE);
  }, [filteredRows, safePage]);

  const processableCount =
    dryRun.summary.valid +
    (duplicateStrategy === 'update' ? dryRun.summary.duplicate : 0);

  const commitAllowedByModule = canStartCommit ? canStartCommit(dryRun) : true;
  const canCommit = !isBusy && commitAllowedByModule && processableCount > 0;

  const handleFilterChange = (nextFilter: PreviewFilter) => {
    setFilter(nextFilter);
    setPage(1);
  };

  const filterTabs: Array<{ value: PreviewFilter; label: string; count: number }> = [
    { value: 'all', label: 'Semua', count: dryRun.summary.total },
    { value: 'valid', label: 'Valid', count: dryRun.summary.valid },
    { value: 'duplicate', label: 'Duplikat', count: dryRun.summary.duplicate },
    { value: 'error', label: 'Error', count: dryRun.summary.error },
  ];

  return (
    <div className="space-y-6">
      <div
        role="region"
        aria-label="Ringkasan hasil validasi"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <Card className="border-border bg-card">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Total</p>
            <p className="mt-1 text-2xl font-bold text-foreground">
              {dryRun.summary.total}
            </p>
          </CardContent>
        </Card>
        <Card className="border-border bg-card">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Valid Baru</p>
            <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {dryRun.summary.valid}
            </p>
          </CardContent>
        </Card>
        <Card className="border-border bg-card">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Duplikat</p>
            <p className="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400">
              {dryRun.summary.duplicate}
            </p>
          </CardContent>
        </Card>
        <Card className="border-border bg-card">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Error</p>
            <p className="mt-1 text-2xl font-bold text-destructive">
              {dryRun.summary.error}
            </p>
          </CardContent>
        </Card>
      </div>

      {renderPreviewMeta && dryRun.meta !== undefined
        ? renderPreviewMeta(dryRun.meta, { disabled: isBusy, onRevalidate })
        : null}

      <Card className="border-border bg-card">
        <CardHeader className="space-y-1 pb-3">
          <CardTitle className="flex items-center gap-2 text-base text-foreground">
            <ClipboardCheck className="h-4 w-4 text-primary" />
            Strategi Penanganan Duplikat
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            Tentukan perlakuan untuk baris yang sudah terdaftar di sistem. Baris Error
            akan selalu dilewati.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div
            role="radiogroup"
            aria-label="Strategi duplikat"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          >
            <label
              className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 transition-colors ${
                duplicateStrategy === 'skip'
                  ? 'border-primary bg-primary/5'
                  : 'border-border bg-muted/20 hover:bg-muted/40'
              }`}
            >
              <input
                type="radio"
                name="duplicate-strategy"
                value="skip"
                checked={duplicateStrategy === 'skip'}
                onChange={() => onDuplicateStrategyChange('skip')}
                disabled={isBusy}
                className="mt-0.5 h-4 w-4 accent-primary"
              />
              <div className="space-y-0.5">
                <span className="block text-sm font-medium text-foreground">
                  Lewati (Skip)
                </span>
                <span className="block text-xs text-muted-foreground">
                  Data yang sudah ada tidak diubah. Hanya baris valid baru yang
                  dimasukkan.
                </span>
              </div>
            </label>

            <label
              className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 transition-colors ${
                duplicateStrategy === 'update'
                  ? 'border-primary bg-primary/5'
                  : 'border-border bg-muted/20 hover:bg-muted/40'
              }`}
            >
              <input
                type="radio"
                name="duplicate-strategy"
                value="update"
                checked={duplicateStrategy === 'update'}
                onChange={() => onDuplicateStrategyChange('update')}
                disabled={isBusy}
                className="mt-0.5 h-4 w-4 accent-primary"
              />
              <div className="space-y-0.5">
                <span className="block text-sm font-medium text-foreground">
                  Perbarui (Update)
                </span>
                <span className="block text-xs text-muted-foreground">
                  Perbarui data lama dengan nilai terbaru dari spreadsheet dan tambahkan
                  data baru.
                </span>
              </div>
            </label>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border bg-card">
        <CardHeader className="space-y-4">
          <div className="space-y-1">
            <CardTitle className="text-base text-foreground">
              Daftar Baris Hasil Validasi
            </CardTitle>
            <CardDescription className="text-muted-foreground">
              Menampilkan {pagedRows.length} dari {filteredRows.length} baris (maksimal{' '}
              {PAGE_SIZE} baris per halaman).
            </CardDescription>
          </div>

          <div
            className="flex items-center gap-2 overflow-x-auto pb-1"
            role="tablist"
            aria-label="Filter status baris"
          >
            {filterTabs.map((tab) => {
              const isActive = filter === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => handleFilterChange(tab.value)}
                  className={`shrink-0 whitespace-nowrap min-w-max px-4 h-9 rounded-full border text-xs font-medium transition-colors ${
                    isActive
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-card text-foreground hover:bg-muted'
                  }`}
                >
                  {tab.label} ({tab.count})
                </button>
              );
            })}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="overflow-x-auto rounded-md border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-20 whitespace-nowrap">No. Baris</TableHead>
                  <TableHead className="w-28 whitespace-nowrap">Status</TableHead>
                  {previewColumns.map((column) => (
                    <TableHead key={column} className="whitespace-nowrap">
                      {column}
                    </TableHead>
                  ))}
                  <TableHead className="min-w-[220px] whitespace-nowrap">Catatan</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedRows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={previewColumns.length + 3}
                      className="py-8 text-center text-sm text-muted-foreground"
                    >
                      Tidak ada baris untuk filter ini.
                    </TableCell>
                  </TableRow>
                ) : (
                  pagedRows.map((row) => {
                    const notes: string[] = [];
                    if (row.duplicateReason) {
                      notes.push(row.duplicateReason);
                    }
                    notes.push(...row.errors, ...row.warnings);

                    return (
                      <TableRow key={row.rowNumber}>
                        <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                          {row.rowNumber}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {getStatusBadge(row.status)}
                        </TableCell>
                        {renderPreviewRowCells(row)}
                        <TableCell className="text-xs text-muted-foreground">
                          {notes.length === 0 ? (
                            '-'
                          ) : (
                            <ul className="space-y-0.5">
                              {row.duplicateReason ? (
                                <li className="text-amber-700 dark:text-amber-300">
                                  {row.duplicateReason}
                                </li>
                              ) : null}
                              {row.errors.map((err, idx) => (
                                <li key={`err-${idx}`} className="text-destructive">
                                  {err}
                                </li>
                              ))}
                              {row.warnings.map((warn, idx) => (
                                <li
                                  key={`warn-${idx}`}
                                  className="text-amber-700 dark:text-amber-300"
                                >
                                  {warn}
                                </li>
                              ))}
                            </ul>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {totalPages > 1 ? (
            <div className="flex flex-col items-center justify-between gap-2 sm:flex-row">
              <p className="text-xs text-muted-foreground">
                Halaman {safePage} dari {totalPages}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-9 text-xs"
                >
                  <ChevronLeft className="mr-1 h-4 w-4" />
                  Sebelumnya
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-9 text-xs"
                >
                  Berikutnya
                  <ChevronRight className="ml-1 h-4 w-4" />
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Button
          type="button"
          variant="outline"
          onClick={onBack}
          disabled={isBusy}
          className="h-10 text-sm sm:h-9 sm:text-xs"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Kembali ke Pemetaan
        </Button>
        <Button
          type="button"
          onClick={onStartCommit}
          disabled={!canCommit}
          className="h-10 text-sm sm:h-9 sm:text-xs"
        >
          {isBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Mulai Import ({processableCount} baris)
          {!isBusy ? <ArrowRight className="ml-2 h-4 w-4" /> : null}
        </Button>
      </div>
    </div>
  );
}
