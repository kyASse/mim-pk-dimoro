"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { TableCell } from "@/components/ui/table";
import BulkImportWizard from "@/components/admin/import/BulkImportWizard";
import CategoryResolutionCard from "@/components/admin/import/CategoryResolutionCard";
import {
  PRESTASI_IMPORT_CONFIG,
  type PrestasiImportDryRunMeta,
  type PrestasiNormalizedRow,
} from "@/lib/import/adapters/prestasi";
import {
  isCategoryResolutionComplete,
  matchActiveCategory,
  type CategoryResolutionChoice,
  type ResolvedCategoryMappingEntry,
} from "@/lib/import/category-resolution";
import type { KategoriColorToken } from "@/lib/constants/kategori";
import type {
  DryRunResponse,
  DryRunRowResult,
  DuplicateStrategy,
} from "@/lib/import/types";
import {
  commitImportPrestasiBatchAction,
  dryRunImportPrestasiAction,
  prepareImportPrestasiCategoriesAction,
} from "@/app/admin/akademik/prestasi/import-actions";

const PREVIEW_COLUMNS = [
  "Tahun",
  "Prestasi",
  "Tingkat",
  "Siswa / Tim",
  "Kategori",
];

interface CategoryToCreateEntry {
  rawName: string;
  normalizedKey: string;
  nama: string;
  color_token: KategoriColorToken;
}

