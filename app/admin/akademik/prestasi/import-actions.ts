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
  PRESTASI_IMPORT_CONFIG,
  applyPrestasiInFileDeduplication,
  buildPrestasiDuplicateKey,
  normalizeAndValidatePrestasiRow,
  type PrestasiImportDryRunMeta,
  type PrestasiNormalizedRow,
} from '@/lib/import/adapters/prestasi';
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

interface PrestasiDbRow {
  id: number;
  tahun: number;
  nama_prestasi: string;
  tingkat: string;
  nama_siswa: string;
  kategori: string | null;
  deskripsi: string | null;
}

interface PrestasiInsertPayload {
  tahun: number;
  nama_prestasi: string;
  tingkat: string;
  nama_siswa: string;
  kategori: string | null;
  deskripsi: string | null;
}

interface PrestasiUpdatePayload {
  tingkat: string;
  kategori?: string;
  deskripsi?: string;
}

type CommitCategoryResult =
  | { ok: true; value: string | null }
  | { ok: false; reason: string };

const MAX_DRY_RUN_ROWS = PRESTASI_IMPORT_CONFIG.maxRows ?? 2000;
const MAX_COMMIT_CHUNK_ROWS = 100;
const DB_LOOKUP_YEAR_CHUNK_SIZE = 100;
const DEFAULT_KATEGORI_COLOR = '#64748b';
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
const PRESTASI_SELECT_COLUMNS =
  'id, tahun, nama_prestasi, tingkat, nama_siswa, kategori, deskripsi';
const MASTER_KATEGORI_SELECT_COLUMNS =
  'id, nama, warna, color_token, is_active';

const rawImportRowSchema = z.object({
  rowNumber: z.number().int().min(1, 'Nomor baris tidak valid.'),
  raw: z.record(z.string(), z.unknown()),
});

const dryRunImportPrestasiInputSchema = z.object({
  rows: z
    .array(rawImportRowSchema)
    .min(1, 'Minimal 1 baris data diperlukan untuk pratinjau.')
    .max(
      MAX_DRY_RUN_ROWS,
      `Maksimal ${MAX_DRY_RUN_ROWS} baris per proses import.`,
    ),
});

