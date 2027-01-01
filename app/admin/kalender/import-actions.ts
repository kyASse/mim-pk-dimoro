'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireAdminSession } from '@/lib/auth/guard';
import { recordAuditLog } from '@/lib/auth/guards';
import {
  KATEGORI_ALLOWED_ROLES,
  KATEGORI_COLOR_TOKEN_KEYS,
  type KategoriColorToken,
} from '@/lib/constants/kategori';
import {
  KALENDER_IMPORT_CONFIG,
  applyKalenderInFileDeduplication,
  buildKalenderDuplicateKey,
  normalizeAndValidateKalenderRow,
  type KalenderImportDryRunMeta,
  type KalenderNormalizedRow,
} from '@/lib/import/adapters/kalender';
import {
  buildCategoryLookupMap,
  collectUnresolvedCategories,
  matchActiveCategory,
  normalizeCategoryMatchKey,
  type ActiveCategoryMatchCandidate,
  type ResolvedCategoryMappingEntry,
} from '@/lib/import/category-resolution';
import {
  prepareImportCategoriesForModul,
  type CategoryToCreateInput,
  type PrepareImportCategoriesResult,
} from '@/lib/import/server-category-prepare';
import type {
  BatchCommitChunkResult,
  BatchCommitRowFailure,
  DryRunResponse,
  DryRunRowResult,
  DuplicateStrategy,
} from '@/lib/import/types';
import { createAdminClient } from '@/lib/supabase/admin';
import { isKategoriActive } from '@/lib/utils/kategori';

type AdminSupabaseClient = Awaited<ReturnType<typeof createAdminClient>>;

interface DbErrorLike {
  code?: string | null;
  message?: string | null;
}

interface RawMasterKategoriRow {
  id: string;
  nama: string;
  warna?: string | null;
  color_token?: string | null;
  is_active?: boolean | null;
}

interface KalenderDbRow {
  id: number;
  judul: string;
  tanggal: string;
  tanggal_berakhir: string | null;
  waktu: string | null;
  kategori: string;
  deskripsi: string | null;
  warna: string;
}

interface KalenderInsertPayload {
  judul: string;
  tanggal: string;
  tanggal_berakhir: string | null;
  kategori: string;
  warna: string;
  waktu: string | null;
  deskripsi: string | null;
}

interface KalenderUpdatePayload {
  kategori: string;
  warna: string;
  waktu?: string;
  deskripsi?: string;
}

const MAX_DRY_RUN_ROWS = KALENDER_IMPORT_CONFIG.maxRows ?? 2000;
const MAX_COMMIT_CHUNK_ROWS = 100;
const DB_LOOKUP_DATE_CHUNK_SIZE = 100;
const DEFAULT_KALENDER_COLOR = '#3b82f6';
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
const KALENDER_SELECT_COLUMNS =
  'id, judul, tanggal, tanggal_berakhir, waktu, kategori, deskripsi, warna';
const MASTER_KATEGORI_SELECT_COLUMNS =
  'id, nama, warna, color_token, is_active';

const rawImportRowSchema = z.object({
  rowNumber: z.number().int().min(1, 'Nomor baris tidak valid.'),
  raw: z.record(z.string(), z.unknown()),
});

const dryRunImportKalenderInputSchema = z.object({
  rows: z
    .array(rawImportRowSchema)
    .min(1, 'Minimal 1 baris data diperlukan untuk pratinjau.')
    .max(MAX_DRY_RUN_ROWS, `Maksimal ${MAX_DRY_RUN_ROWS} baris per proses import.`),
});

const prepareImportKalenderCategoriesInputSchema = z.object({
  categoriesToCreate: z
    .array(
      z.object({
        rawName: z.string().trim().min(1, 'Nama kategori asal wajib diisi.'),
        nama: z.string().trim().min(1, 'Nama kategori wajib diisi.'),
        color_token: z.enum(KATEGORI_COLOR_TOKEN_KEYS).optional(),
      }),
    )
    .max(200, 'Maksimal 200 kategori per permintaan.'),
});

const categoryMappingEntrySchema = z.object({
  nama: z.string().trim().nullable(),
  warna: z.string().trim().nullable(),
});

