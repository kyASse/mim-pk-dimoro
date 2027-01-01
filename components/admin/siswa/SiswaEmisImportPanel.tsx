"use client";

import React, { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Calendar } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TableCell } from "@/components/ui/table";
import BulkImportWizard from "@/components/admin/import/BulkImportWizard";
import {
  SISWA_EMIS_IMPORT_CONFIG,
  type RombelResolutionChoice,
  type SiswaEmisNormalizedRow,
  type SiswaImportDryRunMeta,
  type UnresolvedRombelSummary,
} from "@/lib/import/adapters/siswa-emis";
import {
  commitImportSiswaBatchAction,
  dryRunImportSiswaAction,
  prepareImportRombelsAction,
} from "@/app/admin/siswa/import-actions";
import type { DryRunResponse, DryRunRowResult } from "@/lib/import/types";
import {
  formatTingkatLabel,
  getAvailableTahunAjaran,
  getDefaultTahunAjaran,
  type RombelOption,
} from "@/lib/utils/rombel";

export interface SiswaEmisImportPanelProps {
  rombels: RombelOption[];
  onComplete?: () => void;
}

const DEFAULT_FALLBACK_TAHUN_AJARAN = "2026/2027";
const CUSTOM_TAHUN_AJARAN_VALUE = "__CUSTOM__";
const TAHUN_AJARAN_PATTERN = /^\d{4}\/\d{4}$/;
const TINGKAT_OPTIONS = [0, 1, 2, 3, 4, 5, 6] as const;

const PREVIEW_COLUMNS = [
  "Nama Siswa",
  "NISN / NIK",
  "JK / Tgl Lahir",
  "Rombel",
  "Orang Tua",
];

function isValidTahunAjaran(value: string): boolean {
  const trimmed = value.trim();
  if (!TAHUN_AJARAN_PATTERN.test(trimmed)) return false;
  const [startYear, endYear] = trimmed.split("/").map(Number);
  return Number.isInteger(startYear) && Number.isInteger(endYear) && endYear === startYear + 1;
}

function isResolutionComplete(
  choice: RombelResolutionChoice | undefined,
  meta: SiswaImportDryRunMeta
): boolean {
  if (!choice) return false;
  if (choice.mode === "empty") return true;
  if (choice.mode === "map") {
    return (
      choice.rombelId.trim().length > 0 &&
      meta.activeRombels.some((rombel) => rombel.id === choice.rombelId)
    );
  }
  return (
    choice.nama.trim().length > 0 &&
    Number.isInteger(choice.tingkat) &&
    choice.tingkat >= 0 &&
    choice.tingkat <= 6
  );
}

