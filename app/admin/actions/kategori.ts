'use server';

import { revalidatePath } from 'next/cache';
import { requireAdminSession } from '@/lib/auth/guard';
import { recordAuditLog } from '@/lib/auth/guards';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  KATEGORI_ALLOWED_ROLES,
  KATEGORI_COLOR_TOKENS,
  KATEGORI_COLOR_TOKEN_KEYS,
  MODUL_TABLE_MAP,
  type KategoriColorToken,
  type KategoriModul,
} from '@/lib/constants/kategori';
import { getCategoriesByModul } from '@/lib/services/kategori';
import {
  isKategoriActive,
  slugifyKategori,
  type MasterKategoriRecord,
} from '@/lib/utils/kategori';
import {
  createKategoriSchema,
  deleteKategoriSchema,
  kategoriModulSchema,
  toggleKategoriActiveSchema,
  updateKategoriSchema,
} from '@/lib/validations/kategori';

type AdminSupabaseClient = Awaited<ReturnType<typeof createAdminClient>>;

interface RawMasterKategoriRow {
  id: string;
  modul?: string | null;
  nama: string;
  slug?: string | null;
  warna?: string | null;
  color_token?: string | null;
  urutan?: number | null;
  is_active?: boolean | null;
  created_at?: string;
  updated_at?: string;
}

interface DbErrorLike {
  code?: string | null;
  message?: string | null;
}

const CATEGORY_SELECT_COLUMNS =
  'id, modul, nama, slug, warna, color_token, urutan, is_active, created_at, updated_at';

const DUPLICATE_CATEGORY_MESSAGE =
  'Kategori dengan nama tersebut sudah ada pada modul ini.';

function extractErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

function resolveColorToken(token?: string | null): KategoriColorToken {
  const normalized = token?.trim().toLowerCase() ?? '';
  if ((KATEGORI_COLOR_TOKEN_KEYS as readonly string[]).includes(normalized)) {
    return normalized as KategoriColorToken;
  }
  return 'slate';
}

function normalizeDbRecord(
  row: RawMasterKategoriRow,
  modul: KategoriModul,
): MasterKategoriRecord {
  const colorToken = resolveColorToken(row.color_token);
  const record: MasterKategoriRecord = {
    id: row.id,
    modul,
    nama: row.nama.trim(),
    slug: row.slug?.trim() || slugifyKategori(row.nama),
    warna: row.warna?.trim() || KATEGORI_COLOR_TOKENS[colorToken].dotColor,
    color_token: colorToken,
    urutan: typeof row.urutan === 'number' ? row.urutan : 0,
    is_active: isKategoriActive(row),
  };

  if (row.created_at !== undefined) {
    record.created_at = row.created_at;
  }
  if (row.updated_at !== undefined) {
    record.updated_at = row.updated_at;
  }

  return record;
}

function toAuditPayload(record: MasterKategoriRecord): Record<string, unknown> {
  return { ...record };
}

function revalidateModulPaths(modul: KategoriModul): void {
  for (const path of MODUL_TABLE_MAP[modul].revalidatePaths) {
    revalidatePath(path);
  }
}

function mapWriteDbError(error: DbErrorLike, fallback: string): string {
  if (error.code === '23505') {
    return DUPLICATE_CATEGORY_MESSAGE;
  }
  return error.message || fallback;
}

function buildUsedCategoryMessage(nama: string, usageCount?: number): string {
  const usageLabel =
    typeof usageCount === 'number' && Number.isFinite(usageCount)
      ? `${usageCount} data`
      : 'data lain';
  return `Kategori "${nama}" masih dipakai oleh ${usageLabel}. Nonaktifkan saja agar data lama tetap aman.`;
}

async function findCategoryByIdAndModul(
  admin: AdminSupabaseClient,
  id: string,
  modul: KategoriModul,
): Promise<{ record: MasterKategoriRecord } | { errorMessage: string }> {
  const { data, error } = await admin
    .from('master_kategori')
    .select(CATEGORY_SELECT_COLUMNS)
    .eq('id', id)
    .eq('modul', modul)
    .maybeSingle();

  if (error) {
    return { errorMessage: error.message || 'Gagal memuat kategori.' };
  }

  if (!data) {
    return { errorMessage: 'Kategori tidak ditemukan.' };
  }

  return { record: normalizeDbRecord(data as RawMasterKategoriRow, modul) };
}

/**
 * Lists categories for a module (read-only access for any authenticated admin role).
 */
export async function listCategoriesAction(
  modul: KategoriModul,
  options?: { includeInactive?: boolean; withUsageCount?: boolean },
): Promise<{ success: boolean; data?: MasterKategoriRecord[]; message?: string }> {
  try {
    await requireAdminSession();

    const parsedModul = kategoriModulSchema.safeParse(modul);
    if (!parsedModul.success) {
      return {
        success: false,
        message:
          parsedModul.error.issues[0]?.message || 'Modul kategori tidak valid.',
      };
    }

    const data = await getCategoriesByModul(parsedModul.data, options);
    return { success: true, data };
  } catch (err: unknown) {
    return {
      success: false,
      message: extractErrorMessage(err, 'Gagal memuat daftar kategori.'),
    };
  }
}