const commitImportKalenderBatchInputSchema = z
  .object({
    duplicateStrategy: z.enum(['skip', 'update']),
    importSessionId: z
      .string()
      .trim()
      .min(1, 'ID sesi import wajib diisi.')
      .max(120),
    chunkIndex: z.number().int().min(1, 'Indeks chunk tidak valid.'),
    totalChunks: z.number().int().min(1, 'Total chunk tidak valid.'),
    rows: z
      .array(rawImportRowSchema)
      .min(1, 'Minimal 1 baris data diperlukan pada chunk.')
      .max(
        MAX_COMMIT_CHUNK_ROWS,
        `Maksimal ${MAX_COMMIT_CHUNK_ROWS} baris per batch commit.`,
      ),
    categoryMapping: z
      .record(z.string(), categoryMappingEntrySchema)
      .optional(),
  })
  .refine((data) => data.totalChunks >= data.chunkIndex, {
    message: 'totalChunks harus lebih besar atau sama dengan chunkIndex.',
  });

function extractErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function resolveColorToken(token?: string | null): KategoriColorToken {
  const normalized = token?.trim().toLowerCase() ?? '';
  if ((KATEGORI_COLOR_TOKEN_KEYS as readonly string[]).includes(normalized)) {
    return normalized as KategoriColorToken;
  }
  return 'slate';
}

function resolveValidHexColor(rawWarna?: string | null): string {
  const trimmed = rawWarna?.trim() ?? '';
  return HEX_COLOR_REGEX.test(trimmed) ? trimmed : DEFAULT_KALENDER_COLOR;
}

function formatDbMutationError(error: DbErrorLike, fallback: string): string {
  if (error.code === '23505') {
    return `Konflik data unik (23505): ${error.message || 'Data sudah ada di database.'}`;
  }
  return error.message || fallback;
}

function getRowIdentifier(row: DryRunRowResult<KalenderNormalizedRow>): string {
  return row.data.judul || `Baris #${row.rowNumber}`;
}

function revalidateKalenderRoutes(): void {
  revalidatePath('/admin/kalender');
  revalidatePath('/kalender-akademik');
  revalidatePath('/kalender-akademik/cetak');
}

async function fetchKalenderCategories(
  admin: AdminSupabaseClient,
): Promise<{
  allCategories: ActiveCategoryMatchCandidate[];
  activeCategories: ActiveCategoryMatchCandidate[];
}> {
  const { data, error } = await admin
    .from('master_kategori')
    .select(MASTER_KATEGORI_SELECT_COLUMNS)
    .eq('modul', 'kalender');

  if (error) {
    throw new Error(error.message || 'Gagal memuat daftar kategori kalender.');
  }

  const allCategories: ActiveCategoryMatchCandidate[] = (
    (data ?? []) as RawMasterKategoriRow[]
  ).map((row) => ({
    id: row.id,
    nama: row.nama,
    warna: resolveValidHexColor(row.warna),
    color_token: resolveColorToken(row.color_token),
    is_active: isKategoriActive(row),
  }));

  const activeCategories = allCategories.filter((cat) => cat.is_active);
  return { allCategories, activeCategories };
}

async function fetchKalenderCandidatesByDate(
  admin: AdminSupabaseClient,
  rows: DryRunRowResult<KalenderNormalizedRow>[],
): Promise<Map<string, KalenderDbRow[]>> {
  const dateSet = new Set<string>();
  for (const row of rows) {
    if (row.status === 'error' || !row.data.tanggal) continue;
    dateSet.add(row.data.tanggal);
  }

  const byKey = new Map<string, KalenderDbRow[]>();
  const uniqueDates = Array.from(dateSet);

  for (const dateChunk of chunkArray(uniqueDates, DB_LOOKUP_DATE_CHUNK_SIZE)) {
    const { data, error } = await admin
      .from('kalender_akademik')
      .select(KALENDER_SELECT_COLUMNS)
      .in('tanggal', dateChunk);

    if (error) {
      throw new Error(
        error.message || 'Gagal memeriksa duplikasi kegiatan di database.',
      );
    }

    for (const item of (data ?? []) as KalenderDbRow[]) {
      const key = buildKalenderDuplicateKey({
        judul: item.judul,
        tanggal: item.tanggal,
        tanggal_berakhir: item.tanggal_berakhir ?? null,
      });
      const existingList = byKey.get(key);
      if (existingList) {
        existingList.push(item);
      } else {
        byKey.set(key, [item]);
      }
    }
  }

  return byKey;
}

