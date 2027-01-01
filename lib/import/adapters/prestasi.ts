import {
  normalizeCategoryMatchKey,
  type ActiveCategoryMatchCandidate,
  type UnresolvedCategorySummary,
} from '@/lib/import/category-resolution';
import {
  sanitizeImportText,
  type NormalizeResult,
} from '@/lib/import/sanitizers';
import type { DryRunRowResult, ImportModuleConfig } from '@/lib/import/types';

export type PrestasiFieldKey =
  | 'tahun'
  | 'nama_prestasi'
  | 'tingkat'
  | 'nama_siswa'
  | 'kategori'
  | 'deskripsi';

export interface PrestasiNormalizedRow {
  tahun: number;
  nama_prestasi: string;
  tingkat: string;
  nama_siswa: string;
  kategori: string | null;
  deskripsi: string | null;
}

export interface PrestasiImportDryRunMeta {
  activeCategories: ActiveCategoryMatchCandidate[];
  unresolvedCategories: UnresolvedCategorySummary[];
}

const MIN_TAHUN = 1990;
const MAX_NAMA_PRESTASI_LENGTH = 200;
const MAX_NAMA_SISWA_LENGTH = 200;
const MIN_KATEGORI_LENGTH = 2;
const MAX_KATEGORI_LENGTH = 60;
const MAX_DESKRIPSI_LENGTH = 2000;
const EMPTY_PLACEHOLDER_REGEX = /^-{1,3}$/;

const TINGKAT_MAP: Record<string, string> = {
  internasional: 'Internasional',
  international: 'Internasional',
  nasional: 'Nasional',
  national: 'Nasional',
  provinsi: 'Provinsi',
  propinsi: 'Provinsi',
  province: 'Provinsi',
  kabupaten: 'Kabupaten',
  kota: 'Kabupaten',
  kab: 'Kabupaten',
  'kabupaten/kota': 'Kabupaten',
  'kab/kota': 'Kabupaten',
  daerah: 'Kabupaten',
  kecamatan: 'Kecamatan',
  kapanewon: 'Kecamatan',
  kec: 'Kecamatan',
  internal: 'Internal',
  'internal madrasah': 'Internal',
  sekolah: 'Internal',
  madrasah: 'Internal',
  lokal: 'Internal',
};

export const PRESTASI_IMPORT_CONFIG: ImportModuleConfig<PrestasiFieldKey> = {
  moduleId: 'prestasi',
  title: 'Import Prestasi Siswa',
  templateFilename: 'template-import-prestasi-siswa.xlsx',
  sheetName: 'Template Data',
  maxRows: 2000,
  chunkSize: 50,
  guideNotes: [
    'Kolom wajib: Tahun, Nama Prestasi / Kejuaraan, Tingkat, dan Nama Siswa / Tim. Kolom Kategori Prestasi dan Deskripsi bersifat opsional.',
    'Nilai Tingkat yang dikenali: Internasional, Nasional, Provinsi, Kabupaten, Kecamatan, atau Internal (beserta variasi umum seperti Kab/Kota, Propinsi, Sekolah, Lokal).',
    'Kategori Prestasi boleh dikosongkan. Jika diisi, kategori harus sesuai dengan Master Kategori Prestasi aktif atau dipetakan saat langkah resolusi kategori.',
    'Import massal tidak akan mengubah atau menghapus foto dokumentasi prestasi yang sudah ada.',
    'Placeholder kosong seperti "-", "--", atau "---" akan diperlakukan sebagai kosong.',
  ],
  fields: [
    {
      key: 'tahun',
      label: 'Tahun',
      required: true,
      description: 'Tahun diraihnya prestasi atau kejuaraan.',
      aliases: ['tahun', 'tahun prestasi', 'thn', 'year'],
      exampleValues: ['2026', '2025'],
      formatHint: 'Angka bulat (1990 s.d. tahun depan)',
    },
    {
      key: 'nama_prestasi',
      label: 'Nama Prestasi / Kejuaraan',
      required: true,
      description: 'Nama penghargaan, juara, atau kejuaraan yang diraih.',
      aliases: [
        'nama prestasi',
        'prestasi',
        'kejuaraan',
        'nama lomba',
        'lomba',
        'penghargaan',
        'achievement',
      ],
      exampleValues: ['Juara 1 Olimpiade Matematika', 'Juara 2 MHQ Juz 30'],
      formatHint: 'Teks, maks. 200 karakter',
    },
    {
      key: 'tingkat',
      label: 'Tingkat',
      required: true,
      description: 'Skala atau jenjang tingkat lomba.',
      aliases: ['tingkat', 'level', 'jenjang lomba', 'skala'],
      exampleValues: ['Kabupaten', 'Provinsi'],
      formatHint:
        'Internasional, Nasional, Provinsi, Kabupaten, Kecamatan, atau Internal',
    },
    {
      key: 'nama_siswa',
      label: 'Nama Siswa / Tim',
      required: true,
      description: 'Nama peraih prestasi, peserta, atau nama tim.',
      aliases: [
        'nama siswa',
        'siswa',
        'pemenang',
        'peraih',
        'peserta',
        'nama pemenang',
        'nama tim',
      ],
      exampleValues: ['Ahmad Fauzan', 'Tim Futsal MIM'],
      formatHint: 'Teks, maks. 200 karakter',
    },
    {
      key: 'kategori',
      label: 'Kategori Prestasi',
      required: false,
      description: 'Nama kategori yang mengacu ke Master Kategori Prestasi.',
      aliases: [
        'kategori',
        'kategori prestasi',
        'bidang',
        'jenis prestasi',
        'category',
      ],
      exampleValues: ['Akademik', 'Keagamaan & Tahfidz'],
      formatHint: 'Opsional, 2–60 karakter',
    },
    {
      key: 'deskripsi',
      label: 'Deskripsi / Keterangan',
      required: false,
      description: 'Keterangan atau rincian tambahan tentang prestasi.',
      aliases: ['deskripsi', 'keterangan', 'catatan', 'detail', 'description'],
      exampleValues: ['Diselenggarakan oleh Kemenag Kabupaten', ''],
      formatHint: 'Opsional, maks. 2000 karakter',
    },
  ],
};

function toSnapshotValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[\r\n\t]+/g, ' ').trim();
}

function buildPrestasiRawSnapshot(
  raw: Record<string, unknown>,
): Record<string, string> {
  return {
    tahun: toSnapshotValue(raw.tahun),
    nama_prestasi: toSnapshotValue(raw.nama_prestasi),
    tingkat: toSnapshotValue(raw.tingkat),
    nama_siswa: toSnapshotValue(raw.nama_siswa),
    kategori: toSnapshotValue(raw.kategori),
    deskripsi: toSnapshotValue(raw.deskripsi),
  };
}

function normalizeTahunPrestasi(
  value: unknown,
  currentYear: number,
): NormalizeResult<number> {
  const maxYear = currentYear + 1;

  if (value === null || value === undefined) {
    return { ok: false, error: 'Tahun prestasi wajib diisi.' };
  }

  let parsed: number;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || !Number.isInteger(value)) {
      return {
        ok: false,
        error: 'Tahun prestasi harus berupa angka bulat (contoh: 2026).',
      };
    }
    parsed = value;
  } else {
    const cleaned = String(value)
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .replace(/^'+/, '')
      .trim();

    if (!cleaned || EMPTY_PLACEHOLDER_REGEX.test(cleaned)) {
      return { ok: false, error: 'Tahun prestasi wajib diisi.' };
    }

    if (!/^-?\d+$/.test(cleaned)) {
      return {
        ok: false,
        error: 'Tahun prestasi harus berupa angka bulat (contoh: 2026).',
      };
    }

    parsed = Number(cleaned);
  }

  if (!Number.isInteger(parsed) || parsed < MIN_TAHUN || parsed > maxYear) {
    return {
      ok: false,
      error: `Tahun prestasi harus antara ${MIN_TAHUN} dan ${maxYear}.`,
    };
  }

  return { ok: true, value: parsed };
}

/**
 * Normalizes a raw `tingkat` label into one of the canonical Prestasi levels.
 */
export function normalizeTingkatPrestasi(
  value: unknown,
): NormalizeResult<string> {
  const sanitized = sanitizeImportText(value);
  if (!sanitized) {
    return { ok: false, error: 'Tingkat prestasi wajib diisi.' };
  }

  const normalizedKey = sanitized.toLowerCase().replace(/\s+/g, ' ').trim();
  const mapped = TINGKAT_MAP[normalizedKey];
  if (!mapped) {
    return {
      ok: false,
      error:
        'Tingkat prestasi tidak dikenali. Gunakan: Internasional, Nasional, Provinsi, Kabupaten, Kecamatan, atau Internal.',
    };
  }

  return { ok: true, value: mapped };
}

/**
 * Builds the canonical deduplication key for a student achievement record.
 */
