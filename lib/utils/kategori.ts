import {
  KATEGORI_COLOR_TOKENS,
  KATEGORI_COLOR_TOKEN_KEYS,
  type KategoriColorToken,
  type KategoriModul,
} from '@/lib/constants/kategori';

export interface MasterKategoriRecord {
  id: string;
  modul: KategoriModul;
  nama: string;
  slug: string;
  warna: string;
  color_token: KategoriColorToken;
  urutan: number;
  is_active: boolean;
  usageCount?: number;
  created_at?: string;
  updated_at?: string;
}

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

const LEGACY_BERMAIN_BADGE_CLASS =
  'bg-orange-50 border-orange-200 text-orange-900 dark:bg-orange-950/40 dark:border-orange-900/60 dark:text-orange-200';

/**
 * Normalizes a category name into a deterministic URL-safe slug matching the SQL migration rule.
 */
export function slugifyKategori(nama: string): string {
  const normalized = nama
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return normalized || 'kategori';
}

/**
 * Checks whether a category record is active (defaults to true unless explicitly false).
 */
export function isKategoriActive(item: { is_active?: boolean | null }): boolean {
  return item.is_active !== false;
}

/**
 * Returns a new array sorted by `urutan` ascending, then `nama` ascending using Indonesian locale.
 */
export function sortKategoriItems<T extends { urutan?: number; nama: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const orderDiff = (a.urutan ?? 0) - (b.urutan ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return a.nama.localeCompare(b.nama, 'id-ID');
  });
}

function isValidColorToken(token: string): token is KategoriColorToken {
  return (KATEGORI_COLOR_TOKEN_KEYS as readonly string[]).includes(token);
}

/**
 * Resolves badge classes, dot color, and label for a color token with optional custom hex override.
 */
export function getKategoriColorStyle(
  colorToken?: string | null,
  customHex?: string | null,
): { dotColor: string; badgeClass: string; label: string } {
  const normalizedToken = colorToken?.trim().toLowerCase() ?? '';
  const config = isValidColorToken(normalizedToken)
    ? KATEGORI_COLOR_TOKENS[normalizedToken]
    : KATEGORI_COLOR_TOKENS.slate;

  const trimmedHex = customHex?.trim() ?? '';
  const dotColor = HEX_COLOR_REGEX.test(trimmedHex) ? trimmedHex : config.dotColor;

  return {
    dotColor,
    badgeClass: config.badgeClass,
    label: config.label,
  };
}

/**
 * Resolves Tailwind badge classes for a category name against loaded master categories,
 * preserving backward compatibility for legacy `'Bermain'` items.
 */
export function getKategoriBadgeClasses(
  nama?: string | null,
  categories?: MasterKategoriRecord[],
): string {
  const trimmed = nama?.trim();
  if (!trimmed) {
    return KATEGORI_COLOR_TOKENS.slate.badgeClass;
  }

  const lowerTarget = trimmed.toLowerCase();
  const matched = categories?.find((item) => item.nama.trim().toLowerCase() === lowerTarget);
  if (matched) {
    return getKategoriColorStyle(matched.color_token, matched.warna).badgeClass;
  }

  if (lowerTarget === 'bermain') {
    return LEGACY_BERMAIN_BADGE_CLASS;
  }

  return KATEGORI_COLOR_TOKENS.slate.badgeClass;
}

/**
 * Builds deduplicated filter tab labels from active sorted categories plus historical used names.
 */
export function mergeKategoriTabs(
  categories: MasterKategoriRecord[],
  usedNames: Array<string | null | undefined>,
): string[] {
  const activeSorted = sortKategoriItems(categories.filter(isKategoriActive));
  const seen = new Set<string>();
  const tabs: string[] = [];

  for (const item of activeSorted) {
    const trimmed = item.nama.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tabs.push(trimmed);
  }

  for (const rawName of usedNames) {
    const trimmed = rawName?.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tabs.push(trimmed);
  }

  return tabs;
}
