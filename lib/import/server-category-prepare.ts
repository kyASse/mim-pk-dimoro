import { revalidatePath } from 'next/cache';
import type { SupabaseClient } from '@supabase/supabase-js';
import { recordAuditLog } from '@/lib/auth/guards';
import {
  KATEGORI_COLOR_TOKENS,
  KATEGORI_COLOR_TOKEN_KEYS,
  MODUL_TABLE_MAP,
  type KategoriColorToken,
  type KategoriModul,
} from '@/lib/constants/kategori';
import {
  normalizeCategoryMatchKey,
  type ResolvedCategoryMappingEntry,
} from '@/lib/import/category-resolution';
import { isKategoriActive, slugifyKategori } from '@/lib/utils/kategori';
import { createKategoriSchema } from '@/lib/validations/kategori';

export interface CategoryToCreateInput {
  rawName: string;
  nama: string;
  color_token?: KategoriColorToken;
}

export interface PrepareImportCategoriesResult {
  success: boolean;
  message?: string;
  resolvedMap?: Record<string, ResolvedCategoryMappingEntry>;
}

interface RawMasterKategoriRow {
  id: string;
  modul?: string | null;
  nama: string;
  slug?: string | null;
  warna?: string | null;
  color_token?: string | null;
  urutan?: number | null;
  is_active?: boolean | null;
}

interface DbErrorLike {
  code?: string | null;
  message?: string | null;
}

interface RawKeyRef {
  rawName: string;
  normalizedRaw: string;
}

interface DeduplicatedCategoryGroup {
  nama: string;
  slug: string;
  normalizedNama: string;
  color_token: KategoriColorToken;
  rawRefs: RawKeyRef[];
}

const SELECT_COLUMNS = 'id, modul, nama, slug, warna, color_token, urutan, is_active';

function resolveColorToken(token?: string | null): KategoriColorToken {
  const normalized = token?.trim().toLowerCase() ?? '';
  if ((KATEGORI_COLOR_TOKEN_KEYS as readonly string[]).includes(normalized)) {
    return normalized as KategoriColorToken;
  }
  return 'slate';
}

function assignResolvedKeys(
  resolvedMap: Record<string, ResolvedCategoryMappingEntry>,
  group: DeduplicatedCategoryGroup,
  entry: ResolvedCategoryMappingEntry,
): void {
  for (const ref of group.rawRefs) {
    resolvedMap[ref.rawName] = entry;
    if (ref.normalizedRaw) {
      resolvedMap[ref.normalizedRaw] = entry;
    }
  }
  resolvedMap[group.nama] = entry;
  if (group.normalizedNama) {
    resolvedMap[group.normalizedNama] = entry;
  }
}

/**
 * Validates, deduplicates, checks archived conflicts across the whole batch,
 * and inserts new `master_kategori` rows for an import flow without partial writes.
 *
 * Callers MUST enforce RBAC and supply a pre-authorized `admin` Supabase client.
 */
