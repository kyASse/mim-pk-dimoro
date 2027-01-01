import type { StatusSiswa } from '@/lib/validations/siswa';
import type { DryRunRowResult, ImportModuleConfig } from '@/lib/import/types';
import {
  normalizeDateToIso,
  normalizeGender,
  normalizeNumericId,
  normalizePhoneNumber,
  normalizeStatusSiswa,
  sanitizeImportText,
} from '@/lib/import/sanitizers';

export type SiswaEmisFieldKey =
  | 'nama_lengkap'
  | 'nisn'
  | 'nik'
  | 'nis_lokal'
  | 'jenis_kelamin'
  | 'tempat_lahir'
  | 'tanggal_lahir'
  | 'rombel'
  | 'nama_ayah'
  | 'nama_ibu'
  | 'nomor_telepon_ortu'
  | 'alamat'
  | 'status_siswa'
  | 'tahun_masuk';

export interface SiswaEmisNormalizedRow {
  nama_lengkap: string;
  nisn: string | null;
  nik: string | null;
  nis_lokal: string | null;
  jenis_kelamin: 'L' | 'P' | null;
  tempat_lahir: string | null;
  tanggal_lahir: string | null;
  rombel_raw: string | null;
  rombel_id: string | null;
  rombel_nama: string | null;
  nama_ayah: string | null;
  nama_ibu: string | null;
  nomor_telepon_ortu: string | null;
  alamat: string | null;
  status_siswa: StatusSiswa;
  tahun_masuk: number | null;
}

export interface ActiveRombelMatchCandidate {
  id: string;
  nama: string;
  tingkat: number;
  tahun_ajaran: string;
}

export interface UnresolvedRombelSummary {
  rawName: string;
  normalizedKey: string;
  rowCount: number;
  inferredTingkat: number;
}

export type RombelResolutionChoice =
  | { mode: 'map'; rombelId: string }
  | { mode: 'create'; nama: string; tingkat: number }
  | { mode: 'empty' };

export interface SiswaImportDryRunMeta {
  tahunAjaran: string;
  activeRombels: ActiveRombelMatchCandidate[];
  unresolvedRombels: UnresolvedRombelSummary[];
}

