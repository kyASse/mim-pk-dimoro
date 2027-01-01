import type { StatusSiswa } from '@/lib/validations/siswa';

export type NormalizeResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

const EMPTY_PLACEHOLDER_REGEX = /^-{1,3}$/;
const SCIENTIFIC_NOTATION_REGEX = /\d[eE][+-]?\d/;

const INDONESIAN_MONTHS: Record<string, number> = {
  januari: 1,
  jan: 1,
  februari: 2,
  feb: 2,
  pebruari: 2,
  peb: 2,
  maret: 3,
  mar: 3,
  april: 4,
  apr: 4,
  mei: 5,
  may: 5,
  juni: 6,
  jun: 6,
  juli: 7,
  jul: 7,
  agustus: 8,
  agu: 8,
  ags: 8,
  agst: 8,
  aug: 8,
  september: 9,
  sep: 9,
  sept: 9,
  oktober: 10,
  okt: 10,
  oct: 10,
  november: 11,
  nov: 11,
  nopember: 11,
  nop: 11,
  desember: 12,
  des: 12,
  dec: 12,
};

const GENDER_MALE_TOKENS = new Set([
  'l',
  'laki-laki',
  'laki laki',
  'laki',
  'lk',
  'pria',
  'male',
  'm',
]);

const GENDER_FEMALE_TOKENS = new Set([
  'p',
  'perempuan',
  'pr',
  'wanita',
  'female',
  'f',
]);

const STATUS_SYNONYMS: Record<string, StatusSiswa> = {
  aktif: 'aktif',
  active: 'aktif',
  'siswa aktif': 'aktif',
  'masih aktif': 'aktif',
  terdaftar: 'aktif',
  belajar: 'aktif',
  lulus: 'lulus',
  alumni: 'lulus',
  tamat: 'lulus',
  graduated: 'lulus',
  mutasi: 'mutasi',
  pindah: 'mutasi',
  'mutasi keluar': 'mutasi',
  'pindah keluar': 'mutasi',
  'pindah sekolah': 'mutasi',
  nonaktif: 'nonaktif',
  'non aktif': 'nonaktif',
  'non-aktif': 'nonaktif',
  'tidak aktif': 'nonaktif',
  keluar: 'nonaktif',
  'drop out': 'nonaktif',
  do: 'nonaktif',
  'mengundurkan diri': 'nonaktif',
  meninggal: 'nonaktif',
  wafat: 'nonaktif',
  dikeluarkan: 'nonaktif',
};