export async function prepareImportCategoriesForModul(
  admin: SupabaseClient,
  userId: string,
  modul: KategoriModul,
  categoriesToCreate: CategoryToCreateInput[],
): Promise<PrepareImportCategoriesResult> {
  if (categoriesToCreate.length === 0) {
    return { success: true, resolvedMap: {} };
  }

  // Pass 1: Validate every input item before touching the database.
  const groups: DeduplicatedCategoryGroup[] = [];
  const groupByNormName = new Map<string, DeduplicatedCategoryGroup>();
  const groupBySlug = new Map<string, DeduplicatedCategoryGroup>();

  for (const item of categoriesToCreate) {
    if (!item.rawName || item.rawName.trim().length === 0) {
      return {
        success: false,
        message: 'Nama kategori asal pada file import tidak valid.',
      };
    }

    const parsed = createKategoriSchema.safeParse({
      modul,
      nama: item.nama,
      color_token: item.color_token ?? 'slate',
      urutan: 0,
    });

    if (!parsed.success) {
      return {
        success: false,
        message:
          parsed.error.issues[0]?.message ||
          `Nama kategori "${item.nama}" tidak valid.`,
      };
    }

    const nama = parsed.data.nama;
    const slug = slugifyKategori(nama);
    const normalizedNama = normalizeCategoryMatchKey(nama);
    const rawRef: RawKeyRef = {
      rawName: item.rawName,
      normalizedRaw: normalizeCategoryMatchKey(item.rawName),
    };

    const existingGroup =
      groupByNormName.get(normalizedNama) ?? groupBySlug.get(slug);

    if (existingGroup) {
      existingGroup.rawRefs.push(rawRef);
      groupByNormName.set(normalizedNama, existingGroup);
      groupBySlug.set(slug, existingGroup);
      continue;
    }

    const newGroup: DeduplicatedCategoryGroup = {
      nama,
      slug,
      normalizedNama,
      color_token: parsed.data.color_token,
      rawRefs: [rawRef],
    };
    groups.push(newGroup);
    groupByNormName.set(normalizedNama, newGroup);
    groupBySlug.set(slug, newGroup);
  }

  // Pass 2: Load ALL existing categories for the module (including inactive/archived).
  const { data: existingData, error: fetchError } = await admin
    .from('master_kategori')
    .select(SELECT_COLUMNS)
    .eq('modul', modul);

  if (fetchError) {
    return {
      success: false,
      message: fetchError.message || 'Gagal memuat daftar kategori eksisting.',
    };
  }

  const existingRows = (existingData ?? []) as RawMasterKategoriRow[];
  const existingByNormName = new Map<string, RawMasterKategoriRow>();
  const existingBySlug = new Map<string, RawMasterKategoriRow>();
  let maxUrutan = 0;

  for (const row of existingRows) {
    const rowNormName = normalizeCategoryMatchKey(row.nama);
    const rowSlug = row.slug?.trim() || slugifyKategori(row.nama);
    if (rowNormName && !existingByNormName.has(rowNormName)) {
      existingByNormName.set(rowNormName, row);
    }
    if (rowSlug && !existingBySlug.has(rowSlug)) {
      existingBySlug.set(rowSlug, row);
    }
    if (typeof row.urutan === 'number' && row.urutan > maxUrutan) {
      maxUrutan = row.urutan;
    }
  }

  // Pass 3: Atomic pre-insert conflict check across ALL deduplicated groups.
  const resolvedMap: Record<string, ResolvedCategoryMappingEntry> = {};
  const toInsert: Array<{
    group: DeduplicatedCategoryGroup;
    warna: string;
    urutan: number;
  }> = [];

  let nextUrutan = maxUrutan + 1;

  for (const group of groups) {
    const existing =
      existingByNormName.get(group.normalizedNama) ?? existingBySlug.get(group.slug);

    if (existing) {
      if (!isKategoriActive(existing)) {
        return {
          success: false,
          message: `Kategori "${existing.nama}" sudah ada dalam status arsip. Aktifkan kembali di Kelola Kategori atau petakan ke kategori aktif lain.`,
        };
      }

      const token = resolveColorToken(existing.color_token);
      assignResolvedKeys(resolvedMap, group, {
        nama: existing.nama.trim(),
        warna: existing.warna?.trim() || KATEGORI_COLOR_TOKENS[token].dotColor,
      });
      continue;
    }

    toInsert.push({
      group,
      warna: KATEGORI_COLOR_TOKENS[group.color_token].dotColor,
      urutan: nextUrutan++,
    });
  }

  // Pass 4: Execute a single atomic multi-row insert after all validation and conflict checks pass.
  if (toInsert.length > 0) {
    const payloads = toInsert.map((item) => ({
      modul,
      nama: item.group.nama,
      slug: item.group.slug,
      color_token: item.group.color_token,
      warna: item.warna,
      urutan: item.urutan,
      is_active: true,
    }));

    const { data: insertedData, error: insertError } = await admin
      .from('master_kategori')
      .insert(payloads)
      .select(SELECT_COLUMNS);

    if (insertError || !insertedData) {
      const dbErr = (insertError ?? {}) as DbErrorLike;
      if (dbErr.code === '23505') {
        const namesLabel =
          toInsert.length === 1
            ? `"${toInsert[0].group.nama}"`
            : `(${toInsert.map((item) => `"${item.group.nama}"`).join(', ')})`;
        return {
          success: false,
          message: `Kategori ${namesLabel} sudah ada pada modul ini. Muat ulang pratinjau lalu petakan ke kategori yang tersedia.`,
        };
      }
      return {
        success: false,
        message: dbErr.message || 'Gagal menambahkan kategori baru.',
      };
    }

    const insertedRows = insertedData as RawMasterKategoriRow[];
    const groupByInsertedNormName = new Map<string, DeduplicatedCategoryGroup>();
    const groupByInsertedSlug = new Map<string, DeduplicatedCategoryGroup>();
    const fallbackUrutanBySlug = new Map<string, number>();

    for (const item of toInsert) {
      groupByInsertedNormName.set(item.group.normalizedNama, item.group);
      groupByInsertedSlug.set(item.group.slug, item.group);
      fallbackUrutanBySlug.set(item.group.slug, item.urutan);
    }

    for (const created of insertedRows) {
      const createdToken = resolveColorToken(created.color_token);
      const createdNama = created.nama.trim();
      const createdNormName = normalizeCategoryMatchKey(createdNama);
      const createdSlug = created.slug?.trim() || slugifyKategori(createdNama);
      const createdWarna =
        created.warna?.trim() || KATEGORI_COLOR_TOKENS[createdToken].dotColor;

      await recordAuditLog(admin, {
        userId,
        tableName: 'master_kategori',
        action: 'INSERT',
        recordId: created.id,
        oldData: null,
        newData: {
          id: created.id,
          modul,
          nama: createdNama,
          slug: createdSlug,
          color_token: createdToken,
          warna: createdWarna,
          urutan:
            typeof created.urutan === 'number'
              ? created.urutan
              : (fallbackUrutanBySlug.get(createdSlug) ?? 0),
          is_active: isKategoriActive(created),
        },
      });

      const matchedGroup =
        groupByInsertedNormName.get(createdNormName) ??
        groupByInsertedSlug.get(createdSlug);

      if (matchedGroup) {
        assignResolvedKeys(resolvedMap, matchedGroup, {
          nama: createdNama,
          warna: createdWarna,
        });
      }
    }

    for (const path of MODUL_TABLE_MAP[modul].revalidatePaths) {
      revalidatePath(path);
    }
  }

  return { success: true, resolvedMap };
}
