'use client';

import React, { useMemo } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Columns,
  Loader2,
  Table as TableIcon,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type {
  ParsedSpreadsheetResult,
  RawSpreadsheetCell,
} from '@/lib/import/spreadsheet';
import type { ImportModuleConfig } from '@/lib/import/types';

export interface MappedImportRow {
  rowNumber: number;
  raw: Record<string, unknown>;
}

export interface ImportColumnMapperStepProps {
  config: ImportModuleConfig;
  parsed: ParsedSpreadsheetResult;
  headerRowNumber: number;
  headers: string[];
  columnMapping: Record<string, number | null>;
  autoMappedFields: Set<string>;
  maxRows: number;
  isSubmitting: boolean;
  submitError: string | null;
  onHeaderRowChange: (rowNumber: number) => void;
  onMappingChange: (fieldKey: string, colIndex: number | null) => void;
  onBack: () => void;
  onSubmit: (rows: MappedImportRow[]) => void;
}

export function extractHeaderLabels(
  matrix: RawSpreadsheetCell[][],
  headerRowIndex: number
): string[] {
  const rawRow = matrix[headerRowIndex] ?? [];
  return rawRow.map((cell) =>
    cell === null || cell === undefined ? '' : String(cell).trim()
  );
}

export function isNonEmptyRow(row: RawSpreadsheetCell[] | undefined): boolean {
  if (!row || row.length === 0) return false;
  return row.some((cell) => cell !== null && cell !== undefined && String(cell).trim() !== '');
}

export function countNonEmptyDataRows(
  matrix: RawSpreadsheetCell[][],
  headerRowIndex: number
): number {
  let count = 0;
  for (let i = headerRowIndex + 1; i < matrix.length; i += 1) {
    if (isNonEmptyRow(matrix[i])) {
      count += 1;
    }
  }
  return count;
}

export function extractMappedRows(
  matrix: RawSpreadsheetCell[][],
  headerRowIndex: number,
  columnMapping: Record<string, number | null>
): MappedImportRow[] {
  const rows: MappedImportRow[] = [];
  const dataStartIndex = headerRowIndex + 1;
  const mappingEntries = Object.entries(columnMapping);

  for (let offset = 0; offset < matrix.length - dataStartIndex; offset += 1) {
    const rawRow = matrix[dataStartIndex + offset];
    if (!isNonEmptyRow(rawRow)) {
      continue;
    }

    const mappedRecord: Record<string, unknown> = {};
    for (const [fieldKey, colIndex] of mappingEntries) {
      if (colIndex !== null && colIndex >= 0) {
        mappedRecord[fieldKey] = rawRow[colIndex] ?? null;
      }
    }

    rows.push({
      rowNumber: headerRowIndex + 1 + offset + 1,
      raw: mappedRecord,
    });
  }

  return rows;
}

function formatCellPreview(value: RawSpreadsheetCell | undefined): string {
  if (value === null || value === undefined) return '-';
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '-' : value.toISOString().slice(0, 10);
  }
  const text = String(value).trim();
  return text === '' ? '-' : text;
}