export const SISWA_EMIS_IMPORT_CONFIG: ImportModuleConfig<SiswaEmisFieldKey> = {
  moduleId: 'siswa-emis',
  title: 'Import Data Siswa (EMIS / Excel)',
  templateFilename: 'template-import-siswa-emis.xlsx',
  sheetName: 'Template Data',
  maxRows: 2000,
  chunkSize: 50,
  guideNotes: [
    'WAJIB: Format kolom NISN, NIK, NIS Lokal, dan No. HP sebagai Text di Excel sebelum mengisi atau menyimpan agar angka panjang tidak berubah menjadi notasi ilmiah (E+) atau kehilangan angka nol (0) di depan.',
    'Hanya kolom Nama Lengkap yang wajib diisi; kolom lain bersifat opsional dan nilai kosong atau "-", "--", "---" akan disimpan sebagai kosong.',
    'Baris kop/judul di bagian atas file ekspor EMIS akan dideteksi otomatis pada langkah Pemetaan Kolom.',
    'Jika nama Rombel/Kelas belum terdaftar pada Tahun Ajaran terpilih, Anda dapat memetakannya atau membuatnya otomatis di langkah Pratinjau.',
  ],
  fields: [
    {
      key: 'nama_lengkap',
      label: 'Nama Lengkap',
      required: true,
      description: 'Nama lengkap peserta didik sesuai akta/EMIS.',
      aliases: [
        'nama lengkap',
        'nama siswa',
        'nama peserta didik',
        'nama',
        'full name',
        'student name',
      ],
      exampleValues: ['Ahmad Zaidan Pratama', 'Siti Aisyah Putri'],
      formatHint: 'Teks, maks. 160 karakter',
    },
    {
      key: 'nisn',
      label: 'NISN',
      required: false,
      description: 'Nomor Induk Siswa Nasional (tepat 10 digit angka bila diisi).',
      aliases: ['nisn', 'no nisn', 'nomor nisn'],
      exampleValues: ['0123456789', '0134567890'],
      formatHint: 'Tepat 10 digit angka (format kolom Text)',
    },
    {
      key: 'nik',
      label: 'NIK',
      required: false,
      description: 'Nomor Induk Kependudukan siswa (tepat 16 digit angka bila diisi).',
      aliases: [
        'nik',
        'nik siswa',
        'no nik',
        'nomor nik',
        'nomor induk kependudukan',
        'no ktp',
        'no kk/nik',
      ],
      exampleValues: ['3309011201180001', '3309015503180002'],
      formatHint: 'Tepat 16 digit angka (format kolom Text)',
    },
    {
      key: 'nis_lokal',
      label: 'NIS Lokal',
      required: false,
      description: 'Nomor induk lokal madrasah (alfanumerik maks. 40 karakter).',
      aliases: [
        'nis lokal',
        'nis',
        'no induk',
        'nomor induk',
        'no induk lokal',
        'no induk siswa',
      ],
      exampleValues: ['2026-001', '2026-002'],
      formatHint: 'Huruf/angka/.-/ maks. 40 karakter (format kolom Text)',
    },
    {
      key: 'jenis_kelamin',
      label: 'Jenis Kelamin',
      required: false,
      description: 'Jenis kelamin siswa: L (Laki-laki) atau P (Perempuan).',
      aliases: ['jenis kelamin', 'jk', 'l/p', 'kelamin', 'gender', 'sex'],
      exampleValues: ['L', 'P'],
      formatHint: 'L / P / Laki-laki / Perempuan',
    },
    {
      key: 'tempat_lahir',
      label: 'Tempat Lahir',
      required: false,
      description: 'Kota atau kabupaten tempat lahir siswa.',
      aliases: ['tempat lahir', 'tmp lahir', 'kota lahir', 'tpt lahir'],
      exampleValues: ['Boyolali', 'Surakarta'],
      formatHint: 'Teks, maks. 100 karakter',
    },
    {
      key: 'tanggal_lahir',
      label: 'Tanggal Lahir',
      required: false,
      description: 'Tanggal lahir siswa.',
      aliases: ['tanggal lahir', 'tgl lahir', 'dob', 'date of birth', 'lahir'],
      exampleValues: ['2018-01-12', '15/03/2018'],
      formatHint: 'YYYY-MM-DD, DD/MM/YYYY, atau tanggal Excel',
    },
    {
      key: 'rombel',
      label: 'Rombel',
      required: false,
      description: 'Nama rombel/kelas pada tahun ajaran yang dipilih.',
      aliases: [
        'rombel',
        'nama rombel',
        'kelas',
        'nama kelas',
        'tingkat/rombel',
        'kelompok',
        'kelompok belajar',
      ],
      exampleValues: ['Kelas 1A', 'Kelas 1B'],
      formatHint: 'Contoh: Kelas 1A, 1A, 3-B',
    },
    {
      key: 'nama_ayah',
      label: 'Nama Ayah',
      required: false,
      description: 'Nama ayah kandung atau wali laki-laki.',
      aliases: ['nama ayah', 'nama ayah kandung', 'ayah', 'ayah kandung'],
      exampleValues: ['Budi Santoso', 'Hendra Wijaya'],
      formatHint: 'Teks, maks. 160 karakter',
    },
    {
      key: 'nama_ibu',
      label: 'Nama Ibu',
      required: false,
      description: 'Nama ibu kandung atau wali perempuan.',
      aliases: ['nama ibu', 'nama ibu kandung', 'ibu', 'ibu kandung'],
      exampleValues: ['Siti Aminah', 'Dewi Lestari'],
      formatHint: 'Teks, maks. 160 karakter',
    },
    {
      key: 'nomor_telepon_ortu',
      label: 'No. HP Orang Tua',
      required: false,
      description: 'Nomor telepon/WhatsApp orang tua atau wali.',
      aliases: [
        'no hp',
        'no hp ortu',
        'nomor hp',
        'no telepon',
        'nomor telepon',
        'telepon',
        'no wa',
        'whatsapp',
        'hp orang tua',
        'no telp',
      ],
      exampleValues: ['081234567890', '085678901234'],
      formatHint: 'Awali 0 / 08 / +62 (format kolom Text)',
    },
    {
      key: 'alamat',
      label: 'Alamat',
      required: false,
      description: 'Alamat domisili atau tempat tinggal siswa.',
      aliases: [
        'alamat',
        'alamat lengkap',
        'alamat siswa',
        'alamat rumah',
        'domisili',
        'alamat tempat tinggal',
      ],
      exampleValues: ['Dk. Dimoro RT 01/RW 02, Karanggede', 'Jl. Melati No. 12'],
      formatHint: 'Teks, maks. 500 karakter',
    },
    {
      key: 'status_siswa',
      label: 'Status Siswa',
      required: false,
      description: 'Status keaktifan siswa (aktif, lulus, mutasi, nonaktif).',
      aliases: [
        'status',
        'status siswa',
        'status aktif',
        'keadaan siswa',
        'keterangan status',
      ],
      exampleValues: ['Aktif', 'Lulus'],
      formatHint: 'Aktif / Lulus / Mutasi / Nonaktif (kosong = Aktif)',
    },
    {
      key: 'tahun_masuk',
      label: 'Tahun Masuk',
      required: false,
      description: 'Tahun masuk atau angkatan peserta didik.',
      aliases: ['tahun masuk', 'thn masuk', 'angkatan', 'tahun ajaran masuk'],
      exampleValues: ['2026', '2025'],
      formatHint: '4 digit tahun (1990-2100)',
    },
  ],
};