export default function PrestasiImportPanel() {
  const router = useRouter();
  const [resolutions, setResolutions] = useState<
    Record<string, CategoryResolutionChoice>
  >({});
  const resolvedMappingRef = useRef<
    Record<string, ResolvedCategoryMappingEntry>
  >({});

  const handleResolutionChange = (
    normalizedKey: string,
    choice: CategoryResolutionChoice,
  ) => {
    setResolutions((prev) => ({
      ...prev,
      [normalizedKey]: choice,
    }));
  };

  const handleDryRun = async (
    rows: Array<{ rowNumber: number; raw: Record<string, unknown> }>,
  ) => {
    resolvedMappingRef.current = {};
    const response = await dryRunImportPrestasiAction({ rows });

    if (response.success && response.result?.meta) {
      const nextKeys = new Set(
        response.result.meta.unresolvedCategories.map(
          (item) => item.normalizedKey,
        ),
      );
      setResolutions((prev) => {
        const preserved: Record<string, CategoryResolutionChoice> = {};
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
    dryRun: DryRunResponse<PrestasiNormalizedRow, PrestasiImportDryRunMeta>,
  ): boolean => {
    const meta = dryRun.meta;
    if (!meta || meta.unresolvedCategories.length === 0) return true;
    return meta.unresolvedCategories.every((item) =>
      isCategoryResolutionComplete(
        resolutions[item.normalizedKey],
        meta.activeCategories,
        true,
      ),
    );
  };

  const handleBeforeCommit = async (
    dryRun: DryRunResponse<PrestasiNormalizedRow, PrestasiImportDryRunMeta>,
  ): Promise<{ success: boolean; message?: string }> => {
    const meta = dryRun.meta;
    const unresolved = meta?.unresolvedCategories ?? [];
    if (unresolved.length === 0) {
      resolvedMappingRef.current = {};
      return { success: true };
    }

    const nextMapping: Record<string, ResolvedCategoryMappingEntry> = {};
    const categoriesToCreate: CategoryToCreateEntry[] = [];

    for (const item of unresolved) {
      const choice = resolutions[item.normalizedKey];
      if (
        !choice ||
        !meta ||
        !isCategoryResolutionComplete(choice, meta.activeCategories, true)
      ) {
        return {
          success: false,
          message: `Pilih resolusi untuk kategori "${item.rawName}" terlebih dahulu.`,
        };
      }

      if (choice.mode === "map") {
        const target = matchActiveCategory(
          choice.categoryName,
          meta.activeCategories,
        );
        if (!target) {
          return {
            success: false,
            message: `Kategori tujuan untuk "${item.rawName}" tidak ditemukan.`,
          };
        }
        const entry: ResolvedCategoryMappingEntry = {
          nama: target.nama,
          warna: target.warna,
        };
        nextMapping[item.rawName] = entry;
        nextMapping[item.normalizedKey] = entry;
      } else if (choice.mode === "empty") {
        const entry: ResolvedCategoryMappingEntry = {
          nama: null,
          warna: null,
        };
        nextMapping[item.rawName] = entry;
        nextMapping[item.normalizedKey] = entry;
      } else {
        categoriesToCreate.push({
          rawName: item.rawName,
          normalizedKey: item.normalizedKey,
          nama: choice.nama.trim(),
          color_token: choice.color_token,
        });
      }
    }

    if (categoriesToCreate.length > 0) {
      const prepRes = await prepareImportPrestasiCategoriesAction({
        categoriesToCreate: categoriesToCreate.map((entry) => ({
          rawName: entry.rawName,
          nama: entry.nama,
          color_token: entry.color_token,
        })),
      });

      if (!prepRes.success || !prepRes.resolvedMap) {
        return {
          success: false,
          message:
            prepRes.message || "Gagal menyiapkan kategori baru sebelum import.",
        };
      }

      for (const entry of categoriesToCreate) {
        const created =
          prepRes.resolvedMap[entry.rawName] ??
          prepRes.resolvedMap[entry.normalizedKey];
        if (!created) {
          return {
            success: false,
            message: `Kategori "${entry.nama}" gagal dipetakan setelah pembuatan.`,
          };
        }
        nextMapping[entry.rawName] = created;
        nextMapping[entry.normalizedKey] = created;
      }
    }

    resolvedMappingRef.current = nextMapping;
    return { success: true };
  };

  const handleCommitChunk = async (payload: {
    duplicateStrategy: DuplicateStrategy;
    importSessionId: string;
    chunkIndex: number;
    totalChunks: number;
    rows: Array<{ rowNumber: number; raw: Record<string, unknown> }>;
  }) => {
    const hasMapping = Object.keys(resolvedMappingRef.current).length > 0;
    return commitImportPrestasiBatchAction({
      duplicateStrategy: payload.duplicateStrategy,
      importSessionId: payload.importSessionId,
      chunkIndex: payload.chunkIndex,
      totalChunks: payload.totalChunks,
      rows: payload.rows,
      categoryMapping: hasMapping ? resolvedMappingRef.current : undefined,
    });
  };

  const renderPreviewMeta = (
    meta: PrestasiImportDryRunMeta,
    ctx: { disabled: boolean },
  ) => (
    <CategoryResolutionCard
      modul="prestasi"
      unresolvedCategories={meta.unresolvedCategories}
      activeCategories={meta.activeCategories}
      resolutions={resolutions}
      allowEmpty={true}
      showColorPicker={false}
      disabled={ctx.disabled}
      onChangeResolution={handleResolutionChange}
    />
  );

  const renderPreviewRowCells = (
    row: DryRunRowResult<PrestasiNormalizedRow>,
  ) => (
    <>
      <TableCell className="whitespace-nowrap font-mono text-xs tabular-nums text-foreground">
        {row.data.tahun || "-"}
      </TableCell>
      <TableCell className="min-w-[180px]">
        <p className="font-medium text-foreground">
          {row.data.nama_prestasi || "-"}
        </p>
        {row.data.deskripsi ? (
          <p className="line-clamp-1 text-[11px] text-muted-foreground">
            {row.data.deskripsi}
          </p>
        ) : null}
      </TableCell>
      <TableCell className="whitespace-nowrap text-xs text-foreground">
        {row.data.tingkat || "-"}
      </TableCell>
      <TableCell className="min-w-[140px] text-xs text-foreground">
        {row.data.nama_siswa || "-"}
      </TableCell>
      <TableCell className="whitespace-nowrap text-xs">
        <span
          className={
            row.data.kategori ? "text-foreground" : "text-muted-foreground"
          }
        >
          {row.data.kategori || "-"}
        </span>
      </TableCell>
    </>
  );

  const handleComplete = () => {
    router.push("/admin/akademik/prestasi");
    router.refresh();
  };

  return (
    <BulkImportWizard<PrestasiNormalizedRow, PrestasiImportDryRunMeta>
      config={PRESTASI_IMPORT_CONFIG}
      previewColumns={PREVIEW_COLUMNS}
      renderPreviewMeta={renderPreviewMeta}
      canStartCommit={handleCanStartCommit}
      onDryRun={handleDryRun}
      onBeforeCommit={handleBeforeCommit}
      onCommitChunk={handleCommitChunk}
      renderPreviewRowCells={renderPreviewRowCells}
      onComplete={handleComplete}
    />
  );
}