function resolveCommitCategory(
  rawKategori: string,
  lookupMap: Map<string, ResolvedCategoryMappingEntry>,
  activeCategories: ActiveCategoryMatchCandidate[],
): { nama: string; warna: string } | null {
  const normalizedKey = normalizeCategoryMatchKey(rawKategori);
  const mappedEntry = normalizedKey ? lookupMap.get(normalizedKey) : undefined;

  if (mappedEntry !== undefined) {
    const mappedName = mappedEntry.nama?.trim() ?? '';
    if (!mappedName) {
      return null;
    }
    const matchedActive = matchActiveCategory(mappedName, activeCategories);
    if (!matchedActive) {
      return null;
    }
    return {
      nama: matchedActive.nama,
      warna: resolveValidHexColor(matchedActive.warna),
    };
  }

  const matchedDirect = matchActiveCategory(rawKategori, activeCategories);
  if (!matchedDirect) {
    return null;
  }

  return {
    nama: matchedDirect.nama,
    warna: resolveValidHexColor(matchedDirect.warna),
  };
}

/**
 * Performs server-side normalization, in-file deduplication, category matching,
 * and chunked DB duplicate checks for Kalender Akademik bulk import.
 */
export async function dryRunImportKalenderAction(input: {
  rows: Array<{ rowNumber: number; raw: Record<string, unknown> }>;
}): Promise<{
  success: boolean;
  message?: string;
  result?: DryRunResponse<KalenderNormalizedRow, KalenderImportDryRunMeta>;
}> {
  try {
    await requireAdminSession(KATEGORI_ALLOWED_ROLES);

    const parsed = dryRunImportKalenderInputSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        message:
          parsed.error.issues[0]?.message ||
          'Data pratinjau import kalender tidak valid.',
      };
    }

    const admin = await createAdminClient();
    const { allCategories, activeCategories } =
      await fetchKalenderCategories(admin);

    const normalizedRows = parsed.data.rows.map(({ rowNumber, raw }) =>
      normalizeAndValidateKalenderRow(rowNumber, raw),
    );
    const inFileDeduped = applyKalenderInFileDeduplication(normalizedRows);

    const unresolvedRawNames: string[] = [];
    const categoryAnnotatedRows = inFileDeduped.map((row) => {
      if (row.status === 'error') return row;

      const matched = matchActiveCategory(row.data.kategori, activeCategories);
      if (matched) {
        return {
          ...row,
          data: {
            ...row.data,
            kategori: matched.nama,
          },
        };
      }

      unresolvedRawNames.push(row.data.kategori);
      const isArchived = allCategories.some(
        (cat) =>
          !cat.is_active &&
          normalizeCategoryMatchKey(cat.nama) ===
            normalizeCategoryMatchKey(row.data.kategori),
      );
      return {
        ...row,
        warnings: [
          ...row.warnings,
          isArchived
            ? `Kategori "${row.data.kategori}" sudah ada dalam status arsip di Master Kategori.`
            : `Kategori "${row.data.kategori}" belum terdaftar aktif di Master Kategori.`,
        ],
      };
    });

    const unresolvedCategories = collectUnresolvedCategories(
      unresolvedRawNames,
      allCategories,
    );

    const dbCandidatesByKey = await fetchKalenderCandidatesByDate(
      admin,
      categoryAnnotatedRows,
    );

    const finalRows = categoryAnnotatedRows.map((row) => {
      if (row.status === 'error') return row;

      const key = buildKalenderDuplicateKey(row.data);
      const matches = dbCandidatesByKey.get(key) ?? [];
      if (matches.length === 0) return row;

      if (matches.length === 1) {
        return {
          ...row,
          status: 'duplicate' as const,
          existingId: String(matches[0].id),
          duplicateKey: key,
          duplicateReason: `Kegiatan "${matches[0].judul}" pada tanggal ${matches[0].tanggal} sudah terdaftar di database.`,
        };
      }

      return {
        ...row,
        status: 'duplicate' as const,
        existingId: undefined,
        duplicateKey: key,
        duplicateReason: `Ditemukan ${matches.length} kegiatan identik di database.`,
        warnings: [
          ...row.warnings,
          'Ditemukan lebih dari 1 kegiatan identik di database; baris ini akan dilewati saat mode Perbarui.',
        ],
      };
    });

    let valid = 0;
    let duplicate = 0;
    let error = 0;
    for (const row of finalRows) {
      if (row.status === 'valid') valid += 1;
      else if (row.status === 'duplicate') duplicate += 1;
      else error += 1;
    }

    return {
      success: true,
      result: {
        rows: finalRows,
        summary: {
          total: finalRows.length,
          valid,
          duplicate,
          error,
        },
        meta: {
          activeCategories,
          unresolvedCategories,
        },
      },
    };
  } catch (err: unknown) {
    return {
      success: false,
      message: extractErrorMessage(
        err,
        'Gagal menjalankan pratinjau import kalender akademik.',
      ),
    };
  }
}

