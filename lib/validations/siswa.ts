import { z } from 'zod';
import type { UserRole } from '@/lib/auth/types';

export const STATUS_SISWA_VALUES = ['aktif', 'lulus', 'mutasi', 'nonaktif'] as const;
export type StatusSiswa = (typeof STATUS_SISWA_VALUES)[number];

export const SISWA_IMPORT_ALLOWED_ROLES: UserRole[] = [
  'super_admin',
  'admin',
  'admin_tu',
];

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const NISN_REGEX = /^\d{10}$/;
const NIK_REGEX = /^\d{16}$/;
const NIS_LOKAL_REGEX = /^[A-Za-z0-9./-]+$/;

function emptyToNull(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  }
  return value;
}

function isValidIsoCalendarDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function optionalTrimmedText(maxLength: number, maxMessage: string) {
  return z
    .preprocess(
      emptyToNull,
      z
        .string({ invalid_type_error: 'Format teks tidak valid.' })
        .max(maxLength, maxMessage)
        .nullable(),
    )
    .default(null);
}

export const siswaFormSchema = z.object({
  nama_lengkap: z
    .string({
      required_error: 'Nama lengkap wajib diisi.',
      invalid_type_error: 'Nama lengkap wajib diisi.',
    })
    .trim()
    .min(1, 'Nama lengkap wajib diisi.')
    .max(160, 'Nama lengkap maksimal 160 karakter.'),
  tanggal_lahir: z
    .preprocess(
      emptyToNull,
      z
        .string({ invalid_type_error: 'Format tanggal lahir tidak valid.' })
        .refine(isValidIsoCalendarDate, {
          message: 'Format tanggal lahir harus YYYY-MM-DD yang valid.',
        })
        .nullable(),
    )
    .default(null),
  rombel_id: z
    .preprocess((value) => {
      const normalized = emptyToNull(value);
      return normalized === 'NONE' ? null : normalized;
    }, z.string({ invalid_type_error: 'ID rombel tidak valid.' }).max(80, 'ID rombel tidak valid.').nullable())
    .default(null),
  nisn: z
    .preprocess(
      emptyToNull,
      z
        .string({ invalid_type_error: 'NISN tidak valid.' })
        .regex(NISN_REGEX, 'NISN harus tepat 10 digit angka.')
        .nullable(),
    )
    .default(null),
  nik: z
    .preprocess(
      emptyToNull,
      z
        .string({ invalid_type_error: 'NIK tidak valid.' })
        .regex(NIK_REGEX, 'NIK harus tepat 16 digit angka.')
        .nullable(),
    )
    .default(null),
  nis_lokal: z
    .preprocess(
      emptyToNull,
      z
        .string({ invalid_type_error: 'NIS lokal tidak valid.' })
        .max(40, 'NIS lokal maksimal 40 karakter.')
        .regex(
          NIS_LOKAL_REGEX,
          'NIS lokal hanya boleh berisi huruf, angka, titik, strip, atau garis miring.',
        )
        .nullable(),
    )
    .default(null),
  jenis_kelamin: z
    .preprocess(
      emptyToNull,
      z
        .enum(['L', 'P'], {
          errorMap: () => ({ message: 'Jenis kelamin harus L atau P.' }),
        })
        .nullable(),
    )
    .default(null),
  tempat_lahir: optionalTrimmedText(100, 'Tempat lahir maksimal 100 karakter.'),
  nama_ayah: optionalTrimmedText(160, 'Nama ayah maksimal 160 karakter.'),
  nama_ibu: optionalTrimmedText(160, 'Nama ibu maksimal 160 karakter.'),
  nomor_telepon_ortu: optionalTrimmedText(30, 'Nomor telepon orang tua maksimal 30 karakter.'),
  alamat: optionalTrimmedText(500, 'Alamat maksimal 500 karakter.'),
  status_siswa: z
    .enum(STATUS_SISWA_VALUES, {
      errorMap: () => ({ message: 'Status siswa tidak valid.' }),
    })
    .default('aktif'),
  tahun_masuk: z
    .preprocess(
      (value) => {
        if (value === null || value === undefined) return null;
        if (typeof value === 'string') {
          const trimmed = value.trim();
          if (trimmed === '') return null;
          if (!/^\d+$/.test(trimmed)) return value;
          return Number(trimmed);
        }
        return value;
      },
      z
        .number({ invalid_type_error: 'Tahun masuk harus berupa angka.' })
        .int('Tahun masuk harus berupa bilangan bulat.')
        .min(1990, 'Tahun masuk minimal 1990.')
        .max(2100, 'Tahun masuk maksimal 2100.')
        .nullable(),
    )
    .default(null),
});

export type SiswaFormInput = z.infer<typeof siswaFormSchema>;

export function parseSiswaFormData(
  formData: FormData,
): Record<string, FormDataEntryValue | null> {
  const rawStatus = formData.get('status_siswa');
  const statusSiswa =
    rawStatus === null || (typeof rawStatus === 'string' && rawStatus.trim() === '')
      ? 'aktif'
      : rawStatus;

  return {
    nama_lengkap: formData.get('nama_lengkap'),
    tanggal_lahir: formData.get('tanggal_lahir'),
    rombel_id: formData.get('rombel_id'),
    nisn: formData.get('nisn'),
    nik: formData.get('nik'),
    nis_lokal: formData.get('nis_lokal'),
    jenis_kelamin: formData.get('jenis_kelamin'),
    tempat_lahir: formData.get('tempat_lahir'),
    nama_ayah: formData.get('nama_ayah'),
    nama_ibu: formData.get('nama_ibu'),
    nomor_telepon_ortu: formData.get('nomor_telepon_ortu'),
    alamat: formData.get('alamat'),
    status_siswa: statusSiswa,
    tahun_masuk: formData.get('tahun_masuk'),
  };
}