/**
 * Creates a new category in `master_kategori` (restricted to `KATEGORI_ALLOWED_ROLES`).
 */
export async function createCategoryAction(input: {
  modul: KategoriModul;
  nama: string;
  color_token?: KategoriColorToken;
  warna?: string;
  urutan?: number;
}): Promise<{ success: boolean; data?: MasterKategoriRecord; message?: string }> {
  try {
    const ctx = await requireAdminSession(KATEGORI_ALLOWED_ROLES);

    const parsed = createKategoriSchema.safeParse({
      modul: input?.modul,
      nama: input?.nama,
      color_token: input?.color_token,
      warna: input?.warna ?? undefined,
      urutan: input?.urutan,
    });
    if (!parsed.success) {
      return {
        success: false,
        message:
          parsed.error.issues[0]?.message || 'Data kategori tidak valid.',
      };
    }

    const slug = slugifyKategori(parsed.data.nama);
    const warna =
      parsed.data.warna ?? KATEGORI_COLOR_TOKENS[parsed.data.color_token].dotColor;

    const admin = await createAdminClient();
    const { data, error } = await admin
      .from('master_kategori')
      .insert({
        modul: parsed.data.modul,
        nama: parsed.data.nama,
        slug,
        color_token: parsed.data.color_token,
        warna,
        urutan: parsed.data.urutan,
        is_active: true,
      })
      .select(CATEGORY_SELECT_COLUMNS)
      .single();

    if (error || !data) {
      return {
        success: false,
        message: error
          ? mapWriteDbError(error, 'Gagal menambahkan kategori.')
          : 'Gagal menambahkan kategori.',
      };
    }

    const created = normalizeDbRecord(
      data as RawMasterKategoriRow,
      parsed.data.modul,
    );

    await recordAuditLog(admin, {
      userId: ctx.user.id,
      tableName: 'master_kategori',
      action: 'INSERT',
      recordId: created.id,
      oldData: null,
      newData: toAuditPayload(created),
    });

    revalidateModulPaths(parsed.data.modul);
    return { success: true, data: created };
  } catch (err: unknown) {
    return {
      success: false,
      message: extractErrorMessage(err, 'Gagal menambahkan kategori.'),
    };
  }
}

/**
 * Updates an existing category in `master_kategori` (restricted to `KATEGORI_ALLOWED_ROLES`).
 * Database triggers automatically sync renamed category strings to child module tables.
 */
export async function updateCategoryAction(input: {
  id: string;
  modul: KategoriModul;
  nama: string;
  color_token?: KategoriColorToken;
  warna?: string;
  urutan?: number;
}): Promise<{ success: boolean; data?: MasterKategoriRecord; message?: string }> {
  try {
    const ctx = await requireAdminSession(KATEGORI_ALLOWED_ROLES);

    const parsed = updateKategoriSchema.safeParse({
      id: input?.id,
      modul: input?.modul,
      nama: input?.nama,
      color_token: input?.color_token,
      warna: input?.warna ?? undefined,
      urutan: input?.urutan,
    });
    if (!parsed.success) {
      return {
        success: false,
        message:
          parsed.error.issues[0]?.message || 'Data kategori tidak valid.',
      };
    }

    const admin = await createAdminClient();
    const existingResult = await findCategoryByIdAndModul(
      admin,
      parsed.data.id,
      parsed.data.modul,
    );
    if ('errorMessage' in existingResult) {
      return { success: false, message: existingResult.errorMessage };
    }

    const slug = slugifyKategori(parsed.data.nama);
    const warna =
      parsed.data.warna ?? KATEGORI_COLOR_TOKENS[parsed.data.color_token].dotColor;

    const { data, error } = await admin
      .from('master_kategori')
      .update({
        nama: parsed.data.nama,
        slug,
        color_token: parsed.data.color_token,
        warna,
        urutan: parsed.data.urutan,
      })
      .eq('id', parsed.data.id)
      .eq('modul', parsed.data.modul)
      .select(CATEGORY_SELECT_COLUMNS)
      .single();

    if (error || !data) {
      return {
        success: false,
        message: error
          ? mapWriteDbError(error, 'Gagal memperbarui kategori.')
          : 'Gagal memperbarui kategori.',
      };
    }

    const updated = normalizeDbRecord(
      data as RawMasterKategoriRow,
      parsed.data.modul,
    );

    await recordAuditLog(admin, {
      userId: ctx.user.id,
      tableName: 'master_kategori',
      action: 'UPDATE',
      recordId: updated.id,
      oldData: toAuditPayload(existingResult.record),
      newData: toAuditPayload(updated),
    });

    revalidateModulPaths(parsed.data.modul);
    return { success: true, data: updated };
  } catch (err: unknown) {
    return {
      success: false,
      message: extractErrorMessage(err, 'Gagal memperbarui kategori.'),
    };
  }
}

