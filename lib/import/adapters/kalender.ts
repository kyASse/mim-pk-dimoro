import {
  normalizeCategoryMatchKey,
  type ActiveCategoryMatchCandidate,
  type UnresolvedCategorySummary,
} from '@/lib/import/category-resolution';
import { normalizeDateToIso, sanitizeImportText } from '@/lib/import/sanitizers';
import type { DryRunRowResult, ImportModuleConfig } from '@/lib/import/types';

export type KalenderFieldKey =
  | 'judul'
  | 'tanggal'
  | 'tanggal_berakhir'
  | 'kategori'
  | 'waktu'
  | 'deskripsi';

export interface KalenderNormalizedRow {
  judul: string;
  tanggal: string;
  tanggal_berakhir: string | null;
  kategori: string;
  waktu: string | null;
  deskripsi: string | null;
}

export interface KalenderImportDryRunMeta {
  activeCategories: ActiveCategoryMatchCandidate[];
  unresolvedCategories: UnresolvedCategorySummary[];
}

const MAX_JUDUL_LENGTH = 200;
const MIN_KATEGORI_LENGTH = 2;
const MAX_KATEGORI_LENGTH = 60;
const MAX_WAKTU_LENGTH = 100;
const MAX_DESKRIPSI_LENGTH = 2000;

export const KALENDER_IMPORT_CONFIG: ImportModuleConfig<KalenderFieldKey> = {
  moduleId: 'kalender',
  title: 'Import Kalender Akademik',
  templateFilename: 'template-import-kalender-akademik.xlsx',
  sheetName: 'Template Data',
  maxRows: 2000,
  chunkSize: 50,
  guideNotes: [
    'Kolom wajib: Judul Kegiatan, Tanggal Mulai, dan Kategori Kegiatan. Kolom Tanggal Berakhir, Waktu, dan Deskripsi bersifat opsional.',
    'Format tanggal yang didukung: YYYY-MM-DD, DD/MM/YYYY, DD.MM.YYYY, nama bulan Indonesia (mis. 13 Juli 2026), atau tanggal asli Excel.',
    'Jika Tanggal Berakhir sama dengan Tanggal Mulai, sistem otomatis menyimpannya sebagai kegiatan 1 hari.',
    'Warna label kegiatan selalu diambil otomatis dari Master Kategori di server (kolom warna di file tidak dibaca).',
    'Placeholder kosong seperti "-", "--", atau "---" akan diperlakukan sebagai kosong.',
  ],
  fields: [
    {
      key: 'judul',
      label: 'Judul Kegiatan',
      required: true,
      description: 'Nama atau judul kegiatan pada kalender akademik.',
      aliases: [
        'judul',
        'judul kegiatan',
        'nama kegiatan',
        'kegiatan',
        'agenda',
        'event',
        'title',
        'uraian kegiatan',
      ],
      exampleValues: ['MPLS Tahun Ajaran Baru', 'Asesmen Tengah Semester'],
      formatHint: 'Teks, maks. 200 karakter',
    },
    {
      key: 'tanggal',
      label: 'Tanggal Mulai',
      required: true,
      description: 'Tanggal dimulainya kegiatan.',
      aliases: [
        'tanggal',
        'tanggal mulai',
        'tgl mulai',
        'tgl',
        'mulai',
        'start date',
        'date',
      ],
      exampleValues: ['2026-07-13', '2026-09-21'],
      formatHint: 'YYYY-MM-DD atau DD/MM/YYYY',
    },
    {
      key: 'tanggal_berakhir',
      label: 'Tanggal Berakhir',
      required: false,
      description: 'Tanggal berakhirnya kegiatan untuk rentang multi-hari.',
      aliases: [
        'tanggal berakhir',
        'tanggal selesai',
        'tgl berakhir',
        'tgl selesai',
        'selesai',
        'sampai',
        'end date',
      ],
      exampleValues: ['2026-07-15', ''],
      formatHint: 'Opsional, >= Tanggal Mulai',
    },
    {
      key: 'kategori',
      label: 'Kategori Kegiatan',
      required: true,
      description: 'Nama kategori kegiatan yang mengacu ke Master Kategori Kalender.',
      aliases: [
        'kategori',
        'kategori kegiatan',
        'jenis kegiatan',
        'jenis',
        'category',
        'tipe',
      ],
      exampleValues: ['Kegiatan Sekolah', 'Libur Umum'],
      formatHint: 'Teks, 2–60 karakter',
    },
    {
      key: 'waktu',
      label: 'Waktu / Jam',
      required: false,
      description: 'Keterangan jam pelaksanaan kegiatan.',
      aliases: ['waktu', 'jam', 'pukul', 'time', 'jadwal waktu'],
      exampleValues: ['07:00 - 11:30 WIB', 'Seharian'],
      formatHint: 'Opsional, maks. 100 karakter',
    },
    {
      key: 'deskripsi',
      label: 'Deskripsi / Keterangan',
      required: false,
      description: 'Rincian atau catatan tambahan mengenai kegiatan.',
      aliases: [
        'deskripsi',
        'keterangan',
        'catatan',
        'detail',
        'uraian',
        'description',
        'notes',
      ],
      exampleValues: [
        'Kegiatan pengenalan lingkungan madrasah',
        'Dilaksanakan serentak',
      ],
      formatHint: 'Opsional, maks. 2000 karakter',
    },
  ],
};

function toSnapshotValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
  }
  return String(value).replace(/[\r\n\t]+/g, ' ').trim();
}

function buildKalenderRawSnapshot(
  raw: Record<string, unknown>,
): Record<string, string> {
  return {
    judul: toSnapshotValue(raw.judul),
    tanggal: toSnapshotValue(raw.tanggal),
    tanggal_berakhir: toSnapshotValue(raw.tanggal_berakhir),
    kategori: toSnapshotValue(raw.kategori),
    waktu: toSnapshotValue(raw.waktu),
    deskripsi: toSnapshotValue(raw.deskripsi),
  };
}

/**
 * Builds the canonical deduplication key for a calendar event.
 */
export function buildKalenderDuplicateKey(
  row: Pick<KalenderNormalizedRow, 'judul' | 'tanggal' | 'tanggal_berakhir'>,
): string {
  const normalizedJudul = normalizeCategoryMatchKey(row.judul);
  return `kalender:${normalizedJudul}|${row.tanggal}|${row.tanggal_berakhir ?? ''}`;
}

/**
 * Sanitizes, normalizes, and validates a single calendar import row.
 * Never reads `warna` from spreadsheet input and never inserts literal apostrophe prefixes.
 */
export function normalizeAndValidateKalenderRow(
  rowNumber: number,
  raw: Record<string, unknown>,
): DryRunRowResult<KalenderNormalizedRow> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const rawSnapshot = buildKalenderRawSnapshot(raw);

  const judul = sanitizeImportText(raw.judul);
  if (!judul) {
    errors.push('Judul kegiatan wajib diisi.');
  } else if (judul.length > MAX_JUDUL_LENGTH) {
    errors.push(`Judul kegiatan maksimal ${MAX_JUDUL_LENGTH} karakter.`);
  }

  const startDateResult = normalizeDateToIso(raw.tanggal);
  let tanggal = '';
  if (!startDateResult.ok) {
    errors.push(startDateResult.error);
  } else if (!startDateResult.value) {
    errors.push('Tanggal mulai wajib diisi.');
  } else {
    tanggal = startDateResult.value;
  }

  const endDateResult = normalizeDateToIso(raw.tanggal_berakhir);
  let tanggalBerakhir: string | null = null;
  if (!endDateResult.ok) {
    errors.push(endDateResult.error);
  } else if (endDateResult.value) {
    if (tanggal && endDateResult.value < tanggal) {
      errors.push('Tanggal berakhir tidak boleh lebih awal dari tanggal mulai.');
      tanggalBerakhir = endDateResult.value;
    } else if (tanggal && endDateResult.value === tanggal) {
      tanggalBerakhir = null;
    } else {
      tanggalBerakhir = endDateResult.value;
    }
  }

  const kategori = sanitizeImportText(raw.kategori);
  if (!kategori) {
    errors.push('Kategori kegiatan wajib diisi.');
  } else if (kategori.length < MIN_KATEGORI_LENGTH) {
    errors.push(`Nama kategori minimal ${MIN_KATEGORI_LENGTH} karakter.`);
  } else if (kategori.length > MAX_KATEGORI_LENGTH) {
    errors.push(`Nama kategori maksimal ${MAX_KATEGORI_LENGTH} karakter.`);
  }

  const waktuRaw = sanitizeImportText(raw.waktu);
  let waktu: string | null = null;
  if (waktuRaw) {
    if (waktuRaw.length > MAX_WAKTU_LENGTH) {
      errors.push(`Waktu maksimal ${MAX_WAKTU_LENGTH} karakter.`);
    }
    waktu = waktuRaw;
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
      judul,
      tanggal,
      tanggal_berakhir: tanggalBerakhir,
      kategori,
      waktu,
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
export function applyKalenderInFileDeduplication(
  rows: DryRunRowResult<KalenderNormalizedRow>[],
): DryRunRowResult<KalenderNormalizedRow>[] {
  const seenKeys = new Map<string, number>();

  return rows.map((row) => {
    const nextRow: DryRunRowResult<KalenderNormalizedRow> = {
      ...row,
      errors: [...row.errors],
      warnings: [...row.warnings],
    };

    if (nextRow.status === 'error') {
      return nextRow;
    }

    const key = buildKalenderDuplicateKey(nextRow.data);
    const firstRowNumber = seenKeys.get(key);
    if (firstRowNumber !== undefined) {
      nextRow.status = 'error';
      nextRow.duplicateKey = key;
      nextRow.errors.push(
        `Duplikat kegiatan dengan baris #${firstRowNumber} di dalam file.`,
      );
      return nextRow;
    }

    seenKeys.set(key, nextRow.rowNumber);
    return nextRow;
  });
}
