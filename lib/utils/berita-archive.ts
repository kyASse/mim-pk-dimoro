export const BERITA_STATUSES = ['draft', 'terbit', 'arsip'] as const;
export type BeritaStatus = (typeof BERITA_STATUSES)[number];
export type BeritaTab = 'terbaru' | 'arsip';

export const BERITA_PAGE_SIZE = 9;
export const MAX_KATEGORI_LENGTH = 60;

const MIN_YEAR = 2000;
const MAX_YEAR = 2100;
const MAX_PAGE = 10000;

const BULAN_INDONESIA = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export interface ArchiveMonthStat {
  bulan: number;
  label: string;
  count: number;
}

export interface ArchiveYearStat {
  tahun: number;
  count: number;
  months: ArchiveMonthStat[];
}

export interface BeritaQueryState {
  tab: BeritaTab;
  tahun?: number;
  bulan?: number;
  kategori?: string;
  q: string;
  page: number;
}

export interface RawBeritaSearchParams {
  tab?: string | string[];
  tahun?: string | string[];
  bulan?: string | string[];
  kategori?: string | string[];
  q?: string | string[];
  page?: string | string[];
}

export interface DateRangeISO {
  startDate: string;
  endDate: string;
}

export interface PaginationMeta {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  from: number;
  to: number;
}

function pickFirstParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return typeof value[0] === 'string' ? value[0] : undefined;
  }
  return typeof value === 'string' ? value : undefined;
}

function parseYearParam(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!/^\d{4}$/.test(trimmed)) return undefined;
  const year = Number(trimmed);
  if (year < MIN_YEAR || year > MAX_YEAR) return undefined;
  return year;
}

function parseMonthParam(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!/^\d{1,2}$/.test(trimmed)) return undefined;
  const month = Number(trimmed);
  if (month < 1 || month > 12) return undefined;
  return month;
}

function parsePageParam(raw: string | undefined): number {
  if (!raw) return 1;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return 1;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(Math.floor(parsed), MAX_PAGE);
}

function parseKategoriParam(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_KATEGORI_LENGTH) return undefined;
  return trimmed;
}

/**
 * Escapes SQL ILIKE special characters (`\`, `%`, `_`) so `.ilike` matches literally.
 */
