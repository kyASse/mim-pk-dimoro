import { describe, it, expect } from 'vitest';
import {
  kategoriModulSchema,
  kategoriColorTokenSchema,
  createKategoriSchema,
  updateKategoriSchema,
  toggleKategoriActiveSchema,
  deleteKategoriSchema,
} from '../kategori';

describe('lib/validations/kategori', () => {
  it('validates kategoriModulSchema and kategoriColorTokenSchema', () => {
    expect(kategoriModulSchema.safeParse('kalender').success).toBe(true);
    expect(kategoriModulSchema.safeParse('ruang_perspektif').success).toBe(true);
    expect(kategoriModulSchema.safeParse('ppdb').success).toBe(false);

    const defaultToken = kategoriColorTokenSchema.safeParse(undefined);
    expect(defaultToken.success).toBe(true);
    if (defaultToken.success) {
      expect(defaultToken.data).toBe('slate');
    }
    expect(kategoriColorTokenSchema.safeParse('emerald').success).toBe(true);
    expect(kategoriColorTokenSchema.safeParse('neon').success).toBe(false);
  });

  describe('createKategoriSchema', () => {
    it('trims nama, coerces urutan, defaults color_token/urutan, and accepts valid optional hex warna', () => {
      const parsed = createKategoriSchema.safeParse({
        modul: 'berita',
        nama: '  Kegiatan Madrasah  ',
        color_token: 'emerald',
        warna: '#16a34a',
        urutan: '5',
      });

      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data).toEqual({
          modul: 'berita',
          nama: 'Kegiatan Madrasah',
          color_token: 'emerald',
          warna: '#16a34a',
          urutan: 5,
        });
      }

      const defaults = createKategoriSchema.safeParse({
        modul: 'prestasi',
        nama: 'Akademik',
      });
      expect(defaults.success).toBe(true);
      if (defaults.success) {
        expect(defaults.data.color_token).toBe('slate');
        expect(defaults.data.urutan).toBe(0);
      }
    });

    it('rejects nama shorter than 2 chars or longer than 60 chars after trimming', () => {
      expect(
        createKategoriSchema.safeParse({ modul: 'galeri', nama: ' A ' }).success,
      ).toBe(false);
      expect(
        createKategoriSchema.safeParse({ modul: 'galeri', nama: 'A'.repeat(61) }).success,
      ).toBe(false);
      expect(
        createKategoriSchema.safeParse({ modul: 'galeri', nama: 'AB' }).success,
      ).toBe(true);
      expect(
        createKategoriSchema.safeParse({ modul: 'galeri', nama: 'A'.repeat(60) }).success,
      ).toBe(true);
    });

    it('rejects invalid hex warna and out-of-range urutan', () => {
      expect(
        createKategoriSchema.safeParse({
          modul: 'kalender',
          nama: 'Libur Umum',
          warna: '#fff',
        }).success,
      ).toBe(false);
      expect(
        createKategoriSchema.safeParse({
          modul: 'kalender',
          nama: 'Libur Umum',
          warna: 'red',
        }).success,
      ).toBe(false);
      expect(
        createKategoriSchema.safeParse({
          modul: 'kalender',
          nama: 'Libur Umum',
          urutan: -1,
        }).success,
      ).toBe(false);
      expect(
        createKategoriSchema.safeParse({
          modul: 'kalender',
          nama: 'Libur Umum',
          urutan: 1000,
        }).success,
      ).toBe(false);
    });
  });

  describe('updateKategoriSchema, toggleKategoriActiveSchema & deleteKategoriSchema', () => {
    it('requires non-empty trimmed id for update, toggle, and delete schemas', () => {
      const updated = updateKategoriSchema.safeParse({
        id: '  kat-123  ',
        modul: 'galeri',
        nama: '  Acara Khusus  ',
        color_token: 'amber',
        urutan: '3',
      });
      expect(updated.success).toBe(true);
      if (updated.success) {
        expect(updated.data.id).toBe('kat-123');
        expect(updated.data.nama).toBe('Acara Khusus');
        expect(updated.data.urutan).toBe(3);
      }

      expect(
        updateKategoriSchema.safeParse({
          id: '   ',
          modul: 'galeri',
          nama: 'Acara Khusus',
        }).success,
      ).toBe(false);

      expect(
        toggleKategoriActiveSchema.safeParse({
          id: 'kat-123',
          modul: 'prestasi',
          is_active: false,
        }).success,
      ).toBe(true);
      expect(
        toggleKategoriActiveSchema.safeParse({
          id: '',
          modul: 'prestasi',
          is_active: false,
        }).success,
      ).toBe(false);

      expect(
        deleteKategoriSchema.safeParse({
          id: 'kat-123',
          modul: 'ruang_perspektif',
        }).success,
      ).toBe(true);
      expect(
        deleteKategoriSchema.safeParse({
          id: '  ',
          modul: 'ruang_perspektif',
        }).success,
      ).toBe(false);
    });
  });
});