const ROMBEL_PREFIX_REGEX = /^(?:kelas|kls)(?=\s|[._-]|\d|$)[\s._-]*/i;

/**
 * Menormalkan nama rombel menjadi kunci pencocokan konsisten
 * (mis. "Kelas 1A", "1-A", "kls 1 a" -> "1a").
 */
export function normalizeRombelMatchKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(ROMBEL_PREFIX_REGEX, '')
    .replace(/[\s\-_.]+/g, '');
}

/**
 * Menebak tingkat MI (1..6) dari awal nama rombel; mengembalikan 0 bila di luar 1..6.
 */
export function inferTingkatFromRombelName(raw: string): number {
  const stripped = raw.trim().toLowerCase().replace(ROMBEL_PREFIX_REGEX, '').trim();
  const match = stripped.match(/^(\d+)/);
  if (!match) {
    return 0;
  }

  const tingkat = Number(match[1]);
  return tingkat >= 1 && tingkat <= 6 ? tingkat : 0;
}

/**
 * Mencocokkan nama rombel mentah dari file dengan daftar rombel aktif tahun ajaran terpilih.
 */
export function matchRombelByName(
  rawRombel: string | null | undefined,
  activeRombels: ActiveRombelMatchCandidate[]
): ActiveRombelMatchCandidate | null {
  if (!rawRombel) {
    return null;
  }

  const targetKey = normalizeRombelMatchKey(rawRombel);
  if (!targetKey) {
    return null;
  }

  return (
    activeRombels.find(
      (candidate) => normalizeRombelMatchKey(candidate.nama) === targetKey
    ) ?? null
  );
}

function normalizeOptionalText(
  value: unknown,
  label: string,
  maxLength: number,
  errors: string[]
): string | null {
  const cleaned = sanitizeImportText(value);
  if (!cleaned) {
    return null;
  }
  if (cleaned.length > maxLength) {
    errors.push(`${label} maksimal ${maxLength} karakter.`);
  }
  return cleaned;
}