export default function SiswaEmisImportPanel({
  rombels,
  onComplete,
}: SiswaEmisImportPanelProps) {
  const router = useRouter();

  const availableYears = useMemo(() => getAvailableTahunAjaran(rombels), [rombels]);
  const initialTahunAjaran = useMemo(
    () => getDefaultTahunAjaran(rombels) || DEFAULT_FALLBACK_TAHUN_AJARAN,
    [rombels]
  );

  const [tahunAjaran, setTahunAjaran] = useState(initialTahunAjaran);
  const [isCustomTahunAjaran, setIsCustomTahunAjaran] = useState(
    availableYears.length === 0
  );
  const [resolutions, setResolutions] = useState<Record<string, RombelResolutionChoice>>(
    {}
  );
  const resolvedMappingRef = useRef<
    Record<string, { rombelId: string | null; rombelNama: string | null }>
  >({});

  const tahunAjaranValid = isValidTahunAjaran(tahunAjaran);

  const resetResolutionState = () => {
    setResolutions({});
    resolvedMappingRef.current = {};
  };

  const handleTahunAjaranSelect = (value: string) => {
    resetResolutionState();
    if (value === CUSTOM_TAHUN_AJARAN_VALUE) {
      setIsCustomTahunAjaran(true);
      return;
    }
    setIsCustomTahunAjaran(false);
    setTahunAjaran(value);
  };

  const handleTahunAjaranInput = (value: string) => {
    resetResolutionState();
    setTahunAjaran(value);
  };

  const handleSelectResolutionMode = (
    item: UnresolvedRombelSummary,
    mode: RombelResolutionChoice["mode"]
  ) => {
    setResolutions((prev) => {
      if (mode === "empty") {
        return { ...prev, [item.normalizedKey]: { mode: "empty" } };
      }
      if (mode === "create") {
        return {
          ...prev,
          [item.normalizedKey]: {
            mode: "create",
            nama: item.rawName,
            tingkat: item.inferredTingkat,
          },
        };
      }
      return {
        ...prev,
        [item.normalizedKey]: {
          mode: "map",
          rombelId: "",
        },
      };
    });
  };

  const handleDryRun = async (
    rows: Array<{ rowNumber: number; raw: Record<string, unknown> }>
  ) => {
    resolvedMappingRef.current = {};
    const response = await dryRunImportSiswaAction({
      tahunAjaran: tahunAjaran.trim(),
      rows,
    });

    if (response.success && response.result?.meta) {
      const nextKeys = new Set(
        response.result.meta.unresolvedRombels.map((item) => item.normalizedKey)
      );
      setResolutions((prev) => {
        const preserved: Record<string, RombelResolutionChoice> = {};
        for (const [key, value] of Object.entries(prev)) {
          if (nextKeys.has(key)) {
            preserved[key] = value;
          }
        }
        return preserved;
      });
    }

    return response;
  };

  const handleCanStartCommit = (
    dryRun: DryRunResponse<SiswaEmisNormalizedRow, SiswaImportDryRunMeta>
  ): boolean => {
    const meta = dryRun.meta;
    if (!meta || meta.unresolvedRombels.length === 0) return true;
    return meta.unresolvedRombels.every((item) =>
      isResolutionComplete(resolutions[item.normalizedKey], meta)
    );
  };

  const handleBeforeCommit = async (
    dryRun: DryRunResponse<SiswaEmisNormalizedRow, SiswaImportDryRunMeta>
  ): Promise<{ success: boolean; message?: string }> => {
    const meta = dryRun.meta;
    const unresolved = meta?.unresolvedRombels ?? [];
    if (unresolved.length === 0) {
      resolvedMappingRef.current = {};
      return { success: true };
    }

    const nextMapping: Record<
      string,
      { rombelId: string | null; rombelNama: string | null }
    > = {};
    const rombelsToCreate: Array<{
      rawName: string;
      normalizedKey: string;
      nama: string;
      tingkat: number;
    }> = [];

    for (const item of unresolved) {
      const choice = resolutions[item.normalizedKey];
      if (!choice || !meta || !isResolutionComplete(choice, meta)) {
        return {
          success: false,
          message: `Pilih resolusi untuk rombel "${item.rawName}" terlebih dahulu.`,
        };
      }

      if (choice.mode === "empty") {
        const entry = { rombelId: null, rombelNama: null };
        nextMapping[item.rawName] = entry;
        nextMapping[item.normalizedKey] = entry;
      } else if (choice.mode === "map") {
        const target = meta.activeRombels.find((r) => r.id === choice.rombelId);
        if (!target) {
          return {
            success: false,
            message: `Rombel tujuan untuk "${item.rawName}" tidak ditemukan.`,
          };
        }
        const entry = { rombelId: target.id, rombelNama: target.nama };
        nextMapping[item.rawName] = entry;
        nextMapping[item.normalizedKey] = entry;
      } else {
        rombelsToCreate.push({
          rawName: item.rawName,
          normalizedKey: item.normalizedKey,
          nama: choice.nama.trim(),
          tingkat: choice.tingkat,
        });
      }
    }

    if (rombelsToCreate.length > 0) {
      const prepRes = await prepareImportRombelsAction({
        tahunAjaran: tahunAjaran.trim(),
        rombelsToCreate: rombelsToCreate.map((entry) => ({
          rawName: entry.rawName,
          nama: entry.nama,
          tingkat: entry.tingkat,
        })),
      });

      if (!prepRes.success || !prepRes.resolvedMap) {
        return {
          success: false,
          message: prepRes.message || "Gagal menyiapkan rombel baru sebelum import.",
        };
      }

      for (const entry of rombelsToCreate) {
        const created = prepRes.resolvedMap[entry.rawName];
        if (!created) {
          return {
            success: false,
            message: `Rombel "${entry.nama}" gagal dipetakan setelah pembuatan.`,
          };
        }
        const mappedEntry = { rombelId: created.id, rombelNama: created.nama };
        nextMapping[entry.rawName] = mappedEntry;
        nextMapping[entry.normalizedKey] = mappedEntry;
      }
    }

    resolvedMappingRef.current = nextMapping;
    return { success: true };
  };

  const handleCommitChunk = async (payload: {
    duplicateStrategy: "skip" | "update";
    importSessionId: string;
    chunkIndex: number;
    totalChunks: number;
    rows: Array<{ rowNumber: number; raw: Record<string, unknown> }>;
  }) => {
    const hasMapping = Object.keys(resolvedMappingRef.current).length > 0;
    return commitImportSiswaBatchAction({
      tahunAjaran: tahunAjaran.trim(),
      duplicateStrategy: payload.duplicateStrategy,
      importSessionId: payload.importSessionId,
      // BulkImportWizard emits 0-based chunkIndex; server Zod schema requires 1-based.
      chunkIndex: payload.chunkIndex + 1,
      totalChunks: payload.totalChunks,
      rows: payload.rows,
      rombelMapping: hasMapping ? resolvedMappingRef.current : undefined,
    });
  };

  const renderUploadContext = () => (
    <div className="space-y-3">
      <div className="space-y-1">
        <Label
          htmlFor="import-tahun-ajaran"
          className="flex items-center gap-1.5 text-sm font-semibold text-foreground"
        >
          <Calendar className="h-4 w-4 text-primary" />
          Tahun Ajaran Import
        </Label>
        <p className="text-xs text-muted-foreground">
          Rombel pada file spreadsheet akan dicocokkan dengan daftar rombel aktif pada
          tahun ajaran ini.
        </p>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        {availableYears.length > 0 ? (
          <Select
            value={isCustomTahunAjaran ? CUSTOM_TAHUN_AJARAN_VALUE : tahunAjaran}
            onValueChange={handleTahunAjaranSelect}
          >
            <SelectTrigger
              id="import-tahun-ajaran"
              aria-label="Tahun Ajaran"
              className="h-10 w-full text-sm sm:h-9 sm:w-56 sm:text-xs bg-background border-border"
            >
              <SelectValue placeholder="Pilih Tahun Ajaran" />
            </SelectTrigger>
            <SelectContent>
              {availableYears.map((year) => (
                <SelectItem key={year} value={year}>
                  {year}
                </SelectItem>
              ))}
              <SelectItem value={CUSTOM_TAHUN_AJARAN_VALUE}>
                Tahun Ajaran Lainnya...
              </SelectItem>
            </SelectContent>
          </Select>
        ) : null}

        {isCustomTahunAjaran || availableYears.length === 0 ? (
          <Input
            id={availableYears.length === 0 ? "import-tahun-ajaran" : "import-tahun-ajaran-custom"}
            aria-label={availableYears.length === 0 ? "Tahun Ajaran" : "Tahun Ajaran Manual"}
            placeholder="Contoh: 2026/2027"
            value={tahunAjaran}
            onChange={(e) => handleTahunAjaranInput(e.target.value)}
            className="h-10 w-full text-sm sm:h-9 sm:w-48 sm:text-xs bg-background border-border"
          />
        ) : null}
      </div>

      {!tahunAjaranValid ? (
        <p className="text-xs text-destructive">
          Format tahun ajaran harus YYYY/YYYY berurutan (contoh: 2026/2027).
        </p>
      ) : null}
    </div>
  );

  const renderPreviewMeta = (
    meta: SiswaImportDryRunMeta,
    ctx: { disabled: boolean }
  ) => {
    if (meta.unresolvedRombels.length === 0) return null;

    return (
      <Card className="border-amber-500/40 bg-card">
        <CardHeader className="space-y-1 pb-3">
          <CardTitle className="flex items-center gap-2 text-base text-foreground">
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            Resolusi Rombel Belum Terdaftar
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            Ditemukan {meta.unresolvedRombels.length} nama rombel yang belum terdaftar
            aktif pada tahun ajaran {meta.tahunAjaran}. Tentukan tindakan untuk setiap
            rombel sebelum memulai import.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {meta.unresolvedRombels.map((item) => {
            const choice = resolutions[item.normalizedKey];
            const complete = isResolutionComplete(choice, meta);

            return (
              <div
                key={item.normalizedKey}
                data-testid={`unresolved-rombel-${item.normalizedKey}`}
                className={`space-y-3 rounded-lg border p-3.5 ${
                  complete
                    ? "border-emerald-500/30 bg-emerald-500/5"
                    : "border-border bg-muted/20"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-foreground">
                      {item.rawName}
                    </span>
                    <Badge
                      variant="outline"
                      className="text-[11px] text-muted-foreground border-border"
                    >
                      {item.rowCount} siswa
                    </Badge>
                  </div>
                  <Badge
                    variant="outline"
                    className={
                      complete
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px]"
                        : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[11px]"
                    }
                  >
                    {complete ? "Selesai dipilih" : "Perlu dipilih"}
                  </Badge>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={choice?.mode === "map" ? "default" : "outline"}
                    disabled={ctx.disabled}
                    onClick={() => handleSelectResolutionMode(item, "map")}
                    className="h-10 text-sm sm:h-9 sm:text-xs"
                  >
                    Petakan ke Rombel Aktif
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={choice?.mode === "create" ? "default" : "outline"}
                    disabled={ctx.disabled}
                    onClick={() => handleSelectResolutionMode(item, "create")}
                    className="h-10 text-sm sm:h-9 sm:text-xs"
                  >
                    Buat Rombel Baru
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={choice?.mode === "empty" ? "default" : "outline"}
                    disabled={ctx.disabled}
                    onClick={() => handleSelectResolutionMode(item, "empty")}
                    className="h-10 text-sm sm:h-9 sm:text-xs"
                  >
                    Biarkan Kosong
                  </Button>
                </div>

                {choice?.mode === "map" ? (
                  <div className="space-y-1 pt-1">
                    <Label className="text-xs text-muted-foreground">
                      Pilih rombel aktif tujuan
                    </Label>
                    <Select
                      value={choice.rombelId}
                      disabled={ctx.disabled}
                      onValueChange={(value) =>
                        setResolutions((prev) => ({
                          ...prev,
                          [item.normalizedKey]: { mode: "map", rombelId: value },
                        }))
                      }
                    >
                      <SelectTrigger
                        aria-label={`Pilih rombel tujuan ${item.rawName}`}
                        className="h-10 w-full text-sm sm:h-9 sm:max-w-xs sm:text-xs bg-background border-border"
                      >
                        <SelectValue placeholder="Pilih rombel aktif" />
                      </SelectTrigger>
                      <SelectContent>
                        {meta.activeRombels.map((rombel) => (
                          <SelectItem key={rombel.id} value={rombel.id}>
                            {rombel.nama} (Tingkat {rombel.tingkat})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}

                {choice?.mode === "create" ? (
                  <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label
                        htmlFor={`rombel-new-nama-${item.normalizedKey}`}
                        className="text-xs text-muted-foreground"
                      >
                        Nama Rombel Baru
                      </Label>
                      <Input
                        id={`rombel-new-nama-${item.normalizedKey}`}
                        value={choice.nama}
                        disabled={ctx.disabled}
                        onChange={(e) =>
                          setResolutions((prev) => ({
                            ...prev,
                            [item.normalizedKey]: {
                              mode: "create",
                              nama: e.target.value,
                              tingkat: choice.tingkat,
                            },
                          }))
                        }
                        className="h-10 text-sm sm:h-9 sm:text-xs bg-background border-border"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">Tingkat</Label>
                      <Select
                        value={String(choice.tingkat)}
                        disabled={ctx.disabled}
                        onValueChange={(value) =>
                          setResolutions((prev) => ({
                            ...prev,
                            [item.normalizedKey]: {
                              mode: "create",
                              nama: choice.nama,
                              tingkat: Number(value),
                            },
                          }))
                        }
                      >
                        <SelectTrigger
                          aria-label={`Tingkat rombel ${item.rawName}`}
                          className="h-10 w-full text-sm sm:h-9 sm:text-xs bg-background border-border"
                        >
                          <SelectValue placeholder="Pilih tingkat" />
                        </SelectTrigger>
                        <SelectContent>
                          {TINGKAT_OPTIONS.map((t) => (
                            <SelectItem key={t} value={String(t)}>
                              {t === 0 ? `0 - ${formatTingkatLabel(t)}` : `Tingkat ${t}`}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </CardContent>
      </Card>
    );
  };

  const renderPreviewRowCells = (row: DryRunRowResult<SiswaEmisNormalizedRow>) => {
    const parentNames = [row.data.nama_ayah, row.data.nama_ibu]
      .filter(Boolean)
      .join(" / ");

    return (
      <>
        <TableCell className="min-w-[160px]">
          <p className="font-medium text-foreground">{row.data.nama_lengkap || "-"}</p>
          {row.data.nis_lokal ? (
            <p className="text-[11px] text-muted-foreground font-mono">
              NIS: {row.data.nis_lokal}
            </p>
          ) : null}
        </TableCell>
        <TableCell className="whitespace-nowrap font-mono text-xs">
          <p className="text-foreground">{row.data.nisn ?? "-"}</p>
          <p className="text-[11px] text-muted-foreground">{row.data.nik ?? "-"}</p>
        </TableCell>
        <TableCell className="whitespace-nowrap text-xs">
          <p className="text-foreground">{row.data.jenis_kelamin ?? "-"}</p>
          <p className="text-[11px] text-muted-foreground">
            {row.data.tanggal_lahir ?? "-"}
          </p>
        </TableCell>
        <TableCell className="whitespace-nowrap text-xs">
          {row.data.rombel_nama ? (
            <span className="text-foreground font-medium">{row.data.rombel_nama}</span>
          ) : row.data.rombel_raw ? (
            <span className="text-amber-700 dark:text-amber-300">
              {row.data.rombel_raw} (belum terdaftar)
            </span>
          ) : (
            <span className="text-muted-foreground">-</span>
          )}
        </TableCell>
        <TableCell className="min-w-[150px] text-xs">
          <p className="text-foreground">{parentNames || "-"}</p>
          {row.data.nomor_telepon_ortu ? (
            <p className="text-[11px] text-muted-foreground">
              {row.data.nomor_telepon_ortu}
            </p>
          ) : null}
        </TableCell>
      </>
    );
  };

  const handleComplete = () => {
    router.refresh();
    onComplete?.();
  };

  return (
    <BulkImportWizard<SiswaEmisNormalizedRow, SiswaImportDryRunMeta>
      config={SISWA_EMIS_IMPORT_CONFIG}
      previewColumns={PREVIEW_COLUMNS}
      renderUploadContext={renderUploadContext}
      renderPreviewMeta={renderPreviewMeta}
      canProceedUpload={tahunAjaranValid}
      canStartCommit={handleCanStartCommit}
      onDryRun={handleDryRun}
      onBeforeCommit={handleBeforeCommit}
      onCommitChunk={handleCommitChunk}
      renderPreviewRowCells={renderPreviewRowCells}
      onComplete={handleComplete}
    />
  );
}