/**
 * Toggles `is_active` for a category in `master_kategori` (restricted to `KATEGORI_ALLOWED_ROLES`).
 */
export async function toggleCategoryActiveAction(input: {
  id: string;
  modul: KategoriModul;
  is_active: boolean;
}): Promise<{ success: boolean; data?: MasterKategoriRecord; message?: string }> {
  try {
    const ctx = await requireAdminSession(KATEGORI_ALLOWED_ROLES);

    const parsed = toggleKategoriActiveSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        message:
          parsed.error.issues[0]?.message ||
          'Parameter status aktif kategori tidak valid.',
      };
    }

    const admin = await createAdminClient();
    const existingResult = await findCategoryByIdAndModul(
      admin,
      parsed.data.id,
      parsed.data.modul,
    );
    if ('errorMessage' in existingResult) {
      return { success: false, message: existingResult.errorMessage };
    }

    const { data, error } = await admin
      .from('master_kategori')
      .update({ is_active: parsed.data.is_active })
      .eq('id', parsed.data.id)
      .eq('modul', parsed.data.modul)
      .select(CATEGORY_SELECT_COLUMNS)
      .single();

    if (error || !data) {
      return {
        success: false,
        message: error?.message || 'Gagal mengubah status aktif kategori.',
      };
    }

    const updated = normalizeDbRecord(
      data as RawMasterKategoriRow,
      parsed.data.modul,
    );

    await recordAuditLog(admin, {
      userId: ctx.user.id,
      tableName: 'master_kategori',
      action: 'UPDATE',
      recordId: updated.id,
      oldData: toAuditPayload(existingResult.record),
      newData: toAuditPayload(updated),
    });

    revalidateModulPaths(parsed.data.modul);
    return { success: true, data: updated };
  } catch (err: unknown) {
    return {
      success: false,
      message: extractErrorMessage(
        err,
        'Gagal mengubah status aktif kategori.',
      ),
    };
  }
}

/**
 * Permanently deletes an unused category (restricted to `KATEGORI_ALLOWED_ROLES`).
 * Rejects deletion when any row in the target module table still references it or
 * when the `BEFORE DELETE` trigger raises Postgres error `23503`.
 */
export async function deleteCategoryAction(input: {
  id: string;
  modul: KategoriModul;
}): Promise<{ success: boolean; message?: string }> {
  try {
    const ctx = await requireAdminSession(KATEGORI_ALLOWED_ROLES);

    const parsed = deleteKategoriSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        message:
          parsed.error.issues[0]?.message ||
          'Parameter hapus kategori tidak valid.',
      };
    }

    const admin = await createAdminClient();
    const existingResult = await findCategoryByIdAndModul(
      admin,
      parsed.data.id,
      parsed.data.modul,
    );
    if ('errorMessage' in existingResult) {
      return { success: false, message: existingResult.errorMessage };
    }

    const existing = existingResult.record;

    const { data: usageRows, error: usageError } = await admin
      .from(MODUL_TABLE_MAP[parsed.data.modul].table)
      .select('kategori');

    if (usageError) {
      return {
        success: false,
        message:
          usageError.message || 'Gagal memeriksa pemakaian kategori.',
      };
    }

    const targetName = existing.nama.trim().toLowerCase();
    const usageCount = Array.isArray(usageRows)
      ? (usageRows as Array<{ kategori?: string | null }>).reduce(
          (count, row) =>
            row.kategori?.trim().toLowerCase() === targetName
              ? count + 1
              : count,
          0,
        )
      : 0;

    if (usageCount > 0) {
      return {
        success: false,
        message: buildUsedCategoryMessage(existing.nama, usageCount),
      };
    }

    const { error: deleteError } = await admin
      .from('master_kategori')
      .delete()
      .eq('id', parsed.data.id)
      .eq('modul', parsed.data.modul);

    if (deleteError) {
      if (deleteError.code === '23503') {
        const countMatch = deleteError.message?.match(/oleh\s+(\d+)\s+data/i)?.[1];
        const parsedCount = countMatch
          ? Number.parseInt(countMatch, 10)
          : undefined;
        return {
          success: false,
          message: buildUsedCategoryMessage(existing.nama, parsedCount),
        };
      }
      return {
        success: false,
        message: deleteError.message || 'Gagal menghapus kategori.',
      };
    }

    await recordAuditLog(admin, {
      userId: ctx.user.id,
      tableName: 'master_kategori',
      action: 'DELETE',
      recordId: existing.id,
      oldData: toAuditPayload(existing),
      newData: null,
    });

    revalidateModulPaths(parsed.data.modul);
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      message: extractErrorMessage(err, 'Gagal menghapus kategori.'),
    };
  }
}