const prepareImportPrestasiCategoriesInputSchema = z.object({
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

const commitImportPrestasiBatchInputSchema = z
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
  return HEX_COLOR_REGEX.test(trimmed) ? trimmed : DEFAULT_KATEGORI_COLOR;
}

function formatDbMutationError(error: DbErrorLike, fallback: string): string {
  if (error.code === '23505') {
    return `Konflik data unik (23505): ${error.message || 'Data sudah ada di database.'}`;
  }
  return error.message || fallback;
}

function getRowIdentifier(row: DryRunRowResult<PrestasiNormalizedRow>): string {
  return row.data.nama_prestasi || `Baris #${row.rowNumber}`;
}

function revalidatePrestasiRoutes(): void {
  revalidatePath('/admin/akademik');
  revalidatePath('/admin/akademik/prestasi');
  revalidatePath('/tentang-kami');
}

async function fetchPrestasiCategories(admin: AdminSupabaseClient): Promise<{
  allCategories: ActiveCategoryMatchCandidate[];
  activeCategories: ActiveCategoryMatchCandidate[];
}> {
  const { data, error } = await admin
    .from('master_kategori')
    .select(MASTER_KATEGORI_SELECT_COLUMNS)
    .eq('modul', 'prestasi');

  if (error) {
    throw new Error(error.message || 'Gagal memuat daftar kategori prestasi.');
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

async function fetchPrestasiCandidatesByYear(
  admin: AdminSupabaseClient,
  rows: DryRunRowResult<PrestasiNormalizedRow>[],
): Promise<Map<string, PrestasiDbRow[]>> {
  const yearSet = new Set<number>();
  for (const row of rows) {
    if (row.status === 'error' || !row.data.tahun) continue;
    yearSet.add(row.data.tahun);
  }

  const byKey = new Map<string, PrestasiDbRow[]>();
  const uniqueYears = Array.from(yearSet);

  for (const yearChunk of chunkArray(uniqueYears, DB_LOOKUP_YEAR_CHUNK_SIZE)) {
    const { data, error } = await admin
      .from('prestasi')
      .select(PRESTASI_SELECT_COLUMNS)
      .in('tahun', yearChunk);

    if (error) {
      throw new Error(
        error.message || 'Gagal memeriksa duplikasi prestasi di database.',
      );
    }

    for (const item of (data ?? []) as PrestasiDbRow[]) {
      const key = buildPrestasiDuplicateKey({
        tahun: item.tahun,
        nama_prestasi: item.nama_prestasi,
        nama_siswa: item.nama_siswa,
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

function resolveCommitOptionalCategory(
  rawKategori: string | null,
  lookupMap: Map<string, ResolvedCategoryMappingEntry>,
  activeCategories: ActiveCategoryMatchCandidate[],
): CommitCategoryResult {
  if (rawKategori === null) {
    return { ok: true, value: null };
  }

  const normalizedKey = normalizeCategoryMatchKey(rawKategori);
  const mappedEntry = normalizedKey ? lookupMap.get(normalizedKey) : undefined;

  if (mappedEntry !== undefined) {
    const mappedName = mappedEntry.nama?.trim() ?? '';
    if (!mappedName) {
      return { ok: true, value: null };
    }
    const matchedActive = matchActiveCategory(mappedName, activeCategories);
    if (!matchedActive) {
      return {
        ok: false,
        reason: `Kategori "${rawKategori}" belum terdaftar aktif di Master Kategori.`,
      };
    }
    return { ok: true, value: matchedActive.nama };
  }

  const matchedDirect = matchActiveCategory(rawKategori, activeCategories);
  if (!matchedDirect) {
    return {
      ok: false,
      reason: `Kategori "${rawKategori}" belum terdaftar aktif di Master Kategori.`,
    };
  }

  return { ok: true, value: matchedDirect.nama };
}

/**
 * Performs server-side normalization, in-file deduplication, optional category matching,
 * and chunked DB duplicate checks for Prestasi Siswa bulk import.
 */
export async function dryRunImportPrestasiAction(input: {
  rows: Array<{ rowNumber: number; raw: Record<string, unknown> }>;
}): Promise<{
  success: boolean;
  message?: string;
  result?: DryRunResponse<PrestasiNormalizedRow, PrestasiImportDryRunMeta>;
}> {
  try {
    await requireAdminSession(KATEGORI_ALLOWED_ROLES);

    const parsed = dryRunImportPrestasiInputSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        message:
          parsed.error.issues[0]?.message ||
          'Data pratinjau import prestasi tidak valid.',
      };
    }

    const admin = await createAdminClient();
    const { allCategories, activeCategories } =
      await fetchPrestasiCategories(admin);

    const currentYear = new Date().getFullYear();
    const normalizedRows = parsed.data.rows.map(({ rowNumber, raw }) =>
      normalizeAndValidatePrestasiRow(rowNumber, raw, { currentYear }),
    );
    const inFileDeduped = applyPrestasiInFileDeduplication(normalizedRows);

    const unresolvedRawNames: string[] = [];
    const categoryAnnotatedRows = inFileDeduped.map((row) => {
      if (row.status === 'error' || row.data.kategori === null) {
        return row;
      }

      const rawKategori = row.data.kategori;
      const matched = matchActiveCategory(rawKategori, activeCategories);
      if (matched) {
        return {
          ...row,
          data: {
            ...row.data,
            kategori: matched.nama,
          },
        };
      }

      unresolvedRawNames.push(rawKategori);
      const isArchived = allCategories.some(
        (cat) =>
          !cat.is_active &&
          normalizeCategoryMatchKey(cat.nama) ===
            normalizeCategoryMatchKey(rawKategori),
      );
      return {
        ...row,
        warnings: [
          ...row.warnings,
          isArchived
            ? `Kategori "${rawKategori}" sudah ada dalam status arsip di Master Kategori.`
            : `Kategori "${rawKategori}" belum terdaftar aktif di Master Kategori.`,
        ],
      };
    });

    const unresolvedCategories = collectUnresolvedCategories(
      unresolvedRawNames,
      allCategories,
    );

    const dbCandidatesByKey = await fetchPrestasiCandidatesByYear(
      admin,
      categoryAnnotatedRows,
    );

    const finalRows = categoryAnnotatedRows.map((row) => {
      if (row.status === 'error') return row;

      const key = buildPrestasiDuplicateKey(row.data);
      const matches = dbCandidatesByKey.get(key) ?? [];
      if (matches.length === 0) return row;

      if (matches.length === 1) {
        return {
          ...row,
          status: 'duplicate' as const,
          existingId: String(matches[0].id),
          duplicateKey: key,
          duplicateReason: `Prestasi "${matches[0].nama_prestasi}" oleh ${matches[0].nama_siswa} (${matches[0].tahun}) sudah terdaftar di database.`,
        };
      }

      return {
        ...row,
        status: 'duplicate' as const,
        existingId: undefined,
        duplicateKey: key,
        duplicateReason: `Ditemukan ${matches.length} prestasi identik di database.`,
        warnings: [
          ...row.warnings,
          'Ditemukan lebih dari 1 prestasi identik di database; baris ini akan dilewati saat mode Perbarui.',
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
        'Gagal menjalankan pratinjau import prestasi siswa.',
      ),
    };
  }
}

/**
 * Atomically validates and creates missing `master_kategori` rows for the `prestasi` module.
 */
export async function prepareImportPrestasiCategoriesAction(input: {
  categoriesToCreate: CategoryToCreateInput[];
}): Promise<PrepareImportCategoriesResult> {
  try {
    const ctx = await requireAdminSession(KATEGORI_ALLOWED_ROLES);

    const parsed = prepareImportPrestasiCategoriesInputSchema.safeParse(input);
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
      'prestasi',
      parsed.data.categoriesToCreate,
    );
  } catch (err: unknown) {
    return {
      success: false,
      message: extractErrorMessage(
        err,
        'Gagal menyiapkan kategori untuk import prestasi siswa.',
      ),
    };
  }
}

/**
 * Commits a single chunk (1..100 rows) of Prestasi Siswa import records.
 * Re-validates non-empty categories against active server `master_kategori` (allows blank or
 * explicitly empty-mapped categories as `null`), blocks in-chunk duplicates, skips multi-match
 * DB rows, NEVER writes `dokumentasi_url`, and logs a `CUSTOM` `BULK_IMPORT` audit entry.
 */
export async function commitImportPrestasiBatchAction(input: {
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

    const parsed = commitImportPrestasiBatchInputSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        message:
          parsed.error.issues[0]?.message ||
          'Payload batch import prestasi tidak valid.',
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
    const { activeCategories } = await fetchPrestasiCategories(admin);
    const categoryLookupMap = buildCategoryLookupMap(categoryMapping);

    const currentYear = new Date().getFullYear();
    const normalizedRows = rawRows.map(({ rowNumber, raw }) =>
      normalizeAndValidatePrestasiRow(rowNumber, raw, { currentYear }),
    );
    const inChunkDeduped = applyPrestasiInFileDeduplication(normalizedRows);
    const dbCandidatesByKey = await fetchPrestasiCandidatesByYear(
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

      const categoryResult = resolveCommitOptionalCategory(
        row.data.kategori,
        categoryLookupMap,
        activeCategories,
      );
      if (!categoryResult.ok) {
        failedRows.push({
          rowNumber: row.rowNumber,
          identifier,
          reason: categoryResult.reason,
          rawSnapshot: row.rawSnapshot,
        });
        continue;
      }

      const resolvedKategori = categoryResult.value;
      const key = buildPrestasiDuplicateKey(row.data);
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

        const updatePayload: PrestasiUpdatePayload = {
          tingkat: row.data.tingkat,
        };
        if (resolvedKategori !== null && resolvedKategori !== '') {
          updatePayload.kategori = resolvedKategori;
        }
        if (row.data.deskripsi !== null && row.data.deskripsi !== '') {
          updatePayload.deskripsi = row.data.deskripsi;
        }

        try {
          const { data: updatedRow, error: updateError } = await admin
            .from('prestasi')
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
                'Gagal memperbarui data prestasi.',
              ),
              rawSnapshot: row.rawSnapshot,
            });
            continue;
          }

          if (!updatedRow) {
            failedRows.push({
              rowNumber: row.rowNumber,
              identifier,
              reason: 'Data prestasi eksisting tidak ditemukan saat pembaruan.',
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
              'Gagal memperbarui data prestasi.',
            ),
            rawSnapshot: row.rawSnapshot,
          });
        }
        continue;
      }

      const insertPayload: PrestasiInsertPayload = {
        tahun: row.data.tahun,
        nama_prestasi: row.data.nama_prestasi,
        tingkat: row.data.tingkat,
        nama_siswa: row.data.nama_siswa,
        kategori: resolvedKategori,
        deskripsi: row.data.deskripsi,
      };

      try {
        const { error: insertError } = await admin
          .from('prestasi')
          .insert(insertPayload)
          .select(PRESTASI_SELECT_COLUMNS)
          .single();

        if (insertError) {
          failedRows.push({
            rowNumber: row.rowNumber,
            identifier,
            reason: formatDbMutationError(
              insertError,
              'Gagal menyimpan data prestasi.',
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
          reason: extractErrorMessage(err, 'Gagal menyimpan data prestasi.'),
          rawSnapshot: row.rawSnapshot,
        });
      }
    }

    try {
      await recordAuditLog(admin, {
        userId: ctx.user.id,
        tableName: 'prestasi',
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
      revalidatePrestasiRoutes();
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
        'Gagal memproses batch import prestasi siswa.',
      ),
    };
  }
}
