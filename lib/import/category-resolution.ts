import {
  KATEGORI_COLOR_TOKEN_KEYS,
  type KategoriColorToken,
} from '@/lib/constants/kategori';

export interface ActiveCategoryMatchCandidate {
  id: string;
  nama: string;
  warna: string;
  color_token: KategoriColorToken;
  is_active: boolean;
}

export interface UnresolvedCategorySummary {
  rawName: string;
  normalizedKey: string;
  rowCount: number;
  isArchivedMatch: boolean;
  archivedName?: string;
}

export type CategoryResolutionChoice =
  | { mode: 'map'; categoryName: string }
  | { mode: 'create'; nama: string; color_token: KategoriColorToken }
  | { mode: 'empty' };

export interface ResolvedCategoryMappingEntry {
  nama: string | null;
  warna: string | null;
}

function isValidColorToken(token: string): token is KategoriColorToken {
  return (KATEGORI_COLOR_TOKEN_KEYS as readonly string[]).includes(token);
}

/**
 * Normalizes a category label for case-insensitive matching by trimming,
 * collapsing internal whitespace, and lowercasing.
 */
export function normalizeCategoryMatchKey(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Matches a raw category name against active categories only.
 * Returns null for empty, unknown, or archived (is_active === false) names.
 */
export function matchActiveCategory(
  rawName: string,
  categories: ActiveCategoryMatchCandidate[],
): ActiveCategoryMatchCandidate | null {
  const key = normalizeCategoryMatchKey(rawName);
  if (!key) return null;

  return (
    categories.find(
      (cat) => cat.is_active && normalizeCategoryMatchKey(cat.nama) === key,
    ) ?? null
  );
}

/**
 * Aggregates distinct raw category names that do not match any active category.
 * Flags entries matching an archived (inactive) category so the UI can warn admins.
 */
export function collectUnresolvedCategories(
  rawNames: string[],
  allCategories: ActiveCategoryMatchCandidate[],
): UnresolvedCategorySummary[] {
  const grouped = new Map<string, UnresolvedCategorySummary>();

  const archivedByKey = new Map<string, ActiveCategoryMatchCandidate>();
  for (const cat of allCategories) {
    if (!cat.is_active) {
      const key = normalizeCategoryMatchKey(cat.nama);
      if (key && !archivedByKey.has(key)) {
        archivedByKey.set(key, cat);
      }
    }
  }

  for (const raw of rawNames) {
    const trimmed = raw.trim();
    if (!trimmed) continue;

    if (matchActiveCategory(trimmed, allCategories)) {
      continue;
    }

    const normalizedKey = normalizeCategoryMatchKey(trimmed);
    const existing = grouped.get(normalizedKey);
    if (existing) {
      existing.rowCount += 1;
      continue;
    }

    const archivedMatch = archivedByKey.get(normalizedKey);
    if (archivedMatch) {
      grouped.set(normalizedKey, {
        rawName: trimmed,
        normalizedKey,
        rowCount: 1,
        isArchivedMatch: true,
        archivedName: archivedMatch.nama,
      });
    } else {
      grouped.set(normalizedKey, {
        rawName: trimmed,
        normalizedKey,
        rowCount: 1,
        isArchivedMatch: false,
      });
    }
  }

  return Array.from(grouped.values());
}

/**
 * Checks whether a user-selected resolution choice is valid and complete.
 */
export function isCategoryResolutionComplete(
  choice: CategoryResolutionChoice | undefined,
  activeCategories: ActiveCategoryMatchCandidate[],
  allowEmpty: boolean,
): boolean {
  if (!choice) return false;

  if (choice.mode === 'empty') {
    return allowEmpty;
  }

  if (choice.mode === 'map') {
    return matchActiveCategory(choice.categoryName, activeCategories) !== null;
  }

  const trimmedName = choice.nama.trim();
  return (
    trimmedName.length >= 2 &&
    trimmedName.length <= 60 &&
    isValidColorToken(choice.color_token)
  );
}

/**
 * Builds a normalized lookup map from a resolved category mapping record.
 */
export function buildCategoryLookupMap(
  mapping?: Record<string, ResolvedCategoryMappingEntry>,
): Map<string, ResolvedCategoryMappingEntry> {
  const result = new Map<string, ResolvedCategoryMappingEntry>();
  if (!mapping) return result;

  for (const [key, entry] of Object.entries(mapping)) {
    const normalized = normalizeCategoryMatchKey(key);
    if (!normalized) continue;
    result.set(normalized, entry);
  }

  return result;
}