export function buildPrestasiDuplicateKey(
  row: Pick<PrestasiNormalizedRow, 'tahun' | 'nama_prestasi' | 'nama_siswa'>,
): string {
  const normalizedNamaPrestasi = normalizeCategoryMatchKey(row.nama_prestasi);
  const normalizedNamaSiswa = normalizeCategoryMatchKey(row.nama_siswa);
  return `prestasi:${row.tahun}|${normalizedNamaPrestasi}|${normalizedNamaSiswa}`;
}

/**
 * Sanitizes, normalizes, and validates a single prestasi import row.
 * Never reads `dokumentasi_url` and never inserts literal apostrophe prefixes.
 */
export function normalizeAndValidatePrestasiRow(
  rowNumber: number,
  raw: Record<string, unknown>,
  options?: { currentYear?: number },
): DryRunRowResult<PrestasiNormalizedRow> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const rawSnapshot = buildPrestasiRawSnapshot(raw);
  const currentYear = options?.currentYear ?? new Date().getFullYear();

  const tahunResult = normalizeTahunPrestasi(raw.tahun, currentYear);
  let tahun = 0;
  if (!tahunResult.ok) {
    errors.push(tahunResult.error);
  } else {
    tahun = tahunResult.value;
  }

  const namaPrestasi = sanitizeImportText(raw.nama_prestasi);
  if (!namaPrestasi) {
    errors.push('Nama prestasi wajib diisi.');
  } else if (namaPrestasi.length > MAX_NAMA_PRESTASI_LENGTH) {
    errors.push(`Nama prestasi maksimal ${MAX_NAMA_PRESTASI_LENGTH} karakter.`);
  }

  const tingkatResult = normalizeTingkatPrestasi(raw.tingkat);
  let tingkat = '';
  if (!tingkatResult.ok) {
    errors.push(tingkatResult.error);
  } else {
    tingkat = tingkatResult.value;
  }

  const namaSiswa = sanitizeImportText(raw.nama_siswa);
  if (!namaSiswa) {
    errors.push('Nama siswa wajib diisi.');
  } else if (namaSiswa.length > MAX_NAMA_SISWA_LENGTH) {
    errors.push(`Nama siswa maksimal ${MAX_NAMA_SISWA_LENGTH} karakter.`);
  }

  const kategoriRaw = sanitizeImportText(raw.kategori);
  let kategori: string | null = null;
  if (kategoriRaw) {
    if (kategoriRaw.length < MIN_KATEGORI_LENGTH) {
      errors.push(`Nama kategori minimal ${MIN_KATEGORI_LENGTH} karakter.`);
    } else if (kategoriRaw.length > MAX_KATEGORI_LENGTH) {
      errors.push(`Nama kategori maksimal ${MAX_KATEGORI_LENGTH} karakter.`);
    }
    kategori = kategoriRaw;
  }

  const deskripsiRaw = sanitizeImportText(raw.deskripsi);
  let deskripsi: string | null = null;
  if (deskripsiRaw) {
    if (deskripsiRaw.length > MAX_DESKRIPSI_LENGTH) {
      errors.push(`Deskripsi maksimal ${MAX_DESKRIPSI_LENGTH} karakter.`);
    }
    deskripsi = deskripsiRaw;
  }

  return {
    rowNumber,
    status: errors.length > 0 ? 'error' : 'valid',
    data: {
      tahun,
      nama_prestasi: namaPrestasi,
      tingkat,
      nama_siswa: namaSiswa,
      kategori,
      deskripsi,
    },
    errors,
    warnings,
    rawSnapshot,
  };
}

/**
 * Marks 2nd+ valid rows sharing the same duplicate key inside the same file/chunk as `error`.
 * Already-errored rows are skipped so they do not pollute the duplicate tracking map.
 */
export function applyPrestasiInFileDeduplication(
  rows: DryRunRowResult<PrestasiNormalizedRow>[],
): DryRunRowResult<PrestasiNormalizedRow>[] {
  const seenKeys = new Map<string, number>();

  return rows.map((row) => {
    const nextRow: DryRunRowResult<PrestasiNormalizedRow> = {
      ...row,
      errors: [...row.errors],
      warnings: [...row.warnings],
    };

    if (nextRow.status === 'error') {
      return nextRow;
    }

    const key = buildPrestasiDuplicateKey(nextRow.data);
    const firstRowNumber = seenKeys.get(key);
    if (firstRowNumber !== undefined) {
      nextRow.status = 'error';
      nextRow.duplicateKey = key;
      nextRow.errors.push(
        `Duplikat prestasi dengan baris #${firstRowNumber} di dalam file.`,
      );
      return nextRow;
    }

    seenKeys.set(key, nextRow.rowNumber);
    return nextRow;
  });
}