function cleanControlCharsAndSpaces(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }

  return String(value)
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[\x00-\x1F\x7F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isEmptyPlaceholder(trimmed: string): boolean {
  return EMPTY_PLACEHOLDER_REGEX.test(trimmed);
}

function formatValidIsoDate(year: number, month: number, day: number): string | null {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 1900 ||
    year > 2100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    return null;
  }

  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Membersihkan teks impor spreadsheet tanpa pernah menyisipkan prefix apostrof (') literal.
 * Menormalkan placeholder kosong Excel Indonesia ("-", "--", "---") menjadi string kosong.
 */
export function sanitizeImportText(
  value: unknown,
  options?: { allowLeadingPlusMinus?: boolean; emptyPlaceholders?: boolean }
): string {
  const cleaned = cleanControlCharsAndSpaces(value);
  if (!cleaned) {
    return '';
  }

  if (options?.emptyPlaceholders !== false && isEmptyPlaceholder(cleaned)) {
    return '';
  }

  const stripped = options?.allowLeadingPlusMinus
    ? cleaned.replace(/^[=@\s]+/, '')
    : cleaned.replace(/^[=@+\-\s]+/, '');

  return stripped.trim();
}

/**
 * Menormalkan dan memvalidasi ID numerik (seperti NISN/NIK) atau alfanumerik (NIS Lokal).
 * Menolak notasi ilmiah Excel, angka float/unsafe integer, dan panjang tidak sesuai tanpa zero-padding.
 */
export function normalizeNumericId(
  value: unknown,
  options?: {
    expectedLength?: number;
    label?: string;
    allowAlphanumeric?: boolean;
    maxLength?: number;
  }
): NormalizeResult<string | null> {
  const label = options?.label ?? 'Nomor';
  const scientificError = `${label} terpotong/notasi ilmiah dari Excel. Format kolom sebagai Text sebelum menyimpan.`;

  if (value === null || value === undefined) {
    return { ok: true, value: null };
  }

  if (typeof value === 'number') {
    if (
      !Number.isFinite(value) ||
      !Number.isInteger(value) ||
      Math.abs(value) > Number.MAX_SAFE_INTEGER
    ) {
      return { ok: false, error: scientificError };
    }
    if (value < 0) {
      return { ok: false, error: `${label} tidak boleh bernilai negatif.` };
    }
  }

  const raw = cleanControlCharsAndSpaces(value);
  if (!raw || isEmptyPlaceholder(raw)) {
    return { ok: true, value: null };
  }

  if (SCIENTIFIC_NOTATION_REGEX.test(raw)) {
    return { ok: false, error: scientificError };
  }

  const withoutQuote = raw.replace(/^'+/, '').trim();
  if (!withoutQuote || isEmptyPlaceholder(withoutQuote)) {
    return { ok: true, value: null };
  }

  if (options?.allowAlphanumeric) {
    const normalized = withoutQuote.replace(/\s+/g, '');
    const maxLength = options.maxLength ?? 40;

    if (normalized.length > maxLength) {
      return { ok: false, error: `${label} maksimal ${maxLength} karakter.` };
    }
    if (!/^[A-Za-z0-9./-]+$/.test(normalized)) {
      return {
        ok: false,
        error: `${label} hanya boleh berisi huruf, angka, titik, strip, atau garis miring.`,
      };
    }
    if (
      options.expectedLength !== undefined &&
      normalized.length !== options.expectedLength
    ) {
      return {
        ok: false,
        error: `${label} harus tepat ${options.expectedLength} karakter.`,
      };
    }

    return { ok: true, value: normalized };
  }

  const digitsOnly = withoutQuote.replace(/[\s.-]+/g, '');
  if (!digitsOnly) {
    return { ok: true, value: null };
  }

  if (!/^\d+$/.test(digitsOnly)) {
    return {
      ok: false,
      error:
        options?.expectedLength !== undefined
          ? `${label} harus tepat ${options.expectedLength} digit angka.`
          : `${label} hanya boleh berisi angka.`,
    };
  }

  if (
    options?.expectedLength !== undefined &&
    digitsOnly.length !== options.expectedLength
  ) {
    return {
      ok: false,
      error: `${label} harus tepat ${options.expectedLength} digit angka.`,
    };
  }

  if (options?.maxLength !== undefined && digitsOnly.length > options.maxLength) {
    return {
      ok: false,
      error: `${label} maksimal ${options.maxLength} digit.`,
    };
  }

  return { ok: true, value: digitsOnly };
}

/**
 * Menormalkan nomor telepon Indonesia (awalan +62, 62, 08, atau 0) dengan 8-16 digit.
 */
export function normalizePhoneNumber(value: unknown): NormalizeResult<string | null> {
  const scientificError =
    'Nomor telepon terpotong/notasi ilmiah dari Excel. Format kolom sebagai Text sebelum menyimpan.';

  if (value === null || value === undefined) {
    return { ok: true, value: null };
  }

  if (typeof value === 'number') {
    if (
      !Number.isFinite(value) ||
      !Number.isInteger(value) ||
      Math.abs(value) > Number.MAX_SAFE_INTEGER
    ) {
      return { ok: false, error: scientificError };
    }
  }

  const raw = cleanControlCharsAndSpaces(value);
  if (!raw || isEmptyPlaceholder(raw)) {
    return { ok: true, value: null };
  }

  if (SCIENTIFIC_NOTATION_REGEX.test(raw)) {
    return { ok: false, error: scientificError };
  }

  const cleaned = raw.replace(/^'+/, '').replace(/[\s().-]+/g, '');
  if (!cleaned || isEmptyPlaceholder(cleaned)) {
    return { ok: true, value: null };
  }

  if (!/^(\+62|62|0)\d+$/.test(cleaned)) {
    return {
      ok: false,
      error: 'Format nomor telepon tidak valid. Gunakan awalan 0, 08, 62, atau +62.',
    };
  }

  const digitCount = cleaned.startsWith('+') ? cleaned.length - 1 : cleaned.length;
  if (digitCount < 8 || digitCount > 16 || cleaned.length > 30) {
    return {
      ok: false,
      error: 'Nomor telepon harus terdiri dari 8 hingga 16 digit.',
    };
  }

  return { ok: true, value: cleaned };
}

/**
 * Menormalkan tanggal dari Date UTC, nomor serial Excel (20000..60000, epoch 1899-12-30),
 * format ISO/DD-MM-YYYY/DD.MM.YYYY, atau nama bulan Indonesia ke ISO YYYY-MM-DD.
 */
export function normalizeDateToIso(value: unknown): NormalizeResult<string | null> {
  if (value === null || value === undefined) {
    return { ok: true, value: null };
  }

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      return { ok: false, error: 'Tanggal tidak valid.' };
    }
    const iso = formatValidIsoDate(
      value.getUTCFullYear(),
      value.getUTCMonth() + 1,
      value.getUTCDate()
    );
    return iso
      ? { ok: true, value: iso }
      : { ok: false, error: 'Tanggal di luar rentang kalender yang valid.' };
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 20000 || value > 60000) {
      return { ok: false, error: 'Nomor serial tanggal Excel tidak valid.' };
    }
    const excelEpochMs = Date.UTC(1899, 11, 30);
    const utcDate = new Date(excelEpochMs + Math.floor(value) * 86_400_000);
    const iso = formatValidIsoDate(
      utcDate.getUTCFullYear(),
      utcDate.getUTCMonth() + 1,
      utcDate.getUTCDate()
    );
    return iso
      ? { ok: true, value: iso }
      : { ok: false, error: 'Nomor serial tanggal Excel tidak valid.' };
  }

  const raw = cleanControlCharsAndSpaces(value).replace(/^'+/, '').trim();
  if (!raw || isEmptyPlaceholder(raw)) {
    return { ok: true, value: null };
  }

  if (/^\d{5}$/.test(raw)) {
    const serial = Number(raw);
    if (serial >= 20000 && serial <= 60000) {
      return normalizeDateToIso(serial);
    }
  }

  const isoMatch = raw.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})$/);
  if (isoMatch) {
    const iso = formatValidIsoDate(
      Number(isoMatch[1]),
      Number(isoMatch[2]),
      Number(isoMatch[3])
    );
    return iso
      ? { ok: true, value: iso }
      : { ok: false, error: `Tanggal kalender tidak valid: ${raw}` };
  }

  const dmyMatch = raw.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
  if (dmyMatch) {
    const iso = formatValidIsoDate(
      Number(dmyMatch[3]),
      Number(dmyMatch[2]),
      Number(dmyMatch[1])
    );
    return iso
      ? { ok: true, value: iso }
      : { ok: false, error: `Tanggal kalender tidak valid: ${raw}` };
  }

  const indoMatch = raw.match(/^(\d{1,2})[\s.-]+([A-Za-z]+)[\s.-]+(\d{4})$/);
  if (indoMatch) {
    const month = INDONESIAN_MONTHS[indoMatch[2].toLowerCase()];
    if (month !== undefined) {
      const iso = formatValidIsoDate(
        Number(indoMatch[3]),
        month,
        Number(indoMatch[1])
      );
      return iso
        ? { ok: true, value: iso }
        : { ok: false, error: `Tanggal kalender tidak valid: ${raw}` };
    }
  }

  return {
    ok: false,
    error: `Format tanggal tidak valid: "${raw}". Gunakan YYYY-MM-DD atau DD/MM/YYYY.`,
  };
}

