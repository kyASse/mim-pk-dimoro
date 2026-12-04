export interface RombelRecord {
  id: string;
  nama: string;
  tingkat: number;
  tahun_ajaran: string;
  wali_kelas_nama: string | null;
  kapasitas: number;
  is_active?: boolean;
  urutan?: number;
  siswaCount?: number;
}

export interface RombelOption {
  id: string;
  nama: string;
  tahun_ajaran?: string;
  is_active?: boolean;
  tingkat?: number;
  urutan?: number;
}

export interface SiswaRombelRef {
  rombel_id?: string | null;
  kelompok?: string | null;
}

export function isRombelActive(rombel: { is_active?: boolean | null }): boolean {
  return rombel.is_active !== false;
}

export function formatTingkatLabel(tingkat: number): string {
  if (tingkat === 0) {
    return 'Khusus / Lintas Tingkat';
  }
  return `Tingkat ${tingkat} Madrasah Ibtidaiyah`;
}

export function formatTingkatShortLabel(tingkat: number): string {
  if (tingkat === 0) {
    return 'Khusus';
  }
  return `Kelas ${tingkat}`;
}

function getTingkatSortRank(tingkat?: number): number {
  return typeof tingkat === 'number' && tingkat > 0 ? tingkat : Number.MAX_SAFE_INTEGER;
}

function compareRombelOrder(
  a: { tingkat?: number; urutan?: number; nama: string },
  b: { tingkat?: number; urutan?: number; nama: string },
): number {
  const tingkatDiff = getTingkatSortRank(a.tingkat) - getTingkatSortRank(b.tingkat);
  if (tingkatDiff !== 0) return tingkatDiff;

  const urutanDiff = (a.urutan ?? 0) - (b.urutan ?? 0);
  if (urutanDiff !== 0) return urutanDiff;

  return a.nama.localeCompare(b.nama, 'id-ID', { numeric: true, sensitivity: 'base' });
}

export function sortRombels<T extends { tingkat?: number; urutan?: number; nama: string }>(
  rombels: T[],
): T[] {
  return [...rombels].sort(compareRombelOrder);
}

function normalizeRombelName(nama: string): string {
  return nama.trim().toLowerCase();
}

/**
 * Picks one deterministic fallback rombel per normalized name for legacy siswa rows
 * that have no `rombel_id`, preventing cross-year double-counting.
 */
function buildLegacyFallbackMap(rombels: RombelOption[]): Map<string, RombelOption> {
  const prioritized = [...rombels].sort((a, b) => {
    const activeDiff = Number(isRombelActive(b)) - Number(isRombelActive(a));
    if (activeDiff !== 0) return activeDiff;

    const yearDiff = (b.tahun_ajaran ?? '').localeCompare(a.tahun_ajaran ?? '', 'en', {
      numeric: true,
    });
    if (yearDiff !== 0) return yearDiff;

    return compareRombelOrder(a, b);
  });

  const fallbackMap = new Map<string, RombelOption>();
  for (const rombel of prioritized) {
    const key = normalizeRombelName(rombel.nama);
    if (key.length > 0 && !fallbackMap.has(key)) {
      fallbackMap.set(key, rombel);
    }
  }
  return fallbackMap;
}

export function countSiswaInRombel(
  rombel: RombelOption,
  siswaList: SiswaRombelRef[],
  allRombels: RombelOption[],
): number {
  const fallbackMap = buildLegacyFallbackMap(allRombels);
  let total = 0;

  for (const siswa of siswaList) {
    if (siswa.rombel_id) {
      if (siswa.rombel_id === rombel.id) {
        total += 1;
      }
      continue;
    }

    if (siswa.kelompok) {
      const winner = fallbackMap.get(normalizeRombelName(siswa.kelompok));
      if (winner?.id === rombel.id) {
        total += 1;
      }
    }
  }

  return total;
}

export function resolveActiveRombelId(
  siswa: SiswaRombelRef,
  rombels: RombelOption[],
): string {
  if (siswa.rombel_id) {
    return siswa.rombel_id;
  }

  if (siswa.kelompok) {
    const fallbackMap = buildLegacyFallbackMap(rombels);
    const matched = fallbackMap.get(normalizeRombelName(siswa.kelompok));
    if (matched) {
      return matched.id;
    }
  }

  return 'NONE';
}

export function hasMultipleTahunAjaran(
  rombels: Array<{ tahun_ajaran?: string }>,
): boolean {
  const years = new Set<string>();
  for (const rombel of rombels) {
    const year = rombel.tahun_ajaran?.trim();
    if (year) {
      years.add(year);
    }
  }
  return years.size > 1;
}

export function formatRombelOptionLabel(
  rombel: RombelOption,
  showTahunAjaran: boolean,
): string {
  const baseLabel =
    showTahunAjaran && rombel.tahun_ajaran?.trim()
      ? `${rombel.nama} (${rombel.tahun_ajaran.trim()})`
      : rombel.nama;

  return isRombelActive(rombel) ? baseLabel : `${baseLabel} • Arsip`;
}

export function getAvailableTahunAjaran(
  rombels: Array<{ tahun_ajaran?: string }>,
): string[] {
  const years = new Set<string>();
  for (const rombel of rombels) {
    const year = rombel.tahun_ajaran?.trim();
    if (year) {
      years.add(year);
    }
  }
  return Array.from(years).sort((a, b) =>
    b.localeCompare(a, 'en', { numeric: true }),
  );
}

export function getDefaultTahunAjaran(
  rombels: Array<{ tahun_ajaran?: string; is_active?: boolean }>,
): string {
  const activeYears = getAvailableTahunAjaran(
    rombels.filter((rombel) => isRombelActive(rombel)),
  );
  if (activeYears.length > 0) {
    return activeYears[0];
  }

  const allYears = getAvailableTahunAjaran(rombels);
  return allYears[0] ?? '';
}