export function escapeIlikeExact(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

/**
 * Normalizes legacy (`published`, `archived`) and canonical berita statuses.
 */
export function normalizeBeritaStatus(status?: string | null): BeritaStatus {
  if (status === 'terbit' || status === 'published') return 'terbit';
  if (status === 'arsip' || status === 'archived') return 'arsip';
  return 'draft';
}

/**
 * Returns the Indonesian display label for a berita status.
 */
export function getBeritaStatusLabel(status?: string | null): string {
  const normalized = normalizeBeritaStatus(status);
  switch (normalized) {
    case 'terbit':
      return 'Diterbitkan';
    case 'arsip':
      return 'Diarsipkan';
    case 'draft':
    default:
      return 'Draft';
  }
}

/**
 * Returns the Indonesian month label for a 1-based month number (1..12).
 */
export function getIndonesianMonthLabel(bulan: number): string | undefined {
  if (!Number.isInteger(bulan) || bulan < 1 || bulan > 12) return undefined;
  return BULAN_INDONESIA[bulan - 1];
}

/**
 * Parses and validates URL searchParams for the public `/berita` page.
 */
export function parseBeritaSearchParams(params: RawBeritaSearchParams): BeritaQueryState {
  const rawTab = pickFirstParam(params.tab)?.trim();
  const tahun = parseYearParam(pickFirstParam(params.tahun));
  const bulan = tahun !== undefined ? parseMonthParam(pickFirstParam(params.bulan)) : undefined;
  const kategori = parseKategoriParam(pickFirstParam(params.kategori));
  const q = pickFirstParam(params.q)?.trim() ?? '';
  const page = parsePageParam(pickFirstParam(params.page));

  const tab: BeritaTab =
    rawTab === 'arsip' || (!rawTab && tahun !== undefined) ? 'arsip' : 'terbaru';

  return {
    tab,
    tahun: tab === 'arsip' ? tahun : undefined,
    bulan: tab === 'arsip' && tahun !== undefined ? bulan : undefined,
    kategori,
    q,
    page,
  };
}

/**
 * Computes timezone-safe ISO YYYY-MM-DD start/end bounds for a year or year+month.
 */
export function getDateRangeForPeriod(tahun: number, bulan?: number): DateRangeISO {
  if (bulan !== undefined && bulan >= 1 && bulan <= 12) {
    const monthStr = String(bulan).padStart(2, '0');
    const lastDay = new Date(Date.UTC(tahun, bulan, 0)).getUTCDate();
    const lastDayStr = String(lastDay).padStart(2, '0');
    return {
      startDate: `${tahun}-${monthStr}-01`,
      endDate: `${tahun}-${monthStr}-${lastDayStr}`,
    };
  }

  return {
    startDate: `${tahun}-01-01`,
    endDate: `${tahun}-12-31`,
  };
}

/**
 * Groups archived article dates into descending years and descending Indonesian months.
 * Parses ISO date prefixes directly to avoid UTC-to-local midnight shifts.
 */
export function buildArchiveYearStats(
  rows: ReadonlyArray<{ tanggal_terbit?: string | null }>
): ArchiveYearStat[] {
  const yearMap = new Map<number, { count: number; months: Map<number, number> }>();

  for (const row of rows) {
    const rawDate = row.tanggal_terbit?.trim();
    if (!rawDate) continue;

    const match = /^(\d{4})-(\d{2})/.exec(rawDate);
    if (!match) continue;

    const tahun = Number(match[1]);
    const bulan = Number(match[2]);
    if (tahun < MIN_YEAR || tahun > MAX_YEAR || bulan < 1 || bulan > 12) {
      continue;
    }

    let yearEntry = yearMap.get(tahun);
    if (!yearEntry) {
      yearEntry = { count: 0, months: new Map<number, number>() };
      yearMap.set(tahun, yearEntry);
    }

    yearEntry.count += 1;
    yearEntry.months.set(bulan, (yearEntry.months.get(bulan) ?? 0) + 1);
  }

  return Array.from(yearMap.entries())
    .sort(([a], [b]) => b - a)
    .map(([tahun, entry]) => ({
      tahun,
      count: entry.count,
      months: Array.from(entry.months.entries())
        .sort(([a], [b]) => b - a)
        .map(([bulan, count]) => ({
          bulan,
          label: BULAN_INDONESIA[bulan - 1],
          count,
        })),
    }));
}

/**
 * Clamps page number against totalItems and returns Supabase `.range(from, to)` bounds.
 */
export function clampPage(
  page: number,
  totalItems: number,
  pageSize: number = BERITA_PAGE_SIZE
): PaginationMeta {
  const safeTotal = Math.max(0, Math.floor(totalItems) || 0);
  const safeSize = Math.max(1, Math.floor(pageSize) || BERITA_PAGE_SIZE);
  const totalPages = Math.max(1, Math.ceil(safeTotal / safeSize));
  const safeRequestedPage = Math.max(1, Math.floor(page) || 1);
  const clampedPage = Math.min(safeRequestedPage, totalPages);
  const from = (clampedPage - 1) * safeSize;
  const to = from + safeSize - 1;

  return {
    page: clampedPage,
    totalPages,
    totalItems: safeTotal,
    pageSize: safeSize,
    from,
    to,
  };
}

/**
 * Builds a clean `/berita` URL omitting default parameters.
 */
export function buildBeritaUrl(state: Partial<BeritaQueryState>): string {
  const params = new URLSearchParams();
  const tab: BeritaTab = state.tab === 'arsip' ? 'arsip' : 'terbaru';

  if (tab === 'arsip') {
    params.set('tab', 'arsip');
    if (state.tahun !== undefined && state.tahun >= MIN_YEAR && state.tahun <= MAX_YEAR) {
      params.set('tahun', String(state.tahun));
      if (state.bulan !== undefined && state.bulan >= 1 && state.bulan <= 12) {
        params.set('bulan', String(state.bulan));
      }
    }
  }

  const trimmedKategori = state.kategori?.trim();
  if (trimmedKategori) {
    params.set('kategori', trimmedKategori);
  }

  const trimmedQuery = state.q?.trim();
  if (trimmedQuery) {
    params.set('q', trimmedQuery);
  }

  if (state.page !== undefined && state.page > 1) {
    params.set('page', String(Math.floor(state.page)));
  }

  const queryString = params.toString();
  return queryString ? `/berita?${queryString}` : '/berita';
}

/**
 * Returns compact page numbers with `'ellipsis'` markers for pagination controls.
 */
export function getVisiblePageNumbers(
  currentPage: number,
  totalPages: number
): Array<number | 'ellipsis'> {
  if (totalPages <= 1) return [1];
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const clampedCurrent = Math.min(Math.max(1, currentPage), totalPages);
  const pages: Array<number | 'ellipsis'> = [1];

  const windowStart = Math.max(2, clampedCurrent - 1);
  const windowEnd = Math.min(totalPages - 1, clampedCurrent + 1);

  if (windowStart > 2) {
    pages.push('ellipsis');
  }

  for (let p = windowStart; p <= windowEnd; p += 1) {
    pages.push(p);
  }

  if (windowEnd < totalPages - 1) {
    pages.push('ellipsis');
  }

  pages.push(totalPages);
  return pages;
}