/**
 * Menormalkan berbagai variasi penulisan jenis kelamin menjadi 'L' | 'P' | null.
 */
export function normalizeGender(value: unknown): NormalizeResult<'L' | 'P' | null> {
  if (value === null || value === undefined) {
    return { ok: true, value: null };
  }

  const raw = cleanControlCharsAndSpaces(value).replace(/^'+/, '').trim();
  if (!raw || isEmptyPlaceholder(raw)) {
    return { ok: true, value: null };
  }

  const token = raw.toLowerCase();
  if (GENDER_MALE_TOKENS.has(token)) {
    return { ok: true, value: 'L' };
  }
  if (GENDER_FEMALE_TOKENS.has(token)) {
    return { ok: true, value: 'P' };
  }

  return {
    ok: false,
    error: `Jenis kelamin tidak dikenali: "${raw}". Gunakan L atau P.`,
  };
}

/**
 * Menormalkan status keaktifan siswa dari istilah EMIS/Indonesia ke StatusSiswa.
 */
export function normalizeStatusSiswa(value: unknown): NormalizeResult<StatusSiswa> {
  if (value === null || value === undefined) {
    return { ok: true, value: 'aktif' };
  }

  const raw = cleanControlCharsAndSpaces(value).replace(/^'+/, '').trim();
  if (!raw || isEmptyPlaceholder(raw)) {
    return { ok: true, value: 'aktif' };
  }

  const mapped = STATUS_SYNONYMS[raw.toLowerCase()];
  if (mapped) {
    return { ok: true, value: mapped };
  }

  return {
    ok: false,
    error: `Status siswa tidak dikenali: ${raw}`,
  };
}
