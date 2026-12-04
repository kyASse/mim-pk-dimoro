import { z } from 'zod';

const TAHUN_AJARAN_REGEX = /^\d{4}\/\d{4}$/;

const requiredIntFromInput = (messages: { required: string; integer: string }) =>
  z.preprocess(
    (value) => {
      if (value === null || value === undefined) return undefined;
      if (typeof value === 'string' && value.trim() === '') return undefined;
      return value;
    },
    z.coerce
      .number({
        required_error: messages.required,
        invalid_type_error: messages.required,
      })
      .int(messages.integer),
  );

export const rombelFormSchema = z.object({
  nama: z
    .string({ required_error: 'Nama rombel wajib diisi.' })
    .trim()
    .min(2, 'Nama rombel minimal 2 karakter.')
    .max(80, 'Nama rombel maksimal 80 karakter.'),
  tingkat: requiredIntFromInput({
    required: 'Tingkat rombel wajib diisi.',
    integer: 'Tingkat rombel harus berupa bilangan bulat.',
  })
    .refine((val) => val >= 0 && val <= 6, {
      message: 'Tingkat rombel harus antara 0 (Khusus) sampai 6.',
    }),
  tahun_ajaran: z
    .string({ required_error: 'Tahun ajaran wajib diisi.' })
    .trim()
    .regex(TAHUN_AJARAN_REGEX, 'Format tahun ajaran harus YYYY/YYYY (contoh: 2026/2027).')
    .refine(
      (val) => {
        const [startYear, endYear] = val.split('/').map(Number);
        return Number.isInteger(startYear) && Number.isInteger(endYear) && endYear === startYear + 1;
      },
      {
        message: 'Tahun ajaran harus berurutan (contoh: 2026/2027).',
      },
    ),
  wali_kelas_nama: z
    .string()
    .trim()
    .max(120, 'Nama wali kelas maksimal 120 karakter.')
    .nullable()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : null)),
  kapasitas: z.coerce
    .number({ invalid_type_error: 'Kapasitas harus berupa angka.' })
    .int('Kapasitas harus berupa bilangan bulat.')
    .min(1, 'Kapasitas minimal 1 siswa.')
    .max(100, 'Kapasitas maksimal 100 siswa.')
    .default(28),
  urutan: z.coerce
    .number({ invalid_type_error: 'Urutan harus berupa angka.' })
    .int('Urutan harus berupa bilangan bulat.')
    .min(0, 'Urutan minimal 0.')
    .max(999, 'Urutan maksimal 999.')
    .default(0),
});

export const createRombelSchema = rombelFormSchema;

export const updateRombelSchema = rombelFormSchema.extend({
  rombelId: z.string().trim().min(1, 'ID rombel tidak valid.'),
});

export const toggleArchiveRombelSchema = z.object({
  rombelId: z.string().trim().min(1, 'ID rombel tidak valid.'),
  isActive: z.boolean(),
});

export const deleteRombelSchema = z.object({
  rombelId: z.string().trim().min(1, 'ID rombel tidak valid.'),
});

export const assignSiswaRombelSchema = z.object({
  siswaId: z.string().trim().min(1, 'ID siswa tidak valid.'),
  rombelId: z.string().trim().min(1).nullable(),
});

export type RombelFormInput = z.infer<typeof rombelFormSchema>;

export function parseRombelFormData(
  formData: FormData,
): Record<string, FormDataEntryValue | null> {
  const rawKapasitas = formData.get('kapasitas');
  const rawUrutan = formData.get('urutan');

  const kapasitas =
    rawKapasitas === null || (typeof rawKapasitas === 'string' && rawKapasitas.trim() === '')
      ? '28'
      : rawKapasitas;

  const urutan =
    rawUrutan === null || (typeof rawUrutan === 'string' && rawUrutan.trim() === '')
      ? '0'
      : rawUrutan;

  return {
    nama: formData.get('nama'),
    tingkat: formData.get('tingkat'),
    tahun_ajaran: formData.get('tahun_ajaran'),
    wali_kelas_nama: formData.get('wali_kelas_nama'),
    kapasitas,
    urutan,
  };
}
