import { createClient } from '@/lib/supabase/server';
import {
  DEFAULT_KATEGORI_BY_MODUL,
  KATEGORI_COLOR_TOKENS,
  KATEGORI_COLOR_TOKEN_KEYS,
  MODUL_TABLE_MAP,
  type KategoriColorToken,
  type KategoriModul,
} from '@/lib/constants/kategori';
import {
  isKategoriActive,
  slugifyKategori,
  sortKategoriItems,
  type MasterKategoriRecord,
} from '@/lib/utils/kategori';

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

interface RawUsageRow {
  kategori?: string | null;
}

export interface GetCategoriesOptions {
  includeInactive?: boolean;
  withUsageCount?: boolean;
}

const CATEGORY_SELECT_COLUMNS =
  'id, modul, nama, slug, warna, color_token, urutan, is_active, created_at, updated_at';

function resolveColorToken(token?: string | null): KategoriColorToken {
  const normalized = token?.trim().toLowerCase() ?? '';
  if ((KATEGORI_COLOR_TOKEN_KEYS as readonly string[]).includes(normalized)) {
    return normalized as KategoriColorToken;
  }
  return 'slate';
}

function normalizeKategoriRow(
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

function buildDefaultKategoriRecords(modul: KategoriModul): MasterKategoriRecord[] {
  return DEFAULT_KATEGORI_BY_MODUL[modul].map((item) => {
    const slug = slugifyKategori(item.nama);
    return {
      id: `default-${modul}-${slug}`,
      modul,
      nama: item.nama,
      slug,
      warna: KATEGORI_COLOR_TOKENS[item.color_token].dotColor,
      color_token: item.color_token,
      urutan: item.urutan,
      is_active: true,
    };
  });
}

/**
 * Fetches categories for a module from `master_kategori` with graceful fallback
 * to `DEFAULT_KATEGORI_BY_MODUL[modul]` only on query failure, optional inactive inclusion,
 * and optional normalized usage counting from the target module table.
 */
export async function getCategoriesByModul(
  modul: KategoriModul,
  options?: GetCategoriesOptions,
): Promise<MasterKategoriRecord[]> {
  const includeInactive = options?.includeInactive ?? false;
  const withUsageCount = options?.withUsageCount ?? false;

  let supabase: Awaited<ReturnType<typeof createClient>> | null = null;
  let records: MasterKategoriRecord[];

  try {
    supabase = await createClient();
    const { data, error } = await supabase
      .from('master_kategori')
      .select(CATEGORY_SELECT_COLUMNS)
      .eq('modul', modul);

    if (error || !Array.isArray(data)) {
      records = buildDefaultKategoriRecords(modul);
    } else {
      records = (data as RawMasterKategoriRow[]).map((row) =>
        normalizeKategoriRow(row, modul),
      );
    }
  } catch {
    records = buildDefaultKategoriRecords(modul);
  }

  const filtered = includeInactive ? records : records.filter(isKategoriActive);

  if (!withUsageCount) {
    return sortKategoriItems(filtered);
  }

  if (filtered.length === 0) {
    return [];
  }

  const usageMap = new Map<string, number>();

  if (supabase) {
    try {
      const { data: usageRows, error: usageError } = await supabase
        .from(MODUL_TABLE_MAP[modul].table)
        .select('kategori');

      if (!usageError && Array.isArray(usageRows)) {
        for (const row of usageRows as RawUsageRow[]) {
          const normalized = row.kategori?.trim().toLowerCase();
          if (!normalized) continue;
          usageMap.set(normalized, (usageMap.get(normalized) ?? 0) + 1);
        }
      }
    } catch {
      // Leave usage counts at 0 if the module usage query fails
    }
  }

  const withCounts: MasterKategoriRecord[] = filtered.map((item) => ({
    ...item,
    usageCount: usageMap.get(item.nama.trim().toLowerCase()) ?? 0,
  }));

  return sortKategoriItems(withCounts);
}

/**
 * Returns sorted active category display names for a module.
 */
export async function getActiveCategoryNamesByModul(
  modul: KategoriModul,
): Promise<string[]> {
  const categories = await getCategoriesByModul(modul, { includeInactive: false });
  return categories.map((item) => item.nama);
}

/**
 * Checks directly against `master_kategori` whether a trimmed case-insensitive
 * category name is active for the specified module.
 */
export async function isValidActiveCategoryForModul(
  modul: KategoriModul,
  nama: string,
): Promise<boolean> {
  const target = nama.trim().toLowerCase();
  if (!target) {
    return false;
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('master_kategori')
      .select('nama, is_active')
      .eq('modul', modul)
      .eq('is_active', true);

    if (error || !Array.isArray(data)) {
      return false;
    }

    return (
      data as Array<{ nama?: string | null; is_active?: boolean | null }>
    ).some(
      (row) =>
        isKategoriActive(row) && row.nama?.trim().toLowerCase() === target,
    );
  } catch {
    return false;
  }
}