/**
 * Atomically validates and creates missing `master_kategori` rows for the `kalender` module.
 */
export async function prepareImportKalenderCategoriesAction(input: {
  categoriesToCreate: CategoryToCreateInput[];
}): Promise<PrepareImportCategoriesResult> {
  try {
    const ctx = await requireAdminSession(KATEGORI_ALLOWED_ROLES);

    const parsed = prepareImportKalenderCategoriesInputSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        message:
          parsed.error.issues[0]?.message ||
          'Daftar kategori yang akan dibuat tidak valid.',
      };
    }

    const admin = await createAdminClient();
    return await prepareImportCategoriesForModul(
      admin,
      ctx.user.id,
      'kalender',
      parsed.data.categoriesToCreate,
    );
  } catch (err: unknown) {
    return {
      success: false,
      message: extractErrorMessage(
        err,
        'Gagal menyiapkan kategori untuk import kalender akademik.',
      ),
    };
  }
}

/**
 * Commits a single chunk (1..100 rows) of Kalender Akademik import records.
 * Re-validates categories against active server `master_kategori`, resolves `warna` strictly
 * on the server with `#3b82f6` fallback, blocks in-chunk duplicates, skips multi-match DB rows,
 * and logs a `CUSTOM` `BULK_IMPORT` audit entry.
 */