export default function ImportColumnMapperStep({
  config,
  parsed,
  headerRowNumber,
  headers,
  columnMapping,
  autoMappedFields,
  maxRows,
  isSubmitting,
  submitError,
  onHeaderRowChange,
  onMappingChange,
  onBack,
  onSubmit,
}: ImportColumnMapperStepProps) {
  const maxHeaderRow = Math.max(1, Math.min(15, parsed.matrix.length));
  const headerRowIndex = Math.max(0, headerRowNumber - 1);

  const missingRequiredFields = useMemo(
    () =>
      config.fields.filter(
        (field) => field.required && (columnMapping[field.key] ?? null) === null
      ),
    [config.fields, columnMapping]
  );

  const duplicateColUsage = useMemo(() => {
    const counts = new Map<number, number>();
    for (const colIdx of Object.values(columnMapping)) {
      if (colIdx !== null && colIdx >= 0) {
        counts.set(colIdx, (counts.get(colIdx) ?? 0) + 1);
      }
    }
    return counts;
  }, [columnMapping]);

  const dataRowCount = useMemo(
    () => countNonEmptyDataRows(parsed.matrix, headerRowIndex),
    [parsed.matrix, headerRowIndex]
  );

  const rawPreviewRows = useMemo(() => {
    const preview: Array<{ rowNumber: number; cells: RawSpreadsheetCell[] }> = [];
    for (let i = headerRowIndex + 1; i < parsed.matrix.length && preview.length < 5; i += 1) {
      const row = parsed.matrix[i];
      if (!isNonEmptyRow(row)) continue;
      preview.push({
        rowNumber: i + 1,
        cells: row,
      });
    }
    return preview;
  }, [parsed.matrix, headerRowIndex]);

  const previewColCount = useMemo(() => {
    let maxCols = headers.length;
    for (const row of rawPreviewRows) {
      if (row.cells.length > maxCols) {
        maxCols = row.cells.length;
      }
    }
    return maxCols;
  }, [headers.length, rawPreviewRows]);

  const firstDataRow = rawPreviewRows[0]?.cells;
  const isRowLimitExceeded = dataRowCount > maxRows;
  const canSubmit =
    missingRequiredFields.length === 0 &&
    dataRowCount > 0 &&
    !isRowLimitExceeded &&
    !isSubmitting;

  const handleHeaderRowInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    const parsedNum = Number.parseInt(event.target.value, 10);
    if (Number.isNaN(parsedNum)) return;
    const clamped = Math.min(Math.max(parsedNum, 1), maxHeaderRow);
    onHeaderRowChange(clamped);
  };

  const handleSubmit = () => {
    if (!canSubmit) return;
    const mappedRows = extractMappedRows(parsed.matrix, headerRowIndex, columnMapping);
    onSubmit(mappedRows);
  };

  return (
    <div className="space-y-6">
      <Card className="border-border bg-card">
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base text-foreground">
              <Columns className="h-4 w-4 text-primary" />
              Pemetaan Kolom &amp; Baris Header
            </CardTitle>
            <CardDescription className="text-muted-foreground">
              Sesuaikan baris header tabel dan pasangkan kolom spreadsheet ke kolom
              tujuan.
            </CardDescription>
          </div>
          <div className="space-y-1.5">
            <Label
              htmlFor="import-header-row"
              className="text-xs font-medium text-foreground"
            >
              Baris Header (1–{maxHeaderRow})
            </Label>
            <Input
              id="import-header-row"
              type="number"
              min={1}
              max={maxHeaderRow}
              value={headerRowNumber}
              onChange={handleHeaderRowInput}
              className="h-10 w-28 text-sm sm:h-9 sm:text-xs"
            />
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {missingRequiredFields.length > 0 ? (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <p className="mb-1 text-sm font-medium leading-none tracking-tight">
                Kolom Wajib Belum Dipetakan
              </p>
              <AlertDescription>
                Harap petakan kolom wajib berikut:{' '}
                {missingRequiredFields.map((f) => f.label).join(', ')}.
              </AlertDescription>
            </Alert>
          ) : null}

          {isRowLimitExceeded ? (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <p className="mb-1 text-sm font-medium leading-none tracking-tight">
                Jumlah Baris Melebihi Batas
              </p>
              <AlertDescription>
                Terdapat {dataRowCount} baris data di bawah baris header {headerRowNumber},
                melebihi batas maksimal {maxRows} baris.
              </AlertDescription>
            </Alert>
          ) : null}

          {submitError ? (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <p className="mb-1 text-sm font-medium leading-none tracking-tight">
                Gagal Menjalankan Validasi
              </p>
              <AlertDescription>{submitError}</AlertDescription>
            </Alert>
          ) : null}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {config.fields.map((field) => {
              const selectedCol = columnMapping[field.key] ?? null;
              const selectValue = selectedCol === null ? 'NONE' : String(selectedCol);
              const isAutoMapped =
                selectedCol !== null && autoMappedFields.has(field.key);
              const isDuplicateCol =
                selectedCol !== null && (duplicateColUsage.get(selectedCol) ?? 0) > 1;

              return (
                <div
                  key={field.key}
                  className="space-y-2 rounded-lg border border-border bg-muted/20 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label
                      htmlFor={`map-field-${field.key}`}
                      className="text-sm font-medium text-foreground"
                    >
                      {field.label}
                    </Label>
                    <div className="flex items-center gap-1.5">
                      {isAutoMapped ? (
                        <Badge variant="outline" className="text-[11px]">
                          Otomatis
                        </Badge>
                      ) : null}
                      <Badge
                        variant={field.required ? 'default' : 'secondary'}
                        className="text-[11px]"
                      >
                        {field.required ? 'Wajib' : 'Opsional'}
                      </Badge>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {field.description}
                    {field.formatHint ? ` (${field.formatHint})` : ''}
                  </p>
                  <Select
                    value={selectValue}
                    onValueChange={(value) =>
                      onMappingChange(
                        field.key,
                        value === 'NONE' ? null : Number.parseInt(value, 10)
                      )
                    }
                  >
                    <SelectTrigger
                      id={`map-field-${field.key}`}
                      aria-label={`Pemetaan kolom ${field.label}`}
                      className="h-10 text-sm sm:h-9 sm:text-xs"
                    >
                      <SelectValue placeholder="— Lewati kolom ini —" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">— Lewati kolom ini —</SelectItem>
                      {headers.map((headerLabel, colIdx) => {
                        const labelText = headerLabel || `Kolom ${colIdx + 1}`;
                        const sampleText = firstDataRow
                          ? formatCellPreview(firstDataRow[colIdx])
                          : null;
                        return (
                          <SelectItem key={colIdx} value={String(colIdx)}>
                            {labelText}
                            {sampleText && sampleText !== '-' ? ` (cth: ${sampleText})` : ''}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                  {isDuplicateCol ? (
                    <p className="text-xs text-amber-600 dark:text-amber-400">
                      Perhatian: kolom sumber ini juga dipetakan ke field lain.
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card className="border-border bg-card">
        <CardHeader className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-base text-foreground">
            <TableIcon className="h-4 w-4 text-primary" />
            Pratinjau 5 Baris Mentah Pertama
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            Total {dataRowCount} baris data non-kosong terdeteksi setelah baris header{' '}
            {headerRowNumber}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-md border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16 whitespace-nowrap">Baris</TableHead>
                  {Array.from({ length: previewColCount }).map((_, colIdx) => (
                    <TableHead key={colIdx} className="whitespace-nowrap">
                      {headers[colIdx] || `Kolom ${colIdx + 1}`}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rawPreviewRows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={previewColCount + 1}
                      className="py-6 text-center text-sm text-muted-foreground"
                    >
                      Tidak ada baris data setelah baris header {headerRowNumber}.
                    </TableCell>
                  </TableRow>
                ) : (
                  rawPreviewRows.map((row) => (
                    <TableRow key={row.rowNumber}>
                      <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                        {row.rowNumber}
                      </TableCell>
                      {Array.from({ length: previewColCount }).map((_, colIdx) => (
                        <TableCell key={colIdx} className="whitespace-nowrap text-xs">
                          {formatCellPreview(row.cells[colIdx])}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        <Button
          type="button"
          variant="outline"
          onClick={onBack}
          disabled={isSubmitting}
          className="h-10 text-sm sm:h-9 sm:text-xs"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Kembali ke Unggah
        </Button>
        <Button
          type="button"
          onClick={handleSubmit}
          disabled={!canSubmit}
          className="h-10 text-sm sm:h-9 sm:text-xs"
        >
          {isSubmitting ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : null}
          Jalankan Pratinjau &amp; Validasi
          {!isSubmitting ? <ArrowRight className="ml-2 h-4 w-4" /> : null}
        </Button>
      </div>
    </div>
  );
}