function normalizeTahunMasuk(value: unknown, errors: string[]): number | null {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value) || !Number.isInteger(value)) {
      errors.push('Tahun masuk harus berupa bilangan bulat.');
      return null;
    }
    if (value < 1990 || value > 2100) {
      errors.push('Tahun masuk harus antara 1990 hingga 2100.');
      return null;
    }
    return value;
  }

  const withoutPlaceholder = sanitizeImportText(value);
  if (!withoutPlaceholder) {
    return null;
  }

  const cleaned = sanitizeImportText(value, { allowLeadingPlusMinus: true })
    .replace(/^'+/, '')
    .trim();

  if (!/^\d+$/.test(cleaned)) {
    errors.push('Tahun masuk harus berupa angka tahun yang valid (1990-2100).');
    return null;
  }

  const year = Number(cleaned);
  if (year < 1990 || year > 2100) {
    errors.push('Tahun masuk harus antara 1990 hingga 2100.');
    return null;
  }

  return year;
}

function buildRawSnapshot(rawRecord: Record<string, unknown>): Record<string, string> {
  const snapshot: Record<string, string> = {};
  for (const field of SISWA_EMIS_IMPORT_CONFIG.fields) {
    const val = rawRecord[field.key];
    snapshot[field.key] = val === null || val === undefined ? '' : String(val).trim();
  }
  return snapshot;
}

/**
 * Menormalkan dan memvalidasi satu baris mentah data siswa EMIS sebelum deduplikasi.
 */
export function normalizeAndValidateSiswaRow(
  rawRecord: Record<string, unknown>,
  _rowNumber: number
): {
  data: SiswaEmisNormalizedRow;
  errors: string[];
  warnings: string[];
  rawSnapshot: Record<string, string>;
} {
  const errors: string[] = [];
  const warnings: string[] = [];
  const rawSnapshot = buildRawSnapshot(rawRecord);

  const namaLengkap = sanitizeImportText(rawRecord.nama_lengkap);
  if (!namaLengkap) {
    errors.push('Nama lengkap wajib diisi.');
  } else if (namaLengkap.length > 160) {
    errors.push('Nama lengkap maksimal 160 karakter.');
  }

  const nisnResult = normalizeNumericId(rawRecord.nisn, {
    expectedLength: 10,
    label: 'NISN',
  });
  if (!nisnResult.ok) {
    errors.push(nisnResult.error);
  }

  const nikResult = normalizeNumericId(rawRecord.nik, {
    expectedLength: 16,
    label: 'NIK',
  });
  if (!nikResult.ok) {
    errors.push(nikResult.error);
  }

  const nisLokalResult = normalizeNumericId(rawRecord.nis_lokal, {
    allowAlphanumeric: true,
    maxLength: 40,
    label: 'NIS Lokal',
  });
  if (!nisLokalResult.ok) {
    errors.push(nisLokalResult.error);
  }

  const genderResult = normalizeGender(rawRecord.jenis_kelamin);
  if (!genderResult.ok) {
    errors.push(genderResult.error);
  }

  const tempatLahir = normalizeOptionalText(
    rawRecord.tempat_lahir,
    'Tempat lahir',
    100,
    errors
  );

  const dobResult = normalizeDateToIso(rawRecord.tanggal_lahir);
  if (!dobResult.ok) {
    errors.push(dobResult.error);
  }

  const rombelRawText = sanitizeImportText(rawRecord.rombel);
  const rombelRaw = rombelRawText ? rombelRawText : null;

  const namaAyah = normalizeOptionalText(
    rawRecord.nama_ayah,
    'Nama ayah',
    160,
    errors
  );
  const namaIbu = normalizeOptionalText(rawRecord.nama_ibu, 'Nama ibu', 160, errors);

  const phoneResult = normalizePhoneNumber(rawRecord.nomor_telepon_ortu);
  if (!phoneResult.ok) {
    errors.push(phoneResult.error);
  }

  const alamat = normalizeOptionalText(rawRecord.alamat, 'Alamat', 500, errors);

  const statusResult = normalizeStatusSiswa(rawRecord.status_siswa);
  if (!statusResult.ok) {
    errors.push(statusResult.error);
  }

  const tahunMasuk = normalizeTahunMasuk(rawRecord.tahun_masuk, errors);

  return {
    data: {
      nama_lengkap: namaLengkap,
      nisn: nisnResult.ok ? nisnResult.value : null,
      nik: nikResult.ok ? nikResult.value : null,
      nis_lokal: nisLokalResult.ok ? nisLokalResult.value : null,
      jenis_kelamin: genderResult.ok ? genderResult.value : null,
      tempat_lahir: tempatLahir,
      tanggal_lahir: dobResult.ok ? dobResult.value : null,
      rombel_raw: rombelRaw,
      rombel_id: null,
      rombel_nama: null,
      nama_ayah: namaAyah,
      nama_ibu: namaIbu,
      nomor_telepon_ortu: phoneResult.ok ? phoneResult.value : null,
      alamat,
      status_siswa: statusResult.ok ? statusResult.value : 'aktif',
      tahun_masuk: tahunMasuk,
    },
    errors,
    warnings,
    rawSnapshot,
  };
}

