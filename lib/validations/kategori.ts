import { z } from 'zod';
import {
  KATEGORI_COLOR_TOKEN_KEYS,
  KATEGORI_MODUL_LIST,
} from '@/lib/constants/kategori';

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

const optionalHexColorSchema = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z
    .string()
    .trim()
    .regex(HEX_COLOR_REGEX, 'Format warna hex harus #RRGGBB (contoh: #2563eb).')
    .optional(),
);

const kategoriNamaSchema = z
  .string({ required_error: 'Nama kategori wajib diisi.' })
  .trim()
  .min(2, 'Nama kategori minimal 2 karakter.')
  .max(60, 'Nama kategori maksimal 60 karakter.');

const kategoriUrutanSchema = z.coerce
  .number({ invalid_type_error: 'Urutan harus berupa angka.' })
  .int('Urutan harus berupa bilangan bulat.')
  .min(0, 'Urutan minimal 0.')
  .max(999, 'Urutan maksimal 999.')
  .default(0);

const kategoriIdSchema = z
  .string({ required_error: 'ID kategori wajib diisi.' })
  .trim()
  .min(1, 'ID kategori tidak valid.');

export const kategoriModulSchema = z.enum(KATEGORI_MODUL_LIST, {
  errorMap: () => ({ message: 'Modul kategori tidak valid.' }),
});

export const kategoriColorTokenSchema = z
  .enum(KATEGORI_COLOR_TOKEN_KEYS, {
    errorMap: () => ({ message: 'Token warna kategori tidak valid.' }),
  })
  .default('slate');

export const createKategoriSchema = z.object({
  modul: kategoriModulSchema,
  nama: kategoriNamaSchema,
  color_token: kategoriColorTokenSchema,
  warna: optionalHexColorSchema,
  urutan: kategoriUrutanSchema,
});

export const updateKategoriSchema = z.object({
  id: kategoriIdSchema,
  modul: kategoriModulSchema,
  nama: kategoriNamaSchema,
  color_token: kategoriColorTokenSchema,
  warna: optionalHexColorSchema,
  urutan: kategoriUrutanSchema,
});

export const toggleKategoriActiveSchema = z.object({
  id: kategoriIdSchema,
  modul: kategoriModulSchema,
  is_active: z.boolean({ required_error: 'Status aktif kategori wajib diisi.' }),
});

export const deleteKategoriSchema = z.object({
  id: kategoriIdSchema,
  modul: kategoriModulSchema,
});

export type CreateKategoriInput = z.infer<typeof createKategoriSchema>;
export type UpdateKategoriInput = z.infer<typeof updateKategoriSchema>;
export type ToggleKategoriActiveInput = z.infer<typeof toggleKategoriActiveSchema>;
export type DeleteKategoriInput = z.infer<typeof deleteKategoriSchema>;
