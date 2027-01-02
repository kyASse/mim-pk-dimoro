'use client';

import React, { useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  Download,
  FileSpreadsheet,
  Loader2,
  UploadCloud,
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
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { ParsedSpreadsheetResult } from '@/lib/import/spreadsheet';
import { downloadImportTemplate } from '@/lib/import/template';
import type { ImportModuleConfig } from '@/lib/import/types';

export interface ImportUploadStepProps {
  config: ImportModuleConfig;
  selectedFile: File | null;
  parsed: ParsedSpreadsheetResult | null;
  selectedSheet: string;
  dataRowCount: number;
  maxRows: number;
  isParsing: boolean;
  uploadError: string | null;
  canProceedUpload?: boolean;
  renderUploadContext?: () => React.ReactNode;
  onFileSelect: (file: File) => void;
  onSheetChange: (sheetName: string) => void;
  onNext: () => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ImportUploadStep({
  config,
  selectedFile,
  parsed,
  selectedSheet,
  dataRowCount,
  maxRows,
  isParsing,
  uploadError,
  canProceedUpload,
  renderUploadContext,
  onFileSelect,
  onSheetChange,
  onNext,
}: ImportUploadStepProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  const isRowLimitExceeded = parsed !== null && dataRowCount > maxRows;
  const isEmptyData = parsed !== null && !isParsing && dataRowCount === 0;
  const canContinue =
    parsed !== null &&
    !isParsing &&
    !uploadError &&
    !isRowLimitExceeded &&
    !isEmptyData &&
    canProceedUpload !== false;

  const handleDownloadTemplate = async () => {
    setIsDownloading(true);
    try {
      await downloadImportTemplate(config);
      toast.success('Template berhasil diunduh.');
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Gagal mengunduh template spreadsheet.';
      toast.error(message);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onFileSelect(file);
    }
    event.target.value = '';
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      onFileSelect(file);
    }
  };

  return (
    <div className="space-y-6">
      {renderUploadContext ? (
        <Card className="border-border bg-card">
          <CardContent className="pt-6">{renderUploadContext()}</CardContent>
        </Card>
      ) : null}

      <Card className="border-border bg-card">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base text-foreground">
              <FileSpreadsheet className="h-4 w-4 text-primary" />
              Template &amp; Panduan Import
            </CardTitle>
            <CardDescription className="text-muted-foreground">
              Unduh template resmi untuk {config.title.toLowerCase()} agar format kolom
              sesuai standar.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={handleDownloadTemplate}
            disabled={isDownloading}
            className="h-10 shrink-0 text-sm sm:h-9 sm:text-xs"
          >
            {isDownloading ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Download className="mr-2 h-4 w-4" />
            )}
            Unduh Template (.xlsx)
          </Button>
        </CardHeader>

        {config.guideNotes.length > 0 ? (
          <CardContent className="pt-0">
            <button
              type="button"
              onClick={() => setShowGuide((prev) => !prev)}
              className="flex w-full items-center justify-between rounded-md border border-border bg-muted/40 px-3 py-2 text-left text-xs font-medium text-foreground transition-colors hover:bg-muted/70"
            >
              <span>Panduan Pengisian ({config.guideNotes.length} catatan)</span>
              <ChevronDown
                className={`h-4 w-4 text-muted-foreground transition-transform ${
                  showGuide ? 'rotate-180' : ''
                }`}
              />
            </button>
            {showGuide ? (
              <ul className="mt-3 list-decimal space-y-1.5 pl-5 text-xs text-muted-foreground">
                {config.guideNotes.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            ) : null}
          </CardContent>
        ) : null}
      </Card>

      <Card className="border-border bg-card">
        <CardHeader className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-base text-foreground">
            <UploadCloud className="h-4 w-4 text-primary" />
            Unggah File Spreadsheet
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            Format didukung: .xlsx atau .csv (maksimal 5 MB dan {maxRows} baris data).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-8 text-center transition-colors ${
              isDragging
                ? 'border-primary bg-primary/5'
                : 'border-border bg-muted/20 hover:bg-muted/40'
            }`}
          >
            {isParsing ? (
              <Loader2 className="mb-3 h-8 w-8 animate-spin text-primary" />
            ) : (
              <UploadCloud className="mb-3 h-8 w-8 text-muted-foreground" />
            )}
            <p className="text-sm font-medium text-foreground">
              {isParsing
                ? 'Membaca file spreadsheet...'
                : 'Tarik & lepas file di sini, atau pilih dari perangkat'}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Mendukung file ekspor .xlsx dan .csv (bukan .xls lawas)
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.csv"
              onChange={handleInputChange}
              className="sr-only"
              aria-label="Pilih file spreadsheet"
            />
            <Button
              type="button"
              variant="secondary"
              disabled={isParsing}
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 h-10 text-sm sm:h-9 sm:text-xs"
            >
              Pilih File
            </Button>
          </div>

          {uploadError ? (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <p className="mb-1 text-sm font-medium leading-none tracking-tight">
                File Tidak Dapat Diproses
              </p>
              <AlertDescription>{uploadError}</AlertDescription>
            </Alert>
          ) : null}

          {isRowLimitExceeded ? (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <p className="mb-1 text-sm font-medium leading-none tracking-tight">
                Jumlah Baris Melebihi Batas
              </p>
              <AlertDescription>
                File memiliki {dataRowCount} baris data, melebihi batas maksimal {maxRows}{' '}
                baris per sesi import. Silakan pecah file terlebih dahulu.
              </AlertDescription>
            </Alert>
          ) : null}

          {isEmptyData && !uploadError ? (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <p className="mb-1 text-sm font-medium leading-none tracking-tight">
                Data Kosong
              </p>
              <AlertDescription>
                Tidak ditemukan baris data di bawah baris header pada sheet yang dipilih.
              </AlertDescription>
            </Alert>
          ) : null}

          {selectedFile && parsed ? (
            <div className="space-y-4 rounded-lg border border-border bg-muted/20 p-4">
              <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <dt className="text-xs text-muted-foreground">Nama File</dt>
                  <dd className="mt-0.5 truncate font-medium text-foreground">
                    {selectedFile.name}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Ukuran</dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {formatFileSize(selectedFile.size)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Sheet Aktif</dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {selectedSheet || parsed.activeSheetName || '-'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Baris Data Terdeteksi</dt>
                  <dd className="mt-0.5 font-medium text-foreground">{dataRowCount}</dd>
                </div>
              </dl>

              {parsed.sheetNames.length > 1 ? (
                <div className="space-y-1.5 border-t border-border pt-4">
                  <Label
                    htmlFor="import-sheet-select"
                    className="text-xs font-medium text-foreground"
                  >
                    Pilih Sheet Sumber Data
                  </Label>
                  <Select
                    value={selectedSheet}
                    onValueChange={onSheetChange}
                    disabled={isParsing}
                  >
                    <SelectTrigger
                      id="import-sheet-select"
                      aria-label="Pilih sheet"
                      className="h-10 w-full text-sm sm:h-9 sm:max-w-xs sm:text-xs"
                    >
                      <SelectValue placeholder="Pilih sheet" />
                    </SelectTrigger>
                    <SelectContent>
                      {parsed.sheetNames.map((sheetName) => (
                        <SelectItem key={sheetName} value={sheetName}>
                          {sheetName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button
          type="button"
          onClick={onNext}
          disabled={!canContinue}
          className="h-10 w-full text-sm sm:h-9 sm:w-auto sm:text-xs"
        >
          Lanjut ke Pemetaan
          <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