export async function commitImportKalenderBatchAction(input: {
  duplicateStrategy: DuplicateStrategy;
  importSessionId: string;
  chunkIndex: number;
  totalChunks: number;
  rows: Array<{ rowNumber: number; raw: Record<string, unknown> }>;
  categoryMapping?: Record<string, ResolvedCategoryMappingEntry>;
}): Promise<{
  success: boolean;
  message?: string;
  result?: BatchCommitChunkResult;
}> {
  try {
    const ctx = await requireAdminSession(KATEGORI_ALLOWED_ROLES);

    const parsed = commitImportKalenderBatchInputSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        message:
          parsed.error.issues[0]?.message ||
          'Payload batch import kalender tidak valid.',
      };
    }

    const {
      duplicateStrategy,
      importSessionId,
      chunkIndex,
      totalChunks,
      rows: rawRows,
      categoryMapping,
    } = parsed.data;

    const admin = await createAdminClient();
    const { activeCategories } = await fetchKalenderCategories(admin);
    const categoryLookupMap = buildCategoryLookupMap(categoryMapping);

    const normalizedRows = rawRows.map(({ rowNumber, raw }) =>
      normalizeAndValidateKalenderRow(rowNumber, raw),
    );
    const inChunkDeduped = applyKalenderInFileDeduplication(normalizedRows);
    const dbCandidatesByKey = await fetchKalenderCandidatesByDate(
      admin,
      inChunkDeduped,
    );

    let inserted = 0;
    let updated = 0;
    let skipped = 0;
    const failedRows: BatchCommitRowFailure[] = [];

    for (const row of inChunkDeduped) {
      const identifier = getRowIdentifier(row);

      if (row.status === 'error') {
        failedRows.push({
          rowNumber: row.rowNumber,
          identifier,
          reason: row.errors.join('; ') || 'Data baris tidak valid.',
          rawSnapshot: row.rawSnapshot,
        });
        continue;
      }

      const resolvedCategory = resolveCommitCategory(
        row.data.kategori,
        categoryLookupMap,
        activeCategories,
      );
      if (!resolvedCategory) {
        failedRows.push({
          rowNumber: row.rowNumber,
          identifier,
          reason: `Kategori "${row.data.kategori}" belum terdaftar aktif di Master Kategori.`,
          rawSnapshot: row.rawSnapshot,
        });
        continue;
      }

      const key = buildKalenderDuplicateKey(row.data);
      const matches = dbCandidatesByKey.get(key) ?? [];

      if (matches.length > 1) {
        skipped += 1;
        continue;
      }

      if (matches.length === 1) {
        if (duplicateStrategy === 'skip') {
          skipped += 1;
          continue;
        }

        const updatePayload: KalenderUpdatePayload = {
          kategori: resolvedCategory.nama,
          warna: resolvedCategory.warna,
        };
        if (row.data.waktu !== null && row.data.waktu !== '') {
          updatePayload.waktu = row.data.waktu;
        }
        if (row.data.deskripsi !== null && row.data.deskripsi !== '') {
          updatePayload.deskripsi = row.data.deskripsi;
        }

        try {
          const { data: updatedRow, error: updateError } = await admin
            .from('kalender_akademik')
            .update(updatePayload)
            .eq('id', matches[0].id)
            .select('id')
            .maybeSingle();

          if (updateError) {
            failedRows.push({
              rowNumber: row.rowNumber,
              identifier,
              reason: formatDbMutationError(
                updateError,
                'Gagal memperbarui kegiatan kalender.',
              ),
              rawSnapshot: row.rawSnapshot,
            });
            continue;
          }

          if (!updatedRow) {
            failedRows.push({
              rowNumber: row.rowNumber,
              identifier,
              reason: 'Data kegiatan eksisting tidak ditemukan saat pembaruan.',
              rawSnapshot: row.rawSnapshot,
            });
            continue;
          }

          updated += 1;
        } catch (err: unknown) {
          failedRows.push({
            rowNumber: row.rowNumber,
            identifier,
            reason: extractErrorMessage(
              err,
              'Gagal memperbarui kegiatan kalender.',
            ),
            rawSnapshot: row.rawSnapshot,
          });
        }
        continue;
      }

      const insertPayload: KalenderInsertPayload = {
        judul: row.data.judul,
        tanggal: row.data.tanggal,
        tanggal_berakhir: row.data.tanggal_berakhir,
        kategori: resolvedCategory.nama,
        warna: resolvedCategory.warna,
        waktu: row.data.waktu,
        deskripsi: row.data.deskripsi,
      };

      try {
        const { error: insertError } = await admin
          .from('kalender_akademik')
          .insert(insertPayload)
          .select(KALENDER_SELECT_COLUMNS)
          .single();

        if (insertError) {
          failedRows.push({
            rowNumber: row.rowNumber,
            identifier,
            reason: formatDbMutationError(
              insertError,
              'Gagal menyimpan kegiatan kalender.',
            ),
            rawSnapshot: row.rawSnapshot,
          });
          continue;
        }

        inserted += 1;
      } catch (err: unknown) {
        failedRows.push({
          rowNumber: row.rowNumber,
          identifier,
          reason: extractErrorMessage(
            err,
            'Gagal menyimpan kegiatan kalender.',
          ),
          rawSnapshot: row.rawSnapshot,
        });
      }
    }

    try {
      await recordAuditLog(admin, {
        userId: ctx.user.id,
        tableName: 'kalender_akademik',
        action: 'CUSTOM',
        recordId: importSessionId,
        oldData: null,
        newData: {
          event: 'BULK_IMPORT',
          importSessionId,
          chunkIndex,
          totalChunks,
          duplicateStrategy,
          inserted,
          updated,
          skipped,
          failedCount: failedRows.length,
        },
      });
    } catch {
      // Audit log failure must not fail committed batch result.
    }

    if (chunkIndex === totalChunks || inserted > 0 || updated > 0) {
      revalidateKalenderRoutes();
    }

    return {
      success: true,
      result: {
        inserted,
        updated,
        skipped,
        failedRows,
      },
    };
  } catch (err: unknown) {
    return {
      success: false,
      message: extractErrorMessage(
        err,
        'Gagal memproses batch import kalender akademik.',
      ),
    };
  }
}