function normalizeNameKey(name: string): string {
  return name.trim().toLowerCase();
}

/**
 * Deduplikasi internal file (Tingkat 1):
 * 1) NISN sama -> error
 * 2) NIK sama + nama sama -> error; NIK sama + nama beda -> tetap valid dengan warning saudara kandung
 * 3) Fallback (nama + tanggal_lahir) saat NISN & NIK kosong -> error
 * Baris yang sudah berstatus 'error' dilewati agar tidak mencemari kunci pembanding.
 */
export function applyInFileDeduplication(
  rows: DryRunRowResult<SiswaEmisNormalizedRow>[]
): DryRunRowResult<SiswaEmisNormalizedRow>[] {
  const seenNisn = new Map<string, number>();
  const seenNik = new Map<string, Array<{ rowNumber: number; normalizedName: string }>>();
  const seenNameDob = new Map<string, number>();

  return rows.map((row) => {
    const nextRow: DryRunRowResult<SiswaEmisNormalizedRow> = {
      ...row,
      errors: [...row.errors],
      warnings: [...row.warnings],
    };

    if (nextRow.status === 'error') {
      return nextRow;
    }

    const { nisn, nik, nama_lengkap, tanggal_lahir } = nextRow.data;
    const normalizedName = normalizeNameKey(nama_lengkap);

    if (nisn) {
      const existingNisnRow = seenNisn.get(nisn);
      if (existingNisnRow !== undefined) {
        nextRow.status = 'error';
        nextRow.errors.push(
          `Duplikat NISN dengan baris #${existingNisnRow} di dalam file`
        );
        return nextRow;
      }
    }

    if (nik) {
      const existingNikRows = seenNik.get(nik) ?? [];
      if (existingNikRows.length > 0) {
        const sameNameMatch = existingNikRows.find(
          (entry) => entry.normalizedName === normalizedName
        );
        if (sameNameMatch) {
          nextRow.status = 'error';
          nextRow.errors.push(
            `Duplikat NIK & nama dengan baris #${sameNameMatch.rowNumber} di dalam file`
          );
          return nextRow;
        }

        const firstNikRow = existingNikRows[0].rowNumber;
        nextRow.warnings.push(
          `NIK sama dengan baris #${firstNikRow} — pastikan bukan kesalahan input atau data saudara kandung.`
        );
      }
    }

    const nameDobKey =
      normalizedName && tanggal_lahir ? `${normalizedName}::${tanggal_lahir}` : null;

    if (!nisn && !nik && nameDobKey) {
      const existingNameDobRow = seenNameDob.get(nameDobKey);
      if (existingNameDobRow !== undefined) {
        nextRow.status = 'error';
        nextRow.errors.push(
          `Duplikat nama & tanggal lahir dengan baris #${existingNameDobRow} di dalam file`
        );
        return nextRow;
      }
    }

    if (nisn && !seenNisn.has(nisn)) {
      seenNisn.set(nisn, nextRow.rowNumber);
    }

    if (nik) {
      const list = seenNik.get(nik) ?? [];
      list.push({ rowNumber: nextRow.rowNumber, normalizedName });
      seenNik.set(nik, list);
    }

    if (nameDobKey && !seenNameDob.has(nameDobKey)) {
      seenNameDob.set(nameDobKey, nextRow.rowNumber);
    }

    return nextRow;
  });
}
